let allEntries = [];
let activeFilter = "all";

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

function renderShelf() {
  const mainShelf = document.getElementById("main-shelf");
  const docsShelf = document.getElementById("docs-shelf");
  const docsSection = document.getElementById("docs-section");
  const q = document.getElementById("wiki-search-input").value.trim().toLowerCase();

  mainShelf.innerHTML = "";
  docsShelf.innerHTML = "";

  for (const item of allEntries) {
    const isDocs = item.name.startsWith("devdocs_");
    if (activeFilter === "eng" && (item.language !== "eng" || isDocs)) continue;
    if (activeFilter === "hin" && item.language !== "hin") continue;
    if (activeFilter === "docs" && !isDocs) continue;

    if (q && !item.title.toLowerCase().includes(q) && !item.summary.toLowerCase().includes(q)) {
      continue;
    }

    const a = document.createElement("a");
    a.className = "book-tile";
    a.href = item.href;

    const title = item.flavour === "mini" && item.name === "wikipedia_en_all"
      ? "Wikipedia (Full)"
      : item.flavour === "maxi" && item.name === "wikipedia_en_top"
      ? "Wikipedia (Illustrated)"
      : item.language === "hin"
      ? "Hindi Wikipedia"
      : item.title;

    a.innerHTML = `
      <img class="book-icon" src="${item.icon}" alt="" loading="lazy" />
      <div class="book-meta">
        <span class="book-title">${title}</span>
        <span class="book-desc">${item.summary}</span>
      </div>
    `;

    (isDocs ? docsShelf : mainShelf).appendChild(a);
  }

  docsSection.classList.toggle("hidden", docsShelf.children.length === 0);
}

document.addEventListener("DOMContentLoaded", async () => {
  initTheme();

  const onTs = window.location.hostname === "100.83.26.115" || window.location.hostname === "pi";
  if (onTs) {
    document.getElementById("home-back").href = "http://100.83.26.115:3000";
  }

  document.querySelectorAll(".filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeFilter = btn.dataset.filter;
      renderShelf();
    });
  });

  document.getElementById("wiki-search-input").addEventListener("input", renderShelf);

  try {
    const res = await fetch("/api/wiki/catalog");
    if (res.ok) {
      const data = await res.json();
      allEntries = data.entries || [];
      renderShelf();
    }
  } catch (_) {}
});
