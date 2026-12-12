(() => {
  if (window.__piSharedNavLoaded) return;
  window.__piSharedNavLoaded = true;

  const LINKS = [
    { label: "Home", href: "http://home.pi.local" },
    { label: "Wikipedia", href: "http://wiki.home.pi.local" },
    { label: "Reading", href: "http://read.home.pi.local" },
    { label: "PDF", href: "http://pdf.home.pi.local" },
    { label: "Photos", href: "http://photos.home.pi.local" },
    { label: "Music", href: "http://music.home.pi.local" },
    { label: "Tools", href: "http://tools.home.pi.local" },
  ];

  const host = document.createElement("div");
  host.id = "pi-shared-nav-host";
  const shadow = host.attachShadow({ mode: "open" });

  const curHost = window.location.hostname;

  shadow.innerHTML = `
    <style>
      .dock {
        position: fixed;
        right: 16px;
        bottom: 16px;
        z-index: 2147483647;
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 5px 8px;
        border-radius: 999px;
        background: rgba(28, 28, 31, 0.78);
        backdrop-filter: blur(22px) saturate(160%);
        -webkit-backdrop-filter: blur(22px) saturate(160%);
        border: 1px solid rgba(255, 255, 255, 0.11);
        box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);
        font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
      }
      a {
        text-decoration: none;
        color: #98989f;
        font-size: 12px;
        font-weight: 500;
        padding: 5px 10px;
        border-radius: 999px;
        transition: background-color 140ms ease, color 140ms ease;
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
      @media (max-width: 640px) {
        .dock {
          right: 10px;
          left: 10px;
          bottom: 10px;
          overflow-x: auto;
          justify-content: flex-start;
        }
      }
    </style>
    <nav class="dock" aria-label="Home switcher">
      ${LINKS.map((l) => {
        const active = l.href.includes(curHost) ? "active" : "";
        return `<a class="${active}" href="${l.href}">${l.label}</a>`;
      }).join("")}
    </nav>
  `;

  document.addEventListener("DOMContentLoaded", () => {
    document.body.appendChild(host);
  });
})();
