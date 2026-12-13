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

  if (window.location.hostname.startsWith("map.")) {
    document.querySelector(".hud-home").href = "http://home.pi.local";
  } else {
    document.querySelector(".hud-home").href = "/";
  }

  const PLACES = [
    { name: "Nashik City", region: "Maharashtra", lat: 19.9975, lon: 73.7898, z: 13 },
    { name: "Panchavati & Ramkund", region: "Nashik", lat: 20.0086, lon: 73.7921, z: 15 },
    { name: "College Road", region: "Nashik", lat: 20.0059, lon: 73.7641, z: 15 },
    { name: "Gangapur Dam", region: "Nashik", lat: 20.0297, lon: 73.6716, z: 14 },
    { name: "Sula Vineyards", region: "Nashik", lat: 20.0061, lon: 73.6887, z: 14 },
    { name: "Trimbakeshwar", region: "Nashik District", lat: 19.9322, lon: 73.5306, z: 14 },
    { name: "Pandavleni Caves", region: "Nashik", lat: 19.9408, lon: 73.7483, z: 14 },
    { name: "Nashik Road Railway Station", region: "Nashik", lat: 19.9482, lon: 73.8424, z: 15 },
    { name: "Deolali Camp", region: "Nashik", lat: 19.9481, lon: 73.8294, z: 14 },
    { name: "Ozar Airport (ISK)", region: "Nashik", lat: 20.1194, lon: 73.9136, z: 13 },
    { name: "Igatpuri", region: "Nashik District", lat: 19.6967, lon: 73.5625, z: 13 },
    { name: "Sinnar", region: "Nashik District", lat: 19.8458, lon: 73.9986, z: 13 },
    { name: "Mumbai", region: "Maharashtra", lat: 19.0760, lon: 72.8777, z: 10 },
    { name: "Thane", region: "Maharashtra", lat: 19.2183, lon: 72.9781, z: 10 },
    { name: "Pune", region: "Maharashtra", lat: 18.5204, lon: 73.8567, z: 10 },
    { name: "Lonar Crater Lake", region: "Maharashtra", lat: 19.9756, lon: 76.5082, z: 10 },
    { name: "Chhatrapati Sambhajinagar", region: "Maharashtra", lat: 19.8762, lon: 75.3433, z: 10 },
    { name: "Nagpur", region: "Maharashtra", lat: 21.1458, lon: 79.0882, z: 10 },
    { name: "New Delhi", region: "India", lat: 28.6139, lon: 77.2090, z: 7 },
    { name: "Bengaluru", region: "India", lat: 12.9716, lon: 77.5946, z: 7 },
    { name: "Goa", region: "India", lat: 15.2993, lon: 74.1240, z: 7 },
    { name: "London", region: "UK", lat: 51.5072, lon: -0.1276, z: 4 },
  ];

  const REGIONS = {
    nashik: { lat: 19.9975, lon: 73.7898, z: 13 },
    maharashtra: { lat: 19.4, lon: 75.8, z: 8 },
    india: { lat: 21.5, lon: 79.0, z: 5 },
    world: { lat: 20.0, lon: 25.0, z: 2 },
  };

  const map = L.map("map", {
    center: [19.9975, 73.7898],
    zoom: 13,
    minZoom: 1,
    maxZoom: 15,
    zoomControl: false,
  });

  L.tileLayer("/api/map/tiles/{z}/{x}/{y}.png", {
    minZoom: 0,
    maxZoom: 15,
    errorTileUrl: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  }).addTo(map);

  let activePin = null;
  function jumpTo(lat, lon, z, label = "") {
    map.flyTo([lat, lon], z, { duration: 0.7 });
    if (activePin) { map.removeLayer(activePin); activePin = null; }
    if (label) {
      activePin = L.circleMarker([lat, lon], { radius: 7, color: "#fff", weight: 2, fillColor: "#3b82f6", fillOpacity: 0.95 })
        .addTo(map)
        .bindPopup(label)
        .openPopup();
    }
  }

  document.querySelectorAll(".hud-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".hud-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const r = REGIONS[btn.dataset.jump];
      if (r) jumpTo(r.lat, r.lon, r.z);
    });
  });

  document.getElementById("zoom-in").addEventListener("click", () => map.zoomIn());
  document.getElementById("zoom-out").addEventListener("click", () => map.zoomOut());

  const coordPill = document.getElementById("coord-pill");
  map.on("moveend zoomend", () => {
    const c = map.getCenter();
    coordPill.textContent = `z${map.getZoom()} · ${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}`;
  });

  const searchInput = document.getElementById("place-search");
  const dropdown = document.getElementById("place-dropdown");

  function renderDropdown(q) {
    const ql = q.trim().toLowerCase();
    const matches = ql
      ? PLACES.filter((p) => p.name.toLowerCase().includes(ql) || p.region.toLowerCase().includes(ql))
      : PLACES.slice(0, 8);
    if (!matches.length) {
      dropdown.classList.add("hidden");
      return;
    }
    dropdown.innerHTML = matches.map((p, i) => `
      <button type="button" class="hud-drop-item" data-idx="${i}">
        <span>${p.name}</span>
        <span>${p.region}</span>
      </button>
    `).join("");
    dropdown.classList.remove("hidden");
    dropdown.querySelectorAll(".hud-drop-item").forEach((b) => {
      b.addEventListener("click", () => {
        const p = matches[Number(b.dataset.idx)];
        searchInput.value = p.name;
        dropdown.classList.add("hidden");
        jumpTo(p.lat, p.lon, p.z, p.name);
      });
    });
  }

  searchInput.addEventListener("focus", () => renderDropdown(searchInput.value));
  searchInput.addEventListener("input", () => renderDropdown(searchInput.value));
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".hud-search-wrap")) dropdown.classList.add("hidden");
  });
})();
