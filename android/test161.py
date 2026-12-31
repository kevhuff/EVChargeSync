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
 page.evaluate("""live=true;d.live=true;d.state='disconnected';ledger.rate=.15;
 window.now=Math.floor(Date.now()/1000)
 window.charges=[1,2,10].map(i=>({id:i,started_at:now-i*86400,ended_at:now-i*86400+3600,energy_added:10*i}))
 ledger.rows=[{start:(charges[0].started_at+900)*1000,kwh:4,rate:.15,open:true}]
 Device.hasHistoryLink=()=>!!window.linked
 Device.syncCharges=()=>{window.linked=true;setTimeout(()=>historyResponse(JSON.stringify({rows:charges})),10)}
 go('log')""")
 page.get_by_text('Sync past 90 days',exact=False).click()
 assert page.evaluate('hiddenKey')
 page.locator('[name=vehicleId]').fill('5YJSA111111111111')
 page.locator('[name=secret]').fill('example-only')
 page.get_by_text('Link and sync').click()
 page.wait_for_selector('text=Sync now')
 assert page.evaluate('!hiddenKey&&ledger.rows.length===3')
 for title,n,k in [('7 days',7,30),('30 days',30,130),('All time',None,130)]:
  page.get_by_text(title,exact=True).click()
  assert str(k)+'.0 kWh' in page.locator('.figures').inner_text()
  if n:assert page.locator('.spark i').count()==n
 page.get_by_text('Sync now').click()
 page.wait_for_selector('text=Sync now')
 assert page.evaluate('ledger.rows.length===3&&ledger.rows.reduce((a,r)=>a+costOf(r),0)===19.5')
 page.evaluate("""ledger.rows[0].manual=true;ledger.rows[0].kwh=12;removeEntry(1);mergeCharges(ledger,charges)""")
 assert page.evaluate('ledger.rows.length===2&&ledger.rows[0].kwh===12')
 page.evaluate("""historyResponse(JSON.stringify({error:'Test'}))""")
 assert page.evaluate('ledger.rows.length===2')
 assert not errors,errors
 print('Partial correction, chart ranges, reimport, manual overrides, removals and error handling passed')
