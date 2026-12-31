"""ChargeSync 1.1 beta: shared sync engine."""
import argparse, asyncio, getpass, json, pathlib, re, ssl, threading, time, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
telemetry={}; devices=[]; current=None; paused=False; ha_error=''
ROOT = pathlib.Path(__file__).resolve().parent
STATES = {'disconnected':'Disconnected','waiting':'Awaiting charge','charging':'Charging','complete':'Charge complete','fault':'Charging fault','offline':'Data unavailable'}
DEFAULTS = {k:dict(color=c, brightness=100, effect='solid', speed=10) for k,c in [('disconnected','#ff0000'),('waiting','#0000ff'),('charging','#00ff00'),('complete','#00ff00'),('fault','#ff0000'),('offline','#ffad28')]}
LOCK=threading.RLock()
def classify(raw):
    return {'disconnected':'disconnected','stopped':'waiting','nopower':'waiting','starting':'waiting','charging':'charging','complete':'complete','fault':'fault','error':'fault'}.get(str(raw).strip().lower(),'offline')
def validated_profiles(p):
    if not isinstance(p,dict) or set(p)!=set(STATES): raise ValueError('All six profiles required.')
    result={}
    for k,v in p.items():
        if not isinstance(v,dict) or not re.fullmatch(r'#[0-9a-fA-F]{6}',str(v.get('color',''))): raise ValueError('Invalid RGB color.')
        b,s,e=v.get('brightness'),v.get('speed'),v.get('effect')
        if type(b)!=int or not 0<=b<=100 or type(s) not in (int,float) or not 0<=s<=30 or (s!=0 and s<0.05) or e not in ('solid','breathe','pulse','off'): raise ValueError('Invalid brightness, speed or effect.')
        low=v.get('low',round(b*.25)); hold=v.get('hold',0)
        if type(low)!=int or not 0<=low<=b or type(hold) not in (int,float) or not 0<=hold<=20:raise ValueError('Invalid timing')
        result[k]=dict(color=v['color'],brightness=b,effect=e,speed=s,low=low,hold=hold)
    return result
def load():
    try: return validated_profiles(json.loads((ROOT/'profiles.json').read_text())['profiles'])
    except (OSError,ValueError,KeyError,TypeError): return {k:v.copy() for k,v in DEFAULTS.items()}
profiles=validated_profiles(load()); mode='auto'; manual='charging'; demo_state='disconnected'; live_state='offline'; raw_state='unknown'; error=''; light_error=''; battery=None; limit=None; remaining=None; last_ack='No command sent'; LIVE=False

def save(p):
    tmp=ROOT/'profiles.tmp'; tmp.write_text(json.dumps({'profiles':p},indent=2)); tmp.replace(ROOT/'profiles.json')
def output(p,elapsed):
    b=p['brightness']; e=p['effect']
    if not b or e=='off': return False,p['color'],0
    if e!='solid' and p['speed']>0:
        speed=p['speed']; hold=p.get('hold',0)
        t=elapsed%(speed*2+hold)
        if e=='pulse': b=b if t<speed+hold else 0
        else:
            import math
            low=p.get('low',round(b*.25))
            b=round(low+(b-low)*(1+math.cos(math.pi*max(0,t-hold)/speed))/2)
    return bool(b),p['color'],b

def physical(p):
    # Keep both phases long enough for the cloud transport.
    if 0<p['speed']<1:
        return dict(p,speed=1)
    return p

def find_target(cync):
    from pycync import CyncLight
    matches={}
    for home in cync.get_homes():
        for room in home.rooms:
            for d in list(room.devices)+[d for g in room.groups for d in g.devices]:
                if isinstance(d,CyncLight) and d.name.strip().casefold()=='tesla light': matches[d.unique_id]=d
    if len(matches)!=1: raise ValueError('Expected exactly one light named Tesla light.')
    return next(iter(matches.values()))

from vehicle import TessieSource

async def worker(source=None,cync=None):
    pending=set()
    try:
        await _worker(source,cync,pending)
    finally:
        for task in pending:task.cancel()
        await asyncio.gather(*pending,return_exceptions=True)

async def _worker(source,cync,pending):
    global live_state,raw_state,error,light_error,battery,limit,remaining,last_ack,telemetry,current
    next_poll=0; next_command=0; last=None; last_sent=0; key=None; phase=time.monotonic(); failures=0; sensed='offline'; raw='Unknown'; got_data=False
    while True:
        now=time.monotonic()
        if source and now>=next_poll and not pending:
            pending.add(asyncio.create_task(source.read()))
        if pending and next(iter(pending)).done():
            try:
                reading=pending.pop().result()
                raw=reading['raw']; sensed=classify(raw)
                b,l,r=reading['battery'],reading['limit'],reading['remaining']
                age=time.time()-reading['timestamp'] if reading['timestamp'] else None
                telemetry=reading; failures=0; got_data=True
                with LOCK:
                    battery,limit,remaining=b,l,r
                    error=('Cached vehicle data is older than 5 minutes; last reported state displayed.' if age is not None and age>300 else '')
            except Exception as ex:
                failures+=1
                if failures>=3: sensed='offline'; raw='Unavailable'
                with LOCK: error='Tessie read failed ('+ (str(ex) if str(ex).startswith('Tessie HTTP ') else type(ex).__name__) +'); '+('using last state' if failures<3 and got_data else 'data unavailable')
            next_poll=time.monotonic()+15
        with LOCK:
            live_state=sensed if source else demo_state; raw_state=raw if source else demo_state
            active=manual if mode=='manual' else live_state; p=profiles[active].copy(); newkey=(mode,active,tuple(p.items()))
        now=time.monotonic()
        if newkey!=key: key=newkey; phase=now
        cmd=(False,p['color'],0) if paused else output(physical(p),now-phase)
        if got_data or failures>=3 or mode=='manual' or paused: current=cmd
        if cync and (got_data or failures>=3 or mode=='manual' or paused) and (cmd!=last or now-last_sent>=300) and now>=next_command:
            try:
                light=find_target(cync)
                on,color,b=cmd
                if on:
                    rgb=tuple(int(color[i:i+2],16) for i in (1,3,5))
                    await asyncio.wait_for(light.set_combo(True,b,None,rgb),timeout=30)
                else: await asyncio.wait_for(light.turn_off(),timeout=30)
                last=cmd; last_sent=time.monotonic()
                with LOCK: last_ack=time.strftime('%H:%M:%S')+' · '+(color+' / '+str(b)+'%' if on else 'Off'); light_error=''
            except Exception as ex:
                with LOCK: light_error='Cync command failed: '+type(ex).__name__+' (will retry)'
            next_command=max(now+1,time.monotonic()+0.15) if not light_error else time.monotonic()+8
        await asyncio.sleep(.1)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def allowed(self): return self.headers.get('Host','') in (f'127.0.0.1:{self.server.server_port}',f'localhost:{self.server.server_port}')
    def send(self,data,status=200,mime='application/json'):
        body=json.dumps(data).encode() if mime=='application/json' else data
        self.send_response(status); self.send_header('Content-Type',mime); self.send_header('Content-Length',str(len(body))); self.send_header('Cache-Control','no-store'); self.send_header('X-Content-Type-Options','nosniff'); self.send_header('X-Frame-Options','DENY'); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        if not self.allowed(): return self.send({'error':'Local access only'},403)
        if self.path=='/': return self.send((ROOT/'index.html').read_bytes(),mime='text/html; charset=utf-8')
        if self.path=='/api/status':
            with LOCK: d=dict(profiles=profiles,mode=mode,manual=manual,state=live_state,raw=raw_state,live=LIVE,error=error,light_error=light_error,battery=battery,limit=limit,remaining=remaining,last_ack=last_ack)
            return self.send(d)
        return self.send({'error':'Not found'},404)
    def do_POST(self):
        global profiles,mode,manual,demo_state
        if not self.allowed() or self.headers.get('Content-Type','').split(';')[0]!='application/json' or self.headers.get('Sec-Fetch-Site')=='cross-site' or self.headers.get('Origin') not in (None,'http://'+self.headers.get('Host','')): return self.send({'error':'Invalid request'},403)
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=12000: raise ValueError('Invalid request length.')
            d=json.loads(self.rfile.read(n))
            with LOCK:
                if self.path=='/api/settings':
                    p=validated_profiles(d['profiles']); m=d['mode']; s=d['manual']
                    if m not in ('auto','manual') or s not in STATES: raise ValueError('Invalid mode or state.')
                    save(p); profiles,mode,manual=p,m,s
                elif self.path=='/api/demo' and not LIVE:
                    if d['state'] not in STATES: raise ValueError('Invalid state.')
                    demo_state=d['state']
                else: return self.send({'error':'Not found'},404)
            self.send({'ok':True})
        except (ValueError,KeyError,TypeError,AttributeError): self.send({'error':'Invalid settings'},400)
        except OSError: self.send({'error':'Could not save settings'},500)

class StartupFailure(Exception):
    """Safe, stage-specific startup error; never includes library response bodies."""

async def cync_login(session,email,password):
    from pycync import Auth
    from pycync.exceptions import TwoFactorRequiredError, AuthFailedError
    auth=Auth(session,username=email,password=password)
    print('[Cync 1/3] Requesting login...',flush=True)
    try:
        await auth.login()
    except TwoFactorRequiredError:
        print('[Cync 2/3] Verification email requested. Use the newest code for this attempt.',flush=True)
        code=(await asyncio.to_thread(getpass.getpass,'Cync emailed verification code (hidden): ')).strip()
        if not code: raise StartupFailure('Cync 2/3: no verification code entered.')
        try:
            await auth.login(code)
        except AuthFailedError:
            raise StartupFailure('Cync 2/3: verification rejected. Check newest code AND Cync password. Restart for a fresh login attempt.') from None
        except Exception as ex:
            raise StartupFailure('Cync 2/3: verification failed ('+type(ex).__name__+').') from None
    except AuthFailedError:
        raise StartupFailure('Cync 1/3: initial login rejected. Check Cync email and password.') from None
    except Exception as ex:
        raise StartupFailure('Cync 1/3: initial login failed ('+type(ex).__name__+').') from None
    print('Cync login successful.',flush=True)
    return auth

async def run(demo,port,open_browser):
    global LIVE
    if demo: return await serve(None,None,port,open_browser)
    import aiohttp
    from pycync import Cync
    print('ChargeSync v0.2.1 | Credentials are not saved. Close the Cync app and any older testers before proceeding.')
    vin=(await asyncio.to_thread(input,'Vehicle VIN (17 characters): ')).strip().upper()
    if not re.fullmatch(r'[A-HJ-NPR-Z0-9]{17}',vin): raise ValueError('Invalid VIN')
    token=(await asyncio.to_thread(getpass.getpass,'Tessie API token (hidden): ')).strip()
    email=(await asyncio.to_thread(input,'Cync email: ')).strip()
    password=await asyncio.to_thread(getpass.getpass,'Cync password (hidden): ')
    if not all((token,email,password)): raise ValueError('Missing credentials')
    # Keep provider HTTP sessions independent; reuse the successful standalone
    # tester's Auth -> login(code) -> Cync.create sequence and library version.
    timeout=aiohttp.ClientTimeout(total=30)
    async with aiohttp.ClientSession(timeout=timeout) as tessie_session, aiohttp.ClientSession(timeout=timeout) as cync_session:
        source=TessieSource(tessie_session,vin,token)
        state=await source.read(); print('Tessie connected. Last reported state:',state['raw'],flush=True)
        auth=await cync_login(cync_session,email,password)
        del password
        print('[Cync 3/3] Opening device connection...',flush=True)
        try:
            cync=await asyncio.wait_for(Cync.create(auth=auth,ssl_context=ssl.create_default_context()),timeout=60)
        except Exception as ex:
            raise StartupFailure('Cync 3/3: device connection failed ('+type(ex).__name__+'). Close Cync and older testers; restart after a short interval.') from None
        try:
            find_target(cync); print('Tesla light found. No other lights will be controlled.',flush=True)
            if (await asyncio.to_thread(input,'Type START to enable automatic lighting: ')).strip().upper()!='START': return
            LIVE=True; await serve(source,cync,port,open_browser)
        finally: await cync.shut_down()

async def serve(source,cync,port,open_browser):
    server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    thread=threading.Thread(target=server.serve_forever,daemon=True); thread.start()
    url=f'http://127.0.0.1:{port}/'; print('Dashboard:',url,' | Ctrl+C to stop.',flush=True)
    if open_browser: await asyncio.to_thread(webbrowser.open,url)
    try: await worker(source,cync)
    finally: server.shutdown(); server.server_close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('--demo',action='store_true'); parser.add_argument('--port',type=int,default=8765); parser.add_argument('--no-browser',action='store_true'); args=parser.parse_args()
    try: asyncio.run(run(args.demo,args.port,not args.no_browser))
    except KeyboardInterrupt: print('\nStopped. Light remains at last setting.')
    except StartupFailure as ex:
        print('Startup failed:',str(ex)); raise SystemExit(1)
    except Exception as ex:
        print('Startup failed:',str(ex) if str(ex).startswith('Tessie HTTP ') else type(ex).__name__); print('Check credentials, VIN, internet and that the dashboard port is free. Do not share credentials.'); raise SystemExit(1)
