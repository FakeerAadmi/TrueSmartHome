(() => {
  const savedTheme = localStorage.getItem("pi_theme") || "dark";
  if (savedTheme === "light") document.documentElement.setAttribute("data-theme", "light");
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const next = isLight ? "dark" : "light";
    if (next === "light") document.documentElement.setAttribute("data-theme", "light");
    else document.documentElement.removeAttribute("data-theme");
    localStorage.setItem("pi_theme", next);
  });

  const onTs = window.location.hostname === "100.83.26.115" || window.location.hostname === "pi" || window.location.hostname.endsWith(".ts.net");
  document.getElementById("home-back").href = onTs ? "http://100.83.26.115:3000" : "http://home.pi.local";
  const go2rtcBase = onTs ? "http://100.83.26.115:1984" : "http://192.168.10.100:1984";
  const wsBase = go2rtcBase.replace(/^http/, "ws");

  const vsScript = document.createElement("script");
  vsScript.type = "module";
  vsScript.src = `${go2rtcBase}/video-stream.js`;
  document.head.appendChild(vsScript);

  let hd = true;
  const CAMS = [
    { id: "cam1", label: "Camera 1", sub: "Dahua HAC-HFW1209CP · Channel 1" },
    { id: "cam2", label: "Camera 2", sub: "Dahua HAC-HFW1209CP · Channel 2" },
  ];

  function render() {
    const grid = document.getElementById("cam-grid");
    grid.innerHTML = CAMS.map((c) => {
      const src = hd ? `${c.id}_hd` : c.id;
      return `
        <article class="cam-card">
          <div class="cam-frame-wrap">
            <video-stream id="vs-${c.id}" mode="webrtc,mse,hls,mjpeg"></video-stream>
          </div>
          <div class="cam-bar">
            <div>
              <div class="cam-title">${c.label}</div>
              <div class="cam-meta">${c.sub} (${hd ? "1080N Main" : "Substream"})</div>
            </div>
            <a class="action-pill" href="${go2rtcBase}/api/frame.jpeg?src=${src}" target="_blank" rel="noopener" style="text-decoration:none;">Snapshot</a>
          </div>
        </article>
      `;
    }).join("");

    CAMS.forEach((c) => {
      const src = hd ? `${c.id}_hd` : c.id;
      const el = document.getElementById(`vs-${c.id}`);
      if (el) el.src = `${wsBase}/api/ws?src=${src}`;
    });
  }

  const hdBtn = document.getElementById("quality-toggle");
  hdBtn.textContent = "HD Mode: On";
  hdBtn.classList.add("active");
  hdBtn.addEventListener("click", () => {
    hd = !hd;
    hdBtn.textContent = hd ? "HD Mode: On" : "HD Mode: Off";
    hdBtn.classList.toggle("active", hd);
    render();
  });

  render();
})();
