(() => {
  const saved = localStorage.getItem("pi_theme");
  if (saved === "light") document.documentElement.setAttribute("data-theme", "light");
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const next = isLight ? "dark" : "light";
    if (next === "light") document.documentElement.setAttribute("data-theme", "light");
    else document.documentElement.removeAttribute("data-theme");
    localStorage.setItem("pi_theme", next);
  });

  let collections = [];
  let activeCol = "fmhy";
  let activeDoc = "beginners-guide";

  const tabsEl = document.getElementById("col-tabs");
  const subEl = document.getElementById("sub-tabs");
  const bodyEl = document.getElementById("doc-body");
  const searchInput = document.getElementById("col-search");

  function renderTabs() {
    tabsEl.innerHTML = "";
    for (const c of collections) {
      const b = document.createElement("button");
      b.className = `tab-pill ${c.id === activeCol ? "active" : ""}`;
      b.type = "button";
      b.textContent = c.title;
      b.addEventListener("click", () => {
        activeCol = c.id;
        activeDoc = c.pages[0] ? c.pages[0].id : "readme";
        renderTabs();
        renderSubTabs();
        loadDoc(activeCol, activeDoc);
      });
      tabsEl.appendChild(b);
    }
  }

  function renderSubTabs() {
    const col = collections.find((c) => c.id === activeCol);
    if (!col || col.pages.length <= 1) {
      subEl.classList.add("hidden");
      subEl.innerHTML = "";
      return;
    }
    subEl.classList.remove("hidden");
    subEl.innerHTML = "";
    for (const p of col.pages) {
      const b = document.createElement("button");
      b.className = `sub-pill ${p.id === activeDoc ? "active" : ""}`;
      b.type = "button";
      b.textContent = p.title;
      b.addEventListener("click", () => {
        activeDoc = p.id;
        renderSubTabs();
        loadDoc(activeCol, activeDoc);
      });
      subEl.appendChild(b);
    }
  }

  async function loadDoc(col, doc) {
    bodyEl.textContent = "Loading…";
    try {
      const res = await fetch(`/api/collections/doc?col=${encodeURIComponent(col)}&doc=${encodeURIComponent(doc)}`);
      const data = await res.json();
      if (!res.ok || !data.html) {
        bodyEl.textContent = data.error || "Document not found.";
        return;
      }
      bodyEl.innerHTML = data.html;
      bodyEl.querySelectorAll("[data-tldr]").forEach((el) => {
        el.addEventListener("click", (e) => {
          e.preventDefault();
          loadDoc("tldr", el.getAttribute("data-tldr"));
        });
      });
    } catch (e) {
      bodyEl.textContent = "Could not load offline collection.";
    }
  }

  async function runSearch(q) {
    if (!q.trim()) {
      loadDoc(activeCol, activeDoc);
      return;
    }
    bodyEl.textContent = "Searching offline collections…";
    const res = await fetch(`/api/collections/search?q=${encodeURIComponent(q.trim())}`);
    const data = await res.json();
    const hits = data.hits || [];
    if (!hits.length) {
      bodyEl.innerHTML = `<p>No offline matches for <strong>${q.replace(/</g, "&lt;")}</strong>.</p>`;
      return;
    }
    bodyEl.innerHTML = hits.map((h) => `
      <div class="search-hit" data-col="${h.col}" data-doc="${h.doc}">
        <div class="search-hit-label">${h.label}</div>
        <div>${h.snippet.replace(/</g, "&lt;")}</div>
      </div>
    `).join("");
    bodyEl.querySelectorAll(".search-hit").forEach((el) => {
      el.addEventListener("click", () => {
        activeCol = el.getAttribute("data-col");
        activeDoc = el.getAttribute("data-doc");
        renderTabs();
        renderSubTabs();
        loadDoc(activeCol, activeDoc);
      });
    });
  }

  document.getElementById("col-search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    runSearch(searchInput.value);
  });

  async function init() {
    const res = await fetch("/api/collections/list");
    const data = await res.json();
    collections = data.collections || [];
    if (collections.length) {
      const fmhy = collections.find((c) => c.id === "fmhy") || collections[0];
      activeCol = fmhy.id;
      const bg = fmhy.pages.find((p) => p.id === "beginners-guide") || fmhy.pages[0];
      activeDoc = bg ? bg.id : "readme";
      renderTabs();
      renderSubTabs();
      loadDoc(activeCol, activeDoc);
    } else {
      bodyEl.textContent = "No offline collections found yet.";
    }
  }

  init();
})();
