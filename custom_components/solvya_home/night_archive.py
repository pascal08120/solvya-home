"""Separate read-only Zendure charging history. No write to existing counters."""
from __future__ import annotations

import asyncio
from datetime import UTC, datetime, time, timedelta
from functools import partial
from heapq import merge
import logging
from math import isfinite

from homeassistant.core import callback
from homeassistant.helpers.event import async_track_utc_time_change
from homeassistant.helpers.start import async_at_started
from homeassistant.helpers.storage import Store

from .flow_archive import DEVICES, MODERN59, PARIS, TARIFF, combine59, devices59

_LOG = logging.getLogger(__name__)
TOTAL = "sensor.solvya_charge_zendure"
COLORS = ("bleu", "blanc", "rouge")
PRICES = tuple(f"sensor.tarif_{c}_tempo_heures_creuses_ttc" for c in COLORS)


def channels(devices):
    keys = [f"sensor.{dev}_output_pack_power" for dev in devices]
    aliases = {key:f"sensor.{old}_output_pack_power"
               for key, dev, old in zip(keys,devices,DEVICES) if dev in MODERN59}
    return keys, aliases, [*keys, *aliases.values(), TOTAL, TARIFF, *PRICES]


def limits(day):
    def instant(d, hour):
        return datetime.combine(d, time(hour), PARIS).astimezone(UTC)
    return instant(day-timedelta(days=1),22), instant(day,0), instant(day,6)


def measure(row, prices=False):
    units = {"EUR/kWh":1,"€/kWh":1} if prices else {"W":1,"kW":1000}
    try:
        value = float(row.state)*units[row.attributes.get("unit_of_measurement")]
        return value if isfinite(value) and value>=0 else None
    except (ValueError,TypeError,KeyError):
        return None


def integrate(day, now, devices, history):
    start, zero, stop = limits(day)
    end = min(stop, now.astimezone(UTC))
    keys, aliases, _ = channels(devices)
    rows = combine59(history,aliases)
    def events(key):
        for row in rows.get(key,()):
            if row.last_updated>=end:
                break
            value = row.state if key==TARIFF else measure(row,key in PRICES)
            yield max(start,row.last_updated),key,value

    slots = []
    tick = start
    while tick<stop:
        slots.append(dict(label=tick.astimezone(PARIS).strftime("%H h %Z"),kwh=0.,seconds=0.))
        tick += timedelta(hours=1)
    result = dict(hours=slots[2:],evening=0.,eveningSeconds=0.,duration=(stop-zero).total_seconds(),
                  elapsed=max(0.,(end-zero).total_seconds()),valid=0.,kwh=0.,active=0.,peak=0.,
                  first=None,last=None,devices=[0.]*5,aggregate=0.,colors=[0.]*3,
                  unknown=0.,priceMissing=0.,amount=0.,tariffs=[],finished=end>=stop)
    states = {}
    def step(a,b):
        if b<=a:
            return
        power = [states.get(k) for k in keys]
        fallback = None in power
        watts = states.get(TOTAL) if fallback else sum(power)
        if watts is None:
            return
        seconds = (b-a).total_seconds()
        energy = watts*seconds/3600000
        slot = slots[int((a-start).total_seconds()//3600)]
        slot["kwh"] += energy
        slot["seconds"] += seconds
        if a<zero:
            result["evening"] += energy
            result["eveningSeconds"] += seconds
            return
        result["valid"] += seconds
        result["kwh"] += energy
        result["peak"] = max(result["peak"],watts)
        if fallback:
            result["aggregate"] += seconds
        else:
            for i,w in enumerate(power):
                result["devices"][i] += w*seconds/3600000
        if watts>0:
            result["active"] += seconds
            result["first"] = result["first"] or a.astimezone(PARIS).strftime("%H:%M:%S %Z")
            result["last"] = b.astimezone(PARIS).strftime("%H:%M:%S %Z")
        tariff = states.get(TARIFF)
        if tariff not in ("bleu_hc","blanc_hc","rouge_hc"):
            result["unknown"] += energy
            return
        index = COLORS.index(tariff[:-3])
        if index not in result["tariffs"]:
            result["tariffs"].append(index)
        result["colors"][index] += energy
        price = states.get(PRICES[index])
        if price and price>0:
            result["amount"] += energy*price
        else:
            result["priceMissing"] += energy

    marks = [(start+timedelta(hours=i),None,None) for i in range(1,len(slots))
             if start+timedelta(hours=i)<end]
    prev = start
    for stamp,key,value in merge(marks,*(events(k) for k in [*keys,TOTAL,TARIFF,*PRICES]),key=lambda e:e[0]):
        step(prev,stamp)
        prev = stamp
        if key:
            states[key] = value
    step(prev,end)
    return result


def read(hass,day,now,devices):
    from homeassistant.components.recorder.history import get_significant_states
    start, _, stop = limits(day)
    rows = get_significant_states(hass,start,min(stop,now),entity_ids=channels(devices)[2],
                                  significant_changes_only=False,include_start_time_state=True,
                                  minimal_response=False,no_attributes=False)
    return integrate(day,now,devices,rows)


class NightArchive:
    def __init__(self,hass,entry):
        self.hass = hass
        self.store = Store(hass,1,"solvya_home.nights_"+entry.entry_id)
        self.records = {}
        self.entities = set()
        self.status = "En attente de Recorder"
        self.unsubs = []
        self.task = None
        self.stopped = False

    async def start(self):
        try:
            saved = await self.store.async_load() or {}
            self.records = saved.get("records",{})
            self.entities = set(saved.get("entities",[]))
            self.unsubs.append(async_track_utc_time_change(
                self.hass,self.tick,minute=[5,20,35,50],second=0))
            self.unsubs.append(async_at_started(self.hass,self.launch))
        except Exception:
            self.status = "Archive nocturne inaccessible"
            _LOG.exception("Cannot initialize Zendure night history")

    @callback
    def tick(self,now):
        paris = now.astimezone(PARIS)
        if paris.hour<6 or (paris.hour==6 and paris.minute in (5,20)):
            self.launch(self.hass)

    @callback
    def launch(self,hass):
        if not self.stopped and (not self.task or self.task.done()):
            self.task = hass.async_create_background_task(self.collect(),"Solvya nuits Zendure")

    async def collect(self):
        try:
            from homeassistant.components.recorder import get_instance
            recorder = get_instance(self.hass)
            now = datetime.now(UTC)
            today = now.astimezone(PARIS).date()
            devices = devices59(self.hass)
            self.entities.update(channels(devices)[2])
            days = min(366,max(1,int(getattr(recorder,"keep_days",10))))
            self.status = "Lecture de Recorder"
            backfill = not getattr(self,"loaded",False)
            for i in range(days if backfill else 1):
                day = today-timedelta(days=i)
                key = day.isoformat()
                old = self.records.get(key)
                if old and old["finished"] and old["valid"]>=old["duration"]-.01 and old["eveningSeconds"]>=7199.99:
                    continue
                row = await recorder.async_add_executor_job(partial(read,self.hass,day,now,devices))
                if self.stopped:
                    return
                if old and (old["valid"]>row["valid"]+.01 or old["eveningSeconds"]>row["eveningSeconds"]+.01):
                    continue
                if row["valid"] or row["eveningSeconds"]:
                    updated = {**self.records,key:row}
                    self.records = {k:updated[k] for k in sorted(updated)[-732:]}
                if i==0 or i%12==0:
                    await self.save()
                if backfill:
                    await asyncio.sleep(.2)
            await self.save()
            self.loaded = True
            self.status = "Dernière lecture à "+now.astimezone(PARIS).strftime("%H h %M")
        except Exception:
            self.status = "Lecture interrompue · vérifier Recorder et les capteurs"
            _LOG.exception("Zendure night archive failed")

    async def save(self):
        await self.store.async_save({"records":self.records,"entities":sorted(self.entities)})

    async def stop(self):
        self.stopped = True
        for cancel in self.unsubs:
            if cancel:
                cancel()
        if self.task and not self.task.done():
            self.task.cancel()
            await asyncio.gather(self.task,return_exceptions=True)
