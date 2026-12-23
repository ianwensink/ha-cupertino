"""Config flow for the Cupertino theme: one confirmation, no options."""

from typing import Any

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult

from .const import DOMAIN, THEME_NAME


class CupertinoConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle the config flow."""

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Confirm the installation."""
        if user_input is None:
            return self.async_show_form(step_id="user")
        return self.async_create_entry(title=THEME_NAME, data={})
