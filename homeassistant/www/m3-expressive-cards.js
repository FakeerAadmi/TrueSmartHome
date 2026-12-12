/**
 * AirSync × Material 3 Expressive Cards for Home Assistant (v2.0)
 * Components:
 *   1. custom:m3-expressive-card     - 7/9-sided cookies, 4-leaf clover, 8-petal flower, arch, squircle + RotatingIcon
 *   2. custom:m3-segmented-list      - AirSync RoundedCardContainer (24px outer / 6px inner, auto-hides missing entities)
 *   3. custom:m3-segmented-buttons   - Connected pill bar (9999px outer / 6px inner)
 *   4. custom:m3-floating-toolbar    - AirSync frosted floating bottom dock for instant view switching
 */

function generateScallopPath(lobes, innerR, outerR) {
  const pts = [];
  const steps = lobes * 2;
  for (let i = 0; i < steps; i++) {
    const angle = (i * Math.PI * 2) / steps - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push([0.5 + r * Math.cos(angle), 0.5 + r * Math.sin(angle)]);
  }
  let d = "";
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const mid1 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
    const mid2 = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
    if (i === 0) d += `M ${mid1[0].toFixed(4)} ${mid1[1].toFixed(4)} `;
    d += `Q ${p1[0].toFixed(4)} ${p1[1].toFixed(4)} ${mid2[0].toFixed(4)} ${mid2[1].toFixed(4)} `;
  }
  return d + "Z";
}

const SHAPE_PATHS = {
  "cookie-7": generateScallopPath(7, 0.37, 0.50),
  "cookie-9": generateScallopPath(9, 0.39, 0.50),
  "clover-4": generateScallopPath(4, 0.31, 0.52),
  "flower-8": generateScallopPath(8, 0.35, 0.50),
  "squircle": "M 0.5 0 C 0.88 0 1 0.12 1 0.5 C 1 0.88 0.88 1 0.5 1 C 0.12 1 0 0.88 0 0.5 C 0 0.12 0.12 0 0.5 0 Z",
  "arch": "M 0.04 0.5 C 0.04 0.15 0.22 0.02 0.5 0.02 C 0.78 0.02 0.96 0.15 0.96 0.5 L 0.96 0.84 C 0.96 0.94 0.90 0.98 0.80 0.98 L 0.20 0.98 C 0.10 0.98 0.04 0.94 0.04 0.84 Z"
};

const COLOR_MAP = {
  primary: { bg: "var(--md-sys-color-primary-container, rgba(168,199,250,0.22))", fg: "var(--md-sys-color-on-primary-container, #A8C7FA)" },
  secondary: { bg: "var(--md-sys-color-secondary-container, rgba(194,231,255,0.20))", fg: "var(--md-sys-color-on-secondary-container, #C2E7FF)" },
  tertiary: { bg: "var(--md-sys-color-tertiary-container, rgba(215,186,251,0.22))", fg: "var(--md-sys-color-on-tertiary-container, #E8DEF8)" },
  amber: { bg: "rgba(255, 193, 7, 0.20)", fg: "#FFD54F" },
  green: { bg: "rgba(76, 175, 80, 0.22)", fg: "#81C784" },
  cyan: { bg: "rgba(0, 188, 212, 0.22)", fg: "#4DD0E1" },
  orange: { bg: "rgba(255, 112, 67, 0.22)", fg: "#FF8A65" },
  purple: { bg: "rgba(171, 71, 188, 0.22)", fg: "#CE93D8" },
  indigo: { bg: "rgba(92, 107, 192, 0.24)", fg: "#9FA8DA" },
  teal: { bg: "rgba(38, 166, 154, 0.22)", fg: "#80CBC4" }
};

function runTapAction(el, hass, config, defaultEntity) {
  const actionObj = config.tap_action || { action: "more-info" };
  const action = actionObj.action || "more-info";
  const eid = config.entity || defaultEntity;

  if (action === "toggle" && eid) {
    hass.callService("homeassistant", "toggle", { entity_id: eid });
  } else if (action === "navigate" && actionObj.navigation_path) {
    history.pushState(null, "", actionObj.navigation_path);
    window.dispatchEvent(new CustomEvent("location-changed"));
  } else if (action === "call-service" && actionObj.service) {
    const [domain, service] = actionObj.service.split(".");
    hass.callService(domain, service, actionObj.data || {}, actionObj.target);
  } else if (eid) {
    el.dispatchEvent(new CustomEvent("hass-more-info", {
      bubbles: true,
      composed: true,
      detail: { entityId: eid }
    }));
  }
}

/* =========================================================================
   1. M3 EXPRESSIVE CARD (Cookies, Clovers, Flowers, Arches + RotatingIcon)
   ========================================================================= */
class M3ExpressiveCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._hass = null;
    this._uid = "m3c_" + Math.random().toString(36).slice(2, 9);
  }

  setConfig(config) {
    if (!config.entity) throw new Error("Please define an entity");
    this._config = {
      variant: "tile",
      shape: "cookie-7",
      active_shape: "clover-4",
      color: "primary",
      ...config
    };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._updateState();
  }

  getCardSize() { return this._config.variant === "cookie" ? 2 : 1; }

  _isActive(stateObj) {
    if (!stateObj) return false;
    const s = String(stateObj.state).toLowerCase();
    return ["on", "cleaning", "cool", "dry", "fan_only", "auto", "playing", "home", "open"].includes(s);
  }

  _formatState(stateObj) {
    if (!stateObj) return "Not synced";
    const eid = this._config.entity || "";
    if (eid.startsWith("script.") || eid.startsWith("button.")) {
      return this._config.subtitle || "Tap to run";
    }
    const s = stateObj.state;
    if (s === "unknown") return "Not synced";
    if (s === "unavailable") return "Offline";
    const uom = stateObj.attributes?.unit_of_measurement;
    if (uom) return uom === "₹" ? `₹${s}` : `${s} ${uom}`;
    return s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ");
  }

  _render() {
    const c = this._config;
    const palette = COLOR_MAP[c.color] || COLOR_MAP.primary;
    const shapePath = SHAPE_PATHS[c.shape] || SHAPE_PATHS["cookie-7"];
    const activePath = SHAPE_PATHS[c.active_shape] || SHAPE_PATHS["clover-4"];
    const clipId = `${this._uid}_clip`;
    const activeClipId = `${this._uid}_active_clip`;

    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; --m3-spring: cubic-bezier(0.34, 1.56, 0.64, 1); }
        @keyframes m3Spin {
          from { transform: rotate(0deg) scale(1.06); }
          to { transform: rotate(360deg) scale(1.06); }
        }
        .card {
          position: relative;
          background: var(--md-sys-color-surface-container, var(--ha-card-background, #1E222B));
          border-radius: 28px;
          padding: ${c.variant === "cookie" ? "18px 14px" : "14px 16px"};
          cursor: pointer;
          user-select: none;
          transition: transform 280ms var(--m3-spring), background-color 250ms ease, opacity 200ms ease;
          display: flex;
          flex-direction: ${c.variant === "cookie" ? "column" : "row"};
          align-items: center;
          justify-content: ${c.variant === "cookie" ? "center" : "flex-start"};
          text-align: ${c.variant === "cookie" ? "center" : "left"};
          gap: ${c.variant === "cookie" ? "10px" : "14px"};
          min-height: ${c.variant === "cookie" ? "134px" : "auto"};
          box-sizing: border-box;
        }
        .card:hover { background: var(--md-sys-color-surface-container-high, rgba(255,255,255,0.06)); }
        .card:active { transform: scale(0.95); }
        .card.is-active { background: ${palette.bg}; }
        .card.is-dimmed { opacity: 0.72; }
        .badge-wrap {
          position: relative;
          width: ${c.variant === "cookie" ? "64px" : "48px"};
          height: ${c.variant === "cookie" ? "64px" : "48px"};
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          color: ${palette.fg};
        }
        .shape-badge {
          position: absolute;
          inset: 0;
          background: ${palette.bg};
          clip-path: url(#${clipId});
          transition: transform 360ms var(--m3-spring), clip-path 360ms var(--m3-spring), background-color 250ms ease;
        }
        .card.is-active .badge-wrap { color: #111318; }
        .card.is-active .shape-badge {
          clip-path: url(#${activeClipId});
          background: ${palette.fg};
          animation: m3Spin 18s linear infinite;
        }
        .card:hover .shape-badge { transform: rotate(8deg) scale(1.06); }
        ha-icon { position: relative; z-index: 1; --mdc-icon-size: ${c.variant === "cookie" ? "28px" : "22px"}; display: flex; }
        .meta { display: flex; flex-direction: column; min-width: 0; flex: 1; }
        .value {
          font-family: var(--ha-font-family-heading, 'Google Sans', sans-serif);
          font-size: ${c.variant === "cookie" ? "19px" : "15px"};
          font-weight: 600;
          letter-spacing: -0.02em;
          color: var(--primary-text-color, #E3E2E6);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.25;
        }
        .label {
          font-family: var(--ha-font-family-body, 'Google Sans', sans-serif);
          font-size: 12px; font-weight: 500;
          color: var(--secondary-text-color, #C4C6D0);
          opacity: 0.85; margin-top: 2px;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .pill-btn {
          margin-left: auto; padding: 6px 14px; border-radius: 9999px;
          font-size: 12px; font-weight: 600;
          background: rgba(128,128,128,0.14);
          color: var(--primary-text-color, #E3E2E6);
        }
        .card.is-active .pill-btn { background: ${palette.fg}; color: #111318; }
      </style>
      <svg width="0" height="0" style="position:absolute;pointer-events:none">
        <defs>
          <clipPath id="${clipId}" clipPathUnits="objectBoundingBox"><path d="${shapePath}" /></clipPath>
          <clipPath id="${activeClipId}" clipPathUnits="objectBoundingBox"><path d="${activePath}" /></clipPath>
        </defs>
      </svg>
      <div class="card" id="card">
        <div class="badge-wrap"><div class="shape-badge"></div><ha-icon id="icon" icon="${c.icon || "mdi:star-four-points"}"></ha-icon></div>
        <div class="meta">
          <div class="value" id="value">--</div>
          <div class="label" id="label">${c.name || ""}</div>
        </div>
        ${c.pill ? `<div class="pill-btn">${c.pill}</div>` : ""}
      </div>
    `;
    this.shadowRoot.getElementById("card").addEventListener("click", () => runTapAction(this, this._hass, this._config));
    this._updateState();
  }

  _updateState() {
    if (!this._hass || !this._config.entity || !this.shadowRoot) return;
    const stateObj = this._hass.states[this._config.entity];
    const card = this.shadowRoot.getElementById("card");
    const valEl = this.shadowRoot.getElementById("value");
    const labelEl = this.shadowRoot.getElementById("label");
    const iconEl = this.shadowRoot.getElementById("icon");
    if (!card || !valEl) return;

    const active = this._isActive(stateObj);
    const dimmed = !stateObj || ["unknown", "unavailable"].includes(stateObj.state);
    card.classList.toggle("is-active", active);
    card.classList.toggle("is-dimmed", dimmed);

    if (this._config.variant === "action") {
      valEl.textContent = this._config.name || stateObj?.attributes?.friendly_name || "";
      labelEl.textContent = this._formatState(stateObj);
    } else {
      valEl.textContent = this._formatState(stateObj);
      labelEl.textContent = this._config.name || stateObj?.attributes?.friendly_name || "";
    }

    if (this._config.icon) iconEl.setAttribute("icon", this._config.icon);
    else if (stateObj?.attributes?.icon) iconEl.setAttribute("icon", stateObj.attributes.icon);
  }
}

/* =========================================================================
   2. AIRSYNC ROUNDED CARD CONTAINER (Segmented Expressive List)
   ========================================================================= */
class M3SegmentedList extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._hass = null;
  }

  setConfig(config) {
    if (!Array.isArray(config.entities)) throw new Error("Define entities array");
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._update();
  }

  getCardSize() { return Math.max(2, Math.ceil((this._config.entities?.length || 4) / 2)); }

  _render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; }
        .header {
          font-family: var(--ha-font-family-heading, 'Google Sans', sans-serif);
          font-size: 13px; font-weight: 600; letter-spacing: 0.02em;
          color: var(--primary-color, #A8C7FA);
          padding: 4px 8px 10px 8px;
        }
        .stack { display: flex; flex-direction: column; gap: 3px; }
        .row {
          display: flex; align-items: center; gap: 14px;
          background: var(--md-sys-color-surface-container, var(--ha-card-background, #1E222B));
          padding: 13px 16px;
          border-radius: 6px;
          cursor: pointer;
          transition: background 180ms ease, transform 180ms ease;
        }
        .row:first-child { border-top-left-radius: 24px; border-top-right-radius: 24px; }
        .row:last-child { border-bottom-left-radius: 24px; border-bottom-right-radius: 24px; }
        .row:hover { background: var(--md-sys-color-surface-container-high, rgba(255,255,255,0.06)); }
        .row:active { transform: scale(0.99); }
        .icon-wrap {
          width: 34px; height: 34px; border-radius: 12px;
          display: flex; align-items: center; justify-content: center;
          background: var(--md-sys-color-secondary-container, rgba(168,199,250,0.14));
          color: var(--md-sys-color-on-secondary-container, var(--primary-color, #A8C7FA));
          flex-shrink: 0;
        }
        ha-icon { --mdc-icon-size: 18px; display: flex; }
        .name {
          font-family: var(--ha-font-family-body, 'Google Sans', sans-serif);
          font-size: 14px; font-weight: 500;
          color: var(--primary-text-color, #E3E2E6);
          flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .val {
          font-family: var(--ha-font-family-heading, 'Google Sans', sans-serif);
          font-size: 14px; font-weight: 600;
          color: var(--secondary-text-color, #C4C6D0);
          text-align: right; max-width: 45%;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .val.dim { opacity: 0.55; font-weight: 400; font-size: 12px; }
      </style>
      ${this._config.title ? `<div class="header">${this._config.title}</div>` : ""}
      <div class="stack" id="stack"></div>
    `;
    this._update();
  }

  _update() {
    if (!this._hass || !this.shadowRoot) return;
    const stack = this.shadowRoot.getElementById("stack");
    if (!stack) return;
    const rows = [];

    for (const item of this._config.entities) {
      const cfg = typeof item === "string" ? { entity: item } : item;
      const st = this._hass.states[cfg.entity];
      if (!st && this._config.hide_missing !== false) continue;

      const name = cfg.name || st?.attributes?.friendly_name || cfg.entity;
      const icon = cfg.icon || st?.attributes?.icon || "mdi:circle-small";
      let val = "Not synced";
      let dim = true;
      if (st && st.state !== "unknown" && st.state !== "unavailable") {
        dim = false;
        const uom = st.attributes?.unit_of_measurement;
        val = uom ? (uom === "₹" ? `₹${st.state}` : `${st.state} ${uom}`) : st.state;
      } else if (st?.state === "unavailable") {
        val = "Offline";
      }
      rows.push({ eid: cfg.entity, name, icon, val, dim });
    }

    stack.innerHTML = rows.map((r, i) => `
      <div class="row" data-eid="${r.eid}">
        <div class="icon-wrap"><ha-icon icon="${r.icon}"></ha-icon></div>
        <div class="name">${r.name}</div>
        <div class="val ${r.dim ? "dim" : ""}">${r.val}</div>
      </div>
    `).join("");

    stack.querySelectorAll(".row").forEach(el => {
      el.addEventListener("click", () => runTapAction(this, this._hass, { entity: el.dataset.eid }));
    });
  }
}

/* =========================================================================
   3. AIRSYNC CONNECTED SEGMENTED PILL BUTTONS
   ========================================================================= */
class M3SegmentedButtons extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._hass = null;
  }

  setConfig(config) {
    if (!Array.isArray(config.buttons)) throw new Error("Define buttons array");
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._update();
  }

  getCardSize() { return 1; }

  _render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; }
        .wrap { display: flex; gap: 4px; width: 100%; }
        .seg {
          flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px;
          padding: 12px 10px;
          background: var(--md-sys-color-surface-container, var(--ha-card-background, #1E222B));
          color: var(--primary-text-color, #E3E2E6);
          border-radius: 8px;
          cursor: pointer; user-select: none;
          font-family: var(--ha-font-family-heading, 'Google Sans', sans-serif);
          font-size: 13px; font-weight: 600;
          transition: all 240ms cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        .seg:first-child { border-top-left-radius: 9999px; border-bottom-left-radius: 9999px; }
        .seg:last-child { border-top-right-radius: 9999px; border-bottom-right-radius: 9999px; }
        .seg:hover { background: var(--md-sys-color-surface-container-high, rgba(255,255,255,0.08)); }
        .seg:active { transform: scale(0.96); }
        .seg.active {
          background: var(--md-sys-color-primary-container, #A8C7FA);
          color: var(--md-sys-color-on-primary-container, #111318);
          border-radius: 9999px;
        }
        ha-icon { --mdc-icon-size: 18px; display: flex; }
      </style>
      <div class="wrap" id="wrap">
        ${this._config.buttons.map((b, idx) => `
          <div class="seg" data-idx="${idx}">
            ${b.icon ? `<ha-icon icon="${b.icon}"></ha-icon>` : ""}
            <span>${b.name}</span>
          </div>
        `).join("")}
      </div>
    `;
    this.shadowRoot.querySelectorAll(".seg").forEach(el => {
      el.addEventListener("click", () => {
        const b = this._config.buttons[Number(el.dataset.idx)];
        runTapAction(this, this._hass, b);
      });
    });
    this._update();
  }

  _update() {
    if (!this._hass || !this._config.state_entity || !this.shadowRoot) return;
    const st = this._hass.states[this._config.state_entity]?.state;
    this.shadowRoot.querySelectorAll(".seg").forEach(el => {
      const b = this._config.buttons[Number(el.dataset.idx)];
      el.classList.toggle("active", b.match_state !== undefined && String(st) === String(b.match_state));
    });
  }
}

/* =========================================================================
   4. AIRSYNC FLOATING PILL TOOLBAR (Quick Navigation Dock)
   ========================================================================= */
class M3FloatingToolbar extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
  }

  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(_) {}
  getCardSize() { return 1; }

  _render() {
    const items = this._config.items || [];
    const currentPath = window.location.pathname;
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; margin-top: 6px; }
        .dock {
          display: flex; align-items: center; justify-content: space-between; gap: 6px;
          padding: 6px;
          border-radius: 9999px;
          background: var(--md-sys-color-surface-container-high, rgba(30, 34, 43, 0.85));
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
        }
        .tab {
          flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px;
          padding: 10px 12px; border-radius: 9999px; cursor: pointer;
          font-family: var(--ha-font-family-heading, 'Google Sans', sans-serif);
          font-size: 12px; font-weight: 600;
          color: var(--secondary-text-color, #C4C6D0);
          transition: all 220ms cubic-bezier(0.34, 1.56, 0.64, 1);
          white-space: nowrap;
        }
        .tab:hover { background: rgba(128,128,128,0.12); color: var(--primary-text-color, #E3E2E6); }
        .tab.active {
          background: var(--md-sys-color-primary-container, #A8C7FA);
          color: var(--md-sys-color-on-primary-container, #111318);
        }
        ha-icon { --mdc-icon-size: 18px; display: flex; }
        @media (max-width: 600px) { .tab span { display: none; } }
      </style>
      <div class="dock">
        ${items.map((it, i) => `
          <div class="tab ${currentPath === it.path ? "active" : ""}" data-path="${it.path}">
            <ha-icon icon="${it.icon}"></ha-icon>
            <span>${it.name}</span>
          </div>
        `).join("")}
      </div>
    `;
    this.shadowRoot.querySelectorAll(".tab").forEach(el => {
      el.addEventListener("click", () => {
        history.pushState(null, "", el.dataset.path);
        window.dispatchEvent(new CustomEvent("location-changed"));
      });
    });
  }
}

class M3MusicPlayer extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._audio = new Audio();
    this._queue = [];
    this._idx = -1;
    this._tab = "songs";
    this._sort = "title";
    this._filterText = "";
    this._songs = [];
    this._albums = [];
    this._artists = [];
    this._favorites = [];
    this._subTracks = null;
    this._subTitle = "";
    this._shuffle = false;
    this._repeat = false;
    this._lyrics = [];
    this._lyricsPlain = "";
    this._lyricsLoading = false;
    this._lyricsTrackId = null;
    this._activeLyricIdx = -1;
    this._sleepMode = "off"; // off | eot | 15 | 30 | 60
    this._sleepTimerId = null;
    this._sleepEndsAt = 0;
    this._auth = this._loadAuth();

    this._audio.addEventListener("ended", () => {
      if (this._sleepMode === "eot") {
        this._clearSleep();
        return;
      }
      this._next(true);
    });
    this._audio.addEventListener("timeupdate", () => {
      this._updateProgress();
      this._syncLyrics();
    });
    this._audio.addEventListener("play", () => this._updatePlayState());
    this._audio.addEventListener("pause", () => this._updatePlayState());
    this._bindGlobalKeys();
  }

  _bindGlobalKeys() {
    if (this._keysBound) return;
    this._keysBound = true;
    window.addEventListener("keydown", (e) => {
      if (!this.isConnected || !this._auth) return;
      const path = e.composedPath ? e.composedPath() : [];
      if (path.some((el) => el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA"))) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (this._audio.paused) this._audio.play().catch(() => {});
        else this._audio.pause();
      } else if (e.code === "ArrowRight" && e.shiftKey) {
        e.preventDefault(); this._next(false);
      } else if (e.code === "ArrowLeft" && e.shiftKey) {
        e.preventDefault(); this._prev();
      } else if (e.code === "ArrowRight") {
        e.preventDefault(); this._audio.currentTime = Math.min(this._audio.duration || 0, this._audio.currentTime + 5);
      } else if (e.code === "ArrowLeft") {
        e.preventDefault(); this._audio.currentTime = Math.max(0, this._audio.currentTime - 5);
      } else if (e.key === "m" || e.key === "M") {
        this._audio.muted = !this._audio.muted;
      }
    });
  }

  setConfig(config) {
    this._config = config || {};
    this._baseUrl = (config.url || `http://${window.location.hostname}:4534`).replace(/\/$/, "");
    if (!this._rendered) this._render();
  }

  set hass(hass) { this._hass = hass; }
  getCardSize() { return 10; }

  _loadAuth() {
    try { return JSON.parse(localStorage.getItem("m3_navidrome_auth") || "null"); } catch { return null; }
  }
  _saveAuth(a) {
    this._auth = a;
    if (a) localStorage.setItem("m3_navidrome_auth", JSON.stringify(a));
    else localStorage.removeItem("m3_navidrome_auth");
  }

  _apiUrl(endpoint, params = {}) {
    const q = new URLSearchParams({
      u: this._auth.u,
      p: this._auth.p,
      v: "1.16.1",
      c: "M3Player",
      f: "json",
      ...params,
    });
    return `${this._baseUrl}/rest/${endpoint}?${q.toString()}`;
  }

  async _call(endpoint, params = {}) {
    const res = await fetch(this._apiUrl(endpoint, params));
    const data = await res.json();
    const sr = data["subsonic-response"];
    if (!sr || sr.status !== "ok") throw new Error(sr?.error?.message || "Navidrome error");
    return sr;
  }

  _coverUrl(id, size = 320) {
    if (!id || !this._auth) return "";
    return this._apiUrl("getCoverArt", { id, size });
  }

  _streamUrl(id) {
    return this._apiUrl("stream", { id });
  }

  _fmt(sec) {
    if (!sec || !isFinite(sec)) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  }

  _esc(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  _clearSleep() {
    this._sleepMode = "off";
    this._sleepEndsAt = 0;
    if (this._sleepTimerId) { clearTimeout(this._sleepTimerId); this._sleepTimerId = null; }
    this._updateSleepBtn();
  }

  _cycleSleep() {
    const order = ["off", "eot", "15", "30", "60"];
    const next = order[(order.indexOf(this._sleepMode) + 1) % order.length];
    if (this._sleepTimerId) { clearTimeout(this._sleepTimerId); this._sleepTimerId = null; }
    this._sleepMode = next;
    if (next === "15" || next === "30" || next === "60") {
      const ms = Number(next) * 60 * 1000;
      this._sleepEndsAt = Date.now() + ms;
      this._sleepTimerId = setTimeout(() => {
        this._audio.pause();
        this._clearSleep();
      }, ms);
    } else {
      this._sleepEndsAt = 0;
    }
    this._updateSleepBtn();
  }

  _updateSleepBtn() {
    const btn = this.shadowRoot?.getElementById("btn-sleep");
    const lbl = this.shadowRoot?.getElementById("sleep-lbl");
    if (!btn || !lbl) return;
    btn.classList.toggle("active", this._sleepMode !== "off");
    lbl.textContent = this._sleepMode === "off" ? "" : (this._sleepMode === "eot" ? "End" : `${this._sleepMode}m`);
  }

  async _fetchLyrics(track) {
    if (!track || track.id === this._lyricsTrackId) return;
    this._lyricsTrackId = track.id;
    this._lyrics = [];
    this._lyricsPlain = "";
    this._lyricsChoices = [];
    this._showLyricPicker = false;
    this._activeLyricIdx = -1;
    this._lyricsLoading = true;
    if (this._tab === "lyrics") this._renderBody();

    const rawTitle = (track.title || "").trim();
    const cleanTitle = rawTitle.replace(/\(.*?\)|\[.*?\]/g, "").trim() || rawTitle;
    const firstArtist = (track.artist || "").split(/[,&]/)[0].trim();
    const dur = Math.round(track.duration || 0);

    try {
      let data = null;
      // 1. Try exact title + duration first
      const qs = new URLSearchParams({ track_name: rawTitle, artist_name: firstArtist });
      if (track.album && track.album !== "Singles") qs.set("album_name", track.album);
      if (dur) qs.set("duration", String(dur));
      const res = await fetch(`https://lrclib.net/api/get?${qs.toString()}`);
      if (res.ok) data = await res.json();

      // 2. Search LRCLIB and rank by duration closeness + syncedLyrics
      const sRes = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(cleanTitle + " " + firstArtist)}`);
      const arr = sRes.ok ? await sRes.json() : [];
      if (Array.isArray(arr) && arr.length) {
        const scored = arr
          .filter((x) => x.syncedLyrics || x.plainLyrics)
          .sort((a, b) => {
            const da = dur && a.duration ? Math.abs(a.duration - dur) : 999;
            const db = dur && b.duration ? Math.abs(b.duration - dur) : 999;
            const syncA = a.syncedLyrics ? 0 : 20;
            const syncB = b.syncedLyrics ? 0 : 20;
            return (da + syncA) - (db + syncB);
          });
        this._lyricsChoices = scored.slice(0, 12);
        if (!data || (!data.syncedLyrics && !data.plainLyrics)) {
          data = scored[0] || null;
        }
      }

      if (track.id !== this._lyricsTrackId) return;
      this._applyLyricData(data);
    } catch {}
    this._lyricsLoading = false;
    if (this._tab === "lyrics") this._renderBody();
  }

  _applyLyricData(data) {
    this._lyrics = [];
    this._lyricsPlain = "";
    this._activeLyricIdx = -1;
    if (data?.syncedLyrics) this._lyrics = this._parseLrc(data.syncedLyrics);
    else if (data?.plainLyrics) this._lyricsPlain = data.plainLyrics;
  }

  _parseLrc(lrc) {
    const out = [];
    for (const line of lrc.split("\n")) {
      const m = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);
      if (m) {
        const t = Number(m[1]) * 60 + Number(m[2]);
        const txt = m[3].trim();
        if (txt) out.push({ time: t, text: txt });
      }
    }
    return out;
  }

  _syncLyrics() {
    if (this._tab !== "lyrics" || !this._lyrics.length) return;
    const t = this._audio.currentTime || 0;
    let idx = -1;
    for (let i = 0; i < this._lyrics.length; i++) {
      if (this._lyrics[i].time <= t + 0.25) idx = i;
      else break;
    }
    if (idx !== this._activeLyricIdx) {
      this._activeLyricIdx = idx;
      const lines = this.shadowRoot?.querySelectorAll(".lyric-line") || [];
      lines.forEach((el, i) => {
        el.classList.toggle("active", i === idx);
        el.classList.toggle("past", i < idx);
      });
      if (idx >= 0 && lines[idx]) {
        lines[idx].scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }

  _updateMediaSession(t) {
    if (!("mediaSession" in navigator) || !t) return;
    try {
      const artUrl = t.coverArt ? this._coverUrl(t.coverArt, 512) : "";
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title || "Unknown Track",
        artist: t.artist || "Unknown Artist",
        album: t.album || "",
        artwork: artUrl ? [{ src: artUrl, sizes: "512x512", type: "image/jpeg" }] : [],
      });
      navigator.mediaSession.setActionHandler("play", () => this._audio.play().catch(() => {}));
      navigator.mediaSession.setActionHandler("pause", () => this._audio.pause());
      navigator.mediaSession.setActionHandler("previoustrack", () => this._prev());
      navigator.mediaSession.setActionHandler("nexttrack", () => this._next(false));
      navigator.mediaSession.setActionHandler("seekto", (d) => {
        if (d.seekTime != null) this._audio.currentTime = d.seekTime;
      });
    } catch {}
  }

  async _loadLibrary() {
    if (!this._auth) return;
    try {
      const [sRes, aRes, arRes, fRes] = await Promise.all([
        this._call("search3", { query: "", songCount: 1000, albumCount: 0, artistCount: 0 }),
        this._call("getAlbumList2", { type: "alphabeticalByName", size: 500 }),
        this._call("getArtists"),
        this._call("getStarred2"),
      ]);
      this._songs = sRes.searchResult3?.song || [];
      this._albums = aRes.albumList2?.album || [];
      const idx = arRes.artists?.index || [];
      this._artists = idx.flatMap((g) => g.artist || []);
      this._favorites = fRes.starred2?.song || [];
    } catch (e) {
      this._error = e.message;
    }
    this._renderBody();
  }

  async _loadTab(tab) {
    this._tab = tab;
    this._subTracks = null;
    if (tab === "favorites" && this._auth) {
      try {
        const fRes = await this._call("getStarred2");
        this._favorites = fRes.starred2?.song || [];
      } catch {}
    }
    if (tab === "lyrics" && this._queue[this._idx]) {
      this._fetchLyrics(this._queue[this._idx]);
    }
    this._renderBody();
  }

  async _openAlbum(alb) {
    try {
      const sr = await this._call("getAlbum", { id: alb.id });
      this._subTracks = sr.album?.song || [];
      this._subTitle = alb.name || alb.title || "Album";
      this._renderBody();
    } catch (e) {
      this._error = e.message;
      this._renderBody();
    }
  }

  async _openArtist(art) {
    try {
      const sr = await this._call("search3", { query: art.name, songCount: 200, albumCount: 0, artistCount: 0 });
      this._subTracks = (sr.searchResult3?.song || []).filter((s) =>
        (s.artist || "").toLowerCase().includes((art.name || "").toLowerCase())
      );
      this._subTitle = art.name || "Artist";
      this._renderBody();
    } catch (e) {
      this._error = e.message;
      this._renderBody();
    }
  }

  async _toggleStar(song, e) {
    if (e) e.stopPropagation();
    if (!song || !this._auth) return;
    const isStarred = Boolean(song.starred) || this._favorites.some((f) => f.id === song.id);
    try {
      await this._call(isStarred ? "unstar" : "star", { id: song.id });
      song.starred = isStarred ? undefined : new Date().toISOString();
      if (isStarred) this._favorites = this._favorites.filter((f) => f.id !== song.id);
      else this._favorites = [song, ...this._favorites];
      this._updateNowPlaying();
      this._renderBody();
    } catch {}
  }

  _enqueueNext(song, e) {
    if (e) e.stopPropagation();
    if (!song) return;
    if (!this._queue.length || this._idx < 0) {
      this._playList([song], 0);
      return;
    }
    this._queue.splice(this._idx + 1, 0, song);
    if (this._tab === "queue") this._renderBody();
  }

  _getFilteredSongs(list) {
    let out = list.slice();
    const q = this._filterText.trim().toLowerCase();
    if (q) {
      out = out.filter((t) =>
        (t.title || "").toLowerCase().includes(q) ||
        (t.artist || "").toLowerCase().includes(q) ||
        (t.album || "").toLowerCase().includes(q)
      );
    }
    if (this._sort === "title") out.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    else if (this._sort === "artist") out.sort((a, b) => (a.artist || "").localeCompare(b.artist || ""));
    else if (this._sort === "recent") out.sort((a, b) => (b.created || "").localeCompare(a.created || ""));
    else if (this._sort === "duration") out.sort((a, b) => (b.duration || 0) - (a.duration || 0));
    else if (this._sort === "random") out.sort(() => Math.random() - 0.5);
    return out;
  }

  _playList(list, index, shuffle = false) {
    if (!list.length) return;
    this._queue = list.slice();
    if (shuffle) {
      this._shuffle = true;
      this.shadowRoot?.getElementById("btn-shuf")?.classList.add("active");
      this._idx = Math.floor(Math.random() * this._queue.length);
    } else {
      this._idx = index;
    }
    this._playCurrent();
  }

  _playCurrent() {
    const t = this._queue[this._idx];
    if (!t) return;
    this._audio.src = this._streamUrl(t.id);
    this._audio.play().catch(() => {});
    this._updateNowPlaying();
    this._updateMediaSession(t);
    this._fetchLyrics(t);
    this._renderBody();
  }

  _next(auto = false) {
    if (!this._queue.length) return;
    if (auto && this._repeat) {
      this._audio.currentTime = 0;
      this._audio.play().catch(() => {});
      return;
    }
    if (this._shuffle && this._queue.length > 1) {
      let n = Math.floor(Math.random() * this._queue.length);
      if (n === this._idx) n = (n + 1) % this._queue.length;
      this._idx = n;
    } else {
      this._idx = (this._idx + 1) % this._queue.length;
    }
    this._playCurrent();
  }

  _prev() {
    if (!this._queue.length) return;
    if (this._audio.currentTime > 3) {
      this._audio.currentTime = 0;
      return;
    }
    this._idx = (this._idx - 1 + this._queue.length) % this._queue.length;
    this._playCurrent();
  }

  _updatePlayState() {
    const playing = !this._audio.paused;
    const icon = this.shadowRoot?.getElementById("play-icon");
    const btn = this.shadowRoot?.getElementById("btn-play");
    const wave = this.shadowRoot?.getElementById("wave-wrap");
    const art = this.shadowRoot?.getElementById("art-box");
    if (icon) icon.setAttribute("icon", playing ? "mdi:pause" : "mdi:play");
    if (btn) btn.classList.toggle("is-playing", playing);
    if (wave) wave.classList.toggle("is-playing", playing);
    if (art) art.classList.toggle("is-playing", playing);
  }

  _updateProgress() {
    const fill = this.shadowRoot?.getElementById("seek");
    const waveFill = this.shadowRoot?.getElementById("wave-fill");
    const cur = this.shadowRoot?.getElementById("cur-time");
    const dur = this.shadowRoot?.getElementById("dur-time");
    if (!fill) return;
    const d = this._audio.duration || 0;
    const c = this._audio.currentTime || 0;
    const pct = d ? (c / d) * 100 : 0;
    fill.value = pct;
    const wrap = this.shadowRoot?.getElementById("wave-wrap");
    if (wrap) wrap.style.setProperty("--pct", `${pct}%`);
    if (waveFill) waveFill.style.width = `${pct}%`;
    if (cur) cur.textContent = this._fmt(c);
    if (dur) dur.textContent = this._fmt(d);
  }

  _updateNowPlaying() {
    const t = this._queue[this._idx];
    const title = this.shadowRoot?.getElementById("np-title");
    const sub = this.shadowRoot?.getElementById("np-sub");
    const art = this.shadowRoot?.getElementById("np-art");
    const artPh = this.shadowRoot?.getElementById("np-art-ph");
    const favBtn = this.shadowRoot?.getElementById("btn-fav");
    if (!title) return;
    if (!t) {
      title.textContent = "Nothing Playing";
      sub.textContent = "Choose a track from your library";
      if (art) art.style.display = "none";
      if (artPh) artPh.style.display = "flex";
      if (favBtn) favBtn.classList.remove("active");
      return;
    }
    title.textContent = t.title || "Unknown Track";
    sub.textContent = `${t.artist || "Unknown Artist"}${t.album ? " • " + t.album : ""}`;
    if (t.coverArt && art && artPh) {
      art.src = this._coverUrl(t.coverArt, 500);
      art.style.display = "block";
      artPh.style.display = "none";
    }
    if (favBtn) {
      const starred = Boolean(t.starred) || this._favorites.some((f) => f.id === t.id);
      favBtn.classList.toggle("active", starred);
      favBtn.querySelector("ha-icon")?.setAttribute("icon", starred ? "mdi:heart" : "mdi:heart-outline");
    }
    this._updatePlayState();
  }

  _render() {
    this._rendered = true;
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; font-family: var(--ha-font-family-body, 'Google Sans', sans-serif); }
        .shell {
          background: var(--ha-card-background, var(--card-background-color, rgba(30,32,40,0.92)));
          border-radius: 28px; padding: 22px; color: var(--primary-text-color, #E3E2E6);
          border: 1px solid rgba(128,128,128,0.12); box-sizing: border-box;
        }
        .login-box { display: flex; flex-direction: column; gap: 12px; max-width: 360px; margin: 40px auto; }
        .login-box h3 { margin: 0; font-family: var(--ha-font-family-heading, 'Google Sans', sans-serif); }
        .inp {
          background: rgba(128,128,128,0.12); border: 1px solid rgba(128,128,128,0.18);
          border-radius: 9999px; padding: 10px 16px; color: inherit; font: inherit; font-size: 14px;
          outline: none; width: 100%; box-sizing: border-box; transition: border-color 180ms;
        }
        .inp:focus { border-color: var(--md-sys-color-primary, #A8C7FA); }
        .btn-primary {
          background: var(--md-sys-color-primary-container, #A8C7FA);
          color: var(--md-sys-color-on-primary-container, #111318);
          border: none; border-radius: 9999px; padding: 10px 18px; font: inherit; font-size: 13px;
          font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
          transition: transform 180ms cubic-bezier(0.34,1.56,0.64,1);
        }
        .btn-primary:hover { transform: scale(1.03); }
        .layout { display: grid; grid-template-columns: 340px 1fr; gap: 24px; align-items: start; }
        @media (max-width: 860px) { .layout { grid-template-columns: 1fr; } }

        /* Left Pane: Now Playing Hero */
        .hero-card {
          background: rgba(128,128,128,0.07); border-radius: 28px; padding: 22px;
          display: flex; flex-direction: column; align-items: center; text-align: center;
          position: sticky; top: 16px;
        }
        .art-box {
          width: 220px; height: 220px; border-radius: 36px; overflow: hidden;
          background: var(--md-sys-color-primary-container, rgba(168,199,250,0.18));
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 12px 30px rgba(0,0,0,0.18);
          transition: transform 350ms cubic-bezier(0.34,1.56,0.64,1), border-radius 350ms ease;
          margin-bottom: 18px;
        }
        .art-box.is-playing { transform: scale(1.03); border-radius: 28px; }
        .art-box img { width: 100%; height: 100%; object-fit: cover; display: none; }
        .np-title { font-family: var(--ha-font-family-heading, 'Google Sans', sans-serif); font-size: 20px; font-weight: 700; line-height: 1.25; max-width: 100%; }
        .np-sub { font-size: 13px; color: var(--secondary-text-color, #C4C6D0); margin-top: 4px; max-width: 100%; }

        /* M3 Expressive Wavy Scrubber */
        .wave-scrubber { width: 100%; margin-top: 18px; }
        .wave-track { position: relative; height: 22px; display: flex; align-items: center; --pct: 0%; }
        .wave-bg {
          position: absolute; left: calc(var(--pct) + 6px); right: 0; height: 4px; border-radius: 999px;
          background: rgba(128,128,128,0.22); pointer-events: none;
        }
        .wave-fill { position: absolute; left: 0; height: 14px; width: 0%; overflow: hidden; pointer-events: none; }
        .wave-fill svg {
          width: 480px; min-width: 480px; height: 14px; display: block;
          stroke: var(--md-sys-color-primary, #6750A4); fill: none; stroke-width: 3.2; stroke-linecap: round;
          transform: scaleY(0.05); transform-origin: center;
          transition: transform 240ms cubic-bezier(0.34,1.56,0.64,1);
        }
        .wave-track.is-playing .wave-fill svg {
          transform: scaleY(1); animation: waveSlide 1.1s linear infinite;
        }
        @keyframes waveSlide { from { transform: translateX(0) scaleY(1); } to { transform: translateX(-24px) scaleY(1); } }
        .wave-thumb {
          position: absolute; left: var(--pct); top: 50%; transform: translate(-50%, -50%);
          width: 10px; height: 10px; border-radius: 9999px; pointer-events: none; z-index: 1;
          background: var(--md-sys-color-primary, #6750A4);
          box-shadow: 0 0 0 2px var(--ha-card-background, #1e2028); transition: transform 150ms ease;
        }
        .wave-track:hover .wave-thumb { transform: translate(-50%, -50%) scale(1.25); }
        .wave-track input[type=range] { position: relative; z-index: 2; width: 100%; margin: 0; opacity: 0; cursor: pointer; height: 22px; }
        .time-row { display: flex; justify-content: space-between; font-size: 11px; color: var(--secondary-text-color); margin-top: 2px; }

        .controls { display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: 16px; width: 100%; }
        .icon-btn {
          width: 40px; height: 40px; border-radius: 9999px; border: none; background: rgba(128,128,128,0.12);
          color: inherit; display: flex; align-items: center; justify-content: center; cursor: pointer; gap: 3px;
          transition: transform 180ms cubic-bezier(0.34,1.56,0.64,1), background 180ms; font: inherit; font-size: 11px; font-weight: 700;
        }
        .icon-btn:hover { background: rgba(128,128,128,0.22); transform: scale(1.07); }
        .icon-btn.active { background: var(--md-sys-color-primary-container, #A8C7FA); color: #111318; }
        .play-btn {
          width: 64px; height: 52px; border-radius: 26px; border: none;
          background: var(--md-sys-color-primary-container, #A8C7FA); color: #111318;
          display: flex; align-items: center; justify-content: center; cursor: pointer;
          transition: transform 200ms cubic-bezier(0.34,1.56,0.64,1), border-radius 250ms ease;
        }
        .play-btn.is-playing { border-radius: 16px; }
        .play-btn:hover { transform: scale(1.06); }

        .vol-row { display: flex; align-items: center; gap: 8px; width: 100%; margin-top: 16px; color: var(--secondary-text-color); }
        .vol-row input[type=range] { flex: 1; min-width: 60px; accent-color: var(--md-sys-color-primary, #6750A4); cursor: pointer; }

        /* Right Pane: VIVI-style Library & Lyrics */
        .lib-pane { min-width: 0; }
        .top-bar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }
        .search-wrap { flex: 1; min-width: 200px; position: relative; display: flex; align-items: center; }
        .search-wrap ha-icon { position: absolute; left: 14px; --mdc-icon-size: 18px; color: var(--secondary-text-color); pointer-events: none; }
        .search-wrap .inp { padding-left: 40px; }

        .seg-group { display: inline-flex; gap: 3px; margin-bottom: 12px; flex-wrap: wrap; }
        .seg-btn {
          padding: 9px 15px; border: none; cursor: pointer; font: inherit; font-size: 13px; font-weight: 600;
          background: rgba(128,128,128,0.12); color: var(--secondary-text-color);
          border-radius: 8px; transition: all 160ms ease;
        }
        .seg-btn:first-child { border-top-left-radius: 9999px; border-bottom-left-radius: 9999px; }
        .seg-btn:last-child { border-top-right-radius: 9999px; border-bottom-right-radius: 9999px; }
        .seg-btn.active {
          background: var(--md-sys-color-primary-container, #A8C7FA);
          color: var(--md-sys-color-on-primary-container, #111318); border-radius: 9999px;
        }

        .toolbar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
        .sort-chips { display: flex; gap: 6px; flex-wrap: wrap; }
        .chip {
          padding: 6px 12px; border-radius: 9999px; border: 1px solid rgba(128,128,128,0.18);
          background: transparent; color: var(--secondary-text-color); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
        }
        .chip.active {
          background: var(--md-sys-color-secondary-container, rgba(168,199,250,0.24));
          color: var(--primary-text-color); border-color: transparent;
        }

        .list { display: flex; flex-direction: column; gap: 6px; max-height: 62vh; overflow-y: auto; padding-right: 4px; }
        .row {
          display: flex; align-items: center; gap: 12px; padding: 8px 12px; border-radius: 18px; cursor: pointer;
          background: rgba(128,128,128,0.06); transition: background 150ms;
        }
        .row:hover { background: rgba(128,128,128,0.14); }
        .row.playing { background: rgba(168,199,250,0.22); }
        .thumb { width: 44px; height: 44px; border-radius: 12px; object-fit: cover; background: rgba(128,128,128,0.16); flex-shrink: 0; }
        .row-meta { flex: 1; min-width: 0; }
        .row-title { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .row-sub { font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .row-act {
          background: none; border: none; color: var(--secondary-text-color); cursor: pointer; padding: 6px; border-radius: 9999px;
          display: flex; align-items: center; justify-content: center;
        }
        .row-act:hover { background: rgba(128,128,128,0.16); color: var(--primary-text-color); }
        .row-act.active { color: #E91E63; }

        .alb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; max-height: 62vh; overflow-y: auto; padding-right: 4px; }
        .alb-card { background: rgba(128,128,128,0.08); border-radius: 22px; padding: 10px; cursor: pointer; transition: transform 160ms, background 160ms; }
        .alb-card:hover { transform: translateY(-2px); background: rgba(128,128,128,0.15); }
        .alb-card img { width: 100%; aspect-ratio: 1; border-radius: 16px; object-fit: cover; margin-bottom: 8px; background: rgba(128,128,128,0.15); }

        .lyrics-box {
          max-height: 62vh; overflow-y: auto; padding: 18px 14px; border-radius: 24px;
          background: rgba(128,128,128,0.06); display: flex; flex-direction: column; gap: 10px;
        }
        .lyric-line {
          font-family: var(--ha-font-family-heading, 'Google Sans', sans-serif);
          font-size: 18px; font-weight: 600; line-height: 1.4; cursor: pointer;
          color: var(--secondary-text-color); opacity: 0.55; padding: 4px 10px; border-radius: 12px;
          transition: all 220ms ease;
        }
        .lyric-line:hover { opacity: 0.9; background: rgba(128,128,128,0.1); }
        .lyric-line.past { opacity: 0.38; }
        .lyric-line.active {
          opacity: 1; font-size: 22px; font-weight: 700;
          color: var(--md-sys-color-primary, #6750A4);
          background: rgba(168,199,250,0.16);
        }
        .err { color: #FFB4AB; font-size: 13px; }
      </style>
      <div class="shell" id="root"></div>
    `;
    this._renderShell();
  }

  _renderShell() {
    const root = this.shadowRoot.getElementById("root");
    if (!this._auth) {
      root.innerHTML = `
        <div class="login-box">
          <h3>Connect Music Library</h3>
          <div style="font-size:13px;color:var(--secondary-text-color)">Sign in once with your Navidrome account to stream your library in M3 Expressive UI.</div>
          <input class="inp" id="u" placeholder="Username (e.g. shreyas)" value="shreyas" />
          <input class="inp" id="p" type="password" placeholder="Password" />
          <div class="err" id="login-err"></div>
          <button class="btn-primary" id="login-btn">Connect</button>
        </div>
      `;
      this.shadowRoot.getElementById("login-btn").addEventListener("click", async () => {
        const u = this.shadowRoot.getElementById("u").value.trim();
        const p = this.shadowRoot.getElementById("p").value;
        this._auth = { u, p };
        try {
          await this._call("ping");
          this._saveAuth({ u, p });
          this._renderShell();
        } catch (e) {
          this._auth = null;
          this.shadowRoot.getElementById("login-err").textContent = "Login failed: " + e.message;
        }
      });
      return;
    }

    const wavePath = Array.from({ length: 20 }, (_, i) => `Q ${i * 24 + 6} 1, ${i * 24 + 12} 7 T ${i * 24 + 24} 7`).join(" ");
    root.innerHTML = `
      <div class="layout">
        <div class="hero-card">
          <div class="art-box" id="art-box">
            <img id="np-art" />
            <ha-icon id="np-art-ph" icon="mdi:music-note" style="--mdc-icon-size:56px"></ha-icon>
          </div>
          <div class="np-title" id="np-title">Nothing Playing</div>
          <div class="np-sub" id="np-sub">Choose a track from your library</div>

          <div class="wave-scrubber">
            <div class="wave-track" id="wave-wrap">
              <div class="wave-bg"></div>
              <div class="wave-fill" id="wave-fill">
                <svg viewBox="0 0 480 14" preserveAspectRatio="none"><path d="M 0 7 ${wavePath}" /></svg>
              </div>
              <div class="wave-thumb" id="wave-thumb"></div>
              <input type="range" id="seek" min="0" max="100" value="0" />
            </div>
            <div class="time-row"><span id="cur-time">0:00</span><span id="dur-time">0:00</span></div>
          </div>

          <div class="controls">
            <button class="icon-btn ${this._shuffle ? "active" : ""}" id="btn-shuf" title="Shuffle"><ha-icon icon="mdi:shuffle"></ha-icon></button>
            <button class="icon-btn" id="btn-prev" title="Previous (Shift+←)"><ha-icon icon="mdi:skip-previous"></ha-icon></button>
            <button class="play-btn" id="btn-play" title="Play/Pause (Space)"><ha-icon id="play-icon" icon="mdi:play"></ha-icon></button>
            <button class="icon-btn" id="btn-next" title="Next (Shift+→)"><ha-icon icon="mdi:skip-next"></ha-icon></button>
            <button class="icon-btn ${this._repeat ? "active" : ""}" id="btn-rep" title="Repeat"><ha-icon icon="mdi:repeat"></ha-icon></button>
          </div>

          <div class="vol-row">
            <ha-icon icon="mdi:volume-high" style="--mdc-icon-size:18px"></ha-icon>
            <input type="range" id="vol" min="0" max="1" step="0.02" value="${this._audio.volume}" />
            <button class="icon-btn" id="btn-sleep" title="Sleep Timer" style="width:auto;padding:0 10px;height:36px">
              <ha-icon icon="mdi:timer-outline" style="--mdc-icon-size:18px"></ha-icon><span id="sleep-lbl"></span>
            </button>
            <button class="icon-btn" id="btn-lyrics-q" title="Live Lyrics" style="width:36px;height:36px">
              <ha-icon icon="mdi:script-text-outline" style="--mdc-icon-size:18px"></ha-icon>
            </button>
            <button class="icon-btn" id="btn-fav" title="Favorite" style="width:36px;height:36px"><ha-icon icon="mdi:heart-outline"></ha-icon></button>
            <button class="icon-btn" id="btn-logout" title="Sign out" style="width:36px;height:36px"><ha-icon icon="mdi:logout"></ha-icon></button>
          </div>
        </div>

        <div class="lib-pane">
          <div class="top-bar">
            <div class="search-wrap">
              <ha-icon icon="mdi:magnify"></ha-icon>
              <input class="inp" id="filter-inp" placeholder="Filter songs, artists, albums..." value="${this._esc(this._filterText)}" />
            </div>
            <button class="btn-primary" id="btn-play-all"><ha-icon icon="mdi:play" style="--mdc-icon-size:18px"></ha-icon>Play All</button>
            <button class="btn-primary" id="btn-shuf-all"><ha-icon icon="mdi:shuffle" style="--mdc-icon-size:18px"></ha-icon>Shuffle</button>
          </div>

          <div class="seg-group" id="tabs">
            <button class="seg-btn" data-tab="songs">Songs</button>
            <button class="seg-btn" data-tab="albums">Albums</button>
            <button class="seg-btn" data-tab="artists">Artists</button>
            <button class="seg-btn" data-tab="favorites">Favorites</button>
            <button class="seg-btn" data-tab="lyrics">Lyrics</button>
            <button class="seg-btn" data-tab="queue">Queue</button>
          </div>

          <div class="toolbar">
            <div class="sort-chips" id="sort-chips">
              <button class="chip" data-sort="title">Title A–Z</button>
              <button class="chip" data-sort="artist">Artist</button>
              <button class="chip" data-sort="recent">Recent</button>
              <button class="chip" data-sort="duration">Longest</button>
              <button class="chip" data-sort="random">Mix</button>
            </div>
            <span class="row-sub" id="count-label"></span>
          </div>

          <div id="body"></div>
        </div>
      </div>
    `;

    this.shadowRoot.getElementById("btn-play").addEventListener("click", () => {
      if (!this._audio.src) {
        const list = this._getFilteredSongs(this._tab === "favorites" ? this._favorites : this._songs);
        if (list.length) this._playList(list, 0);
      } else if (this._audio.paused) this._audio.play().catch(() => {});
      else this._audio.pause();
    });
    this.shadowRoot.getElementById("btn-next").addEventListener("click", () => this._next(false));
    this.shadowRoot.getElementById("btn-prev").addEventListener("click", () => this._prev());
    this.shadowRoot.getElementById("btn-shuf").addEventListener("click", (e) => {
      this._shuffle = !this._shuffle;
      e.currentTarget.classList.toggle("active", this._shuffle);
    });
    this.shadowRoot.getElementById("btn-rep").addEventListener("click", (e) => {
      this._repeat = !this._repeat;
      e.currentTarget.classList.toggle("active", this._repeat);
    });
    this.shadowRoot.getElementById("btn-sleep").addEventListener("click", () => this._cycleSleep());
    this.shadowRoot.getElementById("btn-lyrics-q").addEventListener("click", () => this._loadTab("lyrics"));
    this.shadowRoot.getElementById("btn-fav").addEventListener("click", (e) => {
      this._toggleStar(this._queue[this._idx], e);
    });
    this.shadowRoot.getElementById("btn-logout").addEventListener("click", () => {
      this._audio.pause();
      this._saveAuth(null);
      this._renderShell();
    });
    this.shadowRoot.getElementById("seek").addEventListener("input", (e) => {
      if (this._audio.duration) this._audio.currentTime = (e.target.value / 100) * this._audio.duration;
    });
    this.shadowRoot.getElementById("vol").addEventListener("input", (e) => {
      this._audio.volume = Number(e.target.value);
    });
    this.shadowRoot.getElementById("filter-inp").addEventListener("input", (e) => {
      this._filterText = e.target.value;
      this._renderBody();
    });
    this.shadowRoot.getElementById("btn-play-all").addEventListener("click", () => {
      const list = this._subTracks || this._getFilteredSongs(this._tab === "favorites" ? this._favorites : this._songs);
      this._playList(list, 0, false);
    });
    this.shadowRoot.getElementById("btn-shuf-all").addEventListener("click", () => {
      const list = this._subTracks || this._getFilteredSongs(this._tab === "favorites" ? this._favorites : this._songs);
      this._playList(list, 0, true);
    });
    this.shadowRoot.querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => this._loadTab(b.dataset.tab));
    });
    this.shadowRoot.querySelectorAll(".chip").forEach((c) => {
      c.addEventListener("click", () => {
        this._sort = c.dataset.sort;
        this._renderBody();
      });
    });

    this._updateNowPlaying();
    this._updateSleepBtn();
    this._loadLibrary();
  }

  _renderBody() {
    const body = this.shadowRoot?.getElementById("body");
    const countEl = this.shadowRoot?.getElementById("count-label");
    if (!body) return;

    this.shadowRoot.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === this._tab));
    this.shadowRoot.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.sort === this._sort));

    if (this._error) {
      body.innerHTML = `<div class="err">${this._esc(this._error)}</div>`;
      this._error = null;
      return;
    }

    if (this._tab === "lyrics") {
      if (countEl) countEl.textContent = "LRCLIB Live Lyrics";
      if (!this._queue[this._idx]) {
        body.innerHTML = `<div class="lyrics-box"><div class="row-sub" style="text-align:center">Play a song to view live synced lyrics.</div></div>`;
        return;
      }
      if (this._lyricsLoading) {
        body.innerHTML = `<div class="lyrics-box"><div class="row-sub" style="text-align:center">Fetching lyrics...</div></div>`;
        return;
      }
      const pickerBar = this._lyricsChoices?.length > 1
        ? `<div style="display:flex;justify-content:flex-end;margin-bottom:8px">
             <button class="chip" id="toggle-lrc-pick">${this._showLyricPicker ? "Back to Lyrics" : `Switch Version (${this._lyricsChoices.length})`}</button>
           </div>`
        : "";
      if (this._showLyricPicker && this._lyricsChoices?.length) {
        body.innerHTML = pickerBar + `<div class="list">${this._lyricsChoices.map((c, i) => `
          <div class="row" data-lrc="${i}">
            <div class="row-meta">
              <div class="row-title">${this._esc(c.trackName || c.name)} ${c.syncedLyrics ? "• Synced" : "• Plain"}</div>
              <div class="row-sub">${this._esc(c.artistName || "")}${c.albumName ? " • " + this._esc(c.albumName) : ""}</div>
            </div>
            <div class="row-sub">${this._fmt(c.duration)}</div>
          </div>
        `).join("")}</div>`;
        body.querySelector("#toggle-lrc-pick")?.addEventListener("click", () => { this._showLyricPicker = false; this._renderBody(); });
        body.querySelectorAll("[data-lrc]").forEach((el) => {
          el.addEventListener("click", () => {
            this._applyLyricData(this._lyricsChoices[Number(el.dataset.lrc)]);
            this._showLyricPicker = false;
            this._renderBody();
          });
        });
        return;
      }
      if (this._lyrics.length) {
        body.innerHTML = pickerBar + `<div class="lyrics-box">${this._lyrics.map((l, i) => `
          <div class="lyric-line ${i === this._activeLyricIdx ? "active" : (i < this._activeLyricIdx ? "past" : "")}" data-t="${l.time}">${this._esc(l.text)}</div>
        `).join("")}</div>`;
        body.querySelector("#toggle-lrc-pick")?.addEventListener("click", () => { this._showLyricPicker = true; this._renderBody(); });
        body.querySelectorAll(".lyric-line").forEach((el) => {
          el.addEventListener("click", () => {
            this._audio.currentTime = Number(el.dataset.t);
            if (this._audio.paused) this._audio.play().catch(() => {});
          });
        });
        return;
      }
      if (this._lyricsPlain) {
        body.innerHTML = pickerBar + `<div class="lyrics-box" style="white-space:pre-wrap;line-height:1.6;font-size:15px">${this._esc(this._lyricsPlain)}</div>`;
        body.querySelector("#toggle-lrc-pick")?.addEventListener("click", () => { this._showLyricPicker = true; this._renderBody(); });
        return;
      }
      body.innerHTML = pickerBar + `<div class="lyrics-box"><div class="row-sub" style="text-align:center">No lyrics found for this track on LRCLIB.</div></div>`;
      body.querySelector("#toggle-lrc-pick")?.addEventListener("click", () => { this._showLyricPicker = true; this._renderBody(); });
      return;
    }

    const q = this._filterText.trim().toLowerCase();

    if (this._subTracks) {
      const list = this._getFilteredSongs(this._subTracks);
      if (countEl) countEl.textContent = `${list.length} tracks`;
      body.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
          <button class="chip" id="back-sub">← Back</button>
          <strong style="font-size:15px">${this._esc(this._subTitle)}</strong>
        </div>
        ${this._renderSongRows(list)}
      `;
      body.querySelector("#back-sub").addEventListener("click", () => { this._subTracks = null; this._renderBody(); });
      this._bindSongRows(body, list);
      return;
    }

    if (this._tab === "albums") {
      let albs = this._albums.filter((a) => !q || (a.name || a.title || "").toLowerCase().includes(q) || (a.artist || "").toLowerCase().includes(q));
      if (this._sort === "artist") albs.sort((a, b) => (a.artist || "").localeCompare(b.artist || ""));
      else if (this._sort === "recent") albs.sort((a, b) => (b.created || "").localeCompare(a.created || ""));
      else if (this._sort === "random") albs.sort(() => Math.random() - 0.5);
      else albs.sort((a, b) => (a.name || a.title || "").localeCompare(b.name || b.title || ""));
      if (countEl) countEl.textContent = `${albs.length} albums`;
      body.innerHTML = `<div class="alb-grid">${albs.map((a, i) => `
        <div class="alb-card" data-i="${i}">
          <img src="${this._coverUrl(a.coverArt || a.id, 300)}" loading="lazy" />
          <div class="row-title">${this._esc(a.name || a.title)}</div>
          <div class="row-sub">${this._esc(a.artist || "Various")} • ${a.songCount || 0} tracks</div>
        </div>
      `).join("")}</div>`;
      body.querySelectorAll(".alb-card").forEach((el) => {
        el.addEventListener("click", () => this._openAlbum(albs[Number(el.dataset.i)]));
      });
      return;
    }

    if (this._tab === "artists") {
      let arts = this._artists.filter((a) => !q || (a.name || "").toLowerCase().includes(q));
      if (this._sort === "random") arts.sort(() => Math.random() - 0.5);
      else arts.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      if (countEl) countEl.textContent = `${arts.length} artists`;
      body.innerHTML = `<div class="list">${arts.map((a, i) => `
        <div class="row" data-i="${i}">
          <div class="thumb" style="display:flex;align-items:center;justify-content:center"><ha-icon icon="mdi:account-music"></ha-icon></div>
          <div class="row-meta">
            <div class="row-title">${this._esc(a.name)}</div>
            <div class="row-sub">${a.albumCount || 0} albums</div>
          </div>
        </div>
      `).join("")}</div>`;
      body.querySelectorAll(".row").forEach((el) => {
        el.addEventListener("click", () => this._openArtist(arts[Number(el.dataset.i)]));
      });
      return;
    }

    const base = this._tab === "favorites" ? this._favorites : (this._tab === "queue" ? this._queue : this._songs);
    const list = this._tab === "queue" ? base : this._getFilteredSongs(base);
    if (countEl) countEl.textContent = `${list.length} tracks`;
    body.innerHTML = this._renderSongRows(list);
    this._bindSongRows(body, list);
  }

  _renderSongRows(list) {
    if (!list.length) return `<div style="padding:24px;text-align:center;color:var(--secondary-text-color)">No tracks match.</div>`;
    const curId = this._queue[this._idx]?.id;
    return `<div class="list">${list.map((t, i) => {
      const starred = Boolean(t.starred) || this._favorites.some((f) => f.id === t.id);
      return `
      <div class="row ${t.id === curId ? "playing" : ""}" data-i="${i}">
        <img class="thumb" src="${this._coverUrl(t.coverArt || t.id, 120)}" loading="lazy" />
        <div class="row-meta">
          <div class="row-title">${this._esc(t.title)}</div>
          <div class="row-sub">${this._esc(t.artist || "Unknown")}${t.album ? " • " + this._esc(t.album) : ""}</div>
        </div>
        <button class="row-act" data-q="${i}" title="Play Next">
          <ha-icon icon="mdi:playlist-plus" style="--mdc-icon-size:18px"></ha-icon>
        </button>
        <button class="row-act ${starred ? "active" : ""}" data-fav="${i}" title="Favorite">
          <ha-icon icon="${starred ? "mdi:heart" : "mdi:heart-outline"}" style="--mdc-icon-size:18px"></ha-icon>
        </button>
        <div class="row-sub" style="min-width:34px;text-align:right">${this._fmt(t.duration)}</div>
      </div>`;
    }).join("")}</div>`;
  }

  _bindSongRows(body, list) {
    body.querySelectorAll(".row").forEach((el) => {
      el.addEventListener("click", () => this._playList(list, Number(el.dataset.i)));
    });
    body.querySelectorAll("[data-q]").forEach((btn) => {
      btn.addEventListener("click", (e) => this._enqueueNext(list[Number(btn.dataset.q)], e));
    });
    body.querySelectorAll("[data-fav]").forEach((btn) => {
      btn.addEventListener("click", (e) => this._toggleStar(list[Number(btn.dataset.fav)], e));
    });
  }
}

if (!customElements.get("m3-expressive-card")) customElements.define("m3-expressive-card", M3ExpressiveCard);
if (!customElements.get("m3-segmented-list")) customElements.define("m3-segmented-list", M3SegmentedList);
if (!customElements.get("m3-segmented-buttons")) customElements.define("m3-segmented-buttons", M3SegmentedButtons);
if (!customElements.get("m3-floating-toolbar")) customElements.define("m3-floating-toolbar", M3FloatingToolbar);
if (!customElements.get("m3-music-player")) customElements.define("m3-music-player", M3MusicPlayer);
