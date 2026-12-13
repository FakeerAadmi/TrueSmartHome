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

  if (window.location.hostname.startsWith("vault.")) {
    document.getElementById("home-back").href = "http://home.pi.local";
  }

  let profiles = [];
  let selectedProfile = null;
  let token = "";
  let items = [];
  let activeCat = "All";
  let revealed = new Set();

  const CATS = ["All", "Banking", "Social", "Work", "Wi-Fi & Home", "Shopping", "Other"];

  const lockView = document.getElementById("lock-view");
  const unlockedView = document.getElementById("unlocked-view");
  const searchForm = document.getElementById("vault-search-form");
  const searchInput = document.getElementById("vault-search");
  const addBtn = document.getElementById("add-item-btn");
  const lockBtn = document.getElementById("lock-btn");
  const subtitle = document.getElementById("vault-subtitle");

  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  async function loadProfiles() {
    const res = await fetch("/api/vault/profiles");
    const data = await res.json();
    profiles = data.profiles || [];
    renderProfiles();
  }

  function renderProfiles() {
    const wrap = document.getElementById("profile-pills");
    wrap.innerHTML = "";
    profiles.forEach((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `profile-pill ${selectedProfile && selectedProfile.id === p.id ? "active" : ""}`;
      b.textContent = p.name;
      b.addEventListener("click", () => {
        selectedProfile = p;
        document.getElementById("create-form").classList.add("hidden");
        document.getElementById("unlock-form").classList.remove("hidden");
        document.getElementById("unlock-label").textContent = `Unlock ${p.name}'s vault`;
        document.getElementById("unlock-err").classList.add("hidden");
        renderProfiles();
        document.getElementById("unlock-pin").focus();
      });
      wrap.appendChild(b);
    });

    const addP = document.createElement("button");
    addP.type = "button";
    addP.className = `profile-pill ${selectedProfile === "NEW" ? "active" : ""}`;
    addP.textContent = "+ New Profile";
    addP.addEventListener("click", () => {
      selectedProfile = "NEW";
      document.getElementById("unlock-form").classList.add("hidden");
      document.getElementById("create-form").classList.remove("hidden");
      document.getElementById("create-err").classList.add("hidden");
      renderProfiles();
      document.getElementById("new-name").focus();
    });
    wrap.appendChild(addP);
  }

  document.getElementById("unlock-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!selectedProfile || selectedProfile === "NEW") return;
    const pin = document.getElementById("unlock-pin").value;
    const res = await fetch("/api/vault/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile_id: selectedProfile.id, pin }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = document.getElementById("unlock-err");
      err.textContent = data.error || "Failed to unlock";
      err.classList.remove("hidden");
      return;
    }
    document.getElementById("unlock-pin").value = "";
    enterVault(data.token, data.name);
  });

  document.getElementById("create-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("new-name").value.trim();
    const pin = document.getElementById("new-pin").value;
    const res = await fetch("/api/vault/profiles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, pin }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = document.getElementById("create-err");
      err.textContent = data.error || "Could not create profile";
      err.classList.remove("hidden");
      return;
    }
    document.getElementById("new-name").value = "";
    document.getElementById("new-pin").value = "";
    await loadProfiles();
    enterVault(data.token, data.name);
  });

  async function enterVault(tok, profileName) {
    token = tok;
    revealed.clear();
    lockView.classList.add("hidden");
    unlockedView.classList.remove("hidden");
    searchForm.classList.remove("hidden");
    addBtn.classList.remove("hidden");
    lockBtn.classList.remove("hidden");
    subtitle.textContent = `${profileName}'s encrypted vault`;
    renderCategories();
    await loadItems();
  }

  async function loadItems() {
    const res = await fetch("/api/vault/items", { headers: { "X-Vault-Token": token } });
    if (res.status === 401 || res.status === 403) {
      lockVault();
      return;
    }
    const data = await res.json();
    items = data.items || [];
    renderItems();
  }

  function lockVault() {
    if (token) fetch("/api/vault/lock", { method: "POST", headers: { "X-Vault-Token": token } }).catch(() => {});
    token = "";
    items = [];
    revealed.clear();
    lockView.classList.remove("hidden");
    unlockedView.classList.add("hidden");
    searchForm.classList.add("hidden");
    addBtn.classList.add("hidden");
    lockBtn.classList.add("hidden");
    subtitle.textContent = "Select a profile to unlock";
  }

  lockBtn.addEventListener("click", lockVault);

  function renderCategories() {
    const bar = document.getElementById("cat-bar");
    bar.innerHTML = "";
    CATS.forEach((c) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `profile-pill ${activeCat === c ? "active" : ""}`;
      b.textContent = c;
      b.addEventListener("click", () => {
        activeCat = c;
        renderCategories();
        renderItems();
      });
      bar.appendChild(b);
    });
  }

  function renderItems() {
    const grid = document.getElementById("items-grid");
    const q = searchInput.value.trim().toLowerCase();
    const filtered = items.filter((it) => {
      if (activeCat !== "All" && it.category !== activeCat) return false;
      if (!q) return true;
      return it.title.toLowerCase().includes(q) || it.username.toLowerCase().includes(q) || it.notes.toLowerCase().includes(q);
    });

    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-cell">No saved logins here yet. Click "Add Login" to store one.</div>`;
      return;
    }

    grid.innerHTML = filtered.map((it) => {
      const show = revealed.has(it.id);
      return `
        <article class="item-card">
          <div class="item-head">
            <span class="item-title">${esc(it.title)}</span>
            <span class="item-cat">${esc(it.category)}</span>
          </div>
          ${it.username ? `
            <div class="item-row">
              <span class="item-val">${esc(it.username)}</span>
              <button type="button" class="mini-btn copy-btn" data-val="${esc(it.username)}">Copy</button>
            </div>
          ` : ""}
          <div class="item-row">
            <span class="item-val">${show ? esc(it.password) : "••••••••••••"}</span>
            <div style="display:flex;gap:6px;">
              <button type="button" class="mini-btn rev-btn" data-id="${it.id}">${show ? "Hide" : "Show"}</button>
              <button type="button" class="mini-btn copy-btn" data-val="${esc(it.password)}">Copy</button>
            </div>
          </div>
          ${it.notes ? `<div class="form-label">${esc(it.notes)}</div>` : ""}
          <div class="item-actions">
            <button type="button" class="mini-btn edit-btn" data-id="${it.id}">Edit</button>
            <button type="button" class="mini-btn del-btn" data-id="${it.id}">Delete</button>
          </div>
        </article>
      `;
    }).join("");

    grid.querySelectorAll(".copy-btn").forEach((b) => {
      b.addEventListener("click", () => {
        navigator.clipboard.writeText(b.dataset.val || "").then(() => {
          const prev = b.textContent;
          b.textContent = "Copied";
          setTimeout(() => { b.textContent = prev; }, 1200);
        });
      });
    });

    grid.querySelectorAll(".rev-btn").forEach((b) => {
      b.addEventListener("click", () => {
        const id = Number(b.dataset.id);
        if (revealed.has(id)) revealed.delete(id); else revealed.add(id);
        renderItems();
      });
    });

    grid.querySelectorAll(".edit-btn").forEach((b) => {
      b.addEventListener("click", () => {
        const it = items.find((x) => x.id === Number(b.dataset.id));
        if (it) openModal(it);
      });
    });

    grid.querySelectorAll(".del-btn").forEach((b) => {
      b.addEventListener("click", async () => {
        await fetch(`/api/vault/items/${b.dataset.id}`, {
          method: "DELETE",
          headers: { "X-Vault-Token": token },
        });
        await loadItems();
      });
    });
  }

  searchInput.addEventListener("input", renderItems);
  searchForm.addEventListener("submit", (e) => e.preventDefault());

  const modal = document.getElementById("item-modal");
  function openModal(it = null) {
    document.getElementById("modal-title").textContent = it ? "Edit Login" : "Add Login";
    document.getElementById("item-id").value = it ? it.id : "";
    document.getElementById("item-title").value = it ? it.title : "";
    document.getElementById("item-user").value = it ? it.username : "";
    document.getElementById("item-pass").value = it ? it.password : "";
    document.getElementById("item-cat").value = it ? it.category : "Other";
    document.getElementById("item-url").value = it ? it.url : "";
    document.getElementById("item-notes").value = it ? it.notes : "";
    modal.showModal();
  }

  addBtn.addEventListener("click", () => openModal());
  document.getElementById("modal-close").addEventListener("click", () => modal.close());
  document.getElementById("modal-cancel").addEventListener("click", () => modal.close());

  document.getElementById("gen-pw-btn").addEventListener("click", () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_";
    const arr = new Uint32Array(18);
    crypto.getRandomValues(arr);
    document.getElementById("item-pass").value = Array.from(arr, (n) => chars[n % chars.length]).join("");
  });

  document.getElementById("item-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      id: document.getElementById("item-id").value || null,
      title: document.getElementById("item-title").value,
      username: document.getElementById("item-user").value,
      password: document.getElementById("item-pass").value,
      category: document.getElementById("item-cat").value,
      url: document.getElementById("item-url").value,
      notes: document.getElementById("item-notes").value,
    };
    await fetch("/api/vault/items", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Vault-Token": token },
      body: JSON.stringify(payload),
    });
    modal.close();
    await loadItems();
  });

  loadProfiles();
})();
