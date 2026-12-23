/*
 * Cupertino — onofficieel glas-thema voor Home Assistant, geïnspireerd op iOS/macOS 26.
 * Niet gelieerd aan, goedgekeurd of gesponsord door Apple Inc. / Not affiliated with Apple Inc.
 *
 * Companion-module bij cupertino.yaml (zelfde map). Geen build, geen deps. De integratie
 * (../__init__.py) registreert het thema en laadt deze module; niets in te stellen.
 *
 * Werking
 *  - Eén gedeelde constructable CSSStyleSheet per custom-element-tag, in
 *    shadowRoot.adoptedStyleSheets gezet via een hook op attachShadow (nieuwe
 *    elementen) + een sweep door alle shadow roots (bestaande elementen).
 *  - Alles staat uit (sheet.disabled) zolang het actieve thema niet Cupertino is
 *    (marker-var `cupertino-theme: "1"` uit de theme-YAML, dus ook afgeleide thema's); wisselen van thema/licht/donker werkt live, zonder reload.
 *  - JS-laag voor wat CSS niet kan: press-feedback met veer, specular highlight
 *    (alleen desktop), sluit-animatie van dialogen, adaptieve perf-fallback.
 *  - Hot-reload: nogmaals importeren (cupertino.js?t=…) vervangt de sheets
 *    in-place (replaceSync) en sweept opnieuw. Niets wordt dubbel gepatcht;
 *    alle state staat op window.__cupertino.
 *
 * Handmatige schakelaars (theme-vars, per modus te zetten):
 *   cupertino-transparency: reduced   → solide materialen, geen blur
 *   cupertino-motion: reduced         → geen veren/press-animaties
 * Perf-tier forceren: localStorage.cupertinoPerf = "full" | "lite" | "solid"
 */

const G = (window.__cupertino ??= { sheets: new Map(), roots: new Set(), gen: 0 });
G.gen++;
G.version = '1.0.3';

/* ───────────────────────────── Veren (linear()) ──────────────────────────── */
// SwiftUI-achtige parametrisatie: bounce (0 = kritisch gedempt) + perceptuele duur.
// Geeft een CSS linear()-easing + de tijd tot de veer stilstaat.
const HAS_LINEAR = CSS.supports('transition-timing-function', 'linear(0, 1)');
const spring = (bounce, seconds) => {
  const zeta = 1 - bounce;
  const w = (2 * Math.PI) / seconds;
  const wd = w * Math.sqrt(Math.max(1 - zeta * zeta, 0));
  const settle = zeta < 1 ? 6.2 / (zeta * w) : 8.5 / w;
  const N = 36;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const t = (settle * i) / N;
    const x =
      zeta < 1
        ? 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + ((zeta * w) / wd) * Math.sin(wd * t))
        : 1 - Math.exp(-w * t) * (1 + w * t);
    pts.push(i === N ? 1 : +x.toFixed(4));
  }
  return { easing: HAS_LINEAR ? `linear(${pts.join(',')})` : 'cubic-bezier(0.32, 0.72, 0, 1)', ms: Math.round(settle * 1000) };
};
const SPRING = spring(0, 0.38); // rustig, geen overshoot (sheets, layout)
const BOUNCY = spring(0.28, 0.42); // lichte overshoot (press-release, knoppen, thumbs)
const SNAPPY = spring(0.12, 0.26); // kort (menus, hover)
G.spring = { SPRING, BOUNCY, SNAPPY };

/* ───────────────────────────── Herbruikbare CSS ──────────────────────────── */
const glass = (bg = '--cupertino-glass') => `
  background: var(${bg}) !important;
  -webkit-backdrop-filter: var(--cupertino-blur);
  backdrop-filter: var(--cupertino-blur);
  box-shadow: var(--cupertino-rim), var(--cupertino-shadow-float);`;
const T = (props, s = 'spring') =>
  props
    .split(',')
    .map((p) => `${p.trim()} var(--cupertino-${s}-d) var(--cupertino-${s})`)
    .join(', ');
const FOCUS = 'box-shadow: 0 0 0 3px rgba(var(--cupertino-accent), 0.45) !important; outline: none !important;';
const REDUCED = '@media (prefers-reduced-motion: reduce)';

/* ───────────────────────────── Globale sheet ─────────────────────────────── */
// Tokens die niet per licht/donker verschillen + media-fallbacks. `!important`
// waar we inline theme-vars op <html> moeten overrulen.
const SOLID = `
  --cupertino-glass: var(--cupertino-glass-opaque) !important;
  --cupertino-glass-thick: var(--cupertino-glass-opaque) !important;
  --cupertino-card-bg: var(--cupertino-glass-opaque) !important;
  --cupertino-blur: none !important;
  --cupertino-card-backdrop: none !important;
  --ha-dialog-scrim-backdrop-filter: none !important;
  --dialog-backdrop-filter: none !important;`;
const NO_MOTION = `
  --cupertino-spring: ease !important; --cupertino-spring-d: 1ms !important;
  --cupertino-bouncy: ease !important; --cupertino-bouncy-d: 1ms !important;
  --cupertino-snappy: ease !important; --cupertino-snappy-d: 1ms !important;`;

const GLOBAL = `
html {
  --cupertino-spring: ${SPRING.easing};
  --cupertino-spring-d: ${SPRING.ms}ms;
  --cupertino-bouncy: ${BOUNCY.easing};
  --cupertino-bouncy-d: ${BOUNCY.ms}ms;
  --cupertino-snappy: ${SNAPPY.easing};
  --cupertino-snappy-d: ${SNAPPY.ms}ms;
  --ha-animation-duration-normal: 320ms;
  --wa-transition-easing: cubic-bezier(0.32, 0.72, 0, 1);
  --wa-font-weight-action: 600;
  background: var(--cupertino-bg);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
  -webkit-tap-highlight-color: transparent;
  font-feature-settings: "tnum" 0;
}
/* Wallpaper als vaste laag achter de hele app (ook achter de glazen zijbalk).
   Geen background-attachment: fixed — dat hapert in WebKit. */
html::before {
  content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none;
  background: var(--cupertino-wallpaper);
}
body { background: transparent !important; font-family: var(--cupertino-font); }
::selection { background: rgba(var(--cupertino-accent), 0.3); }

/* Goedkopere materialen: zwakke GPU (Android WebView / wandtablet) */
html[cupertino-perf="lite"] { --cupertino-blur: blur(10px) saturate(160%) !important; --ha-dialog-scrim-backdrop-filter: none !important; --dialog-backdrop-filter: none !important; }
html[cupertino-perf="solid"], html[cupertino-transparency="reduced"] { ${SOLID} }
@media (prefers-reduced-transparency: reduce) { html { ${SOLID} } }
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) { html { ${SOLID} } }
@media (prefers-contrast: more) {
  html {
    ${SOLID}
    --cupertino-separator: rgba(var(--cupertino-label), 0.45) !important;
    --cupertino-label-2: rgba(var(--cupertino-label), 0.85) !important;
    --cupertino-rim: inset 0 0 0 1px rgba(var(--cupertino-label), 0.5) !important;
  }
}
html[cupertino-motion="reduced"] { ${NO_MOTION} }
${REDUCED} { html { ${NO_MOTION} } }
`;

/* ───────────────────────────── Stijlen per tag ───────────────────────────── */
const S = {};

/* ── App-shell ── */
S['ha-drawer'] = `
.sidebar-shell { border: none !important; box-sizing: border-box; padding: 8px 0 8px 8px; padding-inline: 8px 0; }
.app-content { transition: ${T('padding-inline-start, width')} !important; }
.sidebar-shell { transition: ${T('width, transform')} !important; }
/* Modale lade (mobiele zijbalk, meldingen): het paneel zelf is het glas */
wa-drawer::part(dialog) { background: transparent; box-shadow: none; padding: 8px; box-sizing: border-box; }
wa-drawer::part(body) {
  display: flex; flex-direction: column; min-height: 0; overflow: hidden;
  border-radius: 22px;
  ${glass('--cupertino-glass-thick')}
}
wa-drawer { --show-duration: 300ms; --hide-duration: 220ms; }
`;

S['ha-sidebar'] = `
:host {
  border-radius: 22px; min-height: 0; flex: 1 1 auto;
  ${glass()}
  padding-bottom: calc(6px + var(--safe-area-inset-bottom, 0px)) !important;
}
.menu { border-bottom: none !important; background: transparent !important; font-weight: 700; font-size: 20px !important; letter-spacing: -0.01em; height: calc(52px + var(--safe-area-inset-top, 0px)) !important; width: 100% !important; }
:host(:not([expanded])) .menu { justify-content: center; padding-inline-start: 0 !important; }
.menu ha-icon-button { color: var(--secondary-text-color); }
ha-list-item-button {
  border-radius: 12px !important;
  margin-inline: 6px !important;
  width: calc(100% - 12px) !important;
  --ha-row-item-min-height: 38px;
  --ha-row-item-padding-inline: 9px;
  --ha-row-item-gap: 12px;
  --ha-list-item-focus-radius: 12px;
  --mdc-icon-size: 22px;
  margin-bottom: 2px !important;
}
:host([narrow]) { background: none !important; -webkit-backdrop-filter: none; backdrop-filter: none; box-shadow: none; border-radius: 0; }
:host(:not([expanded])) ha-list-item-button { --ha-row-item-padding-inline: 6px; }
ha-list-item-button .item-text { font-size: 15px !important; font-weight: 500 !important; letter-spacing: -0.005em; }
ha-list-item-button::part(headline) { color: var(--sidebar-text-color) !important; }
ha-list-item-button.selected::before { background-color: var(--cupertino-fill) !important; opacity: 1 !important; border-radius: 12px !important; }
ha-list-item-button.selected .item-text { font-weight: 600 !important; }
ha-list-item-button ha-icon[slot="start"], ha-list-item-button ha-svg-icon[slot="start"] { color: var(--sidebar-icon-color); }
.badge { background-color: rgb(var(--cupertino-red)) !important; color: #fff !important; font-weight: 600 !important; }
.divider, .bottom-list { border-color: var(--cupertino-separator) !important; }
`;

S['hui-root'] = `
/* Topbalk → losse zwevende glas-capsules (menu · tabs · acties) */
.header {
  background: transparent !important;
  -webkit-backdrop-filter: none !important; backdrop-filter: none !important;
  box-shadow: none !important;
  pointer-events: none;
  padding-top: calc(var(--safe-area-inset-top, 0px) + 6px) !important;
  box-sizing: border-box;
}
.toolbar { height: 44px !important; padding: 0 12px !important; gap: 8px; pointer-events: none; }
.narrow .toolbar { padding: 0 calc(8px + var(--safe-area-inset-right, 0px)) 0 calc(8px + var(--safe-area-inset-left, 0px)) !important; }
.toolbar > *, .toolbar > slot > * { pointer-events: auto; }
ha-menu-button, .action-items, ha-tab-group, .main-title, ha-icon-button-arrow-prev, .toolbar > ha-icon-button {
  border-radius: 9999px;
  ${glass()}
  color: var(--primary-text-color);
}
ha-menu-button, ha-icon-button-arrow-prev, .toolbar > ha-icon-button { --ha-icon-button-size: 44px; flex: none; }
.action-items { height: 44px; padding: 0 2px; flex: none; --ha-icon-button-size: 40px; }
.main-title { flex: 0 1 auto !important; margin: 0 auto 0 0 !important; padding: 0 18px; line-height: 44px !important; height: 44px; font-size: 17px !important; font-weight: 600 !important; letter-spacing: -0.01em; overflow: hidden; text-overflow: ellipsis; }
/* Dashboards: geen losse view-titel-capsule ("Home") — de kaarten spreken voor zich.
   Wel in de bewerkmodus: daar zit de knop om de dashboardtitel te wijzigen in. */
:not(.edit-mode) > .header .main-title { display: none !important; }
.toolbar .action-items { margin-left: auto !important; }
ha-tab-group {
  flex: 0 1 auto !important; align-self: center !important; height: 44px !important;
  margin-inline: auto; min-width: 0; max-width: 100%;
  padding: 4px; box-sizing: border-box;
  --ha-tab-active-text-color: var(--primary-text-color);
  --ha-tab-indicator-color: transparent;
}
ha-tab-group::part(nav) { border-radius: 9999px; }
ha-tab-group::part(tabs) { border: none !important; gap: 2px; }
ha-tab-group::part(scroll-button) { background: none !important; }
ha-tab-group-tab { --ha-tab-group-tab-height: 36px !important; height: 36px !important; }
ha-tab-group-tab::part(base) { padding: 0 14px !important; height: 36px; }
.edit-mode .toolbar { ${glass('--cupertino-glass-thick')} border-radius: 9999px; margin: 0 12px; pointer-events: auto; }
.edit-mode .toolbar > * { background: none !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
/* Bewerkmodus: tabs op een eigen rij, met de knop voor een nieuwe weergave er direct naast */
.tab-bar { justify-content: center; align-items: center; gap: 8px; margin-top: 6px; padding-inline: 12px !important; }
.tab-bar > * { pointer-events: auto; }
.tab-bar ha-tab-group { margin-inline: 0; }
.tab-bar > ha-icon-button { --ha-icon-button-size: 44px; flex: none; border-radius: 9999px; ${glass()} color: var(--primary-text-color); }
.edit-mode ha-tab-group { --ha-tab-indicator-color: transparent; --ha-tab-active-text-color: var(--primary-text-color); }
.edit-mode ha-tab-group-tab::part(base) { margin-top: 0 !important; }
.edit-mode ha-tab-group-tab[aria-selected="true"]::part(base) { padding: 0 4px !important; }
.edit-icon.view { --ha-icon-button-size: 32px; --mdc-icon-size: 18px; padding: 0 !important; }
.edit-icon.handle { width: 32px; height: 32px; padding: 7px !important; box-sizing: border-box; }
#add-view ha-svg-icon { background-color: rgb(var(--cupertino-accent)) !important; border-radius: 50% !important; }
`;

S['ha-tab-group'] = `
.tabs { border: none !important; }
.nav { align-items: center; }
`;

S['ha-tab-group-tab'] = `
:host { opacity: 1 !important; font-size: 15px !important; font-weight: 500 !important; }
.tab {
  border-radius: 9999px; color: var(--secondary-text-color);
  transition: background-color 0.25s ease, color 0.25s ease !important;
  height: 100%; box-sizing: border-box; align-items: center;
}
:host([active]:not([disabled])) .tab { background: var(--cupertino-fill-2); color: var(--primary-text-color); font-weight: 600; }
@media (hover: hover) { :host(:hover:not([active]):not([disabled])) .tab { background: var(--cupertino-fill-4); color: var(--primary-text-color); } }
:host(:focus-visible) .tab { ${FOCUS} }
`;

/* ── Kaarten ── */
S['ha-card'] = `
:host {
  -webkit-backdrop-filter: var(--ha-card-backdrop-filter, none);
  transition: background-color 0.3s ease, box-shadow 0.3s ease !important;
}
/* Specular highlight die de muis volgt (alleen desktop; JS zet de coördinaten) */
:host([cupertino-glow])::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 0;
  --cupertino-mx: inherit; --cupertino-my: inherit; /* geregistreerd als niet-ervend, zie onderaan */
  background: radial-gradient(220px circle at var(--cupertino-mx) var(--cupertino-my), var(--cupertino-specular), transparent 70%);
  opacity: 0.5; mix-blend-mode: plus-lighter;
}
.card-header, :host ::slotted(.card-header) { font-weight: 700 !important; letter-spacing: -0.015em !important; padding-top: 16px !important; padding-bottom: 12px !important; }
:host ::slotted(.card-actions) { border-top: 0.5px solid var(--cupertino-separator) !important; }
`;

S['hui-heading-card'] = `
.content.title { font-size: 22px !important; font-weight: 700 !important; letter-spacing: -0.015em !important; line-height: 1.2 !important; --mdc-icon-size: 22px !important; }
.content.subtitle { font-size: 13px !important; font-weight: 600 !important; letter-spacing: 0 !important; color: var(--secondary-text-color) !important; text-transform: none; }
.container { padding: 0 8px !important; }
`;

S['ha-tile-info'] = `
.primary, ::slotted([slot="primary"]) { font-weight: 600 !important; letter-spacing: -0.005em !important; }
.secondary, ::slotted([slot="secondary"]) { font-variant-numeric: tabular-nums; letter-spacing: 0 !important; }
`;

S['ha-tile-icon'] = `
:host { transition: transform var(--cupertino-bouncy-d) var(--cupertino-bouncy) !important; }
:host([interactive]:active) { transform: scale(0.88) !important; transition-duration: 120ms !important; transition-timing-function: ease-out !important; }
.container:focus-visible { ${FOCUS} }
`;

S['ha-badge'] = `
.badge { -webkit-backdrop-filter: var(--ha-card-backdrop-filter, none); }
.content { letter-spacing: 0 !important; font-variant-numeric: tabular-nums; font-weight: 600 !important; }
.label { letter-spacing: 0 !important; }
`;

S['ha-ripple'] = `
/* Geen Material-rimpel: iOS dimt het hele vlak */
.press { display: none !important; }
.hover { transition: opacity 0.2s ease !important; }
.surface.pressed .hover { opacity: var(--ha-ripple-pressed-opacity, 0.1) !important; transition-duration: 60ms !important; }
@media (hover: none) { .surface.hovered:not(.pressed) .hover { opacity: 0 !important; } }
`;

S['state-display'] = `:host { font-variant-numeric: tabular-nums; }`;
S['ha-big-number'] = `:host { font-variant-numeric: tabular-nums; letter-spacing: -0.02em; }`;
S['ha-markdown-element'] = `
h1 { font-size: 34px !important; font-weight: 700 !important; letter-spacing: -0.02em !important; line-height: 1.15 !important; }
h2 { font-size: 22px !important; font-weight: 700 !important; letter-spacing: -0.015em !important; }
h3 { font-size: 17px !important; font-weight: 600 !important; }
code { border-radius: 6px !important; font-family: var(--cupertino-font-mono) !important; }
`;

/* ── Controls ── */
S['ha-switch'] = `
/* iOS-switch 51×31, thumb 27, rekt uit bij indrukken */
:host { --height: 31px !important; --width: 51px !important; --thumb-size: 27px !important; }
.switch {
  border: none !important;
  background-color: var(--cupertino-fill) !important;
  transition: background-color 0.28s ease !important;
}
.checked .switch { background-color: rgb(var(--cupertino-switch-on)) !important; }
.switch .thumb {
  aspect-ratio: auto !important; height: 27px !important; width: 27px;
  border-radius: 9999px !important;
  border: none !important;
  background-color: #fff !important;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.15), 0 1px 1px rgba(0, 0, 0, 0.12), 0 0 0 0.5px rgba(0, 0, 0, 0.04);
  transition: ${T('translate, width', 'bouncy')} !important;
}
label:not(.disabled):active .switch .thumb { width: 34px; translate: -6.5px; }
label.checked:not(.disabled):active .switch .thumb { translate: 6.5px; }
label:not(.disabled):active .switch .thumb:dir(rtl) { translate: 6.5px; }
label.checked:not(.disabled):active .switch .thumb:dir(rtl) { translate: -6.5px; }
label.disabled { opacity: 0.45; }
label:not(.disabled) .input:focus-visible ~ [part~="control"] { ${FOCUS} }
`;

S['ha-slider'] = `
/* iOS-slider: dun spoor, accent-vulling, grote witte knop */
:host { --track-size: 6px !important; --thumb-width: 28px !important; --thumb-height: 28px !important; }
#track { background: var(--cupertino-fill) !important; }
#thumb, #thumb-min, #thumb-max {
  background-color: #fff !important; border: none !important;
  box-shadow: var(--cupertino-knob-shadow), 0 0 0 0.5px rgba(0, 0, 0, 0.04);
  transition: scale var(--cupertino-bouncy-d) var(--cupertino-bouncy);
}
#slider:active:not(.disabled) #thumb { scale: 1.12; }
#slider:focus-visible:not(.disabled) #thumb { outline: none !important; box-shadow: var(--cupertino-knob-shadow), 0 0 0 4px rgba(var(--cupertino-accent), 0.4); }
`;

/* Grid-kaarten responsief: vaste kolommen (bv. 3 in een kamer-popup) werden op een
   telefoon ~120 px smal. Nu: elke kolom ≥ 200 px, anders doorlopen naar een nieuwe
   rij; breed genoeg = exact het geconfigureerde aantal kolommen. Op smalle breedte
   gaat ook de "square"-truc (vaste vierkante cellen) uit. */
S['hui-grid-card'] = `
:host { container-type: inline-size; }
#root {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, max(200px, calc((100% - (var(--grid-card-column-count, 3) - 1) * var(--grid-card-gap, 8px)) / var(--grid-card-column-count, 3)))), 1fr)) !important;
}
@container (max-width: 600px) {
  :host([square]) #root { grid-auto-rows: auto !important; }
  :host([square]) #root::before { display: none !important; }
  :host([square]) #root > :not([hidden]), :host([square]) #root > :not([hidden]) ~ :not([hidden]) { grid-area: auto !important; }
}
`;

/* Thermostaat-ring: HA zet touch-action alleen op de handle. Een sleep over de ring
   werd op touch dan een (over)scroll → pointercancel, of in Fully Kiosk zelfs
   pull-to-refresh (popup weg). Ring = puur bediening, net als op iOS. */
S['ha-control-circular-slider'] = `:host { touch-action: none; }`;

S['ha-control-slider'] = `
/* Control Center-stijl: dikke capsule, vulling zonder knop */
.slider .slider-track-background { background: var(--cupertino-fill) !important; opacity: 1 !important; }
.slider .slider-track-bar { border-radius: 0 !important; }
.slider .slider-track-bar::after { opacity: 0.55; width: 3px !important; }
.slider:focus-visible { ${FOCUS} }
.tooltip { ${glass('--cupertino-glass-thick')} border-radius: 9999px !important; padding: 4px 10px !important; font-weight: 600; font-variant-numeric: tabular-nums; }
`;

S['ha-control-switch'] = `
.switch .background { background-color: var(--cupertino-fill) !important; opacity: 1 !important; transition: background-color 0.28s ease !important; }
.switch[checked] .background { background-color: var(--control-switch-on-color) !important; }
.switch .button {
  background: #fff !important; color: rgb(var(--cupertino-gray)) !important;
  box-shadow: var(--cupertino-knob-shadow);
  transition: ${T('transform', 'bouncy')}, color 0.28s ease !important;
}
.switch[checked] .button { color: var(--control-switch-on-color) !important; }
.switch:not([disabled]):focus-visible { ${FOCUS} }
`;

// Schuivende thumb puur in CSS: :has() telt de opties (--n) en vindt de gekozen (--i).
const SEG_MAX = 8;
const segCount = Array.from({ length: SEG_MAX }, (_, k) => `.container:has(> .option:first-child:nth-last-child(${k + 1})) { --n: ${k + 1}; }`).join('\n');
const segIndex = Array.from({ length: SEG_MAX }, (_, k) => `.container:has(> .option.selected:nth-child(${k + 1})) { --i: ${k}; }`).join('\n');
S['ha-control-select'] = `
/* iOS segmented control met schuivende thumb */
:host(:not([vertical])) { --control-select-padding: 3px !important; }
.container::before { background: var(--cupertino-fill-3) !important; opacity: 1 !important; z-index: -2; }
:host(:not([vertical])) .container { --cupertino-seg-p: var(--control-select-padding); --p: var(--cupertino-seg-p); }
${segCount}
${segIndex}
:host(:not([vertical])) .container:has(> .option.selected)::after {
  content: ""; position: absolute; z-index: -1;
  top: var(--p); bottom: var(--p); inset-inline-start: var(--p);
  width: calc((100% - var(--p) * (var(--n, 1) + 1)) / var(--n, 1));
  transform: translateX(calc(var(--i, 0) * (100% + var(--p))));
  border-radius: var(--control-select-button-border-radius);
  background: var(--cupertino-segment-thumb);
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.12), 0 1px 1px rgba(0, 0, 0, 0.06), inset 0 0 0 0.5px rgba(255, 255, 255, 0.12);
  transition: ${T('transform', 'bouncy')};
}
:host(:not([vertical])) .container:dir(rtl)::after { transform: translateX(calc(var(--i, 0) * (-100% - var(--p)))); }
:host(:not([vertical])) .container:has(> .option:first-child:nth-last-child(-n + ${SEG_MAX})) .option::before { background: none !important; }
:host(:not([vertical])) .container:has(> .option:first-child:nth-last-child(-n + ${SEG_MAX})) .option.selected {
  color: color-mix(in srgb, var(--control-select-color) 72%, rgb(var(--cupertino-label)));
}
.option { transition: color 0.25s ease, scale var(--cupertino-bouncy-d) var(--cupertino-bouncy) !important; font-weight: 600; }
.option:active { scale: 0.94; }
.option:focus-visible { ${FOCUS} }
`;

S['ha-control-button'] = `
.button { transition: color 0.2s ease !important; font-weight: 600 !important; }
.button:focus-visible { ${FOCUS} }
`;
S['ha-control-number-buttons'] = `
.value { font-variant-numeric: tabular-nums; font-weight: 600; }
.container:focus-within .value:focus-visible { ${FOCUS} }
`;
S['ha-control-select-menu'] = `
.select-anchor { letter-spacing: 0 !important; font-weight: 500 !important; }
.select-anchor:focus-visible { ${FOCUS} }
`;

S['ha-button'] = `
/* Capsule-knoppen: filled / tinted / plain */
.button {
  border-radius: 9999px !important;
  letter-spacing: -0.005em;
  transition: background-color 0.2s ease, color 0.2s ease, opacity 0.2s ease !important;
}
.button:focus-visible { ${FOCUS} }
`;

S['ha-icon-button'] = `
ha-button::part(base) { border-radius: 50% !important; background-color: var(--cupertino-icon-bg, transparent); }
`;

S['ha-assist-chip'] = `
.container, .button { border-radius: 9999px !important; }
`;

/* ── Invoer ── */
S['ha-input'] = `
/* iOS grouped-veld: afgeronde vulling, geen onderlijn, accent-focusring */
wa-input::part(base) { border-radius: 12px !important; transition: box-shadow 0.2s ease, background-color 0.2s ease !important; }
:host([appearance="material"]) wa-input::part(base)::after { display: none !important; }
:host(:focus-within) wa-input::part(base) { box-shadow: 0 0 0 3px rgba(var(--cupertino-accent), 0.4); }
`;
S['ha-picker-field'] = `
.field { border-radius: 12px !important; transition: box-shadow 0.2s ease !important; }
.field::after { display: none !important; }
.field:focus-within { box-shadow: 0 0 0 3px rgba(var(--cupertino-accent), 0.4); }
`;

/* ── Menu's / popovers ── */
S['ha-dropdown'] = `
@keyframes cupertino-pop { from { opacity: 0; scale: 0.82; } to { opacity: 1; scale: 1; } }
@keyframes cupertino-unpop { from { opacity: 1; scale: 1; } to { opacity: 0; scale: 0.9; } }
#menu {
  border: none !important;
  border-radius: 16px !important;
  padding: 6px !important;
  ${glass('--cupertino-glass-thick')}
  color: var(--primary-text-color) !important;
  min-width: 180px;
}
#menu.show { animation: cupertino-pop var(--cupertino-snappy-d) var(--cupertino-snappy) !important; }
#menu.hide { animation: cupertino-unpop 140ms ease-in forwards !important; }
${REDUCED} { #menu.show, #menu.hide { animation-duration: 1ms !important; } }
`;
S['ha-dropdown-item'] = `
:host { border-radius: 10px !important; padding: 0.55em 0.85em !important; min-height: 36px; font-size: 15px; letter-spacing: -0.005em; }
:host(:focus-visible) { outline: none !important; background-color: rgba(var(--cupertino-accent), 0.16) !important; }
@media (hover: hover) { :host(:hover:not([disabled])) { background-color: var(--cupertino-fill-3) !important; } }
:host(:active) { background-color: var(--cupertino-fill) !important; }
@media (pointer: coarse) { :host { min-height: 44px; } }
`;
S['ha-tooltip'] = `
[part~="body"] { -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); font-weight: 500; }
`;

/* ── Dialogen ── */
S['wa-dialog'] = `
@keyframes cupertino-zoom-in { from { opacity: 0; scale: 0.92; } to { opacity: 1; scale: 1; } }
@keyframes cupertino-zoom-out { from { opacity: 1; scale: 1; } to { opacity: 0; scale: 0.95; } }
@keyframes cupertino-sheet-in { from { translate: 0 100%; } to { translate: 0 0; } }
@keyframes cupertino-sheet-out { from { translate: 0 var(--cupertino-sheet-y, 0px); } to { translate: 0 100%; } }
@keyframes cupertino-fade-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes cupertino-fade-out { from { opacity: 1; } to { opacity: 0; } }
.dialog { -webkit-backdrop-filter: var(--ha-dialog-surface-backdrop-filter, none); }
.dialog::backdrop { background-color: var(--cupertino-scrim) !important; -webkit-backdrop-filter: var(--ha-dialog-scrim-backdrop-filter, none); }
.dialog.show { animation: var(--cupertino-dialog-in, cupertino-zoom-in) var(--cupertino-spring-d) var(--cupertino-spring) !important; }
.dialog.hide { animation: var(--cupertino-dialog-out, cupertino-zoom-out) 220ms cubic-bezier(0.4, 0, 1, 1) forwards !important; }
.dialog.show::backdrop { animation: cupertino-fade-in 300ms ease !important; }
.dialog.hide::backdrop { animation: cupertino-fade-out 220ms ease forwards !important; }
${REDUCED} { .dialog.show, .dialog.hide, .dialog.show::backdrop, .dialog.hide::backdrop { animation-duration: 1ms !important; } }
`;

S['ha-dialog'] = `
wa-dialog { --show-duration: 280ms; --hide-duration: 180ms; }
/* Scrollen in de popup mag niet doorlopen naar de pagina (pull-to-refresh in Fully Kiosk / overscroll) */
.body { overscroll-behavior: contain; }
/* Telefoon: standaard-dialoog wordt een iOS-sheet (van onder, grabber, ronde bovenhoeken) */
@media (max-width: 600px) {
  :host([type="standard"]) { --ha-dialog-border-radius: var(--cupertino-radius-sheet) var(--cupertino-radius-sheet) 0 0; }
  :host([type="standard"]) wa-dialog {
    --full-width: 100vw; --width: 100vw;
    --cupertino-dialog-in: cupertino-sheet-in; --cupertino-dialog-out: cupertino-sheet-out;
  }
  :host([type="standard"]) wa-dialog::part(dialog) {
    min-height: var(--ha-dialog-min-height, 0px) !important;
    max-height: var(--ha-dialog-max-height, calc(100dvh - var(--safe-area-inset-top, 0px) - 12px)) !important;
    margin: auto 0 0 0 !important;
    max-width: 100vw !important;
    padding: 0 var(--safe-area-inset-right, 0px) var(--safe-area-inset-bottom, 0px) var(--safe-area-inset-left, 0px) !important;
    transform: none !important;
    border-radius: var(--cupertino-radius-sheet) var(--cupertino-radius-sheet) 0 0 !important;
  }
  :host([type="standard"]) wa-dialog::part(dialog)::before {
    content: ""; flex: none; align-self: center;
    width: 36px; height: 5px; border-radius: 3px; margin: 6px 0 -3px;
    background: var(--cupertino-label-3);
  }
}
.header-title { font-size: 17px !important; font-weight: 600 !important; letter-spacing: -0.01em; }
`;

S['ha-dialog-header'] = `
.header-bar { padding: 8px 12px 4px !important; gap: 4px; }
.header-title { font-size: 17px !important; font-weight: 600 !important; letter-spacing: -0.01em; height: auto !important; }
.header-subtitle { font-size: 13px !important; }
.header-navigation-icon, .header-action-items { --cupertino-icon-bg: var(--cupertino-fill-3); --ha-icon-button-size: 36px; --mdc-icon-size: 20px; gap: 8px; align-items: center; }
:host([show-border]) { border-bottom: 0.5px solid var(--cupertino-separator) !important; }
`;

S['ha-adaptive-dialog'] = `
ha-bottom-sheet { --ha-bottom-sheet-border-radius: var(--cupertino-radius-sheet) !important; }
`;
S['ha-bottom-sheet'] = `
wa-drawer::part(body) {
  -webkit-backdrop-filter: var(--ha-dialog-surface-backdrop-filter, none);
  box-shadow: var(--cupertino-rim), var(--cupertino-shadow-float);
}
.handle-wrapper .handle::after { width: 36px !important; height: 5px !important; border-radius: 3px !important; background: var(--cupertino-label-3) !important; }
`;
S['wa-drawer'] = `
/* Sheets en de mobiele zijbalk schuiven met een veer, zonder fade */
@keyframes cupertino-from-bottom { from { translate: 0 100%; } to { translate: 0 0; } }
@keyframes cupertino-from-start { from { translate: -100% 0; } to { translate: 0 0; } }
@keyframes cupertino-fade-in { from { opacity: 0; } to { opacity: 1; } }
.drawer { box-shadow: none !important; }
.drawer::backdrop { background-color: var(--cupertino-scrim) !important; }
.drawer.show.bottom { animation: cupertino-from-bottom var(--cupertino-spring-d) var(--cupertino-spring) !important; }
.drawer.hide.bottom { animation: cupertino-from-bottom 240ms cubic-bezier(0.4, 0, 1, 1) reverse forwards !important; }
.drawer.show.start:dir(ltr) { animation: cupertino-from-start var(--cupertino-spring-d) var(--cupertino-spring) !important; }
.drawer.hide.start:dir(ltr) { animation: cupertino-from-start 240ms cubic-bezier(0.4, 0, 1, 1) reverse forwards !important; }
.drawer.show::backdrop { animation: cupertino-fade-in 300ms ease !important; }
.drawer.hide::backdrop { animation: cupertino-fade-in 240ms ease reverse forwards !important; }
${REDUCED} { .drawer.show, .drawer.hide, .drawer.show::backdrop, .drawer.hide::backdrop { animation-duration: 1ms !important; } }
`;

/* ── Instellingen-pagina's ── */
const BAR_FADE = 'background: linear-gradient(to bottom, var(--cupertino-bg) 55%, transparent) !important;';
S['ha-top-app-bar-fixed'] = `
.top-app-bar { ${BAR_FADE} box-shadow: none !important; color: var(--primary-text-color) !important; padding-bottom: 10px; }
.title { font-size: 28px !important; font-weight: 700 !important; letter-spacing: -0.02em; }
:host([narrow]) .title { font-size: 22px !important; }
#navigation, #actions { --cupertino-icon-bg: transparent; }
`;
S['hass-subpage'] = `
.toolbar { ${BAR_FADE} box-shadow: none !important; border-bottom: none !important; color: var(--primary-text-color) !important; }
.main-title { font-size: 17px !important; font-weight: 600 !important; letter-spacing: -0.01em; }
`;
S['hass-tabs-subpage'] = `
.toolbar { background: transparent !important; border-bottom: none !important; }
#tabbar:not(.bottom-bar) { flex: 0 1 auto !important; margin-inline: auto; gap: 2px; padding: 4px; border-radius: 9999px; background: var(--cupertino-fill-3); }
#tabbar:not(.bottom-bar) ha-tab { --header-height: 32px; }
#tabbar a { text-decoration: none; border-radius: 9999px; }
/* Telefoon: zwevende glazen tabbalk (iOS 26) */
#tabbar.bottom-bar {
  left: 12px !important; right: 12px; width: auto !important;
  bottom: calc(8px + var(--safe-area-inset-bottom, 0px)) !important;
  padding: 4px !important; border-top: none !important; border-radius: 9999px;
  ${glass()}
}
#tabbar.bottom-bar ha-tab { --header-height: 52px; }
`;
S['ha-tab'] = `
:host { border-radius: 9999px; font-weight: 500; color: var(--secondary-text-color); transition: background-color 0.25s ease, color 0.25s ease; }
:host([active]) { background: var(--cupertino-segment-thumb); color: rgb(var(--cupertino-accent)); box-shadow: 0 3px 8px rgba(0, 0, 0, 0.1), 0 1px 1px rgba(0, 0, 0, 0.05); font-weight: 600; }
:host([narrow][active]) { background: var(--cupertino-fill-2); box-shadow: none; }
div { border-radius: 9999px; border: none !important; }
:host(:not([narrow])) div::before, :host(:not([narrow])) div::after { width: 14px !important; }
`;
S['ha-config-dashboard'] = `
/* Telefoon: inset-grouped lijsten i.p.v. randloze vlakken */
@media (max-width: 600px) {
  ha-card {
    border-radius: var(--cupertino-radius-card) !important; border-width: 0 !important;
    width: auto !important; margin-inline: 16px !important; padding-inline: 0 !important;
    box-shadow: var(--ha-card-box-shadow) !important;
  }
}
`;
S['ha-config-navigation-list'] = `
.icon-background { border-radius: 10px !important; padding: 7px !important; width: 22px !important; height: 22px !important; }
ha-list-item-button { position: relative; }
ha-list-item-button:not(:last-of-type)::after { content: ""; position: absolute; bottom: 0; inset-inline: 72px 0; height: 0.5px; background: var(--cupertino-separator); }
`;
S['ha-list-item-button'] = `
.headline { letter-spacing: -0.005em; }
:host(:focus-visible) .base { outline-color: rgba(var(--cupertino-accent), 0.6) !important; }
`;
S['ha-data-table'] = `
.mdc-data-table { border: none !important; border-radius: 0 !important; }
.mdc-data-table__header-cell { font-size: 13px !important; font-weight: 600 !important; color: var(--secondary-text-color) !important; }
.mdc-data-table__cell { font-variant-numeric: tabular-nums; }
.mdc-data-table__row ~ .mdc-data-table__row, .mdc-data-table__header-row { border-width: 0.5px !important; }
`;
S['ha-expansion-panel'] = `
.top { border-radius: 14px !important; }
:host([outlined]) { border-radius: 16px !important; border: 0.5px solid var(--cupertino-separator) !important; }
`;
S['ha-toast'] = `
/* Toast = glazen capsule die omhoog veert */
.toast {
  ${glass('--cupertino-glass-thick')}
  color: var(--primary-text-color) !important;
  border-radius: 24px !important;
  padding: 8px 10px 8px 20px !important;
  font-weight: 500; letter-spacing: -0.005em;
  transition: opacity 0.25s ease, ${T('transform', 'bouncy')} !important;
}
.supporting-text { color: var(--secondary-text-color) !important; }
.actions { color: rgb(var(--cupertino-accent)) !important; }
@media (width <= 450px), (height <= 500px) {
  .toast { min-width: calc(var(--safe-width) - 24px) !important; max-width: calc(var(--safe-width) - 24px) !important; }
}
`;

/* ── Derde partij: xiaomi-vacuum-map-card (robotstofzuiger-kaart) ──
   De kaart rendert alles in één shadow root en is volledig var-gestuurd; de
   subcomponenten (xvmc-*) staan in light DOM, dus één sheet volstaat. */
S['xiaomi-vacuum-map-card'] = `
ha-card {
  --map-card-primary-color: rgb(var(--cupertino-accent));
  --map-card-primary-text-color: #fff;
  --map-card-secondary-color: var(--cupertino-fill-3);
  --map-card-secondary-text-color: rgb(var(--cupertino-label));
  --map-card-tertiary-color: var(--cupertino-fill-4);
  --map-card-tertiary-text-color: rgb(var(--cupertino-label));
  --map-card-zoomer-background: var(--cupertino-fill-4);
  --map-card-small-radius: var(--cupertino-radius-control);
  --map-card-big-radius: 9999px;
  --map-card-ripple-color: transparent;
  --map-card-transitions-duration: 250ms;
  /* Kamers: chips zoals kaartpins; omlijning pas zichtbaar bij selectie */
  --map-card-room-icon-wrapper-size: 28px;
  --map-card-room-icon-size: 16px;
  --map-card-room-icon-background-color: rgba(var(--cupertino-bg-elevated-rgb), 0.9);
  --map-card-room-icon-color: rgb(var(--cupertino-label));
  --map-card-room-icon-color-selected: #fff;
  --map-card-room-label-color: rgb(var(--cupertino-label));
  --map-card-room-label-color-selected: rgb(var(--cupertino-label));
  --map-card-room-label-font-size: 10px;
  --map-card-room-outline-line-color: transparent;
  --map-card-room-outline-line-color-selected: rgb(var(--cupertino-accent));
  --map-card-room-outline-fill-color-selected: rgba(var(--cupertino-accent), 0.22);
  --map-card-room-outline-line-width: 2px;
  --map-card-room-outline-line-segment-gap: 0px;
  /* Vooraf gedefinieerde zones/punten: zelfde taal */
  --map-card-predefined-rectangle-icon-wrapper-size: 28px;
  --map-card-predefined-rectangle-icon-size: 16px;
  --map-card-predefined-rectangle-icon-background-color: rgba(var(--cupertino-bg-elevated-rgb), 0.9);
  --map-card-predefined-rectangle-icon-color-selected: #fff;
  --map-card-predefined-rectangle-label-color-selected: rgb(var(--cupertino-label));
  --map-card-predefined-rectangle-label-font-size: 10px;
  --map-card-predefined-rectangle-line-color: rgba(var(--cupertino-accent), 0.45);
  --map-card-predefined-rectangle-line-color-selected: rgb(var(--cupertino-accent));
  --map-card-predefined-rectangle-fill-color-selected: rgba(var(--cupertino-accent), 0.22);
  --map-card-predefined-rectangle-line-width: 2px;
  --map-card-predefined-rectangle-line-segment-gap: 0px;
  --map-card-predefined-point-icon-wrapper-size: 28px;
  --map-card-predefined-point-icon-size: 16px;
  --map-card-predefined-point-icon-background-color: rgba(var(--cupertino-bg-elevated-rgb), 0.9);
  --map-card-predefined-point-icon-color-selected: #fff;
  --map-card-predefined-point-label-color-selected: rgb(var(--cupertino-label));
  --map-card-predefined-point-label-font-size: 10px;
  /* Handmatige zone / pin / pad */
  --map-card-manual-rectangle-line-color: rgb(var(--cupertino-accent));
  --map-card-manual-rectangle-line-color-selected: rgb(var(--cupertino-accent));
  --map-card-manual-rectangle-fill-color: rgba(var(--cupertino-accent), 0.18);
  --map-card-manual-rectangle-fill-color-selected: rgba(var(--cupertino-accent), 0.28);
  --map-card-manual-rectangle-line-width: 2px;
  --map-card-manual-rectangle-line-segment-gap: 0px;
  --map-card-manual-rectangle-description-color: rgb(var(--cupertino-label));
  --map-card-manual-rectangle-delete-circle-fill-color: rgb(var(--cupertino-bg-elevated-rgb));
  --map-card-manual-rectangle-delete-circle-line-color: var(--cupertino-separator);
  --map-card-manual-rectangle-delete-icon-color: rgb(var(--cupertino-red));
  --map-card-manual-rectangle-resize-circle-fill-color: rgb(var(--cupertino-bg-elevated-rgb));
  --map-card-manual-rectangle-resize-circle-line-color: var(--cupertino-separator);
  --map-card-manual-rectangle-resize-icon-color: rgb(var(--cupertino-accent));
  --map-card-manual-point-line-color: #fff;
  --map-card-manual-point-fill-color: rgb(var(--cupertino-accent));
  --map-card-manual-point-line-width: 2px;
  --map-card-manual-point-radius: 7px;
  --map-card-manual-path-line-color: rgb(var(--cupertino-accent));
  --map-card-manual-path-line-width: 2px;
  --map-card-manual-path-point-line-color: #fff;
  --map-card-manual-path-point-fill-color: rgb(var(--cupertino-accent));
  --map-card-toast-successful-icon-color: rgb(var(--cupertino-green));
  --map-card-toast-unsuccessful-icon-color: rgb(var(--cupertino-red));
}
/* Kaart als verzonken "well" in het glas, concentrisch met de kaart-radius.
   Bewust clip-path i.p.v. margin: de kaart meet z'n schaal één keer bij het laden
   van de afbeelding (img.width); een later geladen sheet mag die breedte niet
   veranderen, anders staan chips en zones naast de plattegrond. */
.map-wrapper { clip-path: inset(12px 12px 0 12px round var(--cupertino-radius-control)); }
.map-wrapper::after {
  content: ""; position: absolute; inset: 12px 12px 0; border-radius: var(--cupertino-radius-control); pointer-events: none;
  box-shadow: inset 0 0 0 0.5px var(--cupertino-separator), inset 0 1px 4px rgba(0, 0, 0, 0.08);
}
.room-outline, .predefined-rectangle, .manual-rectangle { stroke-linejoin: round; stroke-linecap: round; }
@media (hover: hover) { .room-wrapper:not(.selected) > .room-outline:hover { fill: rgba(var(--cupertino-label), 0.08); } }
.map-icon-wrapper {
  border-radius: 50% !important;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.12), 0 1px 4px rgba(0, 0, 0, 0.28);
}
/* Label op vaste schermafstand onder de chip (config-offset is 35 kaart-px), met halo */
.label-text {
  font-weight: 600; letter-spacing: -0.01em;
  paint-order: stroke fill; stroke: rgba(var(--cupertino-bg-elevated-rgb), 0.9);
  stroke-width: calc(3px / var(--map-scale)); stroke-linejoin: round;
  transform: translateY(calc(23px / var(--map-scale) - 35px));
}
/* Zwevende glas-knoppen op de kaart */
.map-zoom-icons, .standalone-icon-on-map {
  border-radius: 9999px;
  background: var(--cupertino-glass-thick);
  -webkit-backdrop-filter: var(--cupertino-blur); backdrop-filter: var(--cupertino-blur);
  box-shadow: var(--cupertino-rim), 0 2px 10px rgba(0, 0, 0, 0.14);
  color: rgb(var(--cupertino-label)); --mdc-icon-size: 20px;
}
.standalone-icon-on-map { margin: 20px 20px 0 0; }
.map-zoom-icons { margin: 0 20px 8px 0; }
.map-zoom-icons-main { background: transparent; color: inherit; border-radius: 0; }
/* Bediening */
.controls-wrapper { margin: 12px; gap: 12px; }
.dropdown-menu-button-button { width: 44px; height: 44px; background-color: rgba(var(--cupertino-accent), 0.15); color: rgb(var(--cupertino-accent)); }
.dropdown-icon * .dropdown-menu-button-button { color: inherit; }
.dropdown-menu-button-text, .dropdown-menu-entry-text { line-height: 44px; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; }
.map-actions-item, .single-icon { width: 44px; height: 44px; font-weight: 600; font-variant-numeric: tabular-nums; }
.map-actions-item.main { box-shadow: 0 2px 8px rgba(var(--cupertino-accent), 0.35); }
.icons-list { gap: 2px; padding: 0 4px; }
/* Menu-items: het glas komt van ha-dropdown zelf */
.dropdown-menu-entry-button-wrapper, .dropdown-menu-entry-button { background-color: transparent; }
.dropdown-menu-entry-button { width: 44px; height: 44px; }
.dropdown-menu-entry-text { font-weight: 500; }
.dropdown-menu-entry.selected, .dropdown-menu-entry-button.selected { background-color: transparent; color: rgb(var(--cupertino-accent)); }
.dropdown-menu-entry.selected .dropdown-menu-entry-text { font-weight: 600; }
/* Tegels */
.tiles-wrapper { gap: 6px; }
.tile-title { font-size: 12px; font-weight: 500; color: var(--cupertino-label-2); }
.tile-icon { --mdc-icon-size: 18px; color: var(--cupertino-label-2); }
.tile-value { font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -0.01em; }
.toast-text { font-size: 15px; font-weight: 500; }
`;

G.styles = S;

/* ───────────────────────────── Engine ────────────────────────────────────── */
const sheetFor = (tag) => {
  let sh = G.sheets.get(tag);
  if (!sh) G.sheets.set(tag, (sh = new CSSStyleSheet()));
  return sh;
};
// Sheets in-place bijwerken (hot-reload); verdwenen tags leegmaken.
for (const [tag, sh] of G.sheets) if (!(tag in S) && tag !== ':global') sh.replaceSync('');
for (const [tag, css] of Object.entries(S)) sheetFor(tag).replaceSync(css);
sheetFor(':global').replaceSync(GLOBAL);
if (!document.adoptedStyleSheets.includes(sheetFor(':global'))) {
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheetFor(':global')];
}

// Listeners die op elke instantie van een component horen: tag → (element) => void.
G.bind = {};
G.adopt = (host, root = host.shadowRoot) => {
  if (!root) return;
  const bind = G.bind[host.localName];
  if (bind && !host.__cupertinoBound) {
    host.__cupertinoBound = true;
    bind(host);
  }
  const sh = G.sheets.get(host.localName);
  if (sh && !root.adoptedStyleSheets.includes(sh)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sh];
};

// Loopt door alle (open) shadow roots; nodig omdat de module ná het renderen
// kan laden (extra_module_url is async) en voor hot-reload.
G.sweep = (root = document) => {
  for (const el of root.querySelectorAll('*')) {
    if (el.shadowRoot) {
      G.adopt(el);
      G.sweep(el.shadowRoot);
    }
  }
};

// Eénmalige hook: elk nieuw shadow root krijgt z'n sheet. Microtask, zodat Lit
// eerst z'n eigen adoptedStyleSheets kan zetten (die overschrijft de lijst).
if (!G.hooked) {
  G.hooked = true;
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = attach.call(this, init);
    queueMicrotask(() => window.__cupertino.adopt(this, root));
    return root;
  };
}

/* ── Gating op thema + handmatige schakelaars + perf-tier ── */
const html = document.documentElement;
const ANDROID = /Android/i.test(navigator.userAgent);

G.refresh = () => {
  const cs = getComputedStyle(html);
  const v = (n) => cs.getPropertyValue(n).trim().replace(/['"]/g, '');
  // De marker-var komt uit het thema zelf: actief ⟺ de Cupertino-vars staan echt op <html>.
  const active = v('--cupertino-theme') === '1';
  if (active !== G.active) {
    G.active = active;
    for (const sh of G.sheets.values()) sh.disabled = !active;
  }
  const set = (attr, val) => (val && active ? html.getAttribute(attr) !== val && html.setAttribute(attr, val) : html.hasAttribute(attr) && html.removeAttribute(attr));
  set('cupertino-transparency', v('--cupertino-transparency') === 'reduced' ? 'reduced' : '');
  set('cupertino-motion', v('--cupertino-motion') === 'reduced' ? 'reduced' : '');
  let tier = '';
  try {
    tier = localStorage.getItem('cupertinoPerf') || '';
  } catch {}
  G.forced = !!tier;
  G.tier = tier || G.autoTier || (ANDROID ? 'lite' : 'full');
  set('cupertino-perf', G.tier === 'full' ? '' : G.tier);
};

if (!G.observer) {
  // HA zet theme-vars als inline style op <html>; dat is ons signaal.
  G.observer = new MutationObserver(() => window.__cupertino.refresh());
  G.observer.observe(html, { attributes: true, attributeFilter: ['style'] });
  window.addEventListener('location-changed', () => (window.requestIdleCallback || setTimeout)(() => window.__cupertino.sweep()));
}

/* ── Adaptieve perf-fallback ──
   Meet frametijden tijdens scrollen; drie keer op rij traag én duidelijk trager dan
   dezelfde pagina in rust → stap omlaag (full → lite → solid), tot de volgende reload.
   De rustmeting vangt schermen die zelf op 30 fps begrensd zijn (energiebesparing).
   ponytail: simpele gemiddelde-frametijd-heuristiek; vervang door
   PerformanceObserver('long-animation-frame') als dit te grof blijkt. */
G.frameTime = (n) =>
  new Promise((done) => {
    let start = 0, last = 0, i = 0;
    const step = (t) => {
      if (last && t - last > 250) return done(0); // tab-switch o.i.d. → meting weggooien
      start ||= t;
      last = t;
      if (i++ < n) requestAnimationFrame(step);
      else done((t - start) / n);
    };
    requestAnimationFrame(step);
  });
G.probe = async () => {
  // Klaar: tier geforceerd, vijf keer vlot gemeten, of het scherm zelf is de rem.
  if (G.probing || !G.active || G.forced || G.smooth >= 5 || G.tier === 'solid' || document.visibilityState !== 'visible') return;
  G.probing = true;
  const busy = await G.frameTime(45);
  if (busy > 26) G.slow = (G.slow || 0) + 1;
  else if (busy) {
    G.slow = 0;
    G.smooth = (G.smooth || 0) + 1;
  }
  if (G.slow >= 3) {
    G.slow = 0;
    await new Promise((r) => setTimeout(r, 1000));
    const idle = await G.frameTime(20);
    if (idle && busy > idle * 1.3) {
      G.autoTier = G.tier === 'full' ? 'lite' : 'solid';
      console.info(`[cupertino] trage frames → materiaal-tier "${G.autoTier}"`);
      G.refresh();
    } else if (idle) G.smooth = 5;
  }
  G.probing = false;
};

/* ───────────────────────────── Press-feedback ────────────────────────────── */
// Schaal-dip bij indrukken, veer terug bij loslaten. Het "klikbare ding" = het
// buitenste element (in de composed path) dat nog cursor:pointer heeft; vult
// dat (bijna) de hele kaart, dan beweegt de kaart mee.
const NO_GESTURE = 'input, textarea, select, [contenteditable], ha-control-select, ha-map, ha-code-editor, canvas';
const NO_PRESS =
  NO_GESTURE +
  ', ha-slider, ha-control-slider, ha-control-circular-slider, ha-switch, ha-control-switch, ha-chart-base, video, [role="slider"], .handle, ha-sortable [draggable="true"], ha-tile-icon';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

G.pressTarget = (path) => {
  if (!(path[0] instanceof Element) || getComputedStyle(path[0]).cursor !== 'pointer') return null;
  let root = null, card = null, past = false; // past = voorbij het klikbare ding
  for (let i = 0; i < path.length && i < 40; i++) {
    const n = path[i];
    if (!(n instanceof Element)) continue;
    const tag = n.localName;
    if (tag === 'hui-card-edit-mode' || tag === 'hui-dialog-edit-card') return null;
    if (!past) {
      if (n.matches(NO_PRESS)) return null;
      if (tag !== 'slot') {
        const cs = getComputedStyle(n);
        if (cs.cursor !== 'pointer') past = !!root;
        else if (cs.display !== 'contents') root = n;
      }
    }
    if (!past) continue;
    // zoek alleen nog de omhullende kaart
    if (tag === 'ha-card') {
      card = n;
      break;
    }
    if (tag === 'hui-card' || tag === 'hui-section' || tag === 'ha-dialog') break;
  }
  if (!root) return null;
  const r = root.getBoundingClientRect();
  if (!r.width || r.width * r.height > innerWidth * innerHeight * 0.5) return null;
  if (card) {
    const c = card.getBoundingClientRect();
    if (r.width * r.height >= c.width * c.height * 0.8) return card;
  }
  return root;
};

G.press = (el) => {
  const r = el.getBoundingClientRect();
  const s = Math.min(Math.max(1 - 7 / Math.max(r.width, r.height), 0.9), 0.985);
  const a = el.animate([{ scale: s }], { duration: 130, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'forwards' });
  return { el, s, a };
};

// Zoekt het doel bij een pointerdown en drukt het in; laat het pad daarna los (DOM-lek).
G.begin = (p) => {
  const el = G.pressTarget(p.path);
  p.path = null;
  return el && Object.assign(p, G.press(el));
};

G.release = (p, instant) => {
  if (!p || p.done) return;
  p.done = true;
  clearTimeout(p.timer);
  G.current = null;
  const back = () => {
    p.el.animate([{ scale: p.s }, { scale: 1 }], { duration: BOUNCY.ms, easing: BOUNCY.easing });
    p.a.cancel();
  };
  if (p.a) {
    if (instant || p.a.playState === 'finished') back();
    else p.a.finished.then(back, () => {});
  } else if (!instant) {
    // tik korter dan de vertraging: toch de volledige dip, ná HA's eigen handlers
    requestAnimationFrame(() => G.begin(p) && p.a.finished.then(back, () => {}));
  }
};

G.onDown = (e) => {
  if (!G.active || !e.isPrimary || e.button > 0 || reduceMotion.matches || html.hasAttribute('cupertino-motion')) return;
  G.release(G.current, true);
  // Perf: het doel bepalen kost getComputedStyle-calls (= geforceerde style-recalc op
  // een grote pagina). Niet synchroon in de capture-fase vóór HA's eigen handlers,
  // maar pas in de volgende frame — de actie zelf wacht dan nergens op.
  const p = (G.current = { path: e.composedPath(), x: e.clientX, y: e.clientY });
  const start = () => {
    if (!p.done && !G.begin(p)) G.release(p, true);
  };
  // Touch: heel even wachten, zodat een beginnende scroll geen flits geeft.
  if (e.pointerType === 'touch') p.timer = setTimeout(start, 70);
  else requestAnimationFrame(start);
};
G.onMove = (e) => {
  const p = G.current;
  if (p && !p.done && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) G.release(p, !p.a);
  if (G.glowOK) G.glow(e);
};
G.onUp = () => G.release(G.current);
G.onCancel = () => G.release(G.current, true);
G.onScroll = () => {
  G.release(G.current, true);
  G.probe();
};

/* ── Specular highlight (alleen muis/trackpad; rAF-throttled, 1 element) ── */
G.glowOK = matchMedia('(hover: hover) and (pointer: fine)').matches;
G.glow = (e) => {
  if (!G.active || e.pointerType !== 'mouse') return;
  G.glowCard = e.composedPath().find((n) => n.localName === 'ha-card');
  G.glowXY = [e.clientX, e.clientY];
  if (G.glowRaf) return;
  G.glowRaf = requestAnimationFrame(() => {
    G.glowRaf = 0;
    const card = G.glowCard;
    if (G.glowEl && G.glowEl !== card) G.glowEl.removeAttribute('cupertino-glow');
    G.glowEl = card;
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--cupertino-mx', `${G.glowXY[0] - r.left}px`);
    card.style.setProperty('--cupertino-my', `${G.glowXY[1] - r.top}px`);
    card.setAttribute('cupertino-glow', '');
  });
};

/* ── Sliders in een bottom sheet ──
   ha-bottom-sheet start z'n veeg-omlaag-om-te-sluiten op elke touchstart in de
   sheet. Een thermostaat-/helderheidsslider omlaag slepen sluit dan de popup.
   Fix: touchstart van bedieningselementen niet laten doorbubbelen naar de sheet
   (de slider zelf werkt op pointer-events en merkt hier niets van). Ongegate: dit
   is een bugfix, geen stijl. */
const DRAG_CONTROLS =
  'ha-control-circular-slider, ha-control-slider, ha-slider, ha-control-switch, round-slider, mushroom-slider, input[type="range"], [role="slider"], .bubble-range-slider';
G.onTouchStart = (e) => {
  const path = e.composedPath();
  let ctl = null, sheet = false;
  for (const n of path) {
    if (!(n instanceof Element)) continue;
    if (!ctl && n.matches(DRAG_CONTROLS)) ctl = n;
    if (n.localName === 'ha-bottom-sheet' || n.localName === 'wa-drawer') {
      sheet = true;
      break;
    }
  }
  if (ctl && sheet) ctl.addEventListener('touchstart', (ev) => ev.stopPropagation(), { once: true });
};

if (!G.listening) {
  G.listening = true;
  const on = (type, fn) => window.addEventListener(type, (e) => window.__cupertino[fn](e), { capture: true, passive: true });
  on('pointerdown', 'onDown');
  on('pointermove', 'onMove');
  on('pointerup', 'onUp');
  on('pointercancel', 'onCancel');
  on('scroll', 'onScroll');
  on('blur', 'onCancel');
  on('touchstart', 'onTouchStart');
  on('touchstart', 'sheetStart');
  on('touchend', 'sheetEnd');
  on('touchcancel', 'sheetEnd');
}

/* ── Eigen waarde tijdelijk laten winnen van de state ── */
const HOLD_MS = 5000;
const hold = (el, h, expired) => {
  el.__hold = h;
  setTimeout(() => {
    if (el.__hold !== h) return;
    el.__hold = null;
    expired();
  }, HOLD_MS);
};

/* ── Entity-toggle houdt z'n nieuwe stand vast ──
   ha-entity-toggle zet de switch bij élke stateObj-update terug op de werkelijke
   state. Een lichtgroep stuurt bij uitzetten eerst attribuut-updates (state nog
   "on") → de switch veert halverwege terug en springt pas later om. Fix: na een
   tik de gekozen stand max. 5 s vasthouden tot de state hem inhaalt. Mislukt de
   actie, dan zet HA's eigen 2s-revert hem gewoon terug (die raakt stateObj niet). */
customElements.whenDefined('ha-entity-toggle').then((C) => {
  const p = C.prototype;
  if (p.__cupertinoHold) return;
  p.__cupertinoHold = true;
  const call = p._callService;
  p._callService = function (on) {
    hold(this, { on }, () => this.requestUpdate('stateObj')); // daarna de werkelijke stand tonen
    return call.call(this, on);
  };
  const will = p.willUpdate;
  p.willUpdate = function (changed) {
    will.call(this, changed);
    const h = this.__hold;
    if (!h || !changed.has('stateObj')) return;
    if (this._isOn === h.on) this.__hold = null;
    else this._isOn = h.on;
  };
});

/* ── Sliders houden de losgelaten waarde vast (optimistic UI) ──
   Tile-features (helderheid, positie, volume…) leiden .value af uit de state. Na
   loslaten komen er eerst nog updates met de oude waarde binnen → de slider springt
   terug en pas later naar de nieuwe stand. Fix: na een eigen value-changed die
   waarde max. 5 s vasthouden tot de state hem (±1) inhaalt. */
customElements.whenDefined('ha-control-slider').then((C) => {
  const p = C.prototype;
  if (p.__cupertinoHold) return;
  p.__cupertinoHold = true;
  const d = Object.getOwnPropertyDescriptor(p, 'value');
  if (!d?.set) return;
  Object.defineProperty(p, 'value', {
    ...d,
    set(v) {
      const h = this.__hold;
      if (h) {
        if (v == null || Math.abs(v - h.v) <= 1) this.__hold = null;
        else {
          h.real = v;
          v = h.v;
        }
      }
      d.set.call(this, v);
    },
  });
});
G.bind['ha-control-slider'] = (el) => {
  // Nieuwe interactie → eigen waarden niet tegenhouden.
  const free = () => (el.__hold = null);
  el.addEventListener('pointerdown', free);
  el.addEventListener('keydown', free);
  el.addEventListener('value-changed', (e) => {
    if (e.target !== el || typeof e.detail?.value !== 'number') return;
    const h = { v: e.detail.value };
    // Lit zet een gelijke waarde niet opnieuw: een tegengehouden waarde zelf nazetten.
    hold(el, h, () => 'real' in h && (el.value = h.real));
  });
};

/* ── Tegel-percentage loopt mee met de slider ──
   De tegeltekst ("39%") komt uit de state en liep dus achter bij slepen. Tijdens
   slepen toont de tegel de slider-waarde; na loslaten tot de state die waarde meldt
   (max. 5 s). Events komen composed langs de tegel → capture-listeners op de host. */
const liveFmt = (s, v) => `${Math.round(v)}${s.unit === '%' ? '%' : s.unit ? ' ' + s.unit : ''}`;
G.applyLive = (tile) => {
  const span = tile.shadowRoot?.querySelector('ha-tile-info span[slot="secondary"]');
  if (!span) return;
  const sd = span.querySelector('state-display');
  let o = span.querySelector('.cupertino-live');
  const l = tile.__live;
  if (l && sd && performance.now() < l.until && sd.textContent.trim() !== l.txt) {
    if (!o) {
      o = document.createElement('span');
      o.className = 'cupertino-live';
      o.style.fontVariantNumeric = 'tabular-nums';
      span.prepend(o);
    }
    o.textContent = l.txt;
    sd.style.display = 'none';
    clearTimeout(tile.__liveT);
    if (l.until !== Infinity) tile.__liveT = setTimeout(() => G.applyLive(tile), l.until - performance.now() + 20);
    return;
  }
  tile.__live = null;
  o?.remove();
  if (sd) sd.style.display = '';
};
customElements.whenDefined('hui-tile-card').then((C) => {
  const p = C.prototype;
  if (p.__cupertinoLive) return;
  p.__cupertinoLive = true;
  const upd = p.updated;
  p.updated = function (changed) {
    upd?.call(this, changed);
    if (this.__live) G.applyLive(this);
  };
});

const onLive = (tile, e, done) => {
  const s = e.composedPath()[0];
  if (s?.localName !== 'ha-control-slider') return;
  const v = e.detail?.value;
  if (typeof v === 'number') tile.__live = { txt: liveFmt(s, v), until: done ? performance.now() + HOLD_MS : Infinity };
  else if (tile.__live) tile.__live.until = performance.now() + HOLD_MS; // sleep zonder nieuwe waarde afgelopen
  G.applyLive(tile);
};
G.bind['hui-tile-card'] = (el) => {
  el.addEventListener('slider-moved', (e) => onLive(el, e, false), true);
  el.addEventListener('value-changed', (e) => onLive(el, e, true), true);
};

/* ── Sheet: veeg omlaag om te sluiten (telefoon) ──
   Standaard-dialogen (o.a. browser_mod-popups) zijn op ≤600px een iOS-sheet met
   greepje, maar konden niet weggeveegd worden. Touch-events (geen pointer-events):
   een veeg die de browser als scroll claimt geeft anders pointercancel.
   Sleep start overal waar niets meer omhoog kan scrollen; nooit vanaf sliders/bediening.
   Los > 110px of snelle veeg → sluiten. */
const NO_SHEET_DRAG = `${DRAG_CONTROLS}, ${NO_GESTURE}`;
G.sheetStart = (e) => {
  if (!G.active || innerWidth > 600 || e.touches.length !== 1) return;
  const path = e.composedPath();
  const hd = path.find((n) => n.localName === 'ha-dialog' && n.getAttribute?.('type') === 'standard');
  const wd = hd?.shadowRoot?.querySelector('wa-dialog');
  const panel = wd?.shadowRoot?.querySelector('[part~="dialog"]');
  if (!panel || !path.includes(panel)) return;
  if (path.some((n) => n instanceof Element && n.matches(NO_SHEET_DRAG))) return;
  if (path.slice(0, path.indexOf(panel)).some((n) => n.scrollTop > 0)) return; // ook geneste lijsten
  const t = e.touches[0];
  G.sheet = { wd, panel, y0: t.clientY, x0: t.clientX, t0: performance.now(), dy: 0, drag: false };
};
G.sheetMove = (e) => {
  const s = G.sheet;
  if (!s) return;
  const t = e.touches[0], dy = t.clientY - s.y0, dx = t.clientX - s.x0;
  if (!s.drag) {
    if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
    // omhoog of zijwaarts = gewoon scrollen
    if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) return (G.sheet = null);
    s.drag = true;
    s.panel.style.transition = 'none';
  }
  e.preventDefault();
  s.dy = Math.max(0, dy);
  s.panel.style.translate = `0 ${s.dy}px`;
};
G.sheetEnd = () => {
  const s = G.sheet;
  G.sheet = null;
  if (!s) return;
  const fast = s.dy / Math.max(1, performance.now() - s.t0) > 0.6;
  if (!s.drag) {
    // tik op het greepje = sluiten
    if (s.y0 - s.panel.getBoundingClientRect().top < 20) s.wd.requestClose?.(s.wd.dialog);
    return;
  }
  const settle = () => {
    s.panel.style.transition = T('translate');
    s.panel.style.translate = '';
    s.panel.style.removeProperty('--cupertino-sheet-y');
    setTimeout(() => (s.panel.style.transition = ''), SPRING.ms);
  };
  if (s.dy > 110 || (fast && s.dy > 30)) {
    // De sluit-animatie vertrekt vanaf de sleepstand; weigert de dialoog te sluiten, dan veert hij terug.
    s.panel.style.setProperty('--cupertino-sheet-y', `${s.dy}px`);
    Promise.resolve(s.wd.requestClose?.(s.wd.dialog)).then(settle);
  } else settle();
};
// Niet-passief, dus alleen op dialogen: op window remt dit al het scrollen.
G.bind['ha-dialog'] = (el) =>
  el.addEventListener('touchmove', (e) => window.__cupertino.sheetMove(e), { capture: true, passive: false });

// Geregistreerde <length>-props: goedkoop (erven niet) en `0` zonder eenheid
// (HA zet soms --control-select-padding: 0) valt netjes terug op 0px.
for (const n of ['--cupertino-mx', '--cupertino-my', '--cupertino-seg-p']) {
  try {
    CSS.registerProperty({ name: n, syntax: '<length>', inherits: false, initialValue: '0px' });
  } catch {}
}

G.active = undefined;
G.refresh();
G.sweep();
if (G.gen === 1) console.info(`%c Cupertino %c ${G.version} `, 'background:#007AFF;color:#fff;border-radius:6px 0 0 6px;padding:2px 4px', 'background:#1c1c1e;color:#fff;border-radius:0 6px 6px 0;padding:2px 4px');
