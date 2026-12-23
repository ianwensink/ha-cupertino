"""Tests for the Cupertino theme."""

import json
from pathlib import Path
from unittest.mock import patch

from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
from homeassistant.config_entries import SOURCE_USER
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

ROOT = Path(__file__).parent.parent / "custom_components" / "cupertino"


async def _setup(hass, themes=None):
    assert await async_setup_component(
        hass, "frontend", {"frontend": {"themes": themes or {}}}
    )
    entry = MockConfigEntry(domain="cupertino")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _themes(hass, hass_ws_client):
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "frontend/get_themes"})
    return (await client.receive_json())["result"]


async def _reload_themes(hass):
    with patch("homeassistant.config.load_yaml_config_file", return_value={}):
        await hass.services.async_call("frontend", "reload_themes", blocking=True)
        await hass.async_block_till_done()


def _module_urls(hass):
    return [u for u in hass.data[DATA_EXTRA_MODULE_URL].urls if "cupertino" in u]


async def test_config_flow(hass):
    assert await async_setup_component(hass, "frontend", {})
    result = await hass.config_entries.flow.async_init(
        "cupertino", context={"source": SOURCE_USER}
    )
    assert result["type"] == "form"
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] == "create_entry"


async def test_theme_and_module(hass, hass_ws_client, hass_client):
    await _setup(hass)
    theme = (await _themes(hass, hass_ws_client))["themes"]["Cupertino"]
    assert theme["cupertino-theme"] == "1"
    values = [v for k, v in theme.items() if k != "modes"]
    for mode in ("light", "dark"):
        values += theme["modes"][mode].values()
    assert all(isinstance(v, str) for v in values)

    [url] = _module_urls(hass)
    response = await (await hass_client()).get(url)
    assert response.status == 200
    assert "window.__cupertino" in await response.text()


async def test_survives_reload_themes(hass, hass_ws_client):
    await _setup(hass)
    await hass.services.async_call(
        "frontend", "set_theme", {"name": "Cupertino"}, blocking=True
    )
    await _reload_themes(hass)
    result = await _themes(hass, hass_ws_client)
    assert "Cupertino" in result["themes"]
    assert result["default_theme"] == "Cupertino"


async def test_restores_default_after_restart(hass, hass_storage, hass_ws_client):
    hass_storage["frontend_theme"] = {
        "version": 1,
        "data": {
            "frontend_default_theme": "Cupertino",
            "frontend_default_dark_theme": "Cupertino",
        },
    }
    await _setup(hass)
    result = await _themes(hass, hass_ws_client)
    assert result["default_theme"] == "Cupertino"
    assert result["default_dark_theme"] == "Cupertino"


async def test_user_theme_wins(hass, hass_ws_client):
    entry = await _setup(hass, {"Cupertino": {"primary-color": "red"}})
    for _ in range(2):
        themes = (await _themes(hass, hass_ws_client))["themes"]
        assert themes["Cupertino"] == {"primary-color": "red"}
        await hass.config_entries.async_unload(entry.entry_id)


async def test_unload_and_setup_again(hass, hass_ws_client):
    entry = await _setup(hass)
    await hass.services.async_call(
        "frontend", "set_theme", {"name": "Cupertino"}, blocking=True
    )
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    result = await _themes(hass, hass_ws_client)
    assert "Cupertino" not in result["themes"]
    assert result["default_theme"] == "default"
    assert _module_urls(hass) == []

    await _reload_themes(hass)
    assert "Cupertino" not in (await _themes(hass, hass_ws_client))["themes"]

    assert await hass.config_entries.async_setup(entry.entry_id)
    assert len(_module_urls(hass)) == 1


def test_versions_match():
    version = json.loads((ROOT / "manifest.json").read_text())["version"]
    assert f"G.version = '{version}';" in (ROOT / "frontend/cupertino.js").read_text()
