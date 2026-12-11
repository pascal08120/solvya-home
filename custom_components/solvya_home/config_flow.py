"""Configuration and options for Solvya Home."""
import voluptuous as vol
from homeassistant import config_entries
from homeassistant.helpers import selector

DOMAIN = "solvya_home"
FIELDS = ("solar", "grid", "house", "battery", "soc", "ev", "ev_soc", "water")
MULTIPLE = ("solar_sources", "battery_sources", "battery_levels", "solar_forecast_sources")
BOOLS = ("grid_positive_export", "battery_positive_charge")
SWITCH_FIELDS = ("laundry_plug", "dryer_plug", "coffee_plug", "test_plug")
POWER_FIELDS = ("laundry_power", "dryer_power", "coffee_power", "ev_meter_power", "isypower_pv3", "test_power")
ENERGY_FIELDS = ("laundry_energy_today", "dryer_energy_today", "coffee_energy_today", "ev_energy_today", "ev_meter_energy", "test_energy_today", "solar_forecast", "savings_today")
TEMPO_FIELDS = ("tempo_color_tomorrow",)



def schema_for(values, initial=False):
    """Provide optional multiselects and preserve existing installations."""
    sensor = selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor"))
    multiple = selector.EntitySelector(
        selector.EntitySelectorConfig(domain="sensor", multiple=True)
    )
    schema = {}
    for key in FIELDS:
        default = values.get(key)
        if initial and key in ("solar", "grid"):
            schema[vol.Required(key)] = sensor
        elif default:
            schema[vol.Optional(key, default=default)] = sensor
        else:
            schema[vol.Optional(key)] = sensor
    for key in MULTIPLE:
        default = values.get(key, [])
        schema[vol.Optional(key, default=default)] = multiple
    switch = selector.EntitySelector(selector.EntitySelectorConfig(domain="switch"))
    for key in SWITCH_FIELDS:
        default = values.get(key)
        if default:
            schema[vol.Optional(key, default=default)] = switch
        else:
            schema[vol.Optional(key)] = switch
    for key in POWER_FIELDS:
        default = values.get(key)
        if default:
            schema[vol.Optional(key, default=default)] = sensor
        else:
            schema[vol.Optional(key)] = sensor
    for key in ENERGY_FIELDS:
        default = values.get(key)
        schema[vol.Optional(key, **({"default": default} if default else {}))] = sensor
    for key in TEMPO_FIELDS:
        default = values.get(key)
        schema[vol.Optional(key, **({"default": default} if default else {}))] = (
            selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor"))
        )
    # Optional energy assumptions: unknown hardware identity is never guessed.
    for key in ("capacity_ab3000_kwh", "capacity_unknown_kwh"):
        default = values.get(key)
        field = vol.Optional(key, default=default) if default is not None else vol.Optional(key)
        schema[field] = vol.All(vol.Coerce(float), vol.Range(min=0.1, max=10.0))
    schema[vol.Optional("tempo_soc_target", default=values.get("tempo_soc_target", 80))] = (
        vol.All(vol.Coerce(int), vol.Range(min=20, max=100))
    )
    for key in BOOLS:
        schema[vol.Optional(key, default=values.get(key, False))] = (
            selector.BooleanSelector()
        )
    return vol.Schema(schema)


class SolvyaHomeFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Read-only energy dashboard configuration."""

    # Keep version 1: the sensor options remain backward-compatible.
    # Raising VERSION without async_migrate_entry blocks existing installations.
    VERSION = 1

    async def async_step_user(self, user_input=None):
        """Set up from existing sensors."""
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is not None:
            return self.async_create_entry(title="Solvya Home", data=user_input)
        return self.async_show_form(
            step_id="user", data_schema=schema_for({}, initial=True)
        )

    @staticmethod
    def async_get_options_flow(config_entry):
        """Allow replacing incorrect sensors without deleting the integration."""
        return SolvyaOptionsFlow()


class SolvyaOptionsFlow(config_entries.OptionsFlow):
    """Edit sensors and energy conventions."""

    async def async_step_init(self, user_input=None):
        """Save options that will override the initial configuration."""
        if user_input is not None:
            return self.async_create_entry(title="", data=user_input)
        current = {**self.config_entry.data, **self.config_entry.options}
        return self.async_show_form(
            step_id="init", data_schema=schema_for(current)
        )
