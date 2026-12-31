"""Private, single-household API. Only expose the mobile port via private HTTPS."""
import asyncio, getpass, json, os, re, secrets, time, hashlib, math
from pathlib import Path
import aiohttp
from aiohttp import web
import chargesync as core
ROOT=Path(__file__).resolve().parent
PRIVATE=ROOT/'private'
KEY=PRIVATE/'phone.key'
HA=PRIVATE/'ha.json'

def secret(path,value):
    PRIVATE.mkdir(exist_ok=True,mode=0o700)
    temp=PRIVATE/secrets.token_hex(12)
    with temp.open('x') as f:
        os.chmod(temp,0o600)
        f.write(value)
    temp.replace(path)

def revision():
    data=[core.mode,core.manual,core.profiles,core.paused]
    return hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()

def snapshot():
    with core.LOCK:
        return dict(version=1,fineTiming=True,revision=revision(),profiles=core.profiles,mode=core.mode,manual=core.manual,
            state=core.live_state,live=core.LIVE,vehicle=core.telemetry,paused=core.paused,
            error=core.error,light_error=core.light_error,last_ack=core.last_ack,devices=core.devices,
            ha_error=core.ha_error)

async def api(request):
    if not KEY.exists() or not secrets.compare_digest(request.headers.get('Authorization','').encode(),b'Bearer '+KEY.read_bytes()):
        raise web.HTTPUnauthorized()
    if request.method=='POST':
        if request.content_type!='application/json':raise web.HTTPUnsupportedMediaType()
        try:
            d=await request.json()
            with core.LOCK:
                if d['revision']!=revision():raise web.HTTPConflict()
                p=core.validated_profiles(d['profiles'])
                if d['manual'] not in core.STATES or d['mode'] not in ('auto','manual') or type(d['paused'])!=bool:raise ValueError()
                core.save(p)
                core.profiles,core.mode,core.manual,core.paused=p,d['mode'],d['manual'],d['paused']
        except (KeyError,ValueError,TypeError):raise web.HTTPBadRequest()
    return web.json_response(snapshot(),headers={'Cache-Control':'no-store'})

def app():
    a=web.Application(client_max_size=16384)
    a.router.add_get('/v1/status',api)
    a.router.add_post('/v1/settings',api)
    return a

async def serve():
    runner=web.AppRunner(app(),access_log=None,handle_signals=False)
    await runner.setup()
    try:
        await web.TCPSite(runner,'127.0.0.1',8766).start()
        if HA.exists():await lights(json.loads(HA.read_text()))
        else:await asyncio.Event().wait()
    finally:await runner.cleanup()

def payload(entity,p,b):
    if not b:return 'turn_off',dict(entity_id=entity)
    data=dict(entity_id=entity,brightness_pct=b)
    if p.get('rgb',True):data['rgb_color']=[int(p['color'][i:i+2],16) for i in (1,3,5)]
    return 'turn_on',data

async def lights(config):
    core.devices=core.devices+list(config['lights'])
    last={}
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=6),headers={'Authorization':'Bearer '+config['token']}) as session:
        async def send(entity,body):
            try:
                action,data=body
                async with session.post(config['host']+'/api/services/light/'+action,json=data,allow_redirects=False) as r:
                    if r.status!=200:raise ValueError()
                last[entity]=body,time.monotonic()
                return True
            except Exception:return False
        while True:
            tasks=[]
            with core.LOCK:
                cmd=core.current
                if cmd is not None:
                    for name in config['lights']:
                        body=payload(name,dict(color=cmd[1],rgb=config['lights'][name]),cmd[2])
                        old,t=last.get(name,(None,0))
                        if body!=old or time.monotonic()-t>300:tasks.append(send(name,body))
            if tasks:
                core.ha_error='' if all(await asyncio.gather(*tasks)) else 'Home Assistant command failed. Check entities and token.'
            await asyncio.sleep(1 if not core.ha_error else 8)

async def setup_ha():
    host=input('Home Assistant HTTPS origin: ').strip().rstrip('/')
    if not re.fullmatch(r'https://[a-zA-Z0-9.-]+(:[0-9]+)?',host):raise ValueError('HTTPS origin required')
    token=getpass.getpass('Long-lived token: ').strip()
    async with aiohttp.ClientSession(headers={'Authorization':'Bearer '+token}) as s:
        async with s.get(host+'/api/states',allow_redirects=False) as r:
            if r.status!=200:raise ValueError('Cannot connect')
            options={}
            for item in await r.json():
                name=item['entity_id']
                if not name.startswith('light.'):continue
                modes=set(item['attributes'].get('supported_color_modes') or [])
                if not modes-{'onoff','unknown'}:continue
                options[name]=bool(modes & {'rgb','rgbw','rgbww','xy','hs'})
                print(name,'RGB' if options[name] else 'Dimming')
    names=input('Comma-separated light IDs to mirror: ').replace(' ','').split(',')
    if not 1<=len(names)<=12 or not all(n in options for n in names):raise ValueError('Select 1-12 listed lights')
    secret(HA,json.dumps(dict(host=host,token=token,lights={n:options[n] for n in names})))

async def standalone():
    from vehicle import TessieSource
    cfg=json.loads((PRIVATE/'vehicle.json').read_text())
    if not HA.exists():raise ValueError('Configure Home Assistant first')
    core.LIVE=True
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=20)) as s:
        await asyncio.gather(serve(),core.worker(TessieSource(s,cfg['vin'],cfg['token'])))

if __name__=='__main__':
    import sys
    os.umask(0o077)
    action=sys.argv[1]
    if action=='pair':
        value=secrets.token_urlsafe(32)
        secret(KEY,value)
        print('Private phone key (replaces old key):',value)
    elif action=='ha':asyncio.run(setup_ha())
    elif action=='vehicle':
        vin=input('VIN: ').strip().upper()
        if not re.fullmatch('[A-HJ-NPR-Z0-9]{17}',vin):raise ValueError('Invalid VIN')
        secret(PRIVATE/'vehicle.json',json.dumps(dict(vin=vin,token=getpass.getpass('Tessie token: ').strip())))
    elif action=='run':asyncio.run(standalone())
