"""Solvya Home. Persistent daily estimates from Recorder, independent of the UI."""
from __future__ import annotations

import asyncio
from collections import Counter
from datetime import UTC, date, datetime, time, timedelta
from functools import partial
from heapq import merge
import logging
import re
from math import isfinite
from zoneinfo import ZoneInfo

from homeassistant.core import callback
from homeassistant.helpers.event import async_track_utc_time_change
from homeassistant.helpers.start import async_at_started
from homeassistant.helpers.storage import Store

_LOG = logging.getLogger(__name__)
PARIS = ZoneInfo("Europe/Paris")
FIRST = date(2026, 1, 1)
TARIFF = "select.solvya_tempo_achat_jour"
KEYS = ("bleu_hc", "bleu_hp", "blanc_hc", "blanc_hp", "rouge_hc", "rouge_hp")
DEVICES = ("hyper2000_672", "hyper2000_699", "hyper2000_148", "sf2400ac_112", "sf2400ac_699")


def bounds(day):
    def utc(d):
        return datetime.combine(d, time.min, PARIS).astimezone(UTC)
    return utc(day), utc(day + timedelta(days=1))


def sources(cfg):
    solar = list(dict.fromkeys(x for x in [cfg.get("solar"), *(cfg.get("solar_sources") or [])] if x))
    grid = cfg.get("grid")
    charge = [f"sensor.{dev}_output_pack_power" for dev in DEVICES]
    discharge = [f"sensor.{dev}_pack_input_power" for dev in DEVICES]
    ids = [grid, *solar, *charge, *discharge]
    if not grid or not solar or len(set(ids)) != len(ids):
        raise ValueError("Sources réseau ou solaire absentes ou dupliquées")
    return grid, solar, charge, discharge, bool(cfg.get("grid_positive_export")), ids


def pack_map(hass):
    """Match the panel's nominal 14-pack inventory, never sum a partial fleet."""
    special = {"264", "326", "071", "279", "950"}
    found = {}
    seen = set()
    states = getattr(hass, "states", None)
    if not states:
        return {}
    for key in states.async_entity_ids("sensor"):
        match = re.fullmatch(r"sensor[.](ab2000s?|ab3000[lx]?|unknown)_([a-z0-9]+)_soc_level", key)
        if not match:
            continue
        model, suffix = match.groups()
        if model == "unknown" and suffix not in {"071", "279", "950"}:
            continue
        if suffix in seen:
            return {}
        seen.add(suffix)
        if suffix in special or model in {"ab3000l", "ab3000x"}:
            found[key] = 2.88
        elif model.startswith("ab2000"):
            found[key] = 1.92
        else:
            return {}
    return found if len(found)==14 and special <= seen else {}


def boundary_stock(rows, packs, instant, opening):
    if not packs:
        return None
    total = 0.
    for key, capacity in packs.items():
        state = next((r for r in reversed(rows.get(key, ()))
                      if r.last_updated < instant or (opening and r.last_updated == instant)), None)
        if state is None or state.attributes.get("unit_of_measurement") != "%":
            return None
        try:
            soc = float(state.state)
        except (ValueError, TypeError):
            return None
        if not 0 <= soc <= 100:
            return None
        total += soc * capacity / 100
    return round(total, 6)


def integrate(day, history, src):
    """Time-weighted integration. No extrapolation across explicit unknowns."""
    grid, solar, charge, discharge, export, ids = src
    start, end = (dt.timestamp() for dt in bounds(day))
    result = dict(model=51, import51=[0.]*6, seconds51=[0.]*6,
                  without51={f"{c}-{d}":[0.]*6 for c in (90,95,100) for d in (90,95,100)}, hpColors=[], solarCharge=0., gridCharge=0., mixedCharge=0.,
                  gridBuckets=[0.]*6, mixedBuckets=[0.]*6, smallExport=0., largeExport=0., smallSeconds=0.,
                  largeSeconds=0., concurrentSeconds=0., exportDischargeSeconds=0.,
                  duration=end-start, valid=0., priced=0., load=0., pv=0.,
                  retained=0., direct=0., battery=0., gaps=[], reasons={},
                  directBuckets=[0.]*6, batteryBuckets=[0.]*6)
    states = {}
    reasons = Counter()
    gaps = []
    previous = start

    def events(key):
        for state in history.get(key, ()):
            ts = state.last_updated.timestamp()
            if ts >= end:
                break
            raw = state.state
            if key == TARIFF:
                value = KEYS.index(raw) if raw in KEYS else None
            else:
                unit = state.attributes.get("unit_of_measurement")
                try:
                    value = float(raw) * {"kW": 1000, "W": 1}[unit]
                    if not isfinite(value) or (key != grid and value < 0):
                        value = None
                except (KeyError, TypeError, ValueError):
                    value = None
            yield max(start, ts), key, value

    def problem(reason, until):
        reasons[reason] += until - previous
        if gaps and gaps[-1][1] == previous and gaps[-1][2] == reason:
            gaps[-1][1] = until
        else:
            gaps.append([previous, until, reason])

    def step(until):
        seconds = until - previous
        if seconds <= 0:
            return
        tariff = states.get(TARIFF)
        if tariff in (1, 3, 5) and tariff//2 not in result["hpColors"]:
            result["hpColors"].append(tariff//2)
        missing = [k for k in ids if states.get(k) is None]
        if missing:
            problem("Indisponible ou unité incorrecte · " + ", ".join(missing), until)
            return
        pv = sum(states[k] for k in solar)
        net = states[grid] * (-1 if export else 1)
        incoming = sum(states[k] for k in charge)
        outgoing = sum(states[k] for k in discharge)
        load = pv + net + outgoing - incoming
        if load < 0:
            problem("Bilan de puissance négatif", until)
            return
        simultaneous = incoming > 0 and outgoing > 0
        if simultaneous and any(states[c] and states[d] for c,d in zip(charge, discharge)):
            problem("Charge et décharge sur le même contrôleur", until)
            return
        factor = seconds / 3600000
        # Net inter-controller transfers. Allocate solar to the house first.
        # Export reduces load above, never subtract it again from the house.
        net_out = max(0., outgoing - incoming)
        exported = max(0., -net)
        solar_export = max(0., exported - net_out)
        direct = min(pv, load) * factor
        battery = min(net_out, max(0., load-pv)) * factor
        if simultaneous:
            result["concurrentSeconds"] += seconds
        if exported:
            band = "small" if exported <= 30 else "large"
            result[band+"Seconds"] += seconds
            result[band+"Export"] += exported * factor
            if outgoing:
                result["exportDischargeSeconds"] += seconds
        # Only count net external charging. Bound the contributions by source power.
        charging = max(0., incoming - outgoing)
        grid_min = max(0., charging - pv)
        solar_min = max(0., charging - max(0., net))
        mixed = max(0., charging - solar_min - grid_min)
        result["gridCharge"] += grid_min * factor
        result["solarCharge"] += solar_min * factor
        result["mixedCharge"] += mixed * factor
        result["valid"] += seconds
        result["load"] += load * factor
        result["pv"] += pv * factor
        result["retained"] += max(0., pv - solar_export) * factor
        result["direct"] += direct
        result["battery"] += battery
        bucket = states.get(TARIFF)
        if bucket is None:
            problem("Tarif Tempo inconnu", until)
        else:
            result["gridBuckets"][bucket] += grid_min * factor
            result["mixedBuckets"][bucket] += mixed * factor
            result["priced"] += seconds
            result["seconds51"][bucket] += seconds
            result["import51"][bucket] += max(0.,net)*factor
            # Reconstruct the signed exchange at unchanged demand and PV.
            # Remove estimated AC charging and add back AC discharge before clipping exports.
            for c in (90,95,100):
                base = net - incoming * 100 / c
                for d in (90,95,100):
                    result["without51"][f"{c}-{d}"][bucket] += max(0.,base + outgoing*d/100)*factor
            result["directBuckets"][bucket] += direct
            result["batteryBuckets"][bucket] += battery

    for ts, key, value in merge(*(events(k) for k in [*ids, TARIFF]), key=lambda item:item[0]):
        step(ts)
        previous = ts
        states[key] = value
    step(end)
    result["reasons"] = dict(reasons.most_common(5))
    result["gapCount"] = len(gaps)
    for a, b, why in sorted(gaps, key=lambda g:g[0]-g[1])[:5]:
        label = " → ".join(datetime.fromtimestamp(t, PARIS).strftime("%H:%M:%S %Z") for t in (a,b))
        result["gaps"].append([label, why, round(b-a, 2)])
    return result


def read_day(hass, day, src, packs):
    from homeassistant.components.recorder.history import get_significant_states
    start, end = bounds(day)
    rows = get_significant_states(hass, start, end, entity_ids=[*src[-1], TARIFF, *packs],
                                  significant_changes_only=False, include_start_time_state=True,
                                  minimal_response=False, no_attributes=False)
    result = integrate(day, rows, src)
    result["opening51"] = boundary_stock(rows, packs, start, True)
    result["closing51"] = boundary_stock(rows, packs, end, False)
    result["capacity51"] = round(sum(packs.values()), 4)
    return result


class FlowArchive:
    def __init__(self, hass, entry):
        self.hass = hass
        self.entry = entry
        self.store = Store(hass, 1, "solvya_home.flows_" + entry.entry_id)
        self.records = {}
        self.status = "En attente de Recorder"
        self.task = None
        self.unsubs = []
        self.stopped = False
        self.entities = set()

    async def start(self):
        saved = await self.store.async_load() or {}
        self.records = saved.get("records", {})
        self.previous48 = saved.get("previous48", {})
        self.previous49 = saved.get("previous49", {})
        self.previous50 = saved.get("previous50", {})
        self.entities = set(saved.get("entities", []))
        self.unsubs.append(async_track_utc_time_change(
            self.hass, self.tick, hour=[22,23], minute=[1,15], second=0))
        self.unsubs.append(async_at_started(self.hass, self.launch))

    @callback
    def tick(self, now):
        if now.astimezone(PARIS).hour == 0:
            self.launch(self.hass)

    @callback
    def launch(self, hass):
        if not self.stopped and (not self.task or self.task.done()):
            self.task = hass.async_create_background_task(self.collect(), "Solvya archive flux")

    async def stop(self):
        self.stopped = True
        for cancel in self.unsubs:
            if cancel:
                cancel()
        if self.task and not self.task.done():
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)

    async def collect(self):
        try:
            from homeassistant.components.recorder import get_instance
            recorder = get_instance(self.hass)
            src = sources({**self.entry.data, **self.entry.options})
            packs = pack_map(self.hass)
            self.entities.update([*src[-1], TARIFF, *packs])
            today = datetime.now(PARIS).date()
            oldest = getattr(getattr(recorder, "states_manager", None), "oldest_ts", None)
            first = (datetime.fromtimestamp(oldest, PARIS).date() if isinstance(oldest,(int,float)) and oldest>0
                     else today - timedelta(days=int(getattr(recorder,"keep_days",10))))
            first = max(FIRST, first)
            count = 0
            for offset in range(1, (today-first).days+1):
                day = today-timedelta(days=offset)
                key = day.isoformat()
                old = self.records.get(key)
                if (old and old.get("model")==51
                        and not (packs and (old.get("opening51") is None or old.get("closing51") is None))
                        and ((offset > 1 and old["valid"] > 0) or old["priced"] >= old["duration"]-0.01)):
                    continue
                self.status = "Lecture de Recorder · " + key
                row = await recorder.async_add_executor_job(partial(read_day, self.hass, day, src, packs))
                if self.stopped:
                    return
                if old and (row["valid"] < old["valid"] or row["priced"] < old["priced"]):
                    continue
                if old and any(old.get(k) is not None and row[k] is None for k in ("opening51","closing51")):
                    continue
                if old and old.get("model") != 51:
                    if not row["valid"]:
                        continue
                    if old.get("model") == 50:
                        self.previous50.setdefault(key, old)
                    elif old.get("model") == 49:
                        self.previous49.setdefault(key, old)
                    else:
                        self.previous48.setdefault(key, old)
                    row["baselineValid"] = old.get("baselineValid",old["valid"])
                elif old and "baselineValid" in old:
                    row["baselineValid"] = old["baselineValid"]
                updated = {**self.records, key:row}
                await self.store.async_save({"records":updated, "entities":sorted(self.entities),
                                             "previous48":self.previous48, "previous49":self.previous49, "previous50":self.previous50})
                self.records = updated
                count += 1
                await asyncio.sleep(.25)
            self.status = f"Archive locale · {len(self.records)} journées traitées · {count} mises à jour"
        except Exception:
            self.status = "Lecture interrompue · vérifier Recorder et les journaux Solvya"
            _LOG.exception("Solvya flow archive failed")
