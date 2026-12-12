(() => {
  if (window.__piSharedNavLoaded) return;
  window.__piSharedNavLoaded = true;

  const h = window.location.hostname;
  const onTs = h === "100.83.26.115" || h === "pi" || h.endsWith(".ts.net");
  const portMap = { "8085": "wiki", "5005": "read", "8091": "pdf", "4533": "music", "8086": "tools", "8087": "chef", "8089": "draw", "8123": "ha", "2284": "photos", "8010": "docs", "3006": "dns", "3001": "status", "8090": "metrics", "9000": "docker" };
  const appId = onTs ? (portMap[window.location.port] || "home") : h.split(".")[0];
  document.documentElement.dataset.piApp = appId;

  const LINKS = onTs
    ? [
        { id: "home", label: "Home", href: "http://100.83.26.115:3000" },
        { id: "wiki", label: "Wikipedia", href: "http://100.83.26.115:8085" },
        { id: "read", label: "Reading", href: "http://100.83.26.115:5005" },
        { id: "pdf", label: "PDF", href: "http://100.83.26.115:8091" },
        { id: "music", label: "Music", href: "http://100.83.26.115:4533" },
        { id: "tools", label: "Tools", href: "http://100.83.26.115:8086" },
      ]
    : [
        { id: "home", label: "Home", href: "http://home.pi.local" },
        { id: "wiki", label: "Wikipedia", href: "http://wiki.home.pi.local" },
        { id: "read", label: "Reading", href: "http://read.home.pi.local" },
        { id: "pdf", label: "PDF", href: "http://pdf.home.pi.local" },
        { id: "music", label: "Music", href: "http://music.home.pi.local" },
        { id: "tools", label: "Tools", href: "http://tools.home.pi.local" },
      ];

  const host = document.createElement("div");
  host.id = "pi-shared-nav-host";
  const shadow = host.attachShadow({ mode: "open" });

  shadow.innerHTML = `
    <style>
      .dock {
        position: fixed;
        left: 50%;
        transform: translateX(-50%);
        bottom: 14px;
        z-index: 2147483647;
        display: flex;
        align-items: center;
        gap: 3px;
        padding: 5px 7px;
        border-radius: 999px;
        background: rgba(22, 22, 25, 0.78);
        backdrop-filter: blur(22px) saturate(160%);
        -webkit-backdrop-filter: blur(22px) saturate(160%);
        border: 1px solid rgba(255, 255, 255, 0.11);
        box-shadow: 0 8px 30px rgba(0, 0, 0, 0.32);
        font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
        max-width: calc(100vw - 24px);
        overflow-x: auto;
        scrollbar-width: none;
        opacity: 0.88;
        transition: opacity 220ms ease;
      }
      .dock:hover { opacity: 1; }
      .dock::-webkit-scrollbar { display: none; }
      a {
        text-decoration: none;
        color: #98989f;
        font-size: 12px;
        font-weight: 500;
        padding: 6px 11px;
        border-radius: 999px;
        transition: background-color 160ms ease, color 160ms ease;
        white-space: nowrap;
      }
      a:hover {
        color: #f5f5f7;
        background: rgba(255, 255, 255, 0.09);
      }
      a.active {
        color: #0e0e10;
        background: #f5f5f7;
      }
      @media (max-width: 680px) {
        .dock {
          bottom: max(10px, env(safe-area-inset-bottom));
          padding: 4px 6px;
        }
        a {
          font-size: 11.5px;
          padding: 6px 9px;
        }
      }
    </style>
    <nav class="dock" aria-label="Home switcher">
      ${LINKS.map((l) => {
        const active = l.id === appId ? "active" : "";
        return `<a class="${active}" href="${l.href}">${l.label}</a>`;
      }).join("")}
    </nav>
  `;

  const mount = () => {
    if (document.body && !document.getElementById("pi-shared-nav-host")) {
      document.body.appendChild(host);
    }
    if (appId === "wiki") {
      // Strip emoji characters from Kiwix /viewer toolbar buttons
      const libBtn = document.querySelector("#kiwix_serve_taskbar_library_button button");
      if (libBtn) libBtn.textContent = "Library";
      const randBtn = document.querySelector("#kiwix_serve_taskbar_random_button button");
      if (randBtn) randBtn.textContent = "Random";
      const searchLbl = document.querySelector("label[for='kiwixsearchbox']");
      if (searchLbl) searchLbl.textContent = "Search";
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
