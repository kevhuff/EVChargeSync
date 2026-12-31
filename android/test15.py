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
 page.evaluate("ledger.rate=0.15;d.vehicle.battery=82;d.vehicle.limit=85;d.vehicle.amps=48;d.vehicle.volts=239;d.vehicle.kw=11;d.vehicle.remaining=14;decor.wall=1;render()")
 for w,h in [(344,882),(390,844),(690,756),(756,820),(820,756),(1280,1440)]:
  page.set_viewport_size(dict(width=w,height=h))
  page.wait_for_selector('.hero[data-ready=yes]')
  bounds=page.locator('.garage').bounding_box()
  if w>560 and h>=w:assert bounds['width']==w and bounds['x']==0,bounds
  if w<560:assert bounds['x']>0
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  if w==690:page.screenshot(path='/tmp/fold15.png',full_page=True)
  if w==344:page.screenshot(path='/tmp/cover15.png',full_page=True)
  if w==820:page.screenshot(path='/tmp/land15.png',full_page=True)
 assert '$1.89' in page.locator('.sessionLine').inner_text()
 page.set_viewport_size(dict(width=690,height=756))
 for i in range(5):
  page.evaluate(f"model={i};render()")
  page.wait_for_selector('.hero[data-ready=yes]')
  page.locator('.garage').screenshot(path=f'/tmp/car15{i}.png')
 page.get_by_text('Analytics').click()
 page.screenshot(path='/tmp/analysis15.png',full_page=True)
 for size,count in [('7 days',7),('30 days',30),('12 weeks',12)]:
  page.get_by_text(size,exact=True).click()
  assert page.locator('.plot button').count()==count
  for metric in ['Cost','Energy','Sessions']:
   page.get_by_role('button',name=metric,exact=True).click()
   page.locator('.plot button').first.click()
   assert page.evaluate('selected===0')
 page.evaluate('live=true;ledger.rows=[];render()')
 assert '0 of 0' in page.locator('main').inner_text()
 assert not errors,errors
 print('Layout, cost and analytics checks passed')
