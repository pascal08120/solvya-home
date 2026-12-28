"""Solvya Home: local read-only energy overview."""
import json
from pathlib import Path

import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant, callback

from .tempo_archive import TempoArchive
from .flow_archive import FlowArchive, PRICES68
from .night_archive import NightArchive
from homeassistant.auth.permissions.const import POLICY_READ

DOMAIN = "solvya_home"
PANEL_PATH = "solvya-home"
# The URL must change with the installed manifest version so Home Assistant
# and the browser do not reuse an old custom panel JS module after HACS updates.
_MANIFEST = json.loads((Path(__file__).parent / "manifest.json").read_text(encoding="utf-8"))
JS_PATH = f"/solvya_home/panel.js?v={_MANIFEST['version']}"


@websocket_api.websocket_command({vol.Required("type"): "solvya_home/config"})
@websocket_api.async_response
@callback
def websocket_config(hass: HomeAssistant, connection, msg):
    """Return entity IDs and conventions for the logged-in user."""
    entries = hass.config_entries.async_entries(DOMAIN)
    if not entries:
        connection.send_result(msg["id"], {})
        return
    entry = entries[0]
    connection.send_result(msg["id"], {**entry.data, **entry.options})


@websocket_api.websocket_command({vol.Required("type"): "solvya_home/tempo_archive"})
@websocket_api.async_response
async def websocket_tempo_archive(hass: HomeAssistant, connection, msg):
    """Expose historical Tempo records to the signed-in frontend (read-only)."""
    archive = hass.data.get(DOMAIN, {}).get("tempo_archive")
    connection.send_result(
        msg["id"],
        archive.snapshot() if archive else {"records": {}, "status": "Archive inactive", "count": 0},
    )


@websocket_api.websocket_command({vol.Required("type"): "solvya_home/today"})
@websocket_api.async_response
async def websocket_today63(hass: HomeAssistant, connection, msg):
    archive = hass.data.get(DOMAIN, {}).get("flow_archive")
    try:
        result = await archive.today63(
            lambda entity: connection.user.permissions.check_entity(entity, POLICY_READ)
        ) if archive else {"error": "Archive inactive"}
    except PermissionError:
        connection.send_error(msg["id"], "unauthorized", "Accès aux capteurs requis")
        return
    except ValueError:
        result = {"error": "Vérifier les sources réseau et solaire"}
    except (ImportError, RuntimeError):
        result = {"error": "Recorder indisponible"}
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command({vol.Required("type"): "solvya_home/flow_archive"})
@websocket_api.async_response
async def websocket_flows(hass: HomeAssistant, connection, msg):
    """Only provide aggregates to users who may see the underlying sensors."""
    archive = hass.data.get(DOMAIN, {}).get("flow_archive")
    if not archive:
        connection.send_result(msg["id"], {"records": {}, "status": "Archive inactive"})
        return
    if not all(connection.user.permissions.check_entity(entity, POLICY_READ) for entity in archive.entities):
        connection.send_error(msg["id"], "unauthorized", "Accès aux capteurs requis")
        return
    records = archive.records
    # Keep older reports accessible to users without the new price permissions.
    if not all(connection.user.permissions.check_entity(k, POLICY_READ) for k in PRICES68):
        records = {day: ({k: v for k, v in row.items() if k != "phases68"}
                         if day >= "2027-01-01" else row) for day, row in records.items()}
    connection.send_result(msg["id"], {"records": records, "status": archive.status,
        "tracker58": archive.tracking58() if all(connection.user.permissions.check_entity(
            entity, POLICY_READ) for entity in archive.entities58) else None,
        "busy": bool(archive.task and not archive.task.done())})


@websocket_api.websocket_command({vol.Required("type"): "solvya_home/nights"})
@websocket_api.async_response
async def websocket_nights(hass: HomeAssistant, connection, msg):
    """Return only Zendure night aggregates."""
    archive = hass.data.get(DOMAIN, {}).get("nights")
    if not archive:
        connection.send_result(msg["id"], {"records": {}, "status": "Archive inactive"})
        return
    if not all(connection.user.permissions.check_entity(entity, POLICY_READ) for entity in archive.entities):
        connection.send_error(msg["id"], "unauthorized", "Accès aux capteurs requis")
        return
    connection.send_result(msg["id"], {"records":archive.records,"status":archive.status,
        "busy":bool(archive.task and not archive.task.done())})


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Expose the panel script and read-only configuration endpoint."""
    hass.data.setdefault(DOMAIN, {})
    await hass.http.async_register_static_paths(
        [
            StaticPathConfig(
                "/solvya_home/panel.js",
                str(Path(__file__).parent / "panel.js"),
                False,
            )
        ]
    )
    websocket_api.async_register_command(hass, websocket_config)
    websocket_api.async_register_command(hass, websocket_tempo_archive)
    websocket_api.async_register_command(hass, websocket_today63)
    websocket_api.async_register_command(hass, websocket_flows)
    websocket_api.async_register_command(hass, websocket_nights)
    return True


async def async_setup_entry(hass: HomeAssistant, entry) -> bool:
    """Display Solvya in the Home Assistant sidebar."""
    # Keep archiving independent of whether the browser dashboard is open.
    archive = TempoArchive(hass)
    await archive.async_start()
    hass.data.setdefault(DOMAIN, {})["tempo_archive"] = archive
    flows = FlowArchive(hass, entry)
    await flows.start()
    hass.data[DOMAIN]["flow_archive"] = flows
    nights = NightArchive(hass,entry)
    hass.data[DOMAIN]["nights"] = nights
    await nights.start()
    await panel_custom.async_register_panel(
        hass=hass,
        webcomponent_name="solvya-home-panel",
        frontend_url_path=PANEL_PATH,
        module_url=JS_PATH,
        sidebar_title="Solvya Home",
        sidebar_icon="mdi:home-lightning-bolt",
        embed_iframe=False,
        require_admin=False,
    )
    return True


async def async_unload_entry(hass: HomeAssistant, entry) -> bool:
    """Remove our sidebar panel."""
    archive = hass.data.get(DOMAIN, {}).pop("tempo_archive", None)
    if archive:
        archive.async_stop()
    flows = hass.data.get(DOMAIN, {}).pop("flow_archive", None)
    if flows:
        await flows.stop()
    nights = hass.data.get(DOMAIN, {}).pop("nights", None)
    if nights:
        await nights.stop()
    frontend.async_remove_panel(hass, PANEL_PATH)
    return True

