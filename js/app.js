/* WTBlox Social: read-only front end */
(() => {
  "use strict";

  const API = "https://fwycckupugejwikeyenn.supabase.co/functions/v1/social-read";
  const app = document.getElementById("app");

  // ---------- helpers ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cache = new Map();
  async function api(action, params = {}) {
    const qs = new URLSearchParams({ action, ...params }).toString();
    if (cache.has(qs)) return cache.get(qs);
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

  // "12-23-2026 07:36 PM" -> Date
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
  function fullDate(v) {
    const d = toDate(v); if (!d) return "";
    return d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function presence(lastLogin) {
    const d = toDate(lastLogin); if (!d) return { cls: "", label: "Offline" };
    const mins = (Date.now() - d.getTime()) / 60000;
    if (mins < 15) return { cls: "on", label: "Online" };
    if (mins < 60 * 24) return { cls: "recent", label: `Seen ${ago(lastLogin)}` };
    return { cls: "", label: `Seen ${ago(lastLogin)}` };
  }

  // ---------- blocky avatar (original drawing) ----------
  const COLORS = {
    "Black": "#1b2a35", "Really black": "#111111", "White": "#f2f3f3", "Institutional white": "#f8f8f8",
    "Br. yellowish green": "#a4bd47", "Bright blue": "#0d69ac", "Bright green": "#4b974b", "Bright orange": "#da8541",
    "Bright red": "#c4281c", "Bright yellow": "#f5cd30", "Brown": "#7c5c46", "Buttermilk": "#fef3bb",
    "Cool yellow": "#fdea8d", "Dark stone grey": "#635f62", "Deep blue": "#2154b9", "Deep orange": "#ffaf00",
    "Earth green": "#27462d", "Lavender": "#b1a7ff", "Medium blue": "#6e99ca", "Medium stone grey": "#a3a2a5",
    "Pastel Blue": "#80bbdb", "Pastel brown": "#ffcc99", "Sea green": "#789082", "Light stone grey": "#e5e4df",
    "Nougat": "#cc8e69", "Reddish brown": "#694028", "Light orange": "#eac5a6", "Pastel green": "#ccffcc",
    "Hot pink": "#ff66cc", "Pink": "#ff94c2", "Teal": "#12eed4", "Cyan": "#04afec", "Lime green": "#00ff00",
  };
  const col = (n, fb) => COLORS[n] || fb;
  function shade(hex, amt) {
    const h = hex.replace("#", ""); const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
    const f = (x) => Math.max(0, Math.min(255, Math.round(x + amt)));
    return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => f(x).toString(16).padStart(2, "0")).join("")}`;
  }
  function avatarSVG(bc = {}, cls = "") {
    const head = col(bc.head, "#f5cd30"), torso = col(bc.torso, "#2f80ed"),
      la = col(bc.leftArm, "#f5cd30"), ra = col(bc.rightArm, "#f5cd30"),
      ll = col(bc.leftLeg, "#4b974b"), rl = col(bc.rightLeg, "#4b974b");
    const part = (x, y, w, h, c, r = 3) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${shade(c, -45)}" stroke-width="1.2"/>` +
      `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w * 0.35}" height="${h - 3}" rx="${r - 1}" fill="#fff" opacity=".12"/>`;
    return `<svg class="${cls}" viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Avatar">
      <ellipse cx="50" cy="116" rx="30" ry="3.5" fill="#000" opacity=".12"/>
      ${part(14, 38, 14, 36, la)}${part(72, 38, 14, 36, ra)}
      ${part(31, 74, 18, 40, ll)}${part(51, 74, 18, 40, rl)}
      ${part(28, 36, 44, 40, torso, 4)}
      <rect x="40" y="31" width="20" height="7" rx="2" fill="${shade(head, -20)}"/>
      ${part(32, 4, 36, 30, head, 9)}
      <circle cx="43" cy="17" r="3.2" fill="#1d1d1d"/><circle cx="57" cy="17" r="3.2" fill="#1d1d1d"/>
      <circle cx="44" cy="16" r="1" fill="#fff"/><circle cx="58" cy="16" r="1" fill="#fff"/>
      <path d="M42 24 Q50 30 58 24" stroke="#1d1d1d" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    </svg>`;
  }

  // People lookup shared across pages
  let peoplePromise;
  const getPeople = () => (peoplePromise ||= api("people").then((r) => r.people.filter((p) => p.id > 0)));
  async function peopleIndex() {
    const list = await getPeople();
    const byId = new Map(list.map((p) => [p.id, p]));
    const byName = new Map(list.map((p) => [p.name.toLowerCase(), p]));
    return { list, byId, byName };
  }
  const miniAv = (p) => `<div class="mini-av">${avatarSVG(p?.bodyColors)}</div>`;
  const userLink = (id, name) => id ? `<a href="#/user/${encodeURIComponent(id)}">${esc(name)}</a>` : esc(name);

  // ---------- UI chrome ----------
  function setActive(name) {
    document.querySelectorAll(".mainnav > a").forEach((a) => a.classList.toggle("active", a.dataset.nav === name));
  }
  document.addEventListener("click", (e) => {
    const dd = e.target.closest(".dropdown");
    document.querySelectorAll(".dropdown.open").forEach((d) => { if (d !== dd) { d.classList.remove("open"); d.querySelector(".dropdown-btn").setAttribute("aria-expanded", "false"); } });
    if (e.target.closest(".dropdown-btn")) {
      dd.classList.toggle("open");
      e.target.closest(".dropdown-btn").setAttribute("aria-expanded", dd.classList.contains("open"));
    }
    if (e.target.closest(".nav-toggle")) {
      const nav = document.querySelector(".mainnav"); nav.classList.toggle("open");
      e.target.closest(".nav-toggle").setAttribute("aria-expanded", nav.classList.contains("open"));
    }
    if (e.target.closest(".mainnav a, .dropdown-menu a")) document.querySelector(".mainnav").classList.remove("open");
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll(".dropdown.open").forEach((d) => d.classList.remove("open")); });
  document.getElementById("globalSearch").addEventListener("keydown", (e) => {
    if (e.key === "Enter") location.hash = `#/people?q=${encodeURIComponent(e.target.value.trim())}`;
  });

  api("stats").then((s) => {
    document.getElementById("statPills").innerHTML =
      `<a class="pill blue" href="#/people" title="Players">&#128100; ${fmtNum(s.users)}</a>` +
      `<a class="pill green" href="#/games" title="Games">&#127918; ${fmtNum(s.games)}</a>` +
      `<a class="pill orange" href="#/forum" title="Forum threads">&#128172; ${fmtNum(s.threads)}</a>`;
  }).catch(() => {});

  // ---------- pages ----------
  async function pageHome() {
    setActive("home");
    const [{ list, byId, byName }, feedR, newsR, stats] = await Promise.all([peopleIndex(), api("feed"), api("news"), api("stats")]);
    const saved = localStorage.getItem("spotlight");
    let spot = (saved && byId.get(Number(saved))) || list[0];

    const render = () => {
      const pr = presence(spot?.lastLogin);
      const options = list.map((p) => `<option value="${p.id}" ${p.id === spot?.id ? "selected" : ""}>${esc(p.name)}</option>`).join("");
      app.innerHTML = `
      <div class="home">
        <section aria-label="Spotlight player">
          <div class="spotlight-head">
            <h1 title="${esc(spot?.name)}">${esc(spot?.displayName || spot?.name || "Player")}</h1>
          </div>
          <label class="small muted" for="spotPick">Spotlight player</label><br>
          <select id="spotPick" class="select">${options}</select>
          <div class="bubble"><small>Right now I'm:</small>${esc(spot?.status || spot?.blurb || "Hanging out on WTBlox!")}</div>
          <div class="spot-body">
            <a href="#/user/${spot?.id}">${avatarSVG(spot?.bodyColors, "avatar-big")}</a>
            <div>
              <div class="counts"><span><b>${fmtNum(spot?.friendCount)}</b> friends</span></div>
              <div class="small muted" style="text-align:right;margin-bottom:10px"><span class="dot ${pr.cls}"></span>${esc(pr.label)}</div>
              <nav class="side-links">
                <a class="on" href="#/">Feed</a>
                <a href="#/user/${spot?.id}">Profile</a>
                <a href="#/user/${spot?.id}#friends">Friends</a>
                <a href="#/groups">Groups</a>
                <a href="#/games">Games</a>
                <a href="#/forum">Forum</a>
              </nav>
            </div>
          </div>
        </section>

        <section aria-label="Feed">
          <h1 class="title">Feed</h1>
          <div class="feed-tools">
            <select id="feedFilter" class="select" aria-label="Filter feed">
              <option value="all">All</option>
              <option value="forum">Forum posts</option>
              <option value="shout">Group shouts</option>
              <option value="wall">Group walls</option>
            </select>
          </div>
          <ul class="feed" id="feedList"></ul>
        </section>

        <section aria-label="News">
          <h3 class="label">News</h3>
          ${newsR.news.length ? newsR.news.map((n) => `
            <article class="news-item">
              <div class="news-thumb">${esc((n.title || "N").trim().charAt(0).toUpperCase())}</div>
              <div><h4><a href="#/news">${esc(n.title)}</a></h4>
              <p>${esc(n.date)} · ${esc(n.author)}</p>
              <p>${esc((n.summary || n.body[0] || "").slice(0, 140))}</p></div>
            </article>`).join("") : `<p class="muted">No news yet.</p>`}
          <h3 class="label" style="margin-top:26px">WTBlox right now</h3>
          <div class="stats-grid">
            <div class="stat"><b>${fmtNum(stats.users)}</b><span>Players</span></div>
            <div class="stat"><b>${fmtNum(stats.games)}</b><span>Games</span></div>
            <div class="stat"><b>${fmtNum(stats.groups)}</b><span>Groups</span></div>
            <div class="stat"><b>${fmtNum(stats.threads)}</b><span>Forum threads</span></div>
          </div>
          <h3 class="label" style="margin-top:26px">Coming soon</h3>
          <div class="coming">Accounts, wall posts, private messages, live chat and voice/video calls.</div>
        </section>
      </div>`;

      const drawFeed = (kind) => {
        const items = feedR.feed.filter((i) => kind === "all" || i.kind === kind);
        document.getElementById("feedList").innerHTML = items.length ? items.map((i) => {
          const p = (i.userId && byId.get(i.userId)) || byName.get(String(i.user).toLowerCase());
          const where = i.kind === "forum" ? `in <a href="#/thread/${encodeURIComponent(i.threadId)}">${esc(i.where)}</a>`
            : `on <a href="#/group/${i.groupId}">${esc(i.where)}</a>`;
          return `<li class="feed-item">${miniAv(p)}
            <div><div class="who">${userLink(p?.id, i.user)}</div>
            <div class="text">"${esc(i.text.length > 280 ? i.text.slice(0, 280) + "…" : i.text)}"</div>
            <div class="meta"><span class="tag ${i.kind}">${i.kind}</span>${where} · ${esc(ago(i.ts ?? i.time))}</div></div></li>`;
        }).join("") : `<li class="empty">Nothing here yet.</li>`;
      };
      drawFeed("all");
      document.getElementById("feedFilter").addEventListener("change", (e) => drawFeed(e.target.value));
      document.getElementById("spotPick").addEventListener("change", (e) => {
        spot = byId.get(Number(e.target.value)); localStorage.setItem("spotlight", spot.id); render();
      });
    };
    render();
  }

  async function pagePeople(q = "") {
    setActive("people");
    const { list } = await peopleIndex();
    app.innerHTML = `
      <h1 class="title">People</h1>
      <div class="toolbar">
        <input class="input" id="pq" type="search" placeholder="Search by username" value="${esc(q)}" aria-label="Search people">
        <select class="select" id="ps" aria-label="Sort people">
          <option value="recent">Recently online</option>
          <option value="new">Newest members</option>
          <option value="friends">Most friends</option>
          <option value="az">A to Z</option>
        </select>
        <span class="muted small" id="pc"></span>
      </div>
      <div class="people-grid" id="pg"></div>`;
    const draw = () => {
      const term = document.getElementById("pq").value.trim().toLowerCase();
      const sort = document.getElementById("ps").value;
      let l = list.filter((p) => !term || p.name.toLowerCase().includes(term) || p.displayName.toLowerCase().includes(term));
      const t = (s) => toDate(s)?.getTime() || 0;
      if (sort === "new") l = [...l].sort((a, b) => t(b.joinDate) - t(a.joinDate));
      if (sort === "friends") l = [...l].sort((a, b) => b.friendCount - a.friendCount);
      if (sort === "az") l = [...l].sort((a, b) => a.name.localeCompare(b.name));
      document.getElementById("pc").textContent = `${l.length} player${l.length === 1 ? "" : "s"}`;
      document.getElementById("pg").innerHTML = l.map((p) => {
        const pr = presence(p.lastLogin);
        return `<a class="person" href="#/user/${p.id}">${avatarSVG(p.bodyColors)}
          <div class="nm">${esc(p.name)}</div><div class="sub"><span class="dot ${pr.cls}"></span>${esc(pr.label)}</div></a>`;
      }).join("") || `<div class="empty">No one found.</div>`;
    };
    document.getElementById("pq").addEventListener("input", draw);
    document.getElementById("ps").addEventListener("change", draw);
    draw();
  }

  async function pageUser(id) {
    setActive("people");
    const [r, { byId }] = await Promise.all([api("user", { id }), peopleIndex()]);
    const u = r.user; const pr = presence(u.lastLogin);
    const friendTile = (f) => `<a href="#/user/${f.id}" title="${esc(f.name)}">${avatarSVG(byId.get(f.id)?.bodyColors)}${esc(f.name)}</a>`;
    const top = r.bestFriends.length ? r.bestFriends : r.friends.slice(0, 8);
    app.innerHTML = `
      <div class="profile">
        <aside class="profile-side">
          <div class="card">
            <h2 class="section" style="margin:0;overflow-wrap:anywhere">${esc(u.displayName)}${u.builders ? `<span class="badge-bc">BC</span>` : ""}</h2>
            <div class="muted small">@${esc(u.name)}</div>
            <div class="small" style="margin-top:6px"><span class="dot ${pr.cls}"></span>${esc(pr.label)}</div>
            ${avatarSVG(u.bodyColors, "avatar-big")}
            <dl class="kv">
              <dt>Joined</dt><dd>${esc(fullDate(u.joinDate) || u.joinDate || "Unknown")}</dd>
              <dt>Last online</dt><dd>${esc(fullDate(u.lastLogin) || "Unknown")}</dd>
              <dt>Friends</dt><dd>${fmtNum(u.friendCount)}</dd>
              <dt>Following</dt><dd>${fmtNum(u.followingCount)}</dd>
            </dl>
            <div class="actions">
              <button class="btn" disabled title="Coming soon">Add Friend</button>
              <button class="btn grey" disabled title="Coming soon">Message</button>
              <button class="btn grey" disabled title="Coming soon">&#128222; Call</button>
            </div>
          </div>
        </aside>
        <div class="profile-main">
          ${u.status ? `<div class="bubble" style="margin:0"><small>Right now I'm:</small>${esc(u.status)}</div>` : ""}
          <div class="card"><h3 class="label">About me</h3>
            <div class="blurb">${u.blurb ? esc(u.blurb) : `<span class="muted">${esc(u.name)} hasn't written anything yet.</span>`}</div></div>
          <div class="card" id="friends"><h3 class="label">${r.bestFriends.length ? "Best friends" : "Top friends"}</h3>
            ${top.length ? `<div class="top8">${top.map(friendTile).join("")}</div>` : `<p class="muted">No friends yet.</p>`}
            ${r.friends.length > top.length ? `<details style="margin-top:14px"><summary class="small" style="cursor:pointer">All ${r.friends.length} friends</summary>
              <div class="members" style="margin-top:12px">${r.friends.map(friendTile).join("")}</div></details>` : ""}
          </div>
          <div class="card"><h3 class="label">Games</h3>
            ${r.games.length ? `<div class="game-grid">${r.games.map(gameCard).join("")}</div>` : `<p class="muted">No games yet.</p>`}</div>
          <div class="card"><h3 class="label">Groups</h3>
            ${r.groups.length ? `<div class="list">${r.groups.map(groupRow).join("")}</div>` : `<p class="muted">Not in any groups.</p>`}</div>
        </div>
      </div>`;
    if (location.hash.endsWith("#friends")) document.getElementById("friends").scrollIntoView();
  }

  function gameCard(g) {
    const total = g.likes + g.dislikes; const pct = total ? Math.round((g.likes / total) * 100) : 100;
    return `<div class="game"><div class="icon" style="${g.icon ? `background-image:url('${esc(g.icon)}')` : ""}">${g.icon ? "" : "&#127918;"}</div>
      <div class="body"><div class="nm" title="${esc(g.name)}">${esc(g.name)}</div>
      <div class="sub">by ${userLink(g.creatorId, g.creator)}</div>
      <div class="sub">${fmtNum(g.visits)} visits · ${fmtNum(g.playing)} playing</div>
      <div class="bar" title="${pct}% likes"><i style="width:${pct}%"></i></div></div></div>`;
  }
  function groupRow(g) {
    return `<a class="row" href="#/group/${g.id}"><div class="emb" style="${g.emblem ? `background-image:url('${esc(g.emblem)}')` : ""}"></div>
      <div><div class="nm">${esc(g.name)}</div><div class="small muted">${esc((g.description || "").split("\n")[0].slice(0, 120))}</div></div>
      <div class="small muted">${fmtNum(g.memberCount)} members</div></a>`;
  }

  async function pageGames() {
    setActive("games");
    const r = await api("games");
    app.innerHTML = `<h1 class="title">Games</h1>
      <div class="toolbar"><select class="select" id="gs" aria-label="Sort games">
        <option value="visits">Most visited</option><option value="playing">Playing now</option>
        <option value="likes">Most liked</option><option value="updated">Recently updated</option></select></div>
      <div class="game-grid" id="gg"></div>`;
    const draw = () => {
      const k = document.getElementById("gs").value;
      document.getElementById("gg").innerHTML = [...r.games].sort((a, b) => b[k] - a[k]).map(gameCard).join("") || `<div class="empty">No games yet.</div>`;
    };
    document.getElementById("gs").addEventListener("change", draw); draw();
  }

  async function pageGroups() {
    setActive("groups");
    const r = await api("groups");
    app.innerHTML = `<h1 class="title">Groups</h1>
      <div class="list">${r.groups.map(groupRow).join("") || `<div class="empty">No groups yet.</div>`}</div>`;
  }

  async function pageGroup(id) {
    setActive("groups");
    const [r, { byId }] = await Promise.all([api("group", { id }), peopleIndex()]);
    const g = r.group;
    app.innerHTML = `
      <div class="crumbs"><a href="#/groups">Groups</a> › ${esc(g.name)}</div>
      <div class="group-head">
        <div class="emb" style="${g.emblem ? `background-image:url('${esc(g.emblem)}')` : ""}"></div>
        <div><h1 class="title" style="margin-bottom:4px">${esc(g.name)}</h1>
          <div class="muted">Owned by ${userLink(g.creatorId, g.creator)} · ${fmtNum(g.memberCount)} members</div>
          <div class="blurb" style="margin-top:10px">${esc(g.description)}</div>
          ${r.shout ? `<div class="shout"><b>${esc(r.shout.username)}</b>: ${esc(r.shout.message)}<div class="small muted">${esc(ago(r.shout.time))}</div></div>` : ""}
          <div class="actions" style="justify-content:flex-start"><button class="btn" disabled title="Coming soon">Join Group</button></div>
        </div>
      </div>
      <div class="two-col">
        <div class="card"><h3 class="label">Wall</h3>
          ${r.wallHidden ? `<p class="muted">Only members can see this wall.</p>` : r.wall.length ? `<ul class="feed">${r.wall.map((w) => `
            <li class="feed-item">${miniAv(byId.get(w.userId))}<div><div class="who">${userLink(w.userId, w.username)}</div>
            <div class="text">${esc(w.message)}</div><div class="meta">${esc(ago(w.time))}</div></div></li>`).join("")}</ul>` : `<p class="muted">No wall posts yet.</p>`}
        </div>
        <div class="card"><h3 class="label">Members</h3>
          <div class="members">${r.members.map((m) => `<a href="#/user/${m.id}" title="${esc(m.rank)}">${avatarSVG(byId.get(m.id)?.bodyColors)}${esc(m.username)}<div class="small muted">${esc(m.rank)}</div></a>`).join("")}</div>
        </div>
      </div>`;
  }

  async function pageForum(cat) {
    setActive("forum");
    const r = await api("forum");
    const cats = new Map();
    for (const t of r.threads) { const c = cats.get(t.category) || { name: t.category, n: 0, last: null }; c.n++; cats.set(t.category, c); }
    const order = { Pinned: 0, Active: 1, Locked: 2 };
    const threads = r.threads.filter((t) => !cat || t.category === cat)
      .sort((a, b) => (order[a.status] ?? 1) - (order[b.status] ?? 1) || (toDate(b.lastAt || b.createdAt)?.getTime() || 0) - (toDate(a.lastAt || a.createdAt)?.getTime() || 0));
    app.innerHTML = `
      <h1 class="title">Forum</h1>
      ${cat ? `<div class="crumbs"><a href="#/forum">Forum</a> › ${esc(cat)}</div>` : `<div class="cats">${[...cats.values()].map((c) =>
        `<a class="cat" href="#/forum/${encodeURIComponent(c.name)}"><div class="nm">${esc(c.name)}</div><div class="small muted">${c.n} thread${c.n === 1 ? "" : "s"}</div></a>`).join("")}</div>`}
      <table class="threads">
        <thead><tr><th>Thread</th><th class="n">Replies</th><th class="n">Views</th><th>Last post</th></tr></thead>
        <tbody>${threads.map((t) => `<tr>
          <td>${t.status !== "Active" ? `<span class="tag ${esc(t.status)}">${esc(t.status)}</span>` : ""}<a href="#/thread/${encodeURIComponent(t.id)}"><b>${esc(t.subject)}</b></a>
            <div class="small muted">by ${userLink(t.authorId, t.author)}${cat ? "" : ` in ${esc(t.category)}`}</div></td>
          <td class="n">${fmtNum(t.replies)}</td><td class="n">${fmtNum(t.views)}</td>
          <td class="small">${esc(t.lastBy || t.author)}<div class="muted">${esc(ago(t.lastAt || t.createdAt))}</div></td></tr>`).join("")
          || `<tr><td colspan="4" class="empty">No threads yet.</td></tr>`}</tbody>
      </table>`;
  }

  async function pageThread(id) {
    setActive("forum");
    const [r, { byId, byName }] = await Promise.all([api("thread", { id }), peopleIndex()]);
    const t = r.thread;
    app.innerHTML = `
      <div class="crumbs"><a href="#/forum">Forum</a> › <a href="#/forum/${encodeURIComponent(t.category)}">${esc(t.category)}</a></div>
      <h1 class="title">${t.status !== "Active" ? `<span class="tag ${esc(t.status)}">${esc(t.status)}</span>` : ""}${esc(t.subject)}</h1>
      ${r.posts.map((p) => {
        const u = (p.authorId && byId.get(p.authorId)) || byName.get(String(p.author).toLowerCase());
        return `<div class="post"><div class="who">${avatarSVG(u?.bodyColors)}<div>${userLink(u?.id, p.author)}</div></div>
          <div class="msg"><div class="meta">${esc(fullDate(p.createdAt) || p.createdAt || "")}</div>${esc(p.message)}</div></div>`;
      }).join("")}
      <div class="coming">Replying is coming soon.</div>`;
  }

  async function pageNews() {
    setActive("");
    const r = await api("news");
    app.innerHTML = `<h1 class="title">News</h1>${r.news.map((n) => `
      <article class="card" style="margin-bottom:16px"><h2 class="section" style="margin-bottom:4px">${esc(n.title)}</h2>
      <div class="small muted">${esc(n.date)} · ${esc(n.author)} · ${esc(n.category)}</div>
      ${n.summary ? `<p class="blurb">${esc(n.summary)}</p>` : ""}${n.body.map((b) => `<p class="blurb">${esc(b)}</p>`).join("")}</article>`).join("") || `<div class="empty">No news yet.</div>`}`;
  }

  function pageAbout() {
    setActive("");
    app.innerHTML = `<div class="card" style="max-width:720px">
      <h1 class="title">About WTBlox Social</h1>
      <p>WTBlox Social shows what's happening in the WTBlox community: players, friends, games, groups and the forum, all in one place.</p>
      <p>This is a <b>read-only preview</b>. It reads public information only (usernames, About Me, friends, groups, games and forum posts). Private details such as balances, moderation notes and locations are never shown.</p>
      <h3 class="label" style="margin-top:20px">On the way</h3>
      <ul><li>Sign in and edit your profile</li><li>Wall posts, comments and likes</li><li>Private messages and live chat</li><li>Voice and video calls with friends</li><li>Photo albums</li></ul></div>`;
  }

  // ---------- router ----------
  async function route() {
    const raw = location.hash.replace(/^#\/?/, "");
    const [pathPart, query] = raw.split("?");
    const parts = pathPart.split("#")[0].split("/").filter(Boolean).map(decodeURIComponent);
    const qs = new URLSearchParams(query || "");
    app.innerHTML = `<div class="loading">Loading…</div>`;
    window.scrollTo(0, 0);
    try {
      switch (parts[0]) {
        case undefined: await pageHome(); break;
        case "people": await pagePeople(qs.get("q") || ""); break;
        case "user": await pageUser(parts[1]); break;
        case "games": await pageGames(); break;
        case "groups": await pageGroups(); break;
        case "group": await pageGroup(parts[1]); break;
        case "forum": await pageForum(parts[1]); break;
        case "thread": await pageThread(parts[1]); break;
        case "news": await pageNews(); break;
        case "about": pageAbout(); break;
        default: app.innerHTML = `<div class="error">Page not found. <a href="#/">Go home</a></div>`;
      }
      document.title = `${(document.querySelector(".spotlight-head h1, .profile-side h2, h1.title")?.textContent || "Home").trim()} · WTBlox Social`;
    } catch (e) {
      app.innerHTML = `<div class="error">Couldn't load this page (${esc(e.message)}). <a href="javascript:location.reload()">Try again</a></div>`;
    }
  }
  window.addEventListener("hashchange", route);
  route();
})();
