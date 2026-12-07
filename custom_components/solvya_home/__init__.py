"""Solvya Home: local read-only energy overview."""
from pathlib import Path

import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant, callback

DOMAIN = "solvya_home"
PANEL_PATH = "solvya-home"
JS_PATH = "/solvya_home/panel.js"


@websocket_api.websocket_command({vol.Required("type"): "solvya_home/config"})
@websocket_api.async_response
@callback
def websocket_config(hass: HomeAssistant, connection, msg):
    """Return configured entity IDs to the authenticated dashboard."""
    entries = hass.config_entries.async_entries(DOMAIN)
    connection.send_result(msg["id"], dict(entries[0].data) if entries else {})


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Expose the panel script and read-only configuration endpoint."""
    await hass.http.async_register_static_paths(
        [
            StaticPathConfig(
                JS_PATH, str(Path(__file__).parent / "panel.js"), False
            )
        ]
    )
    websocket_api.async_register_command(hass, websocket_config)
    return True


async def async_setup_entry(hass: HomeAssistant, entry) -> bool:
    """Display Solvya in the Home Assistant sidebar."""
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
    frontend.async_remove_panel(hass, PANEL_PATH)
    return True
