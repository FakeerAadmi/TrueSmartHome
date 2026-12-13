(() => {
  const META = {
    birds: { title: "Bird ID Index", sub: "Field guide, plumage, calls, and habitats", placeholder: "Search bird name, call, or field mark" },
    movies: { title: "Movie Database", sub: "Offline cinema catalogue, cast, and ratings", placeholder: "Search title, director, actor, or plot" },
    jokes: { title: "Jokes & Riddles", sub: "One-liners, puns, dry wit, and riddles", placeholder: "Search jokes or riddles" },
    facts: { title: "Did You Know", sub: "Curated facts across mind, space, nature, and tech", placeholder: "Search facts" },
  };

  let activeTab = ["birds", "movies", "jokes", "facts"].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : "birds";

  let state = {
    q: "",
    birdRegion: "All",
    birdSize: "All",
    birdColor: "All",
    birdHabitat: "All",
    movieGenre: "All",
    movieDecade: "All",
    movieSort: "rating",
    movieOffset: 0,
    jokeKind: "all",
    jokeCat: "All",
    factCat: "All",
  };

  let loadedMovies = [];
  let loadedFacts = [];
  let factIdx = 0;

  const FACT_SUBJECTS = [
    "All",
    "Psychology & Mind",
    "Space & Physics",
    "Nature & Biology",
    "Tech & Computing",
    "History & Culture",
    "India & Geography",
    "Human Body & Medicine",
    "Art, Music & Language",
    "Everyday Science",
    "Cinema & Trivia",
  ];

  // Theme sync
  const savedTheme = localStorage.getItem("pi_theme") || "dark";
  if (savedTheme === "light") document.documentElement.setAttribute("data-theme", "light");
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const next = isLight ? "dark" : "light";
    if (next === "light") document.documentElement.setAttribute("data-theme", "light");
    else document.documentElement.removeAttribute("data-theme");
    localStorage.setItem("pi_theme", next);
  });

  const searchInput = document.getElementById("almanac-search");
  const filterRow = document.getElementById("filter-row");
  const grid = document.getElementById("results-grid");
  const countLine = document.getElementById("count-line");
  const loadMoreWrap = document.getElementById("load-more-wrap");
  const loadMoreBtn = document.getElementById("load-more-btn");

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function makeSelect(options, current, onChange) {
    const sel = document.createElement("select");
    sel.className = "filter-select";
    options.forEach(([val, label]) => {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = label;
      if (val === current) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener("change", () => onChange(sel.value));
    return sel;
  }

  function renderFilters() {
    filterRow.innerHTML = "";
    if (activeTab === "birds") {
      filterRow.appendChild(makeSelect([["All", "All regions"], ["India", "India"], ["Global", "Global"]], state.birdRegion, (v) => { state.birdRegion = v; fetchData(); }));
      filterRow.appendChild(makeSelect([["All", "All sizes"], ["Tiny", "Tiny (Sparrow)"], ["Small", "Small (Myna)"], ["Medium", "Medium (Pigeon)"], ["Large", "Large (Eagle+)"]], state.birdSize, (v) => { state.birdSize = v; fetchData(); }));
      filterRow.appendChild(makeSelect([["All", "Any colour"], ["Blue", "Blue"], ["Green", "Green"], ["Black", "Black"], ["White", "White"], ["Brown", "Brown"], ["Grey", "Grey"], ["Yellow", "Yellow"], ["Red/Orange", "Red / Orange"]], state.birdColor, (v) => { state.birdColor = v; fetchData(); }));
      filterRow.appendChild(makeSelect([["All", "All habitats"], ["Garden & Urban", "Garden & Urban"], ["Wetland & Water", "Wetland & Water"], ["Forest & Woodland", "Forest & Woodland"], ["Grassland & Open", "Grassland & Open"], ["Raptor & Sky", "Raptor & Sky"]], state.birdHabitat, (v) => { state.birdHabitat = v; fetchData(); }));
    } else if (activeTab === "movies") {
      filterRow.appendChild(makeSelect([
        ["All", "All genres"], ["Bollywood", "Bollywood (All)"], ["Bollywood Series", "Bollywood Series"], ["Drama", "Drama"], ["Comedy", "Comedy"], ["Action", "Action"],
        ["Thriller", "Thriller"], ["Horror", "Horror"], ["Science Fiction", "Sci-Fi"],
        ["Animation", "Animation"], ["Adventure", "Adventure"], ["Documentary", "Documentary"],
      ], state.movieGenre, (v) => { state.movieGenre = v; state.movieOffset = 0; fetchData(); }));
      filterRow.appendChild(makeSelect([
        ["All", "All decades"], ["2020", "2020s"], ["2010", "2010s"], ["2000", "2000s"],
        ["1990", "1990s"], ["1980", "1980s"], ["classic", "1950s–1970s"],
      ], state.movieDecade, (v) => { state.movieDecade = v; state.movieOffset = 0; fetchData(); }));
      filterRow.appendChild(makeSelect([
        ["rating", "Top rated"], ["year", "Newest first"], ["title", "Title A–Z"],
      ], state.movieSort, (v) => { state.movieSort = v; state.movieOffset = 0; fetchData(); }));
    } else if (activeTab === "jokes") {
      filterRow.appendChild(makeSelect([["all", "Jokes & Riddles"], ["joke", "Jokes only"], ["riddle", "Riddles only"]], state.jokeKind, (v) => { state.jokeKind = v; fetchData(); }));
      filterRow.appendChild(makeSelect([
        ["All", "All categories"], ["One-Liner", "One-Liner"], ["Pun", "Pun"], ["Tech & Dev", "Tech & Dev"],
        ["Dark & Dry", "Dark & Dry"], ["Classic", "Classic Riddles"], ["Wordplay", "Wordplay"], ["Lateral", "Lateral"], ["General", "General"],
      ], state.jokeCat, (v) => { state.jokeCat = v; fetchData(); }));
      const rndBtn = document.createElement("button");
      rndBtn.type = "button";
      rndBtn.className = "action-pill";
      rndBtn.textContent = "Surprise me";
      rndBtn.addEventListener("click", () => fetchData(true));
      filterRow.appendChild(rndBtn);
    } else if (activeTab === "facts") {
      FACT_SUBJECTS.forEach((subj) => {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = `tab-pill ${state.factCat === subj ? "active" : ""}`;
        pill.textContent = subj === "All" ? "All subjects" : subj;
        pill.addEventListener("click", () => {
          state.factCat = subj;
          factIdx = 0;
          renderFilters();
          fetchData();
        });
        filterRow.appendChild(pill);
      });
    }
  }

  async function fetchData(randomOne = false, append = false) {
    loadMoreWrap.classList.add("hidden");
    let url = "";
    if (activeTab === "birds") {
      const p = new URLSearchParams({ q: state.q, region: state.birdRegion, size: state.birdSize, color: state.birdColor, habitat: state.birdHabitat });
      url = `/api/almanac/birds?${p}`;
    } else if (activeTab === "movies") {
      const p = new URLSearchParams({ q: state.q, genre: state.movieGenre, decade: state.movieDecade, sort: state.movieSort, offset: String(state.movieOffset) });
      url = `/api/almanac/movies?${p}`;
    } else if (activeTab === "jokes") {
      const p = new URLSearchParams({ q: state.q, kind: state.jokeKind, category: state.jokeCat, random: randomOne ? "1" : "0" });
      url = `/api/almanac/jokes?${p}`;
    } else if (activeTab === "facts") {
      const p = new URLSearchParams({ q: state.q, category: state.factCat, random: randomOne ? "1" : "0" });
      url = `/api/almanac/facts?${p}`;
    }

    const res = await fetch(url);
    const data = await res.json();
    const items = data.items || [];
    const total = data.total ?? items.length;

    if (activeTab === "movies") {
      grid.classList.remove("single-stage");
      loadedMovies = append ? loadedMovies.concat(items) : items;
      countLine.textContent = `${total.toLocaleString()} films indexed (showing ${loadedMovies.length})`;
      renderMovies(loadedMovies);
      if (loadedMovies.length < total) loadMoreWrap.classList.remove("hidden");
    } else if (activeTab === "birds") {
      grid.classList.remove("single-stage");
      countLine.textContent = `${total} species matched`;
      renderBirds(items);
    } else if (activeTab === "jokes") {
      grid.classList.remove("single-stage");
      countLine.textContent = randomOne ? `Random draw from ${total.toLocaleString()} entries` : `${total.toLocaleString()} jokes & riddles`;
      renderJokes(items);
    } else if (activeTab === "facts") {
      grid.classList.add("single-stage");
      loadedFacts = items;
      if (factIdx >= loadedFacts.length) factIdx = 0;
      countLine.textContent = `${total} facts${state.factCat !== "All" ? ` in ${state.factCat}` : ""}`;
      renderSingleFact();
    }
  }

  function openBirdModal(b) {
    const dlg = document.getElementById("bird-modal");
    const card = document.getElementById("bird-modal-card");
    const names = [b.marathi_name && `मराठी: ${b.marathi_name}`, b.hindi_name && `हिन्दी: ${b.hindi_name}`].filter(Boolean).join("  ·  ");
    card.innerHTML = `
      ${b.image_url ? `<img class="bird-modal-hero" src="${esc(b.image_url)}" alt="${esc(b.common_name)}" />` : ""}
      <div class="bird-modal-head">
        <div>
          <h2>${esc(b.common_name)}</h2>
          <div class="card-sub">${esc(b.scientific_name)} &middot; ${esc(b.family)}</div>
        </div>
        <button type="button" class="bird-close-btn" id="bird-close-btn" aria-label="Close">&times;</button>
      </div>
      ${names ? `<div class="bird-i18n">${esc(names)}</div>` : ""}
      <p class="card-body">${esc(b.field_marks)}</p>
      <p class="card-sub" style="font-style:normal;"><strong>Call:</strong> ${esc(b.call_desc)}</p>
      <div class="tag-row">
        <span class="tag">${esc(b.region)}</span>
        <span class="tag">${esc(b.size)}</span>
        <span class="tag">${esc(b.habitat)}</span>
        <span class="tag">${esc(b.beak)}</span>
        <span class="tag">${esc(b.conservation)}</span>
      </div>
    `;
    document.getElementById("bird-close-btn").addEventListener("click", () => dlg.close());
    dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
    dlg.showModal();
  }

  function renderBirds(items) {
    if (!items.length) {
      grid.innerHTML = `<div class="empty-cell">No birds matched those field marks.</div>`;
      return;
    }
    grid.innerHTML = items.map((b, idx) => `
      <article class="card bird-card" data-bird-idx="${idx}" tabindex="0" role="button">
        ${b.image_url ? `<img class="bird-thumb" src="${esc(b.image_url)}" alt="${esc(b.common_name)}" loading="lazy" />` : ""}
        <div class="card-top">
          <span class="card-title">${esc(b.common_name)}</span>
        </div>
        <div class="bird-i18n">
          ${b.marathi_name ? `<div>${esc(b.marathi_name)} <span style="opacity:0.6;">(MR)</span></div>` : ""}
          ${b.hindi_name ? `<div>${esc(b.hindi_name)} <span style="opacity:0.6;">(HI)</span></div>` : ""}
        </div>
      </article>
    `).join("");

    grid.querySelectorAll(".bird-card").forEach((el) => {
      const open = () => openBirdModal(items[Number(el.dataset.birdIdx)]);
      el.addEventListener("click", open);
      el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    });
  }

  function renderMovies(items) {
    if (!items.length) {
      grid.innerHTML = `<div class="empty-cell">No films matched your search.</div>`;
      return;
    }
    grid.innerHTML = items.map((m) => {
      const scores = [];
      if (m.rating != null) scores.push(`IMDb ${m.rating}`);
      if (m.rt_rating != null) scores.push(`RT ${m.rt_rating}%`);
      if (m.runtime) scores.push(`${m.runtime}m`);
      return `
        <article class="card">
          <div class="card-top">
            <span class="card-title">${esc(m.title)}</span>
            <span class="card-meta">${m.year || "—"}</span>
          </div>
          <div class="card-sub" style="font-style:normal;">${esc(m.genre)}${scores.length ? " &middot; " + esc(scores.join(" · ")) : ""}</div>
          ${m.director ? `<p class="card-sub" style="font-style:normal;">Dir. ${esc(m.director)}</p>` : ""}
          ${m.cast_list ? `<p class="card-sub" style="font-style:normal;">Cast: ${esc(m.cast_list)}</p>` : ""}
          ${m.overview ? `<p class="card-body">${esc(m.overview)}</p>` : ""}
        </article>
      `;
    }).join("");
  }

  function renderJokes(items) {
    if (!items.length) {
      grid.innerHTML = `<div class="empty-cell">Nothing matched that query.</div>`;
      return;
    }
    grid.innerHTML = items.map((j, idx) => `
      <article class="card">
        <div class="card-top">
          <span class="card-title">${esc(j.title || (j.kind === "riddle" ? "Riddle" : "Joke"))}</span>
          <span class="card-meta">${esc(j.category)}</span>
        </div>
        <p class="card-body">${esc(j.prompt)}</p>
        ${j.kind === "riddle" && j.answer ? `
          <button type="button" class="reveal-btn" data-ans-idx="${idx}">Reveal answer</button>
          <p class="riddle-answer hidden" id="riddle-ans-${idx}">${esc(j.answer)}</p>
        ` : ""}
      </article>
    `).join("");

    grid.querySelectorAll(".reveal-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const el = document.getElementById(`riddle-ans-${btn.dataset.ansIdx}`);
        if (!el) return;
        const hidden = el.classList.toggle("hidden");
        btn.textContent = hidden ? "Reveal answer" : "Hide answer";
      });
    });
  }

  function renderSingleFact() {
    if (!loadedFacts.length) {
      grid.innerHTML = `<div class="fact-stage"><p class="fact-quote" style="color:var(--muted);">No facts matched that filter.</p></div>`;
      return;
    }
    const f = loadedFacts[factIdx];
    grid.innerHTML = `
      <article class="fact-stage">
        <div class="fact-header">
          <span class="fact-subject">${esc(f.category)}</span>
          <span class="fact-counter">${factIdx + 1} / ${loadedFacts.length}</span>
        </div>
        <p class="fact-quote">${esc(f.fact)}</p>
        <div class="fact-actions">
          <div class="fact-nav-group">
            <button type="button" class="action-pill" id="fact-prev-btn">Previous</button>
            <button type="button" class="action-pill" id="fact-next-btn">Next</button>
          </div>
          <button type="button" class="lucky-btn" id="fact-lucky-btn">I'm Feeling Lucky</button>
        </div>
      </article>
    `;
    document.getElementById("fact-prev-btn").addEventListener("click", () => {
      factIdx = (factIdx - 1 + loadedFacts.length) % loadedFacts.length;
      renderSingleFact();
    });
    document.getElementById("fact-next-btn").addEventListener("click", () => {
      factIdx = (factIdx + 1) % loadedFacts.length;
      renderSingleFact();
    });
    document.getElementById("fact-lucky-btn").addEventListener("click", () => {
      if (loadedFacts.length <= 1) return;
      let next = factIdx;
      while (next === factIdx) {
        next = Math.floor(Math.random() * loadedFacts.length);
      }
      factIdx = next;
      renderSingleFact();
    });
  }

  window.addEventListener("keydown", (e) => {
    if (activeTab !== "facts" || !loadedFacts.length) return;
    if (document.activeElement === searchInput) return;
    if (e.key === "ArrowRight") {
      factIdx = (factIdx + 1) % loadedFacts.length;
      renderSingleFact();
    } else if (e.key === "ArrowLeft") {
      factIdx = (factIdx - 1 + loadedFacts.length) % loadedFacts.length;
      renderSingleFact();
    }
  });

  function switchTab(tab) {
    activeTab = tab;
    location.hash = tab;
    document.querySelectorAll(".tab-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
    document.getElementById("page-title").textContent = META[tab].title;
    document.getElementById("page-subtitle").textContent = META[tab].sub;
    searchInput.placeholder = META[tab].placeholder;
    state.q = "";
    searchInput.value = "";
    state.movieOffset = 0;
    renderFilters();
    fetchData();
  }

  document.querySelectorAll(".tab-pill").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  let debounce = null;
  searchInput.addEventListener("input", () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      state.q = searchInput.value.trim();
      state.movieOffset = 0;
      fetchData();
    }, 180);
  });
  document.getElementById("almanac-search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    state.q = searchInput.value.trim();
    state.movieOffset = 0;
    fetchData();
  });

  loadMoreBtn.addEventListener("click", () => {
    state.movieOffset += 48;
    fetchData(false, true);
  });

  window.addEventListener("hashchange", () => {
    const h = location.hash.slice(1);
    if (META[h] && h !== activeTab) switchTab(h);
  });

  switchTab(activeTab);
})();
