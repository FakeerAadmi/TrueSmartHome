const PRIMARY_APPS = {
  wiki: { name: "Wikipedia", desc: "Offline encyclopedia & guides" },
  read: { name: "Reading", desc: "Books, PDFs & manuals" },
  pdf: { name: "PDF Tools", desc: "Merge, split & compress" },
  photos: { name: "Photos", desc: "Family photo library" },
  music: { name: "Music", desc: "Personal music server" },
  music_pwa: { name: "Music PWA", desc: "Cross-device Navidrome player" },
  draw: { name: "Whiteboard", desc: "Quick sketches & notes" },
  tools: { name: "Utilities", desc: "Converters & everyday tools" },
  chef: { name: "CyberChef", desc: "Text & file decoding" },
  birds: { name: "Bird ID", desc: "Field guide & plumage index" },
  movies: { name: "Movies", desc: "Offline cinema & cast index" },
  jokes: { name: "Jokes & Riddles", desc: "Puns, wit & brain teasers" },
  facts: { name: "Did You Know", desc: "Curated offline trivia" },
  map: { name: "Offline Map", desc: "Nashik & regional atlas" },
  vault: { name: "Family Vault", desc: "Encrypted multi-user passwords" },
  collections: { name: "FMHY & Guides", desc: "FMHY, Awesome lists & CLI cheats" },
};

const FOOTER_IDS = ["ha", "print", "cam", "nvr", "docs", "dns", "status", "metrics", "docker"];

function isKioskMode() {
  const p = new URLSearchParams(window.location.search).get("kiosk");
  if (p === "1") localStorage.setItem("home_kiosk", "1");
  if (p === "0") localStorage.removeItem("home_kiosk");
  return p === "1" || localStorage.getItem("home_kiosk") === "1";
}

function shouldUseSheet() {
  return (
    window.navigator.standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches ||
    isKioskMode() ||
    window.innerWidth <= 960
  );
}

function openSheet(title, url) {
  const sheet = document.getElementById("app-sheet");
  const frame = document.getElementById("sheet-frame");
  const ttl = document.getElementById("sheet-title");
  const ext = document.getElementById("sheet-ext-link");
  if (!sheet || !frame) return;
  ttl.textContent = title || "";
  ext.href = url;
  frame.src = url;
  sheet.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeSheet() {
  const sheet = document.getElementById("app-sheet");
  const frame = document.getElementById("sheet-frame");
  if (!sheet || !frame) return;
  sheet.classList.add("hidden");
  frame.src = "about:blank";
  document.body.style.overflow = "";
}

const ICONS = {
  wiki: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>`,
  read: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`,
  pdf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 15h6M9 11h2"/></svg>`,
  photos: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>`,
  music: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  music_pwa: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>`,
  draw: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/></svg>`,
  tools: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`,
  chef: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="m18 16 4-4-4-4M6 8l-4 4 4 4m8.5-12-5 16"/></svg>`,
  birds: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M16 7h.01"/><path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20"/><path d="m20 7 2 .5-2 .5"/><path d="M10 18v3"/><path d="M14 17.75V21"/><path d="M7 18a6 6 0 0 0 3.84-10.61"/></svg>`,
  movies: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 4v16M17 4v16M2 12h20M2 8h5M2 16h5M17 8h5M17 16h5"/></svg>`,
  jokes: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01M15 9h.01"/></svg>`,
  facts: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 18h6M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/></svg>`,
  map: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>`,
  vault: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  collections: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 6h16M4 12h16M4 18h10"/><circle cx="19" cy="18" r="2"/></svg>`,
};

let lastOverview = null;
let haConfigured = false;

function updateClock() {
  const now = new Date();
  document.getElementById("clock").textContent =
    now.toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }) +
    " · " +
    now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

function trackEvent(type, target = null) {
  try {
    const payload = JSON.stringify({ type, target });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/alistair/event", new Blob([payload], { type: "application/json" }));
    } else {
      fetch("/api/alistair/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, keepalive: true });
    }
  } catch (_) {}
}

let _typeRunId = 0;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function typeText(el, target, startLen, runId, speedMs = 20) {
  for (let i = startLen; i <= target.length; i++) {
    if (runId !== _typeRunId) return false;
    el.textContent = target.slice(0, i);
    const ch = target[i - 1];
    const extra = ch === "," || ch === "—" ? 95 : ch === "." || ch === "?" ? 160 : 0;
    await sleep(speedMs + extra);
  }
  return true;
}

async function eraseChars(el, count, runId, speedMs = 18) {
  let cur = el.textContent;
  for (let i = 0; i < count; i++) {
    if (runId !== _typeRunId) return false;
    cur = cur.slice(0, -1);
    el.textContent = cur;
    await sleep(speedMs);
  }
  return true;
}

async function animateAlistair(data) {
  const el = document.getElementById("greeting");
  const runId = ++_typeRunId;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    el.textContent = data.line || "";
    return;
  }

  const slip = data.slipup;
  if (slip && slip.prefix && slip.slip && slip.correction) {
    const draft = slip.prefix + slip.slip;
    if (!(await typeText(el, draft, 0, runId, 19))) return;
    await sleep(420);
    if (runId !== _typeRunId) return;
    if (!(await eraseChars(el, slip.slip.length, runId, 16))) return;
    await sleep(160);
    if (runId !== _typeRunId) return;
    await typeText(el, slip.prefix + slip.correction, slip.prefix.length, runId, 20);
  } else if (data.line) {
    await typeText(el, data.line, 0, runId, 19);
  }
}

function showTypingDots() {
  const el = document.getElementById("greeting");
  el.innerHTML = `<span class="typing-dots" aria-label="Alistair is typing"><i></i><i></i><i></i></span>`;
}

async function loadAlistair() {
  const runId = ++_typeRunId;
  showTypingDots();
  try {
    const [res] = await Promise.all([
      fetch("/api/alistair", {
        headers: isKioskMode() ? { "X-Alistair-Device": "Wall Console" } : {},
      }),
      sleep(420),
    ]);
    if (!res.ok || runId !== _typeRunId) return;
    const data = await res.json();
    if (runId !== _typeRunId) return;
    if (data.line) {
      _typeRunId--; // restore so animateAlistair owns next id
      animateAlistair(data);
    }
  } catch (_) {}
}

function renderApps(data) {
  const grid = document.getElementById("app-grid");
  const footer = document.getElementById("footer-links");
  const query = document.getElementById("search-input").value.trim().toLowerCase();

  grid.innerHTML = "";
  footer.innerHTML = "";

  const defs = data.service_defs || [];
  const statuses = data.services || {};

  for (const id of Object.keys(PRIMARY_APPS)) {
    const svc = defs.find((d) => d.id === id);
    if (!svc) continue;
    const meta = PRIMARY_APPS[id];
    if (query && !meta.name.toLowerCase().includes(query) && !meta.desc.toLowerCase().includes(query)) {
      continue;
    }
    const down = statuses[id] && statuses[id].up === false;
    const a = document.createElement("a");
    a.className = "app-item";
    a.href = svc.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.addEventListener("click", (e) => {
      trackEvent("click", id);
      if (shouldUseSheet()) {
        e.preventDefault();
        openSheet(meta.name, svc.url);
      }
    });
    a.innerHTML = `
      <div class="app-icon" aria-hidden="true">${ICONS[id] || ICONS.tools}</div>
      <div class="app-text">
        <span class="app-name">${meta.name}<span class="dot ${down ? "down" : ""}" title="${down ? "Offline" : ""}"></span></span>
        <span class="app-sub">${meta.desc}</span>
      </div>
    `;
    grid.appendChild(a);
  }

  for (const id of FOOTER_IDS) {
    const svc = defs.find((d) => d.id === id);
    if (!svc) continue;
    if (query && !svc.name.toLowerCase().includes(query)) continue;
    const a = document.createElement("a");
    a.className = "footer-link";
    a.href = svc.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = svc.name;
    a.addEventListener("click", (e) => {
      trackEvent("click", id);
      if (shouldUseSheet()) {
        e.preventDefault();
        openSheet(svc.name, svc.url);
      }
    });
    footer.appendChild(a);
  }
}

async function callHa(domain, service, payload = {}) {
  const res = await fetch(`/api/ha/services/${domain}/${service}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (res.ok) setTimeout(loadHaSummary, 600);
}

function renderHaUnconfigured() {
  document.getElementById("ha-container").innerHTML = `
    <div class="ha-empty">
      <span>Connect Home Assistant for bedroom climate, solar, and vacuum controls.</span>
      <button type="button" class="soft-btn" id="inline-connect-ha">Connect</button>
    </div>
  `;
  document.getElementById("inline-connect-ha").addEventListener("click", openHaDialog);
}

function renderHaSummary(entities) {
  const val = (id, fallback = "—") => (entities[id] ? entities[id].state : fallback);
  const attr = (id, key, fallback = null) =>
    entities[id] && entities[id].attributes && entities[id].attributes[key] !== undefined
      ? entities[id].attributes[key]
      : fallback;

  const pvRaw = val("sensor.inverter_pv_power", "unavailable");
  const pvOff = pvRaw === "unavailable" || pvRaw === "unknown";
  const pvW = pvOff ? "Offline" : `${pvRaw} W`;
  const todayKwh = val("sensor.inverter_today_production", "0");
  const savings = val("sensor.monthly_solar_savings", "—");

  const acState = val("climate.bedroom_air_conditioner", "off");
  const acIsOff = acState === "off" || acState === "unavailable" || acState === "unknown";
  const acTarget = attr("climate.bedroom_air_conditioner", "temperature", 24);
  const acCur = val("sensor.bedroom_air_conditioner_temperature", attr("climate.bedroom_air_conditioner", "current_temperature", "—"));

  const vacState = val("vacuum.l10_prime", "docked");
  const vacOff = vacState === "unavailable" || vacState === "unknown";
  const vacBat = val("sensor.l10_prime_battery_level", "—");

  const aqiRaw = val("sensor.aqi_monitor_aqi", "unavailable");
  const aqiOff = aqiRaw === "unavailable" || aqiRaw === "unknown";
  const aqiNum = Number(aqiRaw);
  const aqiBand = aqiOff
    ? "Offline"
    : aqiNum <= 50
      ? "Good"
      : aqiNum <= 100
        ? "Satisfactory"
        : aqiNum <= 200
          ? "Moderate"
          : aqiNum <= 300
            ? "Poor"
            : "Severe";
  const pm25 = val("sensor.aqi_monitor_pm25", "—");
  const pm10 = val("sensor.aqi_monitor_pm10", "—");
  const aqiTemp = val("sensor.aqi_monitor_temperature", "—");
  const aqiHum = val("sensor.aqi_monitor_humidity", "—");
  const tvoc = val("sensor.aqi_monitor_tvoc", "—");

  const lenovoState = val("switch.lenovo_l340_gaming_pc", "off");
  const lenovoOn = lenovoState === "on";
  const tvState = val("media_player.tv", "off");
  const tvOn = tvState !== "off" && tvState !== "unavailable" && tvState !== "unknown";
  const adgState = val("binary_sensor.adguard_protection", "on");
  const adgOff = adgState === "off";

  const container = document.getElementById("ha-container");
  container.innerHTML = `
    <div class="ha-columns">
      <div class="ha-col">
        <span class="ha-label">Solar</span>
        <div class="ha-value">${pvW}</div>
        <div class="ha-detail">${pvOff ? "Inverter switched off" : `${todayKwh} kWh today · ₹${savings} saved`}</div>
        <div class="ha-actions">
          <button class="soft-btn ${lenovoOn ? "on" : ""}" data-ha="switch/turn_on" data-payload='{"entity_id":"switch.lenovo_l340_gaming_pc"}'>${lenovoOn ? "Lenovo · On" : "Lenovo · Off"}</button>
          <button class="soft-btn ${tvOn ? "on" : ""}" data-ha="media_player/toggle" data-payload='{"entity_id":"media_player.tv"}'>${tvOn ? "TV · On" : "TV · Off"}</button>
          ${adgOff ? `<span class="ha-detail">AdGuard · Off</span>` : ""}
        </div>
      </div>

      <div class="ha-col">
        <span class="ha-label">Bedroom AC</span>
        <div class="ha-value">${acIsOff ? "Off" : `${acTarget}°`}</div>
        <div class="ha-detail">${acIsOff ? `Room ${acCur}° · Switched off` : `Room ${acCur}° · ${acState}`}</div>
        <div class="ha-actions">
          <button class="soft-btn" data-ha="climate/set_temperature" data-payload='{"entity_id":"climate.bedroom_air_conditioner","temperature":${Number(acTarget) - 1}}'>−1°</button>
          <button class="soft-btn" data-ha="climate/set_temperature" data-payload='{"entity_id":"climate.bedroom_air_conditioner","temperature":${Number(acTarget) + 1}}'>+1°</button>
          <button class="soft-btn ${!acIsOff ? "on" : ""}" data-ha="climate/toggle" data-payload='{"entity_id":"climate.bedroom_air_conditioner"}'>${!acIsOff ? "Turn Off" : "Turn On"}</button>
        </div>
      </div>

      <div class="ha-col">
        <span class="ha-label">Air · 2nd Floor</span>
        <div class="ha-value">${aqiOff ? "Off" : `${aqiRaw} AQI`}</div>
        <div class="ha-detail">${aqiOff ? "Monitor offline" : `${aqiBand} · PM2.5 ${pm25} · PM10 ${pm10}`}</div>
        <div class="ha-detail">${aqiOff ? "—" : `${aqiTemp}° · ${aqiHum}% · TVOC ${tvoc} ppb`}</div>
      </div>

      <div class="ha-col">
        <span class="ha-label">Vacuum</span>
        <div class="ha-value">${vacOff ? "Off" : `${vacBat}%`}</div>
        <div class="ha-detail">${vacOff ? "Switched off" : vacState}</div>
        <div class="ha-actions">
          <button class="soft-btn" data-ha="switch/turn_on" data-payload='{"entity_id":"switch.clean_entire_house"}'>House</button>
          <button class="soft-btn" data-ha="switch/turn_on" data-payload='{"entity_id":"switch.clean_living_room"}'>Living</button>
          <button class="soft-btn" data-ha="switch/turn_on" data-payload='{"entity_id":"switch.clean_bedroom"}'>Bedroom</button>
          <button class="soft-btn" data-ha="script/turn_on" data-payload='{"entity_id":"script.return_to_dock"}'>Dock</button>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-ha]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [domain, service] = btn.dataset.ha.split("/");
      callHa(domain, service, JSON.parse(btn.dataset.payload || "{}"));
    });
  });
}

async function loadOverview() {
  try {
    const res = await fetch("/api/overview");
    if (!res.ok) return;
    const data = await res.json();
    lastOverview = data;
    haConfigured = Boolean(data.ha_configured);
    if (data.ha_url) document.getElementById("ha-url-input").value = data.ha_url;
    renderApps(data);
    if (!haConfigured) renderHaUnconfigured();
  } catch (_) {}
}

async function loadHaSummary() {
  if (!haConfigured) return;
  try {
    const res = await fetch("/api/ha/summary");
    if (res.status === 401) {
      renderHaUnconfigured();
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    renderHaSummary(data.entities || {});
  } catch (_) {}
}

function openHaDialog() {
  document.getElementById("ha-form-status").textContent = "";
  document.getElementById("ha-dialog").showModal();
}

function initTheme() {
  const saved = localStorage.getItem("home_theme");
  if (saved) document.documentElement.setAttribute("data-theme", saved);
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    const next = cur === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("home_theme", next);
  });
}

let _searchTimer = null;

async function runUniversalSearch(query) {
  const box = document.getElementById("search-results");
  if (!query) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) return;
    const data = await res.json();
    box.innerHTML = "";

    for (const app of data.apps || []) {
      const a = document.createElement("a");
      a.className = "sr-row";
      a.href = app.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.innerHTML = `<span>${app.name}</span><span class="sr-kind">App</span>`;
      a.addEventListener("click", () => trackEvent("click", app.id));
      box.appendChild(a);
    }

    for (const h of data.home || []) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sr-row";
      btn.innerHTML = `<span>${h.name}</span><span class="sr-kind">Home</span>`;
      btn.addEventListener("click", () => callHa(h.domain, h.service, h.payload));
      box.appendChild(btn);
    }

    for (const z of (data.zims || []).slice(0, 4)) {
      const a = document.createElement("a");
      a.className = "sr-row";
      a.href = z.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.innerHTML = `<span>${z.name}</span><span class="sr-kind">Offline Pack</span>`;
      box.appendChild(a);
    }

    for (const w of data.web || []) {
      const a = document.createElement("a");
      a.className = "sr-row";
      a.href = w.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.innerHTML = `<span>${w.name}</span><span class="sr-kind">Search</span>`;
      box.appendChild(a);
    }

    box.classList.toggle("hidden", box.children.length === 0);
  } catch (_) {}
}

document.addEventListener("DOMContentLoaded", async () => {
  initTheme();
  updateClock();
  setInterval(updateClock, 15000);

  const searchInput = document.getElementById("search-input");
  searchInput.addEventListener("input", () => {
    if (lastOverview) renderApps(lastOverview);
    clearTimeout(_searchTimer);
    const q = searchInput.value.trim();
    _searchTimer = setTimeout(() => runUniversalSearch(q), 90);
  });

  document.getElementById("search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = searchInput.value.trim();
    if (q) {
      trackEvent("search", q);
      const wikiBase = window.location.hostname === "100.83.26.115" || window.location.hostname === "pi"
        ? "http://100.83.26.115:8085"
        : "http://wiki.home.pi.local";
      window.open(`${wikiBase}/search?pattern=${encodeURIComponent(q)}`, "_blank", "noopener");
    }
  });

  document.getElementById("greeting").addEventListener("click", loadAlistair);

  document.addEventListener("keydown", (e) => {
    if ((e.key === "/" || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) && document.activeElement !== searchInput) {
      e.preventDefault();
      searchInput.focus();
    }
  });

  document.getElementById("ha-settings-btn").addEventListener("click", openHaDialog);
  document.getElementById("ha-close-btn").addEventListener("click", () => document.getElementById("ha-dialog").close());
  document.getElementById("ha-cancel-btn").addEventListener("click", () => document.getElementById("ha-dialog").close());

  document.getElementById("ha-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = document.getElementById("ha-form-status");
    status.className = "form-status";
    status.textContent = "Connecting…";
    const url = document.getElementById("ha-url-input").value.trim();
    const token = document.getElementById("ha-token-input").value.trim();
    const res = await fetch("/api/ha/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, token }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      haConfigured = true;
      status.textContent = "Connected";
      await loadHaSummary();
      setTimeout(() => document.getElementById("ha-dialog").close(), 350);
    } else {
      status.className = "form-status err";
      status.textContent = data.error || "Could not connect.";
    }
  });

  if (isKioskMode()) document.body.classList.add("kiosk-mode");
  const sheetClose = document.getElementById("sheet-close-btn");
  if (sheetClose) sheetClose.addEventListener("click", closeSheet);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSheet();
  });

  trackEvent("visit");
  await Promise.all([loadOverview(), loadAlistair()]);
  if (haConfigured) await loadHaSummary();
  setInterval(loadOverview, 12000);
  setInterval(loadHaSummary, 12000);
});
