"""Read-only vehicle provider contract. Range in miles. No vehicle commands."""
from typing import Protocol
import time, math
class VehicleSource(Protocol):
    async def read(self) -> dict: ...

def normalize(c, fallback=None):
    if not isinstance(c,dict): raise ValueError('Missing charge state')
    def num(key):
        v=c.get(key)
        return v if type(v) in (int,float) and math.isfinite(v) else None
    ts=num('timestamp') or fallback
    if type(ts) not in (int,float): ts=None
    elif ts>1e12: ts/=1000
    return dict(raw=str(c.get('charging_state') or 'Unknown'),battery=num('battery_level'),
        limit=num('charge_limit_soc'),remaining=num('minutes_to_full_charge'),timestamp=ts,
        miles=num('battery_range'),usable=num('usable_battery_level'),amps=num('charger_actual_current'),
        volts=num('charger_voltage'),kw=num('charger_power'),added=num('charge_energy_added'),
        rate=num('charge_rate'),heater=c.get('battery_heater_on') if type(c.get('battery_heater_on')) is bool else None)

class TessieSource:
    def __init__(self,session,vin,token): self.session=session; self.vin=vin; self.token=token
    async def read(self):
        async with self.session.get('https://api.tessie.com/'+self.vin+'/state',params={'use_cache':'true'},headers={'Authorization':'Bearer '+self.token},allow_redirects=False) as r:
            if r.status!=200: raise RuntimeError('Tessie HTTP '+str(r.status))
            data=await r.json()
        return normalize(data.get('charge_state'),(data.get('vehicle_state') or {}).get('timestamp'))
