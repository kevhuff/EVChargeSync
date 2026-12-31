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
 page.wait_for_selector('.hero[data-ready=yes]')
 def shot(n):page.screenshot(path='/tmp/'+n+'.png',full_page=True)
 shot('garage14')
 page.evaluate("go('studio')")
 page.wait_for_selector('.hero[data-ready=yes]')
 shot('studio14')
 page.get_by_text('Graphite',exact=True).last.click()
 page.get_by_text('Tile',exact=True).click()
 page.get_by_text('Amber',exact=True).click()
 page.evaluate("go('log')")
 page.locator('[name=price]').first.fill('0.15')
 page.get_by_text('Save rate').click()
 page.wait_for_timeout(150)
 page.evaluate("document.querySelector('#notice').textContent=''")
 shot('history14')
 for w,h in [(280,680),(340,850),(756,780),(890,720)]:
  page.set_viewport_size(dict(width=w,height=h))
  for route in ['log','studio','home','settings']:
   page.evaluate(f"go('{route}')")
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,route)
 page.evaluate("""live=true;d.live=true;d.state='charging';d.vehicle.timestamp=1700000000;collect();collect();d.vehicle.timestamp+=600;d.vehicle.added=20;collect();d.state='complete';d.vehicle.timestamp+=15;collect();go('log')""")
 assert page.evaluate('ledger.rows.length===1 && !ledger.rows[0].open && costOf(ledger.rows[0])===3')
 page.evaluate('setRate(.25)')
 assert page.evaluate('costOf(ledger.rows[0])===3')
 page.get_by_text('Add missed session').click()
 page.locator('[name=energy]').first.fill('30')
 page.get_by_text('Save session').first.click()
 assert page.evaluate('ledger.rows.length===2 && costOf(ledger.rows[0])===7.5')
 assert not errors,errors
 print('Garage, history, cost and rate tests passed')
