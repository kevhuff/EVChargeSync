import os
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844})
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda m: print(m.text[:200]) if m.type=='error' else None)
 page.add_init_script("""window.Device={protectPairing:v=>window.hiddenKey=v,paired:()=>false,read:()=>'{}',write:()=>{},request:(id,action,data)=>{window.requestData=JSON.parse(data);setTimeout(()=>receive(id,JSON.stringify(action==='forget'?{}:demo())),10)}}""")
 page.goto((Path(__file__).parent/'assets/index.html').resolve().as_uri())
 page.set_default_timeout(1500)
 def click(t):page.get_by_text(t,exact=False).first.click()
 def shot(name):
  assert page.evaluate('document.body.scrollWidth<=innerWidth')
  page.screenshot(path='/tmp/'+name+'.png',full_page=True)
 for w,h in [(280,690),(320,850),(344,882),(360,800),(390,844),(540,720),(640,360),(690,840),(768,1024),(884,740),(1000,500),(1280,800),(1920,1080)]:
  page.set_viewport_size(dict(width=w,height=h))
  for route in ['home','battery','car','settings','profiles','edit']:
   page.evaluate("edit('charging')" if route=='edit' else f"go('{route}')")
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(route,w)
 page.locator('#period').fill('3.7')
 page.set_viewport_size(dict(width=320,height=860))
 assert page.evaluate('draft.period===3.7')
 page.locator('#period').fill('0')
 assert page.evaluate('draft.speed===0')
 page.locator('#period').fill('20')
 page.set_viewport_size(dict(width=800,height=730))
 shot('wideedit')
 for w,h in [(344,880),(740,884),(884,740),(880,344),(800,800)]:
  page.set_viewport_size(dict(width=w,height=h))
  assert page.evaluate("getComputedStyle(document.querySelector('.panes')).display==='grid'")== (w>h and h>=540)
  assert page.evaluate('draft.speed===10')
 page.set_viewport_size(dict(width=390,height=844))
 for i in range(5):
  page.evaluate(f"model={i};go('car')")
  images=set()
  for j in range(6):
   page.locator('.dot').nth(j).click()
   page.wait_for_selector('.hero[data-ready=yes]')
   images.add(page.evaluate("document.querySelector('.hero').toDataURL('image/jpeg',0.2).slice(-60000)"))
   if j==3:page.locator('.hero').screenshot(path=f'/tmp/render{i}.png')
  assert len(images)==6
 page.evaluate("model=0;paint=0;edit('charging')")
 page.evaluate("go('home')")
 shot('wide')
 page.set_viewport_size(dict(width=390,height=844))
 shot('home')
 for state in ["waiting","complete","charging","disconnected","offline","fault"]:
  page.evaluate(f"d.state='{state}';render()")
  assert page.locator(".garage").count()==int(state in ["waiting","complete","charging"])
  assert page.locator(".flow").count()==int(state=="charging")
 page.evaluate("d.state='charging';d.paused=true;render()")
 assert page.locator("#halo").evaluate("e=>e.style.opacity")== "0"
 page.evaluate("d.paused=false;go('car')")
 for name in ["Stealth","Sport","Turbine","Original"]:
  click(name);page.wait_for_selector(".hero[data-ready=yes]")
  assert page.locator(".rims button[aria-pressed=true]").inner_text()==name
 page.evaluate("back()")
 page.evaluate("d.error='Cached vehicle data is older than 5 minutes';d.vehicle.timestamp=Date.now()/1000-420;render()")
 assert not page.locator('.warn').count()
 page.locator('#info').click()
 assert '7 minutes' in page.locator('#cacheDetails').inner_text()
 page.evaluate("d.error='Tessie read failed';render()")
 assert page.locator('.warn').count() and not page.locator('#info').count()
 page.evaluate("d.error='';render()")
 click('Charging effect')
 page.get_by_label('Custom color').click()
 page.locator('#hue').fill('180')
 page.locator('#spectrum').click(position={'x':210,'y':60})
 chosen=page.evaluate('draft.color')
 assert chosen!='#38eb55'
 shot('pick12')
 click('Use color')
 assert page.evaluate('pref.recent[0]===draft.color')
 page.get_by_label('Custom color').click()
 page.locator('#hue').fill('300')
 click('Cancel')
 assert page.evaluate('draft.color')==chosen
 page.evaluate("back()")
 click('Charging effect');shot('effect');click('Pulse');click('Save & run manually')
 assert page.evaluate("d.mode==='manual'&&d.profiles.charging.effect==='pulse'")
 click('Auto sync');click('Battery details');shot('battery')
 page.evaluate('back()');click('Model S');shot('car');click('Cybertruck');click('Done');shot('truck')
 click('Lighting configuration');click('Fault');click('Breathe');page.locator('#brightness').fill('10');click('Save profile')
 assert page.evaluate("d.profiles.fault.low===10")
 click('Connect your controller')
 assert page.evaluate("hiddenKey")
 page.locator('[name=hostUrl]').fill('https://test.ts.net/')
 page.locator('[name=key]').fill('a'*43);click('Pair controller');page.wait_for_timeout(120)
 assert page.evaluate("!hiddenKey")
 assert page.evaluate("live && requestData.host==='https://test.ts.net'"),errors
 page.get_by_label('Settings').click();click('Disconnect this phone');page.wait_for_timeout(120)
 assert page.evaluate('!live')
 assert not errors,errors
 print('UI flows passed')
