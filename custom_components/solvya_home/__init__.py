"""Solvya Home: local read-only energy overview."""
import json
from pathlib import Path

import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant, callback

from .tempo_archive import TempoArchive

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
    return True


async def async_setup_entry(hass: HomeAssistant, entry) -> bool:
    """Display Solvya in the Home Assistant sidebar."""
    # Keep archiving independent of whether the browser dashboard is open.
    archive = TempoArchive(hass)
    await archive.async_start()
    hass.data.setdefault(DOMAIN, {})["tempo_archive"] = archive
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
    frontend.async_remove_panel(hass, PANEL_PATH)
    return True
