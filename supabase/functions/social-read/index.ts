// READ-ONLY public API for WTBlox Social.
// Only SELECTs. Never writes. Only returns whitelisted, non-private fields.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "public, max-age=30" },
  });

const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const arr = (v: unknown) => (Array.isArray(v) ? v : []);
const ids = (v: unknown) => arr(v).map(Number).filter((n) => Number.isFinite(n) && n > 0);

// ---------- cached lookups against public Roblox web APIs ----------
type Cached<T> = { v: T; t: number };
const TTL = 10 * 60 * 1000;
function cacheGet<T>(m: Map<string, Cached<T>>, k: string) {
  const c = m.get(k); return c && Date.now() - c.t < TTL ? c : undefined;
}

const nameCache = new Map<string, Cached<{ name: string; displayName: string }>>();
async function names(list: number[]) {
  const want = [...new Set(list.filter((i) => i > 0 && !cacheGet(nameCache, String(i))))];
  for (let i = 0; i < want.length; i += 100) {
    try {
      const r = await fetch("https://users.roblox.com/v1/users", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userIds: want.slice(i, i + 100), excludeBannedUsers: false }),
      });
      if (r.ok) for (const u of (await r.json()).data ?? []) nameCache.set(String(u.id), { v: { name: u.name, displayName: u.displayName }, t: Date.now() });
    } catch (_) { /* ignore */ }
  }
  const out: Record<number, { name: string; displayName: string }> = {};
  for (const id of list) out[id] = cacheGet(nameCache, String(id))?.v ?? { name: `Player${id}`, displayName: `Player${id}` };
  return out;
}

const avCache = new Map<string, Cached<string | null>>();
async function userThumbs(kind: "avatar" | "avatar-headshot", list: number[], size: string) {
  const key = (id: number) => `${kind}:${id}`;
  const want = [...new Set(list.filter((i) => i > 0 && !cacheGet(avCache, key(i))))];
  const jobs = [];
  for (let i = 0; i < want.length; i += 100) {
    const chunk = want.slice(i, i + 100);
    jobs.push(fetch(`https://thumbnails.roblox.com/v1/users/${kind}?userIds=${chunk.join(",")}&size=${size}&format=Png&isCircular=false`)
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => { for (const t of j.data ?? []) if (t.state === "Completed" || t.state === "Blocked") avCache.set(key(t.targetId), { v: t.state === "Completed" ? t.imageUrl : null, t: Date.now() }); })
      .catch(() => {}));
  }
  await Promise.all(jobs);
  const out: Record<number, string | null> = {};
  for (const id of list) out[id] = cacheGet(avCache, key(id))?.v ?? null;
  return out;
}
async function avatars(list: number[]) {
  const [full, head] = await Promise.all([
    userThumbs("avatar", list, "420x420"),
    userThumbs("avatar-headshot", list, "150x150"),
  ]);
  const out: Record<number, { full: string | null; head: string | null }> = {};
  for (const id of list) out[id] = { full: full[id], head: head[id] };
  return out;
}

const assetCache = new Map<string, Cached<string | null>>();
async function thumbs(refs: unknown[], size = "420x420") {
  const clean = (a: unknown) => String(a ?? "").replace(/\D/g, "");
  const want = [...new Set(refs.map(clean).filter((x) => x && !cacheGet(assetCache, `${size}:${x}`)))];
  const jobs = [];
  for (let i = 0; i < want.length; i += 50) {
    jobs.push(fetch(`https://thumbnails.roblox.com/v1/assets?assetIds=${want.slice(i, i + 50).join(",")}&size=${size}&format=Png`)
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => { for (const t of j.data ?? []) if (t.state === "Completed" || t.state === "Blocked") assetCache.set(`${size}:${t.targetId}`, { v: t.state === "Completed" ? t.imageUrl : null, t: Date.now() }); })
      .catch(() => {}));
  }
  await Promise.all(jobs);
  const out: Record<string, string | null> = {};
  for (const a of refs) out[String(a)] = cacheGet(assetCache, `${size}:${clean(a)}`)?.v ?? null;
  return out;
}

// ---------- shaping ----------
function parseDate(s: string) {
  const m = /^(\d{1,2})-(\d{1,2})-(\d{4}) (\d{1,2}):(\d{2}) (AM|PM)$/.exec(s || "");
  if (!m) return 0;
  let h = +m[4] % 12; if (m[6] === "PM") h += 12;
  return Date.UTC(+m[3], +m[1] - 1, +m[2], h, +m[5]);
}
const ts = (x: any) => typeof x === "number" ? (x < 1e12 ? x * 1000 : x) : (Date.parse(x) || parseDate(x) || 0);
function parsePosts(raw: unknown) {
  try { return arr(typeof raw === "string" ? JSON.parse(raw) : raw); } catch { return []; }
}

function publicUser(id: number, d: any) {
  const a = d?.AccountData ?? {};
  return {
    id,
    blurb: str(a.Blurb || a.UserBlurb, 1000),
    status: str(d?.Status, 200),
    joinDate: str(a.JoinDate, 40),
    lastLogin: str(a.LastLogin, 40),
    friendCount: ids(a.Friends).length,
    followingCount: ids(a.Following).length,
    builders: !!(a.BuildersClub && (a.BuildersClub.Active || (a.BuildersClub.Type && a.BuildersClub.Type !== "None"))),
  };
}

function gameCard(g: any, t: Record<string, string | null>) {
  const d = g.data ?? {};
  return {
    id: Number(g.game_id), name: str(d.GameName, 100), creator: str(d.Creator, 40), creatorId: num(d.CreatorUserId),
    description: str(d.Description, 1000), genre: str(d.Genre, 40), visits: num(d.Visits), playing: num(d.Playing),
    likes: num(d.Likes), dislikes: num(d.Dislikes), favorites: num(d.Favorites), maxPlayers: num(d.MaxPlayers),
    updated: num(d.LastUpdated), created: num(d.Created), icon: t[String(d.IconAssetId)] ?? null,
  };
}
function groupCard(g: any, t: Record<string, string | null>) {
  const d = g.data ?? {};
  return {
    id: Number(g.group_id), name: str(d.Name, 100), description: str(d.Description, 1500), creator: str(d.Creator, 40),
    creatorId: num(d.CreatorUserId), memberCount: num(d.MemberCount) || arr(d.Members).length, emblem: t[String(d.Emblem)] ?? null,
  };
}
const okUser = (d: any) => (d?.AccountData?.ModerationStatus ?? "Ok") === "Ok";

async function handle(action: string, q: URLSearchParams) {
  switch (action) {
    case "stats": {
      const [u, g, gr, t, people] = await Promise.all([
        db.from("player_accounts").select("id", { count: "exact", head: true }),
        db.from("games").select("game_id", { count: "exact", head: true }),
        db.from("groups").select("id", { count: "exact", head: true }),
        db.from("fourm_threads").select("thread_id", { count: "exact", head: true }),
        db.from("games").select("data->Playing"),
      ]);
      const playing = (people.data ?? []).reduce((s: number, r: any) => s + num(r.Playing), 0);
      return { users: u.count ?? 0, games: g.count ?? 0, groups: gr.count ?? 0, threads: t.count ?? 0, playing };
    }

    case "people": {
      const { data, error } = await db.from("player_accounts").select("id, data");
      if (error) throw error;
      const ok = (data ?? []).filter((r: any) => Number(r.id) > 0 && okUser(r.data));
      const list = ok.map((r: any) => Number(r.id));
      const [n, av] = await Promise.all([names(list), avatars(list)]);
      const people = ok.map((r: any) => ({ ...publicUser(Number(r.id), r.data), ...n[Number(r.id)], avatar: av[Number(r.id)] }));
      people.sort((a: any, b: any) => parseDate(b.lastLogin) - parseDate(a.lastLogin));
      return { people };
    }

    case "avatars": {
      const list = (q.get("ids") ?? "").split(",").map(Number).filter((n) => n > 0).slice(0, 200);
      const [n, av] = await Promise.all([names(list), avatars(list)]);
      return { avatars: Object.fromEntries(list.map((id) => [id, { ...n[id], ...av[id] }])) };
    }

    case "user": {
      const id = Number(q.get("id"));
      if (!(id > 0)) return { error: "not found" };
      const { data } = await db.from("player_accounts").select("id, data").eq("id", id).maybeSingle();
      if (!data || !okUser(data.data)) return { error: "not found" };
      const a = data.data?.AccountData ?? {};
      const friendIds = ids(a.Friends).slice(0, 200);
      const bestIds = ids(a.BestFriends).slice(0, 8);
      const wearing = ids(data.data?.Character?.Assets).slice(0, 24);
      const recentRaw = arr(a.RecentlyPlayed).slice(0, 12);
      const [n, av, gamesR, groupsR, threadsR] = await Promise.all([
        names([id, ...friendIds, ...bestIds]),
        avatars([id, ...friendIds, ...bestIds]),
        db.from("games").select("game_id, data"),
        db.from("groups").select("group_id, data"),
        db.from("fourm_threads").select("thread_id, thread_subject, fourm_group, posts"),
      ]);
      const allGames = gamesR.data ?? [];
      const myGames = allGames.filter((g: any) => num(g.data?.CreatorUserId) === id && str(g.data?.Access) !== "Private");
      const myGroups = (groupsR.data ?? []).filter((g: any) => arr(g.data?.Members).some((m: any) => Number(m?.ID) === id));
      const recentIds = recentRaw.map((r: any) => Number(r?.GameId ?? r?.PlaceId ?? r?.Id ?? r?.id)).filter((x: number) => x > 0);
      const recentGames = recentIds.map((gid: number) => allGames.find((g: any) => Number(g.game_id) === gid)).filter(Boolean);
      // Character.Assets holds this site's catalog ids -> look them up in catalog_items
      const { data: items } = wearing.length
        ? await db.from("catalog_items").select("catalog_id, data").in("catalog_id", wearing)
        : { data: [] as any[] };
      const itemMap = new Map((items ?? []).map((it: any) => [Number(it.catalog_id), it.data ?? {}]));
      const wearAssetIds = wearing.map((w) => num(itemMap.get(w)?.AssetID));
      const [t, wearT] = await Promise.all([
        thumbs([...myGames, ...recentGames].map((g: any) => g.data?.IconAssetId).concat(myGroups.map((g: any) => g.data?.Emblem))),
        thumbs(wearAssetIds.filter((x) => x > 0), "150x150"),
      ]);
      const posts: any[] = [];
      for (const th of threadsR.data ?? []) for (const p of parsePosts(th.posts))
        if (num(p?.created_by_id) === id || str(p?.created_by).toLowerCase() === (n[id]?.name ?? "").toLowerCase())
          posts.push({ threadId: th.thread_id, subject: str(th.thread_subject, 200), message: str(p?.message, 300), time: p?.created_at ?? null, ts: ts(p?.created_at) || null });
      posts.sort((x, y) => (y.ts ?? 0) - (x.ts ?? 0));
      return {
        user: { ...publicUser(id, data.data), ...n[id], avatar: av[id] },
        friends: friendIds.map((f) => ({ id: f, ...n[f], avatar: av[f] })),
        bestFriends: bestIds.map((f) => ({ id: f, ...n[f], avatar: av[f] })),
        wearing: wearing.map((w, i) => {
          const it = itemMap.get(w) ?? {};
          return { id: w, name: str(it.Name, 100), type: str(it.Type, 40), image: wearT[String(wearAssetIds[i])] ?? null };
        }).filter((w) => w.name || w.image),
        games: myGames.map((g: any) => gameCard(g, t)),
        recent: recentGames.map((g: any) => gameCard(g, t)),
        groups: myGroups.map((g: any) => groupCard(g, t)),
        posts: posts.slice(0, 10),
      };
    }

    case "games": {
      const { data, error } = await db.from("games").select("game_id, data");
      if (error) throw error;
      const pub = (data ?? []).filter((g: any) => str(g.data?.Access) !== "Private");
      const t = await thumbs(pub.map((g: any) => g.data?.IconAssetId));
      return { games: pub.map((g: any) => gameCard(g, t)).sort((a: any, b: any) => b.visits - a.visits) };
    }

    case "game": {
      const id = Number(q.get("id"));
      const { data } = await db.from("games").select("game_id, data").eq("game_id", id).maybeSingle();
      if (!data || str(data.data?.Access) === "Private") return { error: "not found" };
      const d = data.data ?? {};
      const shots = arr(d.Thumbnails).filter((x) => typeof x === "string").slice(0, 10);
      const [t, shotT, av] = await Promise.all([thumbs([d.IconAssetId]), thumbs(shots, "768x432"), avatars([num(d.CreatorUserId)])]);
      return {
        game: { ...gameCard(data, t), screenshots: shots.map((s) => shotT[String(s)]).filter(Boolean), badges: arr(d.Badges).length, servers: arr(d.OnlineServers).length },
        creatorAvatar: av[num(d.CreatorUserId)],
      };
    }

    case "groups": {
      const { data, error } = await db.from("groups").select("group_id, data");
      if (error) throw error;
      const t = await thumbs((data ?? []).map((g: any) => g.data?.Emblem));
      return { groups: (data ?? []).map((g: any) => groupCard(g, t)) };
    }

    case "group": {
      const id = Number(q.get("id"));
      const { data } = await db.from("groups").select("group_id, data").eq("group_id", id).maybeSingle();
      if (!data) return { error: "not found" };
      const d = data.data ?? {};
      const ranks = new Map(arr(d.Ranks).map((r: any) => [Number(r?.ID), str(r?.Name, 60)]));
      const wallPublic = str(d.PublicWallView) !== "Members" && str(d.PublicWallView) !== "Private";
      const members = arr(d.Members).slice(0, 300).map((m: any) => ({ id: Number(m?.ID), username: str(m?.Username, 40), rank: ranks.get(Number(m?.Rank)) ?? "" }));
      const wall = wallPublic ? arr(d.GroupWall).slice(-50).reverse().map((w: any) => ({ userId: Number(w?.UserId), username: str(w?.Username, 40), message: str(w?.message, 1000), time: w?.Time ?? null, ts: ts(w?.Time) || null })) : [];
      const [t, av] = await Promise.all([thumbs([d.Emblem]), avatars([...members.map((m) => m.id), ...wall.map((w) => w.userId)])]);
      const shout = arr(d.GroupShout).slice(-1).map((s: any) => ({ message: str(s?.message, 500), username: str(s?.Username, 40), time: s?.Time ?? null, ts: ts(s?.Time) || null }))[0] ?? null;
      return {
        group: groupCard(data, t), shout,
        members: members.map((m) => ({ ...m, avatar: av[m.id] })),
        wall: wall.map((w) => ({ ...w, avatar: av[w.userId] })),
        wallHidden: !wallPublic,
      };
    }

    case "forum": {
      const { data, error } = await db.from("fourm_threads")
        .select("thread_id, fourm_group, status, thread_subject, created_by, created_by_id, created_at, views, posts");
      if (error) throw error;
      return {
        threads: (data ?? []).map((t: any) => {
          const posts = parsePosts(t.posts); const last = posts[posts.length - 1] ?? {};
          return {
            id: t.thread_id, category: str(t.fourm_group, 80), status: str(t.status, 20), subject: str(t.thread_subject, 200),
            author: str(t.created_by, 40), authorId: num(t.created_by_id), createdAt: str(t.created_at, 60), views: num(t.views),
            replies: Math.max(0, posts.length - 1), lastBy: str(last.created_by, 40), lastAt: last.created_at ?? null, lastTs: ts(last.created_at) || null,
            preview: str(posts[0]?.message, 160),
          };
        }),
      };
    }

    case "thread": {
      const id = q.get("id") ?? "";
      const { data } = await db.from("fourm_threads")
        .select("thread_id, fourm_group, status, thread_subject, created_by, created_at, views, posts").eq("thread_id", id).maybeSingle();
      if (!data) return { error: "not found" };
      const posts = parsePosts(data.posts).slice(0, 500).map((p: any) => ({ author: str(p?.created_by, 40), authorId: num(p?.created_by_id), message: str(p?.message, 8000), createdAt: p?.created_at ?? null, ts: ts(p?.created_at) || null }));
      const av = await avatars(posts.map((p) => p.authorId));
      return {
        thread: { id: data.thread_id, category: str(data.fourm_group, 80), status: str(data.status, 20), subject: str(data.thread_subject, 200), author: str(data.created_by, 40), createdAt: str(data.created_at, 60), views: num(data.views) },
        posts: posts.map((p) => ({ ...p, avatar: av[p.authorId] })),
      };
    }

    case "news": {
      const { data, error } = await db.from("blogs").select("blog_id, data");
      if (error) throw error;
      return {
        news: (data ?? []).map((b: any) => ({
          id: b.blog_id, title: str(b.data?.Title, 200), category: str(b.data?.Category, 60), author: str(b.data?.CreatedBy, 40),
          date: str(b.data?.Date, 60), summary: str(b.data?.Message, 1000),
          body: arr(b.data?.Body).map((x: any) => (typeof x === "string" ? x.slice(0, 4000) : str(x?.Text ?? x?.text ?? x?.Content, 4000))).filter(Boolean),
        })),
      };
    }

    case "feed": {
      const [{ data: th }, { data: gr }] = await Promise.all([
        db.from("fourm_threads").select("thread_id, thread_subject, fourm_group, posts"),
        db.from("groups").select("group_id, data"),
      ]);
      const items: any[] = [];
      for (const t of th ?? []) {
        const posts = parsePosts(t.posts);
        posts.forEach((p: any, i: number) => items.push({
          kind: i === 0 ? "thread" : "reply", user: str(p?.created_by, 40), userId: num(p?.created_by_id), text: str(p?.message, 500),
          where: str(t.thread_subject, 200), category: str(t.fourm_group, 80), threadId: t.thread_id, time: p?.created_at ?? null,
        }));
      }
      for (const g of gr ?? []) {
        const d = g.data ?? {};
        for (const s of arr(d.GroupShout)) items.push({ kind: "shout", user: str(s?.Username, 40), text: str(s?.message, 500), where: str(d.Name, 100), groupId: g.group_id, time: s?.Time ?? null });
        if (str(d.PublicWallView) !== "Members" && str(d.PublicWallView) !== "Private")
          for (const w of arr(d.GroupWall)) items.push({ kind: "wall", user: str(w?.Username, 40), userId: Number(w?.UserId), text: str(w?.message, 500), where: str(d.Name, 100), groupId: g.group_id, time: w?.Time ?? null });
      }
      items.sort((a, b) => ts(b.time) - ts(a.time));
      const top = items.slice(0, 80);
      const av = await avatars(top.map((i) => i.userId).filter((x) => x > 0));
      return { feed: top.map((i) => ({ ...i, ts: ts(i.time) || null, avatar: i.userId > 0 ? av[i.userId] : null })) };
    }

    default:
      return { error: "unknown action" };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "GET") return json({ error: "read-only" }, 405);
  const url = new URL(req.url);
  try {
    return json(await handle(url.searchParams.get("action") ?? "", url.searchParams));
  } catch (e) {
    console.error(e);
    return json({ error: "server error" }, 500);
  }
});
