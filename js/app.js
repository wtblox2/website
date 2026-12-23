/* WTBlox Social: read-only front end */
(() => {
  "use strict";

  const API = "https://fwycckupugejwikeyenn.supabase.co/functions/v1/social-read";
  const app = document.getElementById("app");
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ---------- helpers ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cache = new Map();
  async function api(action, params = {}, { fresh = false } = {}) {
    const qs = new URLSearchParams({ action, ...params }).toString();
    if (!fresh && cache.has(qs)) return cache.get(qs);
    const p = fetch(`${API}?${qs}`).then(async (r) => {
      const j = await r.json().catch(() => ({ error: "bad response" }));
      if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
      return j;
    });
    cache.set(qs, p);
    p.catch(() => cache.delete(qs));
    return p;
  }
  const fmtNum = (n) => Number(n || 0).toLocaleString();
  const short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n || 0));

  function parseSiteDate(s) {
    const m = /^(\d{1,2})-(\d{1,2})-(\d{4}) (\d{1,2}):(\d{2}) (AM|PM)$/.exec(s || "");
    if (!m) { const d = new Date(s); return isNaN(d) ? null : d; }
    let h = +m[4] % 12; if (m[6] === "PM") h += 12;
    return new Date(+m[3], +m[1] - 1, +m[2], h, +m[5]);
  }
  function toDate(v) {
    if (v == null || v === "") return null;
    if (typeof v === "number") return new Date(v < 1e12 ? v * 1000 : v);
    return parseSiteDate(v);
  }
  function ago(v) {
    const d = toDate(v); if (!d) return "";
    const s = (Date.now() - d.getTime()) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400)} day${s < 172800 ? "" : "s"} ago`;
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }
  const fullDate = (v) => { const d = toDate(v); return d ? d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : ""; };
  const dayDate = (v) => { const d = toDate(v); return d ? d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : ""; };
  function presence(lastLogin) {
    const d = toDate(lastLogin); if (!d) return { cls: "", label: "Offline" };
    const mins = (Date.now() - d.getTime()) / 60000;
    if (mins < 15) return { cls: "on", label: "Online" };
    if (mins < 60 * 24) return { cls: "recent", label: `Seen ${ago(lastLogin)}` };
    return { cls: "", label: `Seen ${ago(lastLogin)}` };
  }

  // ---------- WTBlox avatars ----------
  // Drawn from each player's WTBlox character: body colours + shirt/pants templates, T-shirt, face, hats and gear.
  const PLACEHOLDER = "data:image/svg+xml," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="14" fill="#dfe8f5"/><text x="50" y="62" font-size="40" text-anchor="middle">🎮</text></svg>`);
  const COLORS = {
    "Black": "#1b2a35", "Really black": "#111111", "White": "#f2f3f3", "Institutional white": "#f8f8f8",
    "Br. yellowish green": "#a4bd47", "Bright blue": "#0d69ac", "Bright green": "#4b974b", "Bright orange": "#da8541",
    "Bright red": "#c4281c", "Bright yellow": "#f5cd30", "Brown": "#7c5c46", "Buttermilk": "#fef3bb",
    "Cool yellow": "#fdea8d", "Dark stone grey": "#635f62", "Deep blue": "#2154b9", "Deep orange": "#ffaf00",
    "Earth green": "#27462d", "Lavender": "#b1a7ff", "Medium blue": "#6e99ca", "Medium stone grey": "#a3a2a5",
    "Pastel Blue": "#80bbdb", "Pastel brown": "#ffcc99", "Sea green": "#789082", "Light stone grey": "#e5e4df",
    "Nougat": "#cc8e69", "Reddish brown": "#694028", "Light orange": "#eac5a6", "Pastel green": "#ccffcc",
    "Hot pink": "#ff66cc", "Pink": "#ff94c2", "Teal": "#12eed4", "Cyan": "#04afec", "Lime green": "#00ff00",
    "Dark green": "#287f47", "Bright violet": "#6b329c", "Navy blue": "#002060", "Light blue": "#b4d2e4", "Tan": "#d7c59a",
  };
  const DEFAULT_LOOK = { colors: { head: "Bright yellow", torso: "Bright blue", leftArm: "Bright yellow", rightArm: "Bright yellow", leftLeg: "Br. yellowish green", rightLeg: "Br. yellowish green" }, hats: [] };
  const col = (n, fb) => COLORS[n] || fb;
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16), f = (x) => Math.max(0, Math.min(255, Math.round(x + amt)));
    return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => f(x).toString(16).padStart(2, "0")).join("")}`;
  }
  let svgSeq = 0;
  // Classic 585x559 clothing template, scaled so each 64px column = 20 units.
  const K = 20 / 64, TW = 585 * K, TH = 559 * K;
  const PARTS = {
    torso: { x: 30, y: 34, w: 40, h: 40, tx: 231, ty: 74 },
    rarm: { x: 9, y: 34, w: 20, h: 40, tx: 217, ty: 355 },   // character's right arm (viewer's left)
    larm: { x: 71, y: 34, w: 20, h: 40, tx: 308, ty: 355 },
    rleg: { x: 30, y: 74, w: 20, h: 40, tx: 217, ty: 355 },
    lleg: { x: 50, y: 74, w: 20, h: 40, tx: 308, ty: 355 },
  };
  function avatarSVG(look, kind = "full") {
    const L = look && look.colors ? look : DEFAULT_LOOK;
    const c = L.colors, id = `a${++svgSeq}`;
    const fill = { torso: col(c.torso, "#0d69ac"), rarm: col(c.rightArm, "#f5cd30"), larm: col(c.leftArm, "#f5cd30"), rleg: col(c.rightLeg, "#a4bd47"), lleg: col(c.leftLeg, "#a4bd47") };
    const head = col(c.head, "#f5cd30");
    const clips = Object.entries(PARTS).map(([k, p]) => `<clipPath id="${id}${k}"><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="1.5"/></clipPath>`).join("");
    const tmpl = (href, keys) => href ? keys.map((k) => { const p = PARTS[k];
      return `<g clip-path="url(#${id}${k})"><image href="${esc(href)}" x="${p.x - p.tx * K}" y="${p.y - p.ty * K}" width="${TW}" height="${TH}" preserveAspectRatio="none"/></g>`; }).join("") : "";
    const parts = Object.entries(PARTS).map(([k, p]) =>
      `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="1.5" fill="${fill[k]}"/>`).join("");
    const outlines = Object.entries(PARTS).map(([k, p]) =>
      `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="1.5" fill="url(#${id}sh)" stroke="${shade(fill[k], -50)}" stroke-opacity=".55" stroke-width=".8"/>`).join("");
    const face = L.face
      ? `<image href="${esc(L.face)}" x="37" y="8" width="26" height="24" preserveAspectRatio="xMidYMid meet"/>`
      : `<ellipse cx="44.5" cy="17" rx="1.9" ry="2.6" fill="#1d1d1d"/><ellipse cx="55.5" cy="17" rx="1.9" ry="2.6" fill="#1d1d1d"/>
         <path d="M43 23.5 Q50 29 57 23.5" stroke="#1d1d1d" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    const view = kind === "head" ? "21 -12 58 58" : "-10 -18 120 138";
    return `<svg class="wa ${kind}" viewBox="${view}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Avatar">
      <defs>${clips}<linearGradient id="${id}sh" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient></defs>
      ${kind === "full" ? `<ellipse cx="50" cy="116" rx="34" ry="4" fill="#000" opacity=".14"/>` : ""}
      ${parts}${tmpl(L.pants, ["torso", "rleg", "lleg"])}${tmpl(L.shirt, ["torso", "rarm", "larm"])}
      ${L.tshirt ? `<image href="${esc(L.tshirt)}" x="31" y="35" width="38" height="38" preserveAspectRatio="xMidYMid meet"/>` : ""}
      ${outlines}
      <rect x="42" y="30" width="16" height="5" fill="${shade(head, -25)}"/>
      <rect x="37" y="8" width="26" height="24" rx="7" fill="${head}" stroke="${shade(head, -50)}" stroke-opacity=".55" stroke-width=".8"/>
      <rect x="37" y="8" width="26" height="24" rx="7" fill="url(#${id}sh)"/>
      ${face}
      ${(L.hats || []).map((h) => `<image href="${esc(h)}" x="25" y="-16" width="50" height="50" preserveAspectRatio="xMidYMid meet"/>`).join("")}
      ${kind === "full" && L.gear ? `<image href="${esc(L.gear)}" x="-8" y="58" width="32" height="32" preserveAspectRatio="xMidYMid meet"/>` : ""}
    </svg>`;
  }
  const LOOKS = new Map();
  function avImg(p, kind = "head", cls = "") {
    const look = p?.look || LOOKS.get(Number(p?.id ?? p?.userId));
    return `<span class="av ${kind} ${cls}" title="${esc(p?.name || p?.username || "")}">${avatarSVG(look, kind)}</span>`;
  }

  let peoplePromise;
  const getPeople = () => (peoplePromise ||= api("people").then((r) => {
    const l = r.people.filter((p) => p.id > 0); l.forEach((p) => LOOKS.set(p.id, p.look)); return l;
  }));
  async function peopleIndex() {
    const list = await getPeople();
    return { list, byId: new Map(list.map((p) => [p.id, p])), byName: new Map(list.map((p) => [p.name.toLowerCase(), p])) };
  }
  const userLink = (id, name, cls = "") => id ? `<a class="${cls}" href="#/user/${encodeURIComponent(id)}">${esc(name)}</a>` : `<span class="${cls}">${esc(name)}</span>`;

  // ---------- toast ----------
  function toast(msg) {
    const t = document.createElement("div"); t.className = "toast"; t.textContent = msg;
    document.body.appendChild(t); requestAnimationFrame(() => t.classList.add("show"));
    setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); }, 2400);
  }
  document.addEventListener("click", (e) => {
    const soon = e.target.closest("[data-soon]");
    if (soon) { e.preventDefault(); toast(`${soon.dataset.soon} is coming soon!`); }
  });

  // ---------- theme ----------
  const themeBtn = $("#themeToggle");
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    themeBtn.textContent = t === "dark" ? "☀" : "☾";
    themeBtn.title = t === "dark" ? "Light mode" : "Dark mode";
  }
  applyTheme(localStorage.getItem("theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  themeBtn.addEventListener("click", () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem("theme", t); applyTheme(t);
  });

  // ---------- nav / dropdowns ----------
  function setActive(name) { $$(".mainnav > a").forEach((a) => a.classList.toggle("active", a.dataset.nav === name)); }
  document.addEventListener("click", (e) => {
    const dd = e.target.closest(".dropdown");
    $$(".dropdown.open").forEach((d) => { if (d !== dd) { d.classList.remove("open"); $(".dropdown-btn", d)?.setAttribute("aria-expanded", "false"); } });
    const btn = e.target.closest(".dropdown-btn");
    if (btn) { dd.classList.toggle("open"); btn.setAttribute("aria-expanded", dd.classList.contains("open")); }
    const tog = e.target.closest(".nav-toggle");
    if (tog) { const nav = $(".mainnav"); nav.classList.toggle("open"); tog.setAttribute("aria-expanded", nav.classList.contains("open")); }
    if (e.target.closest(".mainnav a, .dropdown-menu a")) $(".mainnav").classList.remove("open");
    if (!e.target.closest(".search")) $("#searchResults").hidden = true;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { $$(".dropdown.open").forEach((d) => d.classList.remove("open")); $("#searchResults").hidden = true; }
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $("#globalSearch").focus(); }
  });

  // live search dropdown
  const search = $("#globalSearch"), results = $("#searchResults");
  let selIdx = -1;
  search.addEventListener("input", async () => {
    const q = search.value.trim().toLowerCase();
    if (!q) { results.hidden = true; return; }
    const [{ list }, games] = await Promise.all([peopleIndex(), api("games")]);
    const ppl = list.filter((p) => p.name.toLowerCase().includes(q) || p.displayName.toLowerCase().includes(q)).slice(0, 6);
    const gms = games.games.filter((g) => g.name.toLowerCase().includes(q)).slice(0, 4);
    selIdx = -1;
    results.innerHTML = (ppl.length ? `<div class="sr-h">People</div>` + ppl.map((p) => `<a href="#/user/${p.id}">${avImg(p)}<span>${esc(p.name)}</span></a>`).join("") : "")
      + (gms.length ? `<div class="sr-h">Games</div>` + gms.map((g) => `<a href="#/game/${g.id}"><img class="sr-icon" src="${esc(g.icon || PLACEHOLDER)}" alt=""><span>${esc(g.name)}</span></a>`).join("") : "")
      + `<a class="sr-all" href="#/people?q=${encodeURIComponent(search.value.trim())}">See all results for "${esc(search.value.trim())}"</a>`;
    results.hidden = false;
  });
  search.addEventListener("keydown", (e) => {
    const links = $$("a", results);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); if (!links.length) return;
      selIdx = (selIdx + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
      links.forEach((l, i) => l.classList.toggle("sel", i === selIdx));
    }
    if (e.key === "Enter") {
      e.preventDefault();
      location.hash = (links[selIdx] || links[links.length - 1])?.getAttribute("href") || "#/people";
      results.hidden = true; search.blur();
    }
  });

  function loadStats() {
    api("stats", {}, { fresh: true }).then((s) => {
      $("#statPills").innerHTML =
        `<a class="pill blue" href="#/people" title="Players">👤 ${short(s.users)}</a>` +
        `<a class="pill green" href="#/games" title="Playing now">🎮 ${short(s.playing)} playing</a>` +
        `<a class="pill orange" href="#/forum" title="Forum threads">💬 ${short(s.threads)}</a>`;
    }).catch(() => {});
  }
  loadStats();

  // ---------- skeletons ----------
  const skel = (n = 6) => `<div class="skel-wrap">${'<div class="skel"></div>'.repeat(n)}</div>`;

  // ---------- shared cards ----------
  function gameCard(g) {
    const total = g.likes + g.dislikes; const pct = total ? Math.round((g.likes / total) * 100) : 100;
    return `<a class="game" href="#/game/${g.id}">
      <div class="icon">${g.icon ? `<img src="${esc(g.icon)}" alt="" loading="lazy">` : "🎮"}${g.playing ? `<span class="live">${fmtNum(g.playing)} playing</span>` : ""}</div>
      <div class="body"><div class="nm" title="${esc(g.name)}">${esc(g.name)}</div>
      <div class="sub">by ${esc(g.creator)}</div>
      <div class="gstats"><span title="Visits">👁 ${short(g.visits)}</span><span title="Likes">👍 ${pct}%</span></div>
      <div class="bar" title="${pct}% likes"><i style="width:${pct}%"></i></div></div></a>`;
  }
  function groupRow(g) {
    return `<a class="row" href="#/group/${g.id}"><div class="emb">${g.emblem ? `<img src="${esc(g.emblem)}" alt="" loading="lazy">` : ""}</div>
      <div><div class="nm">${esc(g.name)}</div><div class="small muted clamp2">${esc((g.description || "").replace(/\s+/g, " ").slice(0, 160))}</div></div>
      <div class="small muted nowrap">${fmtNum(g.memberCount)} members</div></a>`;
  }
  const kindLabel = { thread: "New thread", reply: "Reply", shout: "Shout", wall: "Wall" };
  function feedItem(i, byId, byName) {
    const p = (i.userId && byId.get(i.userId)) || byName.get(String(i.user).toLowerCase());
    const who = p || { name: i.user, avatar: i.avatar };
    const where = i.threadId ? `<a href="#/thread/${encodeURIComponent(i.threadId)}">${esc(i.where)}</a>` : `<a href="#/group/${i.groupId}">${esc(i.where)}</a>`;
    return `<li class="feed-item">
      <a href="${p ? `#/user/${p.id}` : "#/people"}" class="feed-av">${avImg(who)}</a>
      <div class="feed-body">
        <div class="feed-top">${userLink(p?.id, i.user, "who")}<span class="tag ${i.kind}">${kindLabel[i.kind] || i.kind}</span></div>
        <div class="text">${esc(i.text)}</div>
        <div class="meta">in ${where} · <time title="${esc(fullDate(i.ts ?? i.time))}">${esc(ago(i.ts ?? i.time))}</time></div>
      </div></li>`;
  }

  // ---------- pages ----------
  let refreshTimer = null;

  async function pageHome() {
    setActive("home");
    app.innerHTML = skel(8);
    const [{ list, byId, byName }, feedR, newsR, gamesR] = await Promise.all([peopleIndex(), api("feed"), api("news"), api("games")]);
    const saved = localStorage.getItem("spotlight");
    let spot = (saved && byId.get(Number(saved))) || list[0];
    let filter = "all";
    const online = list.filter((p) => presence(p.lastLogin).cls).slice(0, 18);

    const renderSpot = () => {
      const pr = presence(spot?.lastLogin);
      $("#spot").innerHTML = `
        <div class="spotlight-head">
          <h1 title="${esc(spot?.name)}">${esc(spot?.displayName || spot?.name)}</h1>
          <div class="dropdown"><button class="icon-btn dropdown-btn" aria-label="Change spotlight player" aria-expanded="false">⚙</button>
            <div class="dropdown-menu right" role="menu"><div class="dd-label">Spotlight player</div>
              <select id="spotPick" class="select" style="width:100%">${list.map((p) => `<option value="${p.id}" ${p.id === spot?.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
            </div></div>
        </div>
        <div class="bubble"><small>Right now I'm:</small><span>${esc(spot?.status || spot?.blurb || "Hanging out on WTBlox!")}</span></div>
        <div class="spot-body">
          <a href="#/user/${spot?.id}" class="spot-av">${avImg(spot, "full", "", spot?.name)}</a>
          <div class="spot-side">
            <div class="counts">
              <a href="#/user/${spot?.id}/friends" title="Friends"><b>${fmtNum(spot?.friendCount)}</b> 👥</a>
              <span class="small"><span class="dot ${pr.cls}"></span>${esc(pr.label)}</span>
            </div>
            <nav class="side-links">
              <a class="on" href="#/">Feed</a>
              <a href="#/user/${spot?.id}">Profile</a>
              <a href="#/user/${spot?.id}/wearing">Character</a>
              <a href="#/user/${spot?.id}/friends">Friends</a>
              <a href="#/user/${spot?.id}/groups">Groups</a>
              <a href="#/user/${spot?.id}/games">Games</a>
              <a href="#" data-soon="Inbox">Inbox</a>
              <a href="#" data-soon="Trading">Trade</a>
            </nav>
          </div>
        </div>`;
      $("#spotPick").addEventListener("change", (e) => { spot = byId.get(Number(e.target.value)); localStorage.setItem("spotlight", spot.id); renderSpot(); });
    };

    const renderFeed = (items) => {
      const l = items.filter((i) => filter === "all" || (filter === "forum" ? (i.kind === "thread" || i.kind === "reply") : (i.kind === "shout" || i.kind === "wall")));
      $("#feedList").innerHTML = l.length ? l.map((i) => feedItem(i, byId, byName)).join("") : `<li class="empty">Nothing here yet.</li>`;
    };

    app.innerHTML = `
      ${online.length ? `<div class="online-strip" aria-label="Online now"><span class="os-label"><span class="dot on"></span>Online now</span>
        ${online.map((p) => `<a href="#/user/${p.id}" title="${esc(p.name)} · ${esc(presence(p.lastLogin).label)}">${avImg(p)}<span>${esc(p.name)}</span></a>`).join("")}</div>` : ""}
      <div class="home">
        <section aria-label="Spotlight player"><div class="spot-card" id="spot"></div></section>
        <section aria-label="Feed" class="feed-panel">
          <div class="feed-head"><h1 class="title">Feed</h1>
            <div class="tabs" role="tablist">
              <button role="tab" class="on" data-f="all">All</button>
              <button role="tab" data-f="forum">Forum</button>
              <button role="tab" data-f="groups">Groups</button>
            </div></div>
          <div class="composer" data-soon="Posting">
            ${avImg(spot)}<div class="fake-input">What are you up to?</div><button class="btn" tabindex="-1">Post</button>
          </div>
          <ul class="feed" id="feedList"></ul>
        </section>
        <section aria-label="News and games">
          <div class="side-box">
          <h3 class="label">News</h3>
          ${newsR.news.length ? newsR.news.map((n) => `
            <a class="news-item" href="#/news">
              <div class="news-thumb"><img src="assets/wtblox-logo.webp" alt=""></div>
              <div><h4>${esc(n.title)}</h4><p class="muted small">${esc(n.date)} · ${esc(n.author)}</p>
              <p class="small clamp2">${esc(n.summary || n.body[0] || "")}</p></div>
            </a>`).join("") : `<p class="muted">No news yet.</p>`}
          </div>
          <div class="side-box">
          <h3 class="label">Popular games</h3>
          <div class="mini-games">${gamesR.games.slice(0, 5).map((g) => `
            <a href="#/game/${g.id}" class="mini-game"><img src="${esc(g.icon || PLACEHOLDER)}" alt="" loading="lazy">
              <div><div class="nm">${esc(g.name)}</div><div class="small muted">${short(g.visits)} visits</div></div></a>`).join("")}</div>
          <a class="small" href="#/games">See all games →</a>
          </div>
        </section>
      </div>`;
    renderSpot();
    renderFeed(feedR.feed);
    $$(".tabs button").forEach((b) => b.addEventListener("click", () => {
      $$(".tabs button").forEach((x) => x.classList.toggle("on", x === b)); filter = b.dataset.f; renderFeed(feedR.feed);
    }));
    refreshTimer = setInterval(async () => {
      try { const f = await api("feed", {}, { fresh: true }); feedR.feed = f.feed; renderFeed(f.feed); loadStats(); } catch (_) {}
    }, 60000);
  }

  async function pagePeople(q = "") {
    setActive("people");
    app.innerHTML = skel(12);
    const { list } = await peopleIndex();
    app.innerHTML = `
      <div class="page-head"><h1 class="title">People</h1>
        <div class="toolbar">
          <input class="input" id="pq" type="search" placeholder="Search by username" value="${esc(q)}" aria-label="Search people">
          <select class="select" id="ps" aria-label="Sort people">
            <option value="recent">Recently online</option><option value="new">Newest members</option>
            <option value="friends">Most friends</option><option value="az">A to Z</option>
          </select>
          <label class="check"><input type="checkbox" id="po"> Online today</label>
          <span class="muted small" id="pc"></span>
        </div></div>
      <div class="people-grid" id="pg"></div>`;
    const draw = () => {
      const term = $("#pq").value.trim().toLowerCase(), sort = $("#ps").value, onlyOn = $("#po").checked;
      const t = (s) => toDate(s)?.getTime() || 0;
      let l = list.filter((p) => (!term || p.name.toLowerCase().includes(term) || p.displayName.toLowerCase().includes(term)) && (!onlyOn || presence(p.lastLogin).cls));
      if (sort === "new") l = [...l].sort((a, b) => t(b.joinDate) - t(a.joinDate));
      if (sort === "friends") l = [...l].sort((a, b) => b.friendCount - a.friendCount);
      if (sort === "az") l = [...l].sort((a, b) => a.name.localeCompare(b.name));
      $("#pc").textContent = `${l.length} player${l.length === 1 ? "" : "s"}`;
      $("#pg").innerHTML = l.map((p) => {
        const pr = presence(p.lastLogin);
        return `<a class="person" href="#/user/${p.id}"><div class="person-av">${avImg(p, "full")}</div>
          <div class="nm">${esc(p.name)}</div><div class="sub"><span class="dot ${pr.cls}"></span>${esc(pr.label)}</div></a>`;
      }).join("") || `<div class="empty">No one found.</div>`;
    };
    $("#pq").addEventListener("input", draw); $("#ps").addEventListener("change", draw); $("#po").addEventListener("change", draw);
    draw();
  }

  async function pageUser(id, tab = "about") {
    setActive("people");
    app.innerHTML = skel(6);
    const r = await api("user", { id });
    const u = r.user, pr = presence(u.lastLogin);
    const tabs = [
      ["about", "About"], ["wearing", `Character${r.wearing.length ? ` (${r.wearing.length})` : ""}`],
      ["friends", `Friends (${r.friends.length})`], ["games", `Games (${r.games.length})`],
      ["groups", `Groups (${r.groups.length})`], ["posts", "Posts"],
    ];
    if (!tabs.some((t) => t[0] === tab)) tab = "about";
    const friendTile = (f) => `<a class="friend" href="#/user/${f.id}" title="${esc(f.name)}">${avImg(f)}<span>${esc(f.name)}</span></a>`;
    const top = r.bestFriends.length ? r.bestFriends : r.friends.slice(0, 8);
    const body = {
      about: `
        <div class="grid-2">
          <div class="card"><h3 class="label">About me</h3>
            <div class="blurb">${u.blurb ? esc(u.blurb) : `<span class="muted">${esc(u.name)} hasn't written anything yet.</span>`}</div></div>
          <div class="card"><h3 class="label">${r.bestFriends.length ? "Best friends" : "Top friends"}</h3>
            ${top.length ? `<div class="friends top8">${top.map(friendTile).join("")}</div>` : `<p class="muted">No friends yet.</p>`}</div>
        </div>
        ${r.recent.length ? `<div class="card"><h3 class="label">Recently played</h3><div class="game-row">${r.recent.map(gameCard).join("")}</div></div>` : ""}
        <div class="card"><h3 class="label">Statistics</h3>
          <div class="stats-grid four">
            <div class="stat"><b>${dayDate(u.joinDate) || "—"}</b><span>Joined</span></div>
            <div class="stat"><b>${fmtNum(u.friendCount)}</b><span>Friends</span></div>
            <div class="stat"><b>${fmtNum(u.followingCount)}</b><span>Following</span></div>
            <div class="stat"><b>${fmtNum(r.games.reduce((s, g) => s + g.visits, 0))}</b><span>Place visits</span></div>
          </div></div>`,
      wearing: r.wearing.length ? `<div class="card"><h3 class="label">Currently wearing</h3><div class="items">${r.wearing.map((w) => `
          <div class="item"><div class="item-img">${w.image ? `<img src="${esc(w.image)}" alt="" loading="lazy">` : "🧢"}</div>
          <div class="nm" title="${esc(w.name)}">${esc(w.name || "Item")}</div><div class="small muted">${esc(w.type)}</div></div>`).join("")}</div></div>`
        : `<div class="card empty">Nothing equipped.</div>`,
      friends: r.friends.length ? `<div class="card"><div class="friends">${r.friends.map(friendTile).join("")}</div></div>` : `<div class="card empty">No friends yet.</div>`,
      games: r.games.length ? `<div class="game-grid">${r.games.map(gameCard).join("")}</div>` : `<div class="card empty">No games yet.</div>`,
      groups: r.groups.length ? `<div class="list">${r.groups.map(groupRow).join("")}</div>` : `<div class="card empty">Not in any groups.</div>`,
      posts: r.posts.length ? `<div class="card"><ul class="feed">${r.posts.map((p) => `<li class="feed-item"><a class="feed-av" href="#/user/${u.id}">${avImg(u)}</a>
          <div class="feed-body"><div class="text">${esc(p.message)}</div>
          <div class="meta">in <a href="#/thread/${encodeURIComponent(p.threadId)}">${esc(p.subject)}</a> · ${esc(ago(p.ts ?? p.time))}</div></div></li>`).join("")}</ul></div>`
        : `<div class="card empty">No forum posts yet.</div>`,
    }[tab];

    app.innerHTML = `
      <div class="profile-hero">
        <div class="ph-av">${avImg(u, "full", "", u.name)}</div>
        <div class="ph-info">
          ${u.status ? `<div class="bubble small-b"><small>Right now I'm:</small><span>${esc(u.status)}</span></div>` : ""}
          <h1 class="ph-name">${esc(u.displayName)}${u.builders ? `<span class="badge-bc" title="Builders Club">BC</span>` : ""}</h1>
          <div class="muted">@${esc(u.name)} · <span class="dot ${pr.cls}"></span>${esc(pr.label)}</div>
          <div class="ph-counts"><a href="#/user/${u.id}/friends"><b>${fmtNum(u.friendCount)}</b> Friends</a><span><b>${fmtNum(u.followingCount)}</b> Following</span><span>Joined <b>${esc(dayDate(u.joinDate) || "—")}</b></span></div>
          <div class="actions">
            <button class="btn" data-soon="Adding friends">＋ Add Friend</button>
            <button class="btn grey" data-soon="Messaging">✉ Message</button>
            <button class="btn grey" data-soon="Voice calls">📞 Call</button>
            <button class="btn grey" data-soon="Video calls">🎥 Video</button>
          </div>
        </div>
      </div>
      <nav class="ptabs" aria-label="Profile sections">${tabs.map(([k, l]) => `<a href="#/user/${u.id}/${k}" class="${k === tab ? "on" : ""}">${l}</a>`).join("")}</nav>
      <div class="ptab-body">${body}</div>`;
  }

  async function pageGames() {
    setActive("games");
    app.innerHTML = skel(10);
    const r = await api("games");
    const genres = [...new Set(r.games.map((g) => g.genre).filter(Boolean))];
    app.innerHTML = `<div class="page-head"><h1 class="title">Games</h1>
      <div class="toolbar">
        <select class="select" id="gs" aria-label="Sort games"><option value="visits">Most visited</option><option value="playing">Playing now</option>
          <option value="likes">Most liked</option><option value="favorites">Most favourited</option><option value="updated">Recently updated</option></select>
        <select class="select" id="gg2" aria-label="Genre"><option value="">All genres</option>${genres.map((g) => `<option>${esc(g)}</option>`).join("")}</select>
      </div></div>
      <div class="game-grid" id="gg"></div>`;
    const draw = () => {
      const k = $("#gs").value, gen = $("#gg2").value;
      $("#gg").innerHTML = r.games.filter((g) => !gen || g.genre === gen).sort((a, b) => b[k] - a[k]).map(gameCard).join("") || `<div class="empty">No games.</div>`;
    };
    $("#gs").addEventListener("change", draw); $("#gg2").addEventListener("change", draw); draw();
  }

  async function pageGame(id) {
    setActive("games");
    app.innerHTML = skel(6);
    const { game: g } = await api("game", { id });
    const total = g.likes + g.dislikes, pct = total ? Math.round((g.likes / total) * 100) : 100;
    const shots = g.screenshots.length ? g.screenshots : g.icon ? [g.icon] : [];
    app.innerHTML = `
      <div class="crumbs"><a href="#/games">Games</a> › ${esc(g.name)}</div>
      <div class="game-page">
        <div class="gallery">
          <div class="g-main">${shots[0] ? `<img id="gMain" src="${esc(shots[0])}" alt="">` : `<div class="g-empty">🎮</div>`}</div>
          ${shots.length > 1 ? `<div class="g-thumbs">${shots.map((s, i) => `<button class="${i ? "" : "on"}" data-src="${esc(s)}"><img src="${esc(s)}" alt="Screenshot ${i + 1}" loading="lazy"></button>`).join("")}</div>` : ""}
        </div>
        <div class="g-info card">
          <h1 class="ph-name" style="margin-top:0">${esc(g.name)}</h1>
          <a class="creator" href="#/user/${g.creatorId}">${avImg({ id: g.creatorId, name: g.creator })}<span>by <b>${esc(g.creator)}</b></span></a>
          <button class="btn play" data-soon="Playing from the website">▶ Play</button>
          <div class="vote"><span>👍 ${fmtNum(g.likes)}</span><div class="bar"><i style="width:${pct}%"></i></div><span>👎 ${fmtNum(g.dislikes)}</span></div>
          <div class="stats-grid">
            <div class="stat"><b>${fmtNum(g.playing)}</b><span>Playing</span></div>
            <div class="stat"><b>${fmtNum(g.visits)}</b><span>Visits</span></div>
            <div class="stat"><b>${fmtNum(g.favorites)}</b><span>Favourites</span></div>
            <div class="stat"><b>${fmtNum(g.maxPlayers)}</b><span>Max players</span></div>
          </div>
          <dl class="kv"><dt>Genre</dt><dd>${esc(g.genre || "—")}</dd><dt>Created</dt><dd>${esc(dayDate(g.created) || "—")}</dd>
            <dt>Updated</dt><dd>${esc(ago(g.updated) || "—")}</dd><dt>Badges</dt><dd>${fmtNum(g.badges)}</dd></dl>
        </div>
      </div>
      <div class="card" style="margin-top:20px"><h3 class="label">Description</h3><div class="blurb">${esc(g.description) || `<span class="muted">No description.</span>`}</div></div>`;
    $$(".g-thumbs button").forEach((b) => b.addEventListener("click", () => {
      $("#gMain").src = b.dataset.src; $$(".g-thumbs button").forEach((x) => x.classList.toggle("on", x === b));
    }));
  }

  async function pageGroups() {
    setActive("groups");
    app.innerHTML = skel(4);
    const r = await api("groups");
    app.innerHTML = `<div class="page-head"><h1 class="title">Groups</h1><button class="btn" data-soon="Creating groups">＋ Create group</button></div>
      <div class="list">${r.groups.map(groupRow).join("") || `<div class="empty">No groups yet.</div>`}</div>`;
  }

  async function pageGroup(id) {
    setActive("groups");
    app.innerHTML = skel(6);
    const r = await api("group", { id });
    const g = r.group;
    app.innerHTML = `
      <div class="crumbs"><a href="#/groups">Groups</a> › ${esc(g.name)}</div>
      <div class="group-head card">
        <div class="emb big">${g.emblem ? `<img src="${esc(g.emblem)}" alt="">` : ""}</div>
        <div><h1 class="ph-name" style="margin:0 0 4px">${esc(g.name)}</h1>
          <div class="muted">Owned by ${userLink(g.creatorId, g.creator)} · ${fmtNum(g.memberCount)} members</div>
          <div class="blurb" style="margin-top:10px">${esc(g.description)}</div>
          <div class="actions" style="justify-content:flex-start"><button class="btn" data-soon="Joining groups">Join Group</button></div>
        </div>
      </div>
      ${r.shout ? `<div class="shout"><div class="small muted">Group shout · ${esc(ago(r.shout.ts ?? r.shout.time))}</div><b>${esc(r.shout.username)}</b>: ${esc(r.shout.message)}</div>` : ""}
      <div class="two-col">
        <div class="card"><h3 class="label">Wall</h3>
          ${r.wallHidden ? `<p class="muted">Only members can see this wall.</p>` : r.wall.length ? `<ul class="feed">${r.wall.map((w) => `
            <li class="feed-item"><a class="feed-av" href="#/user/${w.userId}">${avImg({ ...w, name: w.username })}</a><div class="feed-body"><div class="feed-top">${userLink(w.userId, w.username, "who")}</div>
            <div class="text">${esc(w.message)}</div><div class="meta">${esc(ago(w.ts ?? w.time))}</div></div></li>`).join("")}</ul>` : `<p class="muted">No wall posts yet.</p>`}
        </div>
        <div class="card"><h3 class="label">Members</h3>
          <div class="friends">${r.members.map((m) => `<a class="friend" href="#/user/${m.id}" title="${esc(m.rank)}">${avImg({ ...m, name: m.username })}<span>${esc(m.username)}</span><small class="muted">${esc(m.rank)}</small></a>`).join("")}</div>
        </div>
      </div>`;
  }

  async function pageForum(cat) {
    setActive("forum");
    app.innerHTML = skel(8);
    const r = await api("forum");
    const cats = new Map();
    for (const t of r.threads) { const c = cats.get(t.category) || { name: t.category, n: 0, posts: 0, last: 0 }; c.n++; c.posts += t.replies + 1; c.last = Math.max(c.last, t.lastTs || 0); cats.set(t.category, c); }
    const order = { Pinned: 0, Active: 1, Locked: 2 };
    app.innerHTML = `
      <div class="page-head"><h1 class="title">Forum</h1>
        <div class="toolbar"><input class="input" id="fq" type="search" placeholder="Search threads" aria-label="Search threads">
        <button class="btn" data-soon="Starting threads">＋ New thread</button></div></div>
      ${cat ? `<div class="crumbs"><a href="#/forum">Forum</a> › ${esc(cat)}</div>` : `<div class="cats">${[...cats.values()].sort((a, b) => b.last - a.last).map((c) =>
        `<a class="cat" href="#/forum/${encodeURIComponent(c.name)}"><div class="nm">${esc(c.name)}</div><div class="small muted">${c.n} thread${c.n === 1 ? "" : "s"} · ${c.posts} posts${c.last ? ` · ${esc(ago(c.last))}` : ""}</div></a>`).join("")}</div>`}
      <div class="table-wrap"><table class="threads">
        <thead><tr><th>Thread</th><th class="n">Replies</th><th class="n">Views</th><th class="lp">Last post</th></tr></thead>
        <tbody id="tb"></tbody></table></div>`;
    const draw = () => {
      const q = $("#fq").value.trim().toLowerCase();
      const threads = r.threads.filter((t) => (!cat || t.category === cat) && (!q || t.subject.toLowerCase().includes(q) || t.preview.toLowerCase().includes(q)))
        .sort((a, b) => (order[a.status] ?? 1) - (order[b.status] ?? 1) || (b.lastTs || 0) - (a.lastTs || 0));
      $("#tb").innerHTML = threads.map((t) => `<tr>
        <td>${t.status !== "Active" ? `<span class="tag ${esc(t.status)}">${esc(t.status)}</span>` : ""}<a href="#/thread/${encodeURIComponent(t.id)}"><b>${esc(t.subject)}</b></a>
          <div class="small muted">by ${userLink(t.authorId, t.author)}${cat ? "" : ` in ${esc(t.category)}`}</div>
          <div class="small clamp1 muted">${esc(t.preview)}</div></td>
        <td class="n">${fmtNum(t.replies)}</td><td class="n">${fmtNum(t.views)}</td>
        <td class="small lp">${esc(t.lastBy || t.author)}<div class="muted">${esc(ago(t.lastTs || t.createdAt))}</div></td></tr>`).join("")
        || `<tr><td colspan="4" class="empty">No threads found.</td></tr>`;
    };
    $("#fq").addEventListener("input", draw); draw();
  }

  async function pageThread(id) {
    setActive("forum");
    app.innerHTML = skel(6);
    const [r, { byId, byName }] = await Promise.all([api("thread", { id }), peopleIndex()]);
    const t = r.thread;
    app.innerHTML = `
      <div class="crumbs"><a href="#/forum">Forum</a> › <a href="#/forum/${encodeURIComponent(t.category)}">${esc(t.category)}</a></div>
      <h1 class="title">${t.status !== "Active" ? `<span class="tag ${esc(t.status)}">${esc(t.status)}</span>` : ""}${esc(t.subject)}</h1>
      <div class="muted small" style="margin:-10px 0 18px">${fmtNum(t.views)} views · ${r.posts.length} post${r.posts.length === 1 ? "" : "s"}</div>
      ${r.posts.map((p, i) => {
        const u = (p.authorId && byId.get(p.authorId)) || byName.get(String(p.author).toLowerCase());
        const who = u || { name: p.author, avatar: p.avatar };
        return `<div class="post ${i === 0 ? "op" : ""}"><div class="who"><a href="${u ? `#/user/${u.id}` : "#/people"}">${avImg(who, "full")}</a><div>${userLink(u?.id, p.author)}</div>${i === 0 ? `<span class="tag thread">Author</span>` : ""}</div>
          <div class="msg"><div class="meta">${esc(fullDate(p.ts ?? p.createdAt) || p.createdAt || "")}<span>#${i + 1}</span></div>${esc(p.message)}</div></div>`;
      }).join("")}
      ${t.status === "Locked" ? `<div class="coming">🔒 This thread is locked.</div>` : `<button class="btn" data-soon="Replying">Reply</button>`}`;
  }

  async function pageNews() {
    setActive("");
    app.innerHTML = skel(3);
    const r = await api("news");
    app.innerHTML = `<h1 class="title">News</h1>${r.news.map((n) => `
      <article class="card news-article"><div class="small muted">${esc(n.category)} · ${esc(n.date)} · by ${esc(n.author)}</div>
      <h2 class="section">${esc(n.title)}</h2>
      ${n.summary ? `<p class="blurb">${esc(n.summary)}</p>` : ""}${n.body.map((b) => `<p class="blurb">${esc(b)}</p>`).join("")}</article>`).join("") || `<div class="empty">No news yet.</div>`}`;
  }

  function pageAbout() {
    setActive("");
    app.innerHTML = `<div class="card" style="max-width:760px">
      <h1 class="title">About WTBlox Social</h1>
      <p>WTBlox Social shows what's happening in the WTBlox community: players, friends, games, groups and the forum, all in one place.</p>
      <p>This is a <b>read-only preview</b>. It shows public information only: usernames, avatars, About Me, friends, groups, games and forum posts. Private details such as balances, moderation notes and locations are never shown.</p>
      <h3 class="label" style="margin-top:20px">On the way</h3>
      <ul><li>Sign in and edit your profile</li><li>Wall posts, comments and likes</li><li>Private messages and live chat</li><li>Voice and video calls with friends</li><li>Trading</li></ul>
      <p class="small muted">Tip: press <kbd>/</kbd> anywhere to search.</p></div>`;
  }

  // ---------- router ----------
  async function route() {
    clearInterval(refreshTimer); refreshTimer = null;
    const raw = location.hash.replace(/^#\/?/, "");
    const [pathPart, query] = raw.split("?");
    const parts = pathPart.split("/").filter(Boolean).map(decodeURIComponent);
    const qs = new URLSearchParams(query || "");
    window.scrollTo(0, 0);
    try {
      await getPeople().catch(() => {});
      switch (parts[0]) {
        case undefined: await pageHome(); break;
        case "people": await pagePeople(qs.get("q") || ""); break;
        case "user": await pageUser(parts[1], parts[2]); break;
        case "games": await pageGames(); break;
        case "game": await pageGame(parts[1]); break;
        case "groups": await pageGroups(); break;
        case "group": await pageGroup(parts[1]); break;
        case "forum": await pageForum(parts[1]); break;
        case "thread": await pageThread(parts[1]); break;
        case "news": await pageNews(); break;
        case "about": pageAbout(); break;
        default: app.innerHTML = `<div class="error">Page not found. <a href="#/">Go home</a></div>`;
      }
      const h = $(".spotlight-head h1, .ph-name, h1.title");
      document.title = `${(h?.textContent || "Home").trim()} · WTBlox Social`;
      app.classList.remove("fade"); void app.offsetWidth; app.classList.add("fade");
    } catch (e) {
      app.innerHTML = `<div class="error">Couldn't load this page (${esc(e.message)}). <a href="#" onclick="location.reload();return false">Try again</a></div>`;
    }
  }
  window.addEventListener("hashchange", route);
  route();
})();
