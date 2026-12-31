import asyncio,tempfile,unittest
from pathlib import Path
from aiohttp.test_utils import TestClient,TestServer
import mobile,chargesync as core
from vehicle import normalize

class Tests(unittest.IsolatedAsyncioTestCase):
 async def asyncSetUp(self):
    self.tmp=tempfile.TemporaryDirectory()
    core.ROOT=Path(self.tmp.name)
    mobile.KEY=core.ROOT/'key'
    mobile.KEY.write_text('x'*43)
    self.auth={'Authorization':'Bearer '+'x'*43}
    self.client=TestClient(TestServer(mobile.app()))
    await self.client.start_server()
 async def asyncTearDown(self):
    await self.client.close()
    self.tmp.cleanup()
 async def test_api(self):
    url='/v1/status'
    self.assertEqual((await self.client.get(url)).status,401)
    d=await (await self.client.get(url,headers=self.auth)).json()
    self.assertNotIn('token',str(d))
    async def save():
        return (await self.client.post('/v1/settings',headers=self.auth,json=d)).status
    d['profiles']['charging']['low']=105
    self.assertEqual(await save(),400)
    d['profiles']['charging']['low']=12
    self.assertEqual(await save(),200)
    self.assertEqual(await save(),409)
    self.assertEqual(core.load()['charging']['low'],12)
 async def test_vehicle(self):
    v=normalize(dict(battery_level=0,charger_power=None,timestamp=1790000000000,charging_state='Charging'))
    self.assertEqual((v['battery'],v['kw'],v['timestamp']),(0,None,1790000000))
    class Source:
        async def read(self):return v
    task=asyncio.create_task(core.worker(Source()))
    await asyncio.sleep(.25)
    task.cancel()
    await asyncio.gather(task,return_exceptions=True)
    self.assertEqual(mobile.snapshot()['state'],'charging')
    self.assertEqual(mobile.snapshot()['vehicle'],v)
 async def test_periods(self):
    for effect in ['breathe','pulse']:
        for n in range(201):
            profiles={k:v.copy() for k,v in core.DEFAULTS.items()}
            profiles['charging'].update(effect=effect,speed=n/20,low=0)
            p=core.validated_profiles(profiles)['charging']
            self.assertEqual(core.output(p,n/10)[2],100)
            self.assertEqual(core.output(p,n/20)[2],0 if n else 100)
            self.assertEqual(core.physical(p)['speed'],max(1,n/20) if n else 0)
 async def test_output(self):
    p=dict(color='#11ff77',effect='breathe',brightness=95,low=5,speed=10,hold=2)
    self.assertEqual([core.output(p,t)[2] for t in [0,2,12,22]],[95,95,5,95])
    self.assertEqual(mobile.payload('light.a',p,50)[1]['rgb_color'],[17,255,119])
    self.assertEqual(mobile.payload('light.a',p,0)[0],'turn_off')
    p['effect']='pulse'
    self.assertFalse(core.output(p,13)[0])
if __name__=='__main__':unittest.main()
