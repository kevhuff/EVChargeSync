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
 page.evaluate("""Device.write=s=>window.saved=JSON.parse(s);ledger.rate=.15;render()""")
 assert '58 min' in page.locator('#countdown').inner_text()
 assert page.locator('.flow').get_attribute('stroke')==page.evaluate('d.profiles.charging.color')
 page.evaluate("go('studio');decorate('wall',3);saveGarage(0);decorate('wall',1);loadGarage(0)")
 assert page.evaluate('decor.wall===3&&saved.slots[0].wall===3')
 page.evaluate("go('settings')")
 page.get_by_text('Screenshot mode').click()
 assert '$' not in page.locator('main').inner_text()
 page.get_by_text('Done',exact=True).click()
 assert '$1.89' in page.locator('main').inner_text()
 page.evaluate("go('analytics')")
 page.get_by_text('Year',exact=True).click()
 assert page.locator('.plot button').count()==12
 page.locator('summary').first.click()
 for field,value in [('wh','300'),('mpg','25'),('gas','3.25')]:page.locator('[name='+field+']').fill(value)
 page.get_by_text('Save comparison').click()
 assert '$0.045' in page.locator('main').inner_text()
 for w,h in [(320,690),(345,800),(690,815),(820,756)]:
  page.set_viewport_size(dict(width=w,height=h))
  for route in ['analytics','studio','settings','home']:
   page.evaluate(f"go('{route}')")
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,route)
 page.evaluate("d.vehicle={};render()")
 assert all(s not in page.locator('.garage').inner_text() for s in ['undefined','null','NaN'])
 assert not errors,errors
 print('Countdown, flow, garage slots, screenshot mode, yearly analytics, comparison and missing data passed')
