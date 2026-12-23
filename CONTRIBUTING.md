# Contributing

Issues and pull requests are welcome, in English or Dutch (the code comments in `frontend/` are
Dutch). Branch or fork, open a pull request against `main`, and wait for the checks to pass.

Do not add Apple assets: no fonts, icons (including SF Symbols), wallpapers, logos or screenshots
of Apple software. Do not present the project as an Apple product.

## Working on the look

Everything visual lives in `custom_components/cupertino/frontend/`.

1. Copy or symlink `custom_components/cupertino` into the `custom_components` folder of a Home
   Assistant test instance, restart, and add the integration.
2. **JavaScript**: files are cached by the browser. To load your edit into the open page, run this
   in the browser console; styles are replaced in place, without a page reload:

   ```js
   import(`/cupertino_static/cupertino.js?t=${Date.now()}`)
   ```

   Prototype patches (toggle, slider and tile) are applied once per page, so those do need a reload
   of the integration and then of the page. Reloading the integration also refreshes the URL that
   all browsers use, which is based on the file's contents.
3. **Theme YAML**: reload the integration (Settings → Devices & services → Cupertino → ⋮ → Reload).

Screenshots in `docs/screenshots/` only show Home Assistant's `demo` integration, never a real home.

Test light and dark, and phone width as well as desktop.

## Checks

```sh
python3.14 -m venv .venv && source .venv/bin/activate
scripts/setup
ruff check . && ruff format --check .
node --check custom_components/cupertino/frontend/cupertino.js
pytest
```

## Releasing

1. Set the same version in `manifest.json` and in `G.version` in `cupertino.js` (a test checks this).
2. Merge to `main`.
3. `gh release create v1.2.3 --generate-notes`. The Marketplace (and HACS) offers the new release
   to everyone.
