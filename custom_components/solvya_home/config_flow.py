"""Configuration flow for Solvya Home."""
import voluptuous as vol
from homeassistant import config_entries
from homeassistant.helpers import selector

DOMAIN = "solvya_home"


class SolvyaHomeFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Select existing Home Assistant energy entities."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        """Create a single read-only home configuration."""
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is not None:
            return self.async_create_entry(title="Solvya Home", data=user_input)

        sensor = selector.EntitySelector(
            selector.EntitySelectorConfig(domain="sensor")
        )
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required("solar"): sensor,
                    vol.Required("grid"): sensor,
                    vol.Optional("house"): sensor,
                    vol.Optional("battery"): sensor,
                    vol.Optional("soc"): sensor,
                    vol.Optional("ev"): sensor,
                    vol.Optional("water"): sensor,
                }
            ),
        )
