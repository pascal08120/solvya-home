"""Solvya Home. Persistent daily estimates from Recorder, independent of the UI."""
from __future__ import annotations

import asyncio
from collections import Counter
from datetime import UTC, date, datetime, time, timedelta
from functools import partial
from heapq import merge
import logging
from types import SimpleNamespace
from statistics import median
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


MODERN59 = ("h1","h2","h3","h4","solarflow_2400_ac_plus")
FLOWS59 = ("output_pack_power","pack_input_power")


def devices59(hass):
    states = getattr(hass,"states",None)
    if not hasattr(states,"get"):
        return DEVICES
    return tuple(new if any(states.get(f"sensor.{new}_{s}") is not None
                            for s in (*FLOWS59,"total_kwh","electric_level","output_home_power"))
                 else old for new,old in zip(MODERN59,DEVICES))


def fleet59(hass, require_soc=False):
    states = getattr(hass,"states",None)
    if not hasattr(states,"get"):
        return {}
    groups = {}
    for dev in devices59(hass):
        key = f"sensor.{dev}_electric_level"
        cap = states.get(f"sensor.{dev}_total_kwh")
        try:
            if cap is None or cap.attributes.get("unit_of_measurement")!="kWh":
                return {}
            capacity = float(cap.state)
            if not isfinite(capacity) or capacity<=0:
                return {}
            if require_soc:
                soc = states.get(key)
                if soc is None or soc.attributes.get("unit_of_measurement")!="%" or not 0<=float(soc.state)<=100:
                    return {}
        except (ValueError,TypeError):
            return {}
        groups[key] = capacity
    return groups


def capacity_ids59(packs):
    return [k.removesuffix("_electric_level")+"_total_kwh"
            for k in packs if k.endswith("_electric_level")]


def aliases59(src):
    return {f"sensor.{new}_{s}":f"sensor.{old}_{s}" for new,old in zip(MODERN59,DEVICES)
            for s in FLOWS59 if f"sensor.{new}_{s}" in src[-1]}


def combine59(history, aliases):
    # Both signals of a controller switch together. Do not retain an old
    # reading past the first new event, even if its replacement is unknown.
    rows = dict(history)
    for dev in MODERN59:
        keys = [k for k in aliases if k.startswith(f"sensor.{dev}_")]
        cut = min((r.last_updated for k in keys for r in history.get(k,())),default=None)
        for key in keys:
            old = history.get(aliases[key],())
            if cut is None:
                rows[key] = old
            else:
                rows[key] = [r for r in old if r.last_updated<cut]
                new = list(history.get(key,()))
                if not new or new[0].last_updated>cut:
                    rows[key].append(SimpleNamespace(last_updated=cut,state="unavailable",attributes={}))
                rows[key].extend(new)
    return rows


def sources(cfg, devices=DEVICES):
    solar = list(dict.fromkeys(x for x in [cfg.get("solar"), *(cfg.get("solar_sources") or [])] if x))
    grid = cfg.get("grid")
    charge = [f"sensor.{dev}_output_pack_power" for dev in devices]
    discharge = [f"sensor.{dev}_pack_input_power" for dev in devices]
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
    names = list(states.async_entity_ids("sensor"))
    if any(re.fullmatch(r"sensor[.][il]2400_(00326|326)_(soc_level|electric_level|soc|battery_soc)",key) for key in names):
        # No per-module capacity assumption for I2400. Use the complete controller fleet.
        return {}
    for key in names:
        match = re.fullmatch(r"sensor[.](ab2000s?|ab3000[lx]?|unknown)_([a-z0-9]+)_(?:soc_level|electric_level|soc|battery_soc)", key)
        if not match:
            continue
        model, suffix = match.groups()
        if suffix=="00326":
            return {}
        suffix = {"00326":"326","00071":"071","02279":"279","01950":"950","00264":"264"}.get(suffix,suffix)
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
        if key.endswith("_electric_level"):
            cap_key = key.removesuffix("_electric_level")+"_total_kwh"
            cap = next((r for r in reversed(rows.get(cap_key, ())) if r.last_updated < instant or
                        (opening and r.last_updated == instant)),None)
            try:
                if cap is None or cap.attributes.get("unit_of_measurement")!="kWh" or float(cap.state)!=capacity:
                    return None
            except (TypeError, ValueError):
                return None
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


PRICES68 = tuple(f"sensor.tarif_{color}_tempo_heures_{period}_ttc"
                 for color in ("bleu", "blanc", "rouge") for period in ("creuses", "pleines"))


def integrate(day, history, src, cutoff=None):
    """Time-weighted integration. No extrapolation across explicit unknowns."""
    grid, solar, charge, discharge, export, ids = src
    start, end = (dt.timestamp() for dt in bounds(day))
    if cutoff is not None:
        end = min(end, cutoff.timestamp())
    result = dict(model=51, import51=[0.]*6, seconds51=[0.]*6,
                  without51={f"{c}-{d}":[0.]*6 for c in (90,95,100) for d in (90,95,100)}, hpColors=[], solarCharge=0., gridCharge=0., mixedCharge=0.,
                  gridBuckets=[0.]*6, mixedBuckets=[0.]*6, smallExport=0., largeExport=0., smallSeconds=0.,
                  largeSeconds=0., concurrentSeconds=0., exportDischargeSeconds=0.,
                  duration=end-start, valid=0., priced=0., load=0., pv=0.,
                  retained=0., direct=0., battery=0., gaps=[], reasons={},
                  directBuckets=[0.]*6, batteryBuckets=[0.]*6)
    result["meter24"] = dict(grid=0., house=0., gridPack=0., sunPack=0., night=0.,
                             ambiguous=0., incoming=0., outgoing=0.)
    if cutoff is not None:
        result["balance64"] = [0.] * 6
    # Store separate Paris civil segments. Each evening belongs to the NEXT cycle.
    prices68 = PRICES68 if day.year >= 2027 and cutoff is None else ()
    edges = [start, *(datetime.combine(day, time(h), PARIS).timestamp() for h in (6,22)), end]
    if cutoff is None:
        result["phases68"] = [
            dict(duration=b-a, seconds=0., delta={k:[0.]*6 for k in result["without51"]},
                 currency=bool(prices68), missingPrice=0., charge=0., discharge=0.,
                 pv70=0., split70={}, import74=[0.]*6, retained74=0.)
            for a,b in zip(edges, edges[1:])]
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
            elif key in prices68:
                try:
                    value = float(raw)
                    if state.attributes.get("unit_of_measurement") not in ("€/kWh","EUR/kWh") or not 0 < value <= 3:
                        value = None
                except (TypeError, ValueError):
                    value = None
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
        # Household first. Keep the uncertain fraction visible even with this convention.
        meter = result["meter24"]
        bought = max(0., net)
        allocated = min(bought, charging)
        meter["grid"] += bought*factor
        meter["house"] += (bought-allocated)*factor
        meter["gridPack"] += allocated*factor
        meter["sunPack"] += (charging-allocated)*factor
        meter["ambiguous"] += mixed*factor
        meter["incoming"] += incoming*factor
        meter["outgoing"] += outgoing*factor
        if previous < edges[1]:
            meter["night"] += allocated*factor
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
            if cutoff is not None:
                # Same household load without generation or storage, less real imports.
                result["balance64"][bucket] += (load - max(0., net)) * factor
            result["gridBuckets"][bucket] += grid_min * factor
            result["mixedBuckets"][bucket] += mixed * factor
            result["priced"] += seconds
            result["seconds51"][bucket] += seconds
            result["import51"][bucket] += max(0.,net)*factor
            # Reconstruct the signed exchange at unchanged demand and PV.
            # Remove estimated AC charging and add back AC discharge before clipping exports.
            segment = None
            if cutoff is None:
                part = 0 if previous < edges[1] else 1 if previous < edges[2] else 2
                # A late HC/HP switch must not price a different tariff period.
                if bucket % 2 == (1 if part == 1 else 0):
                    segment = result["phases68"][part]
                    multiplier = states.get(prices68[bucket]) if prices68 else 1.
                    if multiplier is None:
                        segment["missingPrice"] += seconds
                        segment = None
                    else:
                        segment["seconds"] += seconds
                        segment["pv70"] += pv*factor
                        # Use exactly the same qualified time slices as split70.
                        segment["import74"][bucket] += max(0., net)*factor*multiplier
                        segment["retained74"] += max(0., pv-solar_export)*factor
                        segment["charge"] += incoming*factor
                        segment["discharge"] += outgoing*factor
            for c in (90,95,100):
                base = net - incoming * 100 / c
                for d in (90,95,100):
                    scenario = f"{c}-{d}"
                    simulated = max(0.,base + outgoing*d/100)
                    result["without51"][scenario][bucket] += simulated*factor
                    if segment is not None:
                        # Separate incremental grid charging from avoided imports at each
                        # interval, before summing. The no-storage balance includes solar.
                        change = simulated - max(0.,net)
                        scale = factor*multiplier
                        segment["delta"][scenario][bucket] += change*scale
                        by_band = segment["split70"].setdefault(scenario, {})
                        pair = by_band.setdefault(str(bucket), [0.,0.])
                        direct_ac = min(pv,max(0.,pv + base + outgoing*d/100))
                        pair[0] += direct_ac*scale
                        pair[1] += max(0.,-change)*scale
            result["directBuckets"][bucket] += direct
            result["batteryBuckets"][bucket] += battery

    boundaries = [(ts,None,None) for ts in edges[1:3] if ts < end]
    for ts, key, value in merge(boundaries, *(events(k) for k in [*ids, TARIFF, *prices68]), key=lambda item:item[0]):
        step(ts)
        previous = ts
        if key is not None:
            states[key] = value
    step(end)
    result["reasons"] = dict(reasons.most_common(5))
    result["gapCount"] = len(gaps)
    for a, b, why in sorted(gaps, key=lambda g:g[0]-g[1])[:5]:
        label = " → ".join(datetime.fromtimestamp(t, PARIS).strftime("%H:%M:%S %Z") for t in (a,b))
        result["gaps"].append([label, why, round(b-a, 2)])
    return result


def _period24(hass, src, now):
    """Read only today's power channels without persisting an incomplete day."""
    from homeassistant.components.recorder.history import get_significant_states
    day = now.astimezone(PARIS).date()
    start = bounds(day)[0]
    aliases = aliases59(src)
    rows = get_significant_states(
        hass, start, now, entity_ids=[*src[-1], TARIFF, *aliases.values()],
        significant_changes_only=False, include_start_time_state=True,
        minimal_response=False, no_attributes=False)
    row = integrate(day, combine59(rows, aliases), src, now)
    return dict(meter24=row["meter24"], day=day.isoformat(), at=now.astimezone(PARIS).strftime("%H:%M"),
                direct=row["direct"], battery=row["battery"], load=row["load"],
                balance=row["balance64"] if row["valid"] and abs(row["priced"]-row["valid"]) < .001 else None,
                issue=next(iter(row["reasons"]), "") if not row["valid"] else "",
                energy=row["direct"] + row["battery"] if row["valid"] else None,
                coverage=row["valid"]/row["duration"] if row["duration"] else 0)


def current63(hass, src, now):
    current = _period24(hass, src, now)
    local = now.astimezone(PARIS)
    yesterday = local - timedelta(days=1)
    # A clock change makes the two civil periods different lengths.
    if bounds(local.date())[1]-bounds(local.date())[0] == bounds(yesterday.date())[1]-bounds(yesterday.date())[0]:
        try:
            previous = _period24(hass, src, yesterday.astimezone(UTC))
            if previous["coverage"] >= .95 and current["coverage"] >= .95:
                current["yesterday24"] = previous["load"]
        except (ValueError, OSError, RuntimeError):
            pass
    return current


def read_day(hass, day, src, packs):
    from homeassistant.components.recorder.history import get_significant_states
    start, end = bounds(day)
    aliases = aliases59(src)
    channels = [*src[-1], TARIFF, *packs, *capacity_ids59(packs), *aliases.values()]
    if day.year >= 2027:
        channels.extend(PRICES68)
    rows = get_significant_states(hass, start, end, entity_ids=channels,
                                  significant_changes_only=False, include_start_time_state=True,
                                  minimal_response=False, no_attributes=False)
    rows = combine59(rows,aliases)
    result = integrate(day, rows, src)
    result["opening51"] = boundary_stock(rows, packs, start, True)
    result["closing51"] = boundary_stock(rows, packs, end, False)
    for hour in (6,22):
        instant = datetime.combine(day, time(hour), PARIS).astimezone(UTC)
        result["stock58_"+str(hour)] = boundary_stock(rows, packs, instant, True)
    result["capacity51"] = round(sum(packs.values()), 4)
    return result



def measures58(row):
    """Same HP demand estimate as history52, plus measured daily PV."""
    if not row or row.get("model") != 51:
        return {}
    result = {}
    if row["valid"] >= .95 * row["duration"]:
        result["pv"] = row["pv"]
    if .95*57600 <= sum(row["seconds51"][1::2]) <= 57660:
        result["direct"] = sum(row["directBuckets"][1::2])
        result["load"] = sum(row["without51"]["95-95"][1::2]) + result["direct"]
    return result


def learning58(plans, records, today):
    result = {}
    for key in ("pv", "load"):
        errors = []
        for day in sorted(plans, reverse=True):
            age = (today - date.fromisoformat(day)).days
            if not 1 <= age <= 30:
                continue
            raw = plans[day].get("raw_"+key)
            actual = measures58(records.get(day)).get(key)
            if raw is not None and raw >= .1 and actual is not None:
                errors.append(actual/raw - 1)
        batch = errors[:14]
        # Bias from uncorrected forecasts only, damped and capped.
        bias = max(-.2, min(.2, median(batch)*.5)) if len(batch)>=5 else 0.
        result[key] = {"n": len(batch), "factor": 1 + bias}
    return result


def eligible58(day):
    md = day.strftime("%m-%d")
    if day.weekday()>=5 or "03-31"<md<"11-01" or md in ("01-01","11-01","11-11","12-24","12-25","12-31"):
        return False
    # Easter Monday is the only movable national holiday that can fall in March.
    if day.month==3 and day.weekday()==0:
        y = day.year
        a, b, c = y%19, y//100, y%100
        h = (19*a+b-b//4-(b-(b+8)//25+1)//3+15)%30
        l = (32+2*(b%4)+2*(c//4)-h-c%4)%7
        z = h+l-7*((a+11*h+22*l)//451)+114
        if day==date(y,z//31,z%31+1)+timedelta(days=1):
            return False
    return True


def make58(now, hass, cfg, records, plans):
    tomorrow = now.date()+timedelta(days=1)
    ids = set()
    def state(key):
        if not key:
            return None
        obj = hass.states.get(key)
        if obj:
            ids.add(key)
        return obj
    def number(key, units):
        obj = state(key)
        if not obj or obj.attributes.get("unit_of_measurement") not in units:
            return None
        try:
            v = float(obj.state)
        except (ValueError, TypeError):
            return None
        return v*units[obj.attributes["unit_of_measurement"]] if isfinite(v) and v>=0 else None

    known = ["sensor.energy_production_tomorrow","sensor.energy_production_tomorrow_3"]
    one = cfg.get("solar_forecast")
    sources58 = cfg.get("solar_forecast_sources") or ([one] if one and one not in known else known)
    if isinstance(sources58, str):
        sources58 = [sources58]
    solar = [number(k, {"kWh":1,"Wh":.001}) for k in dict.fromkeys(sources58) if k]
    raw_pv = sum(solar) if solar and None not in solar else None
    color = None
    for key in [cfg.get("tempo_color_tomorrow"),"sensor.rte_tempo_prochaine_couleur",
                "sensor.tarif_tempo_couleur_demain","sensor.tempo_couleur_demain",
                "sensor.tempo_couleur_du_lendemain","sensor.rte_tempo_couleur_demain",
                "sensor.rte_tempo_couleur_du_lendemain","sensor.tempo_tomorrow_color"]:
        obj = state(key)
        if obj:
            name = obj.state.strip().lower()
            color = {"red":"rouge","white":"blanc","blue":"bleu"}.get(name,name)
            if color in ("bleu","blanc","rouge"):
                break
            color = None
    if (color=="rouge" and not eligible58(tomorrow)) or (color=="blanc" and tomorrow.weekday()==6):
        color = None
    tariff = state(TARIFF)
    current = tariff.state.split("_")[0] if tariff and tariff.state in KEYS else None
    def price(col, kind):
        if col:
            return number(f"sensor.tarif_{col}_tempo_heures_{kind}_ttc",{"EUR/kWh":1,"€/kWh":1})
    hc, hp = price(current,"creuses"), price(color,"pleines")
    loads, winter, shares, habits, draws = [], [], [], [], []
    for i in range(1,15):
        d = now.date()-timedelta(days=i)
        r = records.get(d.isoformat())
        m = measures58(r)
        if "load" in m:
            loads.append(m["load"])
            if d.month in (12,1,2):
                winter.append(m["load"])
            if m.get("pv",0)>.05:
                shares.append(min(1,m["direct"]/m["pv"]))
            draws.append(sum(r["batteryBuckets"][1::2]))
        if r and r.get("model")==51 and sum(r["seconds51"][::2])>=.95*(r["duration"]-57600):
            habits.append(sum(r["gridBuckets"][::2]))
    raw_load = median(loads) if len(loads)>=3 else None
    if color=="rouge" and tomorrow.month in (12,1,2) and len(winter)>=3:
        raw_load = max(raw_load,sorted(winter)[(3*len(winter)-1)//4])
    factors = learning58(plans, records, now.date())
    pv = raw_pv*factors["pv"]["factor"] if raw_pv is not None else None
    load = raw_load*factors["load"]["factor"] if raw_load is not None else None
    packs = fleet59(hass,True) or pack_map(hass)
    ids.update(capacity_ids59(packs))
    levels = [number(k,{"%":1}) for k in packs]
    cap = sum(packs.values())
    start = None
    if cap and all(v is not None and v<=100 for v in levels):
        start = sum(v*c/100 for v,c in zip(levels,packs.values()))
        if capacity_ids59(packs):
            weighted = number("sensor.solvya_soc_zendure_pondere", {"%":1})
            if weighted is not None and weighted<=100 and abs(weighted-start*100/cap)<=.051:
                start = weighted*cap/100
        if color=="rouge" and len(draws)>=3:
            start = max(min(start,cap*.1),start-median(draws)*(60-now.minute)/960)
    ev = None
    for k in (cfg.get("ev_meter_power"),cfg.get("ev"),"sensor.puissance_de_charge_ve"):
        ev = number(k,{"W":.001,"kW":1})
        if ev is not None:
            break
    data = dict(at=now.isoformat(),raw_pv=raw_pv,pv=pv,raw_load=raw_load,load=load,
                color=color,cap=cap,start=start,hc=hc,hp=hp,ev=ev,
                usual=median(habits) if len(habits)>=3 else None)
    if (start is not None and load is not None and pv is not None and hc and hp
            and (pv==0 or len(shares)>=3)):
        direct = min(load,pv*median(shares)) if pv else 0.
        need = load-direct
        target = max(.95*cap,.1*cap+(1.15*load-direct)/.95) if color=="rouge" else (
            .1*cap+need/.95 if hp*.95*.95>hc else .1*cap)
        hours = 8+(bounds(tomorrow)[1]-bounds(tomorrow)[0]).total_seconds()/3600-24
        room = min(max(0,.95*cap-start),max(0,7.5-(ev or 0))*hours*.95)
        add = min(room,max(0,target-start))
        end = start+add-min(max(0,start+add-.1*cap),need/.95)
        data.update(add=add,six=100*(start+add)/cap,night=100*end/cap)
        if data["usual"] is not None:
            data["usual"] = min(room,data["usual"])
    return data, ids


def report58(plans, records, today):
    result = {}
    for key in sorted(plans, reverse=True):
        if len(result)>=32:
            break
        plan = plans[key]
        row = records.get(key) if key<today.isoformat() else None
        actual = measures58(row)
        saving = None
        if row and plan["cap"] and abs(row.get("capacity51",0)-plan["cap"])<.001:
            for field, hour in (("six",6),("night",22)):
                stock = row.get("stock58_"+str(hour))
                if stock is not None:
                    actual[field] = 100*stock/plan["cap"]
        if ("load" in actual and plan.get("add") is not None and plan.get("usual") is not None
                and plan["color"] in ("bleu","blanc","rouge")
                and row["seconds51"][KEYS.index(plan["color"]+"_hp")]>=.95*57600):
            def cost(add):
                served = max(0,plan["start"]+add-.1*plan["cap"])*.95
                return add/.95*plan["hc"]+max(0,actual["load"]-actual["direct"]-served)*plan["hp"]
            saving = cost(plan["usual"])-cost(plan["add"])
        result[key] = {**plan,"actual":actual,"saving":saving}
    return {"plans":result,"learning":learning58(plans,records,today)}

class FlowArchive:
    def __init__(self, hass, entry):
        self.hass = hass
        self.entry = entry
        self.store = Store(hass, 1, "solvya_home.flows_" + entry.entry_id)
        self.store58 = Store(hass, 1, "solvya_home.forecasts_" + entry.entry_id)
        self.plans58, self.entities58, self.task58 = {}, set(), None
        self.records = {}
        self.status = "En attente de Recorder"
        self.task = None
        self.unsubs = []
        self.stopped = False
        self.entities = set()

        self.lock63 = asyncio.Lock()
        self.cache63 = None

    async def today63(self, permitted):
        from homeassistant.components.recorder import get_instance
        async with self.lock63:
            src = sources({**self.entry.data, **self.entry.options}, devices59(self.hass))
            if not all(permitted(k) for k in [*src[-1], TARIFF, *aliases59(src).values()]):
                raise PermissionError
            now = datetime.now(UTC)
            day = now.astimezone(PARIS).date().isoformat()
            if self.cache63:
                stamp, previous, result = self.cache63
                if previous == src and result["day"] == day and 0 <= (now-stamp).total_seconds() < 300:
                    return result
            result = await get_instance(self.hass).async_add_executor_job(
                partial(current63, self.hass, src, now))
            self.cache63 = now, src, result
            return result

    def tracking58(self):
        return report58(self.plans58, self.records, datetime.now(PARIS).date())

    async def start(self):
        saved = await self.store.async_load() or {}
        saved58 = await self.store58.async_load() or {}
        self.plans58 = saved58.get("plans", {})
        self.entities58 = set(saved58.get("entities", []))
        self.unsubs.append(async_track_utc_time_change(
            self.hass, self.tick58, hour=[19,20], minute=[55,56,57,58,59], second=0))
        self.records = saved.get("records", {})
        self.previous48 = saved.get("previous48", {})
        self.previous49 = saved.get("previous49", {})
        self.previous50 = saved.get("previous50", {})
        self.entities = set(saved.get("entities", []))
        self.unsubs.append(async_track_utc_time_change(
            self.hass, self.tick, hour=[22,23], minute=[1,15], second=0))
        self.unsubs.append(async_at_started(self.hass, self.launch))

    @callback
    def tick58(self, now):
        local = now.astimezone(PARIS)
        if local.hour != 21 or self.stopped or (self.task58 and not self.task58.done()):
            return
        self.task58 = self.hass.async_create_background_task(self.freeze58(local), "Solvya prévisions")

    async def freeze58(self, local):
        key = (local.date()+timedelta(days=1)).isoformat()
        if key in self.plans58 or local.hour != 21 or local.minute < 55:
            return
        try:
            plan, ids = make58(local,self.hass,{**self.entry.data,**self.entry.options},self.records,self.plans58)
            if local.minute<59 and "six" not in plan:
                return
            updated = {**self.plans58,key:plan}
            updated = {k:updated[k] for k in sorted(updated)[-366:]}
            entities = self.entities58 | ids | self.entities
            await self.store58.async_save({"plans":updated,"entities":sorted(entities)})
            self.plans58, self.entities58 = updated, entities
        except Exception:
            _LOG.exception("Solvya forecast snapshot failed")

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
        if self.task58 and not self.task58.done():
            await asyncio.gather(self.task58, return_exceptions=True)
        if self.task and not self.task.done():
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)

    async def collect(self):
        try:
            from homeassistant.components.recorder import get_instance
            recorder = get_instance(self.hass)
            src = sources({**self.entry.data, **self.entry.options},devices59(self.hass))
            packs = fleet59(self.hass) or pack_map(self.hass)
            self.entities.update([*src[-1], TARIFF, *packs, *capacity_ids59(packs), *aliases59(src).values()])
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
                if (old and old.get("model")==51 and old.get("meter24") and old.get("phases68")
                        and all("import74" in phase and "retained74" in phase and "split70" in phase for phase in old["phases68"])
                        and not (packs and (old.get("opening51") is None or old.get("closing51") is None))
                        and ((offset > 1 and old["valid"] > 0) or old["priced"] >= old["duration"]-0.01)):
                    continue
                self.status = "Lecture de Recorder · " + key
                row = await recorder.async_add_executor_job(partial(read_day, self.hass, day, src, packs))
                if self.stopped:
                    return
                if old and (row["valid"] < old["valid"] or row["priced"] < old["priced"]):
                    continue
                if old and any(old.get(k) is not None and row[k] is None for k in ("opening51","closing51","stock58_6","stock58_22")):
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
                if old and old.get("phases68") and any(
                        a["seconds"] + .01 < b["seconds"] for a,b in zip(row["phases68"],old["phases68"])):
                    continue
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
