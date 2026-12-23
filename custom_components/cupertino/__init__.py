"""Cupertino: an unofficial theme. Not affiliated with Apple Inc.

A Marketplace (HACS) repository holds one type, but this theme needs both a theme file and
a frontend module. This integration ships both: it registers the theme in memory
(nothing is written to /config/themes) and loads the module on every page.
"""

import hashlib
import logging
from pathlib import Path
from typing import Any

import yaml
from homeassistant.components.frontend import (
    DATA_DEFAULT_DARK_THEME,
    DATA_DEFAULT_THEME,
    DATA_THEMES,
    DATA_THEMES_STORE,
    DEFAULT_THEME,
    add_extra_js_url,
    remove_extra_js_url,
)
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_THEMES_UPDATED
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import DOMAIN, STATIC_URL, THEME_NAME

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

DEFAULT_KEYS = (DATA_DEFAULT_THEME, DATA_DEFAULT_DARK_THEME)
FRONTEND_DIR = Path(__file__).parent / "frontend"


def _load_files() -> tuple[dict[str, Any], str]:
    """Return the theme and a content hash of the module (cache busting)."""
    themes = yaml.safe_load((FRONTEND_DIR / "cupertino.yaml").read_text("utf-8"))
    module = (FRONTEND_DIR / "cupertino.js").read_bytes()
    return themes[THEME_NAME], hashlib.sha256(module).hexdigest()[:10]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Serve the module. Static paths cannot be unregistered, so do this only once."""
    await hass.http.async_register_static_paths(
        [StaticPathConfig(STATIC_URL, str(FRONTEND_DIR), True)]
    )
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Register the theme and load the module."""
    theme, module_hash = await hass.async_add_executor_job(_load_files)

    if THEME_NAME in hass.data[DATA_THEMES]:
        _LOGGER.warning(
            "A theme named %s already exists in your configuration and takes "
            "precedence; remove it to use the version from this integration",
            THEME_NAME,
        )

    # The frontend resets a default theme it does not know: at startup (this
    # integration loads later) and on frontend.reload_themes. Remember where
    # Cupertino was the default, so it can be put back.
    saved = await hass.data[DATA_THEMES_STORE].async_load() or {}
    default_keys = {key for key in DEFAULT_KEYS if saved.get(key) == THEME_NAME}

    @callback
    def register_theme() -> None:
        """Add the theme; one from the user's own YAML wins."""
        hass.data[DATA_THEMES].setdefault(THEME_NAME, theme)
        for key in default_keys:
            hass.data[key] = THEME_NAME

    @callback
    def themes_updated(_: Event) -> None:
        """Track the defaults, and re-add the theme after a reload dropped it."""
        if THEME_NAME in hass.data[DATA_THEMES]:
            default_keys.clear()
            default_keys.update(
                key for key in DEFAULT_KEYS if hass.data.get(key) == THEME_NAME
            )
            return
        register_theme()
        hass.bus.async_fire(EVENT_THEMES_UPDATED)

    register_theme()

    module_url = f"{STATIC_URL}/cupertino.js?v={module_hash}"
    add_extra_js_url(hass, module_url)

    @callback
    def remove() -> None:
        """Undo everything (the static path stays, but is no longer referenced)."""
        remove_extra_js_url(hass, module_url)
        if hass.data[DATA_THEMES].get(THEME_NAME) is theme:
            del hass.data[DATA_THEMES][THEME_NAME]
            if hass.data.get(DATA_DEFAULT_THEME) == THEME_NAME:
                hass.data[DATA_DEFAULT_THEME] = DEFAULT_THEME
            if hass.data.get(DATA_DEFAULT_DARK_THEME) == THEME_NAME:
                hass.data[DATA_DEFAULT_DARK_THEME] = None
        hass.bus.async_fire(EVENT_THEMES_UPDATED)

    # Callbacks run in reverse order: stop listening first, then remove the theme.
    entry.async_on_unload(remove)
    entry.async_on_unload(hass.bus.async_listen(EVENT_THEMES_UPDATED, themes_updated))
    hass.bus.async_fire(EVENT_THEMES_UPDATED)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload; the callbacks registered in async_setup_entry do the work."""
    return True
