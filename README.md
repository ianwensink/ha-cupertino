# Cupertino for Home Assistant

An unofficial glass theme for Home Assistant, inspired by the look of iOS and macOS 26:
translucent materials, floating toolbars, iOS-style switches, sliders and segmented controls,
bottom sheets, spring animations and press feedback. Light and dark, fully local.

> [!IMPORTANT]
> **This project is not affiliated with, endorsed by, sponsored by or otherwise connected to
> Apple Inc.** It is an independent community project that contains no Apple code, fonts, icons
> or images. Apple, iOS, iPadOS, macOS and Liquid Glass are trademarks of Apple Inc., and are
> mentioned only to describe the visual style that inspired this theme.

## Screenshots

![Dashboard in light mode](https://raw.githubusercontent.com/ianwensink/ha-cupertino/main/docs/screenshots/desktop-light.webp)
![Dashboard in dark mode](https://raw.githubusercontent.com/ianwensink/ha-cupertino/main/docs/screenshots/desktop-dark.webp)

| Phone, light | Light control as a sheet | Phone, dark | Light control as a sheet |
|---|---|---|---|
| ![Phone in light mode](https://raw.githubusercontent.com/ianwensink/ha-cupertino/main/docs/screenshots/phone-light.webp) | ![Sheet in light mode](https://raw.githubusercontent.com/ianwensink/ha-cupertino/main/docs/screenshots/sheet-light.webp) | ![Phone in dark mode](https://raw.githubusercontent.com/ianwensink/ha-cupertino/main/docs/screenshots/phone-dark.webp) | ![Sheet in dark mode](https://raw.githubusercontent.com/ianwensink/ha-cupertino/main/docs/screenshots/sheet-dark.webp) |

All screenshots show Home Assistant's demo entities.

<!-- ha-marketplace:exclude-start -->
## Installation

[![Open this repository in the Marketplace](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=ianwensink&repository=ha-cupertino&category=integration)

**Home Assistant 2026.11 or newer** (the Marketplace is built in):

1. Use the button above, or go to Settings → **Marketplace** → **Add from link** and enter
   `ianwensink/ha-cupertino`.
2. Open **Cupertino Theme (Unofficial)** and select **Install**.

**Home Assistant 2026.10** (with [HACS](https://hacs.xyz)): HACS → ⋮ → **Custom repositories** →
add `https://github.com/ianwensink/ha-cupertino` with type **Integration**, download it and
restart Home Assistant.
<!-- ha-marketplace:exclude-end -->

## Setup

[![Add the integration](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=cupertino)

1. Settings → Devices & services → **Add integration** → **Cupertino Theme (Unofficial)**
   (or use the button above). If it is not listed, restart Home Assistant first.
2. Reload the page, open your user profile and choose the theme **Cupertino**.

There is nothing to add to `configuration.yaml`. After installing an update, restart Home
Assistant and reload the page.

**Why an integration and not a theme?** The look needs a theme and a JavaScript module, while a
Marketplace repository can only be one or the other. The integration ships both.

## How it works

| File in `custom_components/cupertino/` | Role |
|---|---|
| `frontend/cupertino.yaml` | The theme: colours, typography, radii, light and dark |
| `frontend/cupertino.js` | Restyles Home Assistant's components inside their shadow DOM; no dependencies, no build step |
| `__init__.py` | Registers the theme in memory and loads the module |

The module's styling is only active while the Cupertino theme is. A few interaction fixes for
Home Assistant's own controls (toggles and sliders not jumping back, sliders not closing a bottom
sheet) stay active with other themes as well.

If you already have a theme called `Cupertino` in your own YAML, that one takes precedence.

## Options

Per device, in the browser console:

- `localStorage.cupertinoPerf = "full" | "lite" | "solid"` sets the material quality. Android
  starts at `lite`, and the module steps down by itself when scrolling stutters.

In the theme (`frontend/cupertino.yaml`, overwritten by updates):

- `cupertino-accent`: accent colour as an RGB triplet, per mode.
- `cupertino-transparency: reduced`: solid materials, no blur.
- `cupertino-motion: reduced`: no springs or press animations.

The system settings for reduced motion, reduced transparency and increased contrast are respected.

## Known limitations

- No true refraction: that only works in Chromium, not in WebKit.
- Dashboard tabs have no sliding thumb.
- Dashboards with their own background keep it.
- Selectors depend on Home Assistant's internal class names, so a frontend update can break
  details. Please [open an issue](https://github.com/ianwensink/ha-cupertino/issues).

## Contributing

Pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
