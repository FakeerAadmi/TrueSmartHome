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
  document.getElementById("classic-link").href = onTs ? "http://100.83.26.115:5006" : "http://192.168.10.101:5006";

  let stepMm = 10;
  let isPrinting = false;
  let isPaused = false;
  let nozzleActual = 0;
  const MIN_EXTRUDE_TEMP = 170;

  function setExtStatus(msg, isWarn = false) {
    const el = document.getElementById("ext-status");
    if (!el) return;
    el.textContent = msg || "";
    el.classList.toggle("is-warn", Boolean(isWarn && msg));
  }

  function fmtSec(s) {
    if (s == null || !Number.isFinite(s)) return "—";
    s = Math.max(0, Math.round(s));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h ? `${h}h ${m}m` : `${m}m ${sec}s`;
  }

  async function octo(path, method = "GET", body = null) {
    const opts = { method, headers: {} };
    if (body !== null) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(`/api/octo${path}`, opts);
    if (res.status === 204) return {};
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      try {
        const parsed = JSON.parse(txt);
        return { error: parsed.error || parsed.message || `HTTP ${res.status}` };
      } catch {
        return { error: txt || `HTTP ${res.status}` };
      }
    }
    return res.json().catch(() => ({}));
  }

  async function refreshStatus() {
    try {
      const [printer, job] = await Promise.all([octo("/printer"), octo("/job")]);
      const pill = document.getElementById("printer-state");
      const btnConnect = document.getElementById("btn-connect");
      if (printer.error || !printer.state) {
        pill.textContent = "Disconnected";
        pill.classList.remove("is-ok");
        btnConnect.classList.remove("hidden");
        return;
      }
      btnConnect.classList.add("hidden");
      const text = printer.state.text || "Operational";
      pill.textContent = text;
      pill.classList.toggle("is-ok", Boolean(printer.state.flags?.operational));

      const t0 = printer.temperature?.tool0;
      const bed = printer.temperature?.bed;
      nozzleActual = t0 ? Number(t0.actual) || 0 : 0;
      document.getElementById("nozzle-temp").textContent = t0 ? `${t0.actual.toFixed(1)} / ${t0.target}°C` : "— °C";
      document.getElementById("bed-temp").textContent = bed ? `${bed.actual.toFixed(1)} / ${bed.target}°C` : "— °C";

      const isCold = nozzleActual < MIN_EXTRUDE_TEMP;
      const coldHint = isCold ? `Requires nozzle ≥${MIN_EXTRUDE_TEMP}°C` : "";
      document.getElementById("btn-extrude").title = coldHint;
      document.getElementById("btn-retract").title = coldHint;
      const extEl = document.getElementById("ext-status");
      if (!isCold && extEl?.classList.contains("is-warn") && extEl.textContent.includes("Marlin cold-extrusion")) {
        setExtStatus("");
      }

      const flags = printer.state.flags || {};
      isPrinting = Boolean(flags.printing);
      isPaused = Boolean(flags.paused);

      const fname = job.job?.file?.name;
      const comp = job.progress?.completion ?? 0;
      document.getElementById("job-file").textContent = fname || "No active print";
      document.getElementById("job-pct").textContent = isPrinting || isPaused ? `${comp.toFixed(1)}%` : "Idle";
      document.getElementById("job-bar").style.width = `${Math.min(100, Math.max(0, comp))}%`;
      document.getElementById("job-elapsed").textContent = `Elapsed: ${fmtSec(job.progress?.printTime)}`;
      document.getElementById("job-left").textContent = `Remaining: ${fmtSec(job.progress?.printTimeLeft)}`;

      const btnPause = document.getElementById("btn-pause");
      const btnCancel = document.getElementById("btn-cancel");
      btnPause.disabled = !(isPrinting || isPaused);
      btnCancel.disabled = !(isPrinting || isPaused);
      btnPause.textContent = isPaused ? "Resume" : "Pause";
    } catch {
      document.getElementById("printer-state").textContent = "Offline";
    }
  }

  async function refreshFiles() {
    const list = document.getElementById("files-list");
    try {
      const data = await octo("/files");
      const files = (data.files || []).filter((f) => f.type === "machinecode");
      if (!files.length) {
        list.innerHTML = `<div class="empty-files">No G-code files yet. Upload one to start printing.</div>`;
        return;
      }
      list.innerHTML = files.slice(0, 30).map((f) => `
        <div class="file-row">
          <div class="file-info">
            <div class="file-name">${f.display || f.name}</div>
            <div class="file-meta">${f.origin === "sdcard" ? "SD Card" : "Local"} &middot; ${((f.size || 0) / 1048576).toFixed(2)} MB</div>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="mini-pill print-file-btn" data-origin="${f.origin}" data-path="${encodeURIComponent(f.path)}">Print</button>
            <button type="button" class="mini-pill del-file-btn" data-origin="${f.origin}" data-path="${encodeURIComponent(f.path)}">&times;</button>
          </div>
        </div>
      `).join("");

      list.querySelectorAll(".print-file-btn").forEach((b) => {
        b.addEventListener("click", async () => {
          await octo(`/files/${b.dataset.origin}/${b.dataset.path}`, "POST", { command: "select", print: true });
          refreshStatus();
        });
      });
      list.querySelectorAll(".del-file-btn").forEach((b) => {
        b.addEventListener("click", async () => {
          await octo(`/files/${b.dataset.origin}/${b.dataset.path}`, "DELETE");
          refreshFiles();
        });
      });
    } catch {
      list.innerHTML = `<div class="empty-files">Could not load files.</div>`;
    }
  }

  document.getElementById("btn-connect").addEventListener("click", async () => {
    await octo("/connection", "POST", { command: "connect", port: "/dev/ttyUSB0", baudrate: 115200 });
    setTimeout(refreshStatus, 2000);
  });

  document.getElementById("btn-pause").addEventListener("click", async () => {
    await octo("/job", "POST", { command: "pause", action: isPaused ? "resume" : "pause" });
    setTimeout(refreshStatus, 500);
  });

  document.getElementById("btn-cancel").addEventListener("click", async () => {
    if (!confirm("Cancel the active print?")) return;
    await octo("/job", "POST", { command: "cancel" });
    setTimeout(refreshStatus, 500);
  });

  document.querySelectorAll("[data-temp]").forEach((b) => {
    b.addEventListener("click", async () => {
      const [n, bed] = b.dataset.temp.split(",").map(Number);
      await octo("/printer/tool", "POST", { command: "target", targets: { tool0: n } });
      await octo("/printer/bed", "POST", { command: "target", target: bed });
      setTimeout(refreshStatus, 500);
    });
  });

  document.getElementById("set-nozzle").addEventListener("click", async () => {
    const v = Number(document.getElementById("nozzle-target").value);
    if (Number.isFinite(v)) await octo("/printer/tool", "POST", { command: "target", targets: { tool0: v } });
    setTimeout(refreshStatus, 400);
  });

  document.getElementById("set-bed").addEventListener("click", async () => {
    const v = Number(document.getElementById("bed-target").value);
    if (Number.isFinite(v)) await octo("/printer/bed", "POST", { command: "target", target: v });
    setTimeout(refreshStatus, 400);
  });

  document.querySelectorAll("#step-pills button").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#step-pills button").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      stepMm = Number(b.dataset.step);
    });
  });

  document.querySelectorAll("[data-jog]").forEach((b) => {
    b.addEventListener("click", async () => {
      const [axis, dir] = b.dataset.jog.split(",");
      await octo("/printer/printhead", "POST", { command: "jog", [axis]: Number(dir) * stepMm });
    });
  });

  async function runExtrude(amount) {
    if (nozzleActual < MIN_EXTRUDE_TEMP) {
      setExtStatus(
        `Nozzle is ${nozzleActual.toFixed(0)}°C — heat to ≥${MIN_EXTRUDE_TEMP}°C before extruding or retracting (Marlin cold-extrusion protection).`,
        true,
      );
      return;
    }
    const res = await octo("/printer/tool", "POST", { command: "extrude", amount });
    if (res && res.error) {
      setExtStatus(`Extruder error: ${res.error}`, true);
    } else {
      setExtStatus(amount > 0 ? `Extruded ${amount}mm.` : `Retracted ${Math.abs(amount)}mm.`, false);
    }
  }

  document.getElementById("btn-home").addEventListener("click", () =>
    octo("/printer/printhead", "POST", { command: "home", axes: ["x", "y", "z"] }),
  );
  document.getElementById("btn-extrude").addEventListener("click", () => runExtrude(10));
  document.getElementById("btn-retract").addEventListener("click", () => runExtrude(-10));
  document.getElementById("btn-motors").addEventListener("click", () =>
    octo("/printer/command", "POST", { command: "M84" }),
  );

  document.getElementById("gcode-upload").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    await fetch("/api/octo/files/local", { method: "POST", body: fd });
    e.target.value = "";
    refreshFiles();
  });

  refreshStatus();
  refreshFiles();
  setInterval(refreshStatus, 3000);
})();
