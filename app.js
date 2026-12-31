const ESPORTS_API_KEY = "0TvQnueqKa5mxJntVWt0w4LpLfEkrV1Ta8rQBb9Z";
const ESPORTS_BASE = "https://esports-api.lolesports.com/persisted/gw";
const LIVESTATS_BASE = "https://feed.lolesports.com/livestats/v1";
const leagueFilterEl = document.getElementById("league-filter");
const tabContentEl = document.getElementById("tab-content");
const tabsEl = document.getElementById("tabs");
const homeViewEl = document.getElementById("home-view");
const matchViewEl = document.getElementById("match-view");
const matchMainEl = document.getElementById("match-main");
const tournamentViewEl = document.getElementById("tournament-view");
const tournamentMainEl = document.getElementById("tournament-main");
const teamViewEl = document.getElementById("team-view");
const teamMainEl = document.getElementById("team-main");
function initSettings() {
  const menu = document.getElementById("settings-menu");
  if (menu) document.addEventListener("click", (ev) => menu.open && !menu.contains(ev.target) && (menu.open = false));
  const notify = document.getElementById("notify-btn");
  if (!notify || !notificationsSupported()) return;
  notify.classList.remove("hidden");
  setPressed(notify, getNotifyPreference() && Notification.permission === "granted");
  notify.addEventListener("click", async () => {
    if (notify.classList.contains("active")) {
      disableFavoriteNotifications();
      setPressed(notify, false);
      return;
    }
    const granted = await enableFavoriteNotifications();
    setPressed(notify, granted);
    if (!granted) showEventToast("Notifications weren't allowed by the browser.");
  });
}
let allLeagues = [];
let curatedLeagues = [];
let selectedLeagueIds = new Set();
let homeView = "matches";
let homeStatus = "live";
let scheduleCache = [];
const loadedLeagueIds = new Set();

const DATA_CUTOFF_MS = Date.parse("2023-01-01T00:00:00Z");
function isOnOrAfterCutoff(dateStr) {
  if (!dateStr) return true;
  const t = new Date(dateStr).getTime();
  return Number.isNaN(t) || t >= DATA_CUTOFF_MS;
}
let matchPagePollTimer = null;
let matchPageStreamState = null;
let matchPageCountdownTimer = null;
const LOCALE_PRIORITY = ["en-US", "en-GB", "en-AU"];
const TEXT_LOCALE = "en-US";
const HOUR_CYCLE = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 === false ? "h23" : "h12";
const MAJOR_LEAGUE_KEYWORDS = [
  "lck", "lec", "lpl", "lcs", "lcp",
  "msi", "mid-season invitational",
  "world championship", "worlds",
  "first stand",
  "esports world cup", "ewc",
  "demacia",
  "masters",
  "cblol",
];

const EXCLUDE_LEAGUE_KEYWORDS = [
  "academy",
  "hitpoint masters",
  "emea masters",
  "qualifying series",
  "pcs",
  "vcs",
  "challengers",
];
function isMajorLeague(league) {
  const name = (league.name || "").toLowerCase();
  if (EXCLUDE_LEAGUE_KEYWORDS.some((kw) => name.includes(kw))) return false;
  return MAJOR_LEAGUE_KEYWORDS.some((kw) => name.includes(kw));
}
const COSTREAMERS = [
  { name: "Caedrel", twitch: "caedrel" },
  { name: "LS", twitch: "imls" },
  { name: "Vedius", twitch: "vediusofficial" },
  { name: "Jankos", twitch: "jankos" },
  { name: "IWDominate", twitch: "iwdominate" },
];
const EWC_ARENA_STREAMS = [
  { name: "Arena Stage 1", twitch: "ewc_stcarena_en" },
  { name: "Arena Stage 2", twitch: "ewc_stcarena_en2" },
];
function isEwcLeague(league) {
  return !!(league && league.name && league.name.toLowerCase().includes("esports world cup"));
}
function ewcArenaStreamItems() {
  return EWC_ARENA_STREAMS.map((s) => ({ provider: "twitch", parameter: s.twitch, locale: s.name }));
}
const OFFICIAL_YOUTUBE_LINK_HTML = `<a class="watch-link" href="https://www.youtube.com/@lolesports/live" target="_blank" rel="noopener">Official YouTube channel ↗</a>`;

const LEAGUE_OFFICIAL_STREAMS = [
  { match: "lec", links: [
    { url: "https://www.twitch.tv/lec", label: "Twitch" },
    { url: "https://www.youtube.com/LEC", label: "YouTube" },
  ] },
  { match: "lck", links: [
    { url: "https://www.youtube.com/@LCKglobal", label: "YouTube" },
    { url: "https://www.twitch.tv/lck/", label: "Twitch" },
  ] },
  { match: "lpl", links: [
    { url: "https://www.twitch.tv/lplenglish", label: "Twitch" },
    { url: "https://www.youtube.com/@LPL_English", label: "YouTube" },
    { url: "https://www.huya.com/lpl", label: "Huya" },
  ] },
  { match: "demacia_cup", links: [
    { url: "https://www.twitch.tv/lplenglish", label: "Twitch" },
    { url: "https://www.huya.com/660000", label: "Huya" },
  ] },
  { match: "lcs", links: [
    { url: "https://www.twitch.tv/lcs", label: "Twitch" },
    { url: "https://www.youtube.com/@LCS", label: "YouTube" },
  ] },
  { match: "cblol", links: [
    { url: "https://www.twitch.tv/cblol", label: "Twitch" },
    { url: "https://www.youtube.com/@CBLOL", label: "YouTube" },
  ] },
  { match: "lcp", links: [
    { url: "https://www.youtube.com/@lolpacificen", label: "YouTube" },
    { url: "https://www.twitch.tv/lolpacificen/", label: "Twitch" },
  ] },
  { match: "worlds", links: [
    { url: "https://www.twitch.tv/riotgames", label: "Twitch" },
    { url: "https://www.youtube.com/@lolesports", label: "YouTube" },
  ] },
  { match: "world championship", links: [
    { url: "https://www.twitch.tv/riotgames", label: "Twitch" },
    { url: "https://www.youtube.com/@lolesports", label: "YouTube" },
  ] },
  { match: "msi", links: [
    { url: "https://www.twitch.tv/riotgames", label: "Twitch" },
    { url: "https://www.youtube.com/@lolesports", label: "YouTube" },
  ] },
  { match: "first stand", links: [
    { url: "https://www.twitch.tv/riotgames", label: "Twitch" },
    { url: "https://www.youtube.com/@lolesports", label: "YouTube" },
  ] },
];

function officialLeagueStreamEntry(league) {
  if (!league) return null;
  const slug = (league.slug || "").trim().toLowerCase();
  const name = (league.name || "").trim().toLowerCase();
  return LEAGUE_OFFICIAL_STREAMS.find((l) => l.match === slug || l.match === name) || null;
}
function twitchLoginFromUrl(url) {
  const m = /twitch\.tv\/([a-zA-Z0-9_]+)/.exec(url || "");
  return m ? m[1] : null;
}
function huyaRoomFromUrl(url) {
  const m = /huya\.com\/(\d+)/.exec(url || "");
  return m ? m[1] : null;
}

async function decapiTwitchIsLive(twitchLogin) {
  if (!twitchLogin) return null;
  return cached(`twitchlive:${twitchLogin}`, 30 * 1000, async () => {
    try {
      const res = await fetch(`https://decapi.me/twitch/uptime/${encodeURIComponent(twitchLogin)}?offline_msg=OFFLINE`);
      if (!res.ok) return null;
      const text = (await res.text()).trim();
      return text.toUpperCase() !== "OFFLINE";
    } catch {
      return null;
    }
  });
}

async function resolveKnownLeagueStreamPriority(known, startTime) {
  const twitchLink = known.links.find((l) => l.label === "Twitch");
  const youtubeLink = known.links.find((l) => l.label === "YouTube");
  if (!twitchLink || !youtubeLink) return { primary: twitchLink ? "twitch" : "youtube", status: "" };

  const goLiveAt = startTime ? new Date(startTime).getTime() - 10 * 60 * 1000 : null;
  if (goLiveAt && Date.now() < goLiveAt) {
    return { primary: "twitch", status: "" };
  }
  const isLive = await decapiTwitchIsLive(twitchLoginFromUrl(twitchLink.url));
  if (isLive === false) {
    return { primary: "youtube", status: "" };
  }
  return { primary: "twitch", status: isLive === true ? "Live now on Twitch." : "" };
}

async function officialStreamLinksHtml(league, startTime) {
  if (isEwcLeague(league)) {
    const links = EWC_ARENA_STREAMS.map(
      (s) => `<a class="watch-link" href="https://twitch.tv/${encodeURIComponent(s.twitch)}" target="_blank" rel="noopener">${s.name} (Twitch) ↗</a>`
    );
    return `<div class="watch-links-row">${links.join("")}</div>`;
  }
  const known = officialLeagueStreamEntry(league);
  if (known) {
    const { primary, status } = await resolveKnownLeagueStreamPriority(known, startTime);
    const ordered = [...known.links].sort((a, b) => {
      const rank = (l) => (l.label.toLowerCase() === primary ? 0 : 1);
      return rank(a) - rank(b);
    });
    const links = ordered.map(
      (l) =>
        `<a class="watch-link ${l.label.toLowerCase() === primary ? "watch-link-primary" : ""}" href="${l.url}" target="_blank" rel="noopener">${escapeHtml(league.name || league.slug || "Official")} ${l.label} ↗</a>`
    );
    const statusHtml = status ? `<p class="hint stream-priority-hint">${status}</p>` : "";
    return `${statusHtml}<div class="watch-links-row">${links.join("")}</div>`;
  }
  return `<div class="watch-links-row">${OFFICIAL_YOUTUBE_LINK_HTML}</div>`;
}
async function decapiTwitchTitle(twitchLogin) {
  const key = `streamtitle:${twitchLogin}`;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;
  try {
    const res = await fetch(`https://decapi.me/twitch/title/${encodeURIComponent(twitchLogin)}`);
    if (!res.ok) return hit ? hit.value : "";
    const text = (await res.text()).trim();
    cache.set(key, { value: text, expiresAt: Date.now() + 30 * 1000 });
    return text;
  } catch {
    return hit ? hit.value : "";
  }
}
function titleMentionsTeam(title, team) {
  if (!title || !team) return false;
  const t = title.toLowerCase();
  const candidates = [team.code, team.name]
    .filter(Boolean)
    .map((s) => s.toLowerCase().trim())
    .filter((s) => s.length >= 2);
  return candidates.some((c) => t.includes(c));
}
async function resolveEwcStreamForMatch(teams) {
  if (!teams || teams.length !== 2) return null;
  const titles = await Promise.all(EWC_ARENA_STREAMS.map((s) => decapiTwitchTitle(s.twitch)));
  const matches = EWC_ARENA_STREAMS.map((s, i) => ({
    stream: s,
    title: titles[i],
    matchesBoth: !!titles[i] && teams.every((t) => titleMentionsTeam(titles[i], t)),
  }));
  const confident = matches.filter((m) => m.matchesBoth);
  if (confident.length === 1) {
    return { provider: "twitch", parameter: confident[0].stream.twitch, locale: confident[0].stream.name };
  }
  return null;
}
const SCHEDULE_CACHE_MS = 90 * 1000;
const cache = new Map();
const cachePending = new Map();
function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return Promise.resolve(hit.value);
  if (cachePending.has(key)) return cachePending.get(key);
  const pending = fn()
    .then((value) => {
      cache.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => cachePending.delete(key));
  cachePending.set(key, pending);
  return pending;
}
function dropExpiredLiveStats() {
  for (const [key, hit] of cache) {
    if (/^(window|detailsfeed):/.test(key) && hit.expiresAt <= Date.now()) cache.delete(key);
  }
}
function esportsUrl(path, params = {}) {
  const url = new URL(ESPORTS_BASE + path);
  url.searchParams.set("hl", "en-US");
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) {
      for (const item of v) url.searchParams.append(k, item);
    } else {
      url.searchParams.set(k, v);
    }
  }
  return url.toString();
}
const lastFetchOkAt = new Map();
async function esportsFetch(path, params = {}) {
  const url = esportsUrl(path, params);
  const res = await fetch(url, { headers: { "x-api-key": ESPORTS_API_KEY } });
  if (!res.ok) throw new Error(`Esports API error (${res.status})`);
  const data = await res.json();
  lastFetchOkAt.set(url, Date.now());
  return data;
}
function fetchedAt(path, params) {
  return lastFetchOkAt.get(esportsUrl(path, params)) || null;
}
function scheduleFetchedAt(leagueIds) {
  return leagueIds.map((leagueId) => fetchedAt("/getSchedule", { leagueId }));
}
function freshnessText(times) {
  const known = times.filter(Boolean);
  if (!known.length) return "";
  const tz = getActiveTimeZone();
  const at = new Date(Math.min(...known)).toLocaleTimeString(TEXT_LOCALE, { hour: "numeric", minute: "2-digit", hourCycle: HOUR_CYCLE, timeZone: tz || undefined });
  return `Data as of ${at}, source: Riot esports API`;
}
function setFreshness(el, times) {
  if (el) el.textContent = freshnessText(times);
}

function backfillLeagueId(l) {
  if (l && l.id) return l.id;
  const name = ((l && l.name) || "").trim().toLowerCase();
  const slug = ((l && l.slug) || "").trim().toLowerCase();
  if (!name && !slug) return null;
  const found = [...curatedLeagues, ...allLeagues].find(
    (x) => (name && (x.name || "").trim().toLowerCase() === name) || (slug && (x.slug || "").trim().toLowerCase() === slug)
  );
  return found ? found.id : null;
}
const LEAGUE_NAME_BY_SLUG = { demacia_cup: "Demacia Cup" };
function normalizeLeague(l) {
  return { id: backfillLeagueId(l), name: LEAGUE_NAME_BY_SLUG[l.slug] || l.name, slug: l.slug, region: l.region, image: l.image };
}
function normalizeTeam(t) {
  return {
    id: t.id,
    name: t.name,
    code: t.code,
    image: t.image,
    gameWins: t.result ? t.result.gameWins : null,
    outcome: t.result ? t.result.outcome : null,
  };
}

function seriesWinThreshold(bestOf) {
  return typeof bestOf === "number" && bestOf > 0 ? Math.floor(bestOf / 2) + 1 : null;
}
function deriveMissingOutcomes(teams, bestOf) {
  if (!teams || teams.length !== 2) return teams;
  const [a, b] = teams;
  if (bestOf > 0 && a.gameWins === bestOf / 2 && b.gameWins === bestOf / 2) {
    for (const t of teams) t.outcome = t.outcome || "tie";
    return teams;
  }
  const bothScored = typeof a.gameWins === "number" && typeof b.gameWins === "number" && a.gameWins !== b.gameWins;
  if (!bothScored) return teams;
  const threshold = seriesWinThreshold(bestOf);
  const leaderWins = Math.max(a.gameWins, b.gameWins);
  const seriesClinched = threshold !== null && leaderWins >= threshold;
  if (!seriesClinched) return teams;
  if (!a.outcome) a.outcome = a.gameWins > b.gameWins ? "win" : "loss";
  if (!b.outcome) b.outcome = b.gameWins > a.gameWins ? "win" : "loss";
  return teams;
}

function isTbdPlaceholderTeam(t) {
  if (!t) return true;
  const code = t.code ? String(t.code).trim().toUpperCase() : "";
  const name = t.name ? String(t.name).trim().toUpperCase() : "";
  const codeIsTbd = !code || code === "TBD";
  const nameIsTbd = !name || name === "TBD";
  return codeIsTbd && nameIsTbd;
}
function isUnresolvedMatch(teams) {
  return !!(teams && teams.length === 2 && teams.every(isTbdPlaceholderTeam));
}

function isMatchEvent(e) {
  return !!(e && (!e.type || e.type === "match"));
}

function seriesOutcomeDecided(teams) {
  return !!(teams && teams.length && teams.every((t) => ["win", "loss", "tie"].includes(t.outcome)));
}
function seriesInProgressByScore(teams) {
  return !!(teams && teams.length && teams.some((t) => t.gameWins > 0) && !seriesOutcomeDecided(teams));
}
function hasNoRecordedProgress(teams) {
  return !teams || !teams.length || teams.every((t) => !t.gameWins && !t.outcome);
}
function computeEffectiveState(rawState, teams) {
  if (seriesOutcomeDecided(teams)) return "completed";
  if (seriesInProgressByScore(teams)) return "inProgress";
  if (rawState === "completed" && hasNoRecordedProgress(teams)) return "unstarted";
  return rawState;
}
function normalizeEvent(e) {
  const bestOf = e.match && e.match.strategy ? e.match.strategy.count : null;
  const teams = e.match && e.match.teams ? deriveMissingOutcomes(e.match.teams.map(normalizeTeam), bestOf) : [];
  return {
    id: e.match ? e.match.id : e.id,
    startTime: e.startTime,
    state: computeEffectiveState(e.state, teams),
    blockName: e.blockName,
    bestOf,
    league: e.league ? normalizeLeague(e.league) : null,
    teams,
  };
}
async function getLeagues() {
  return cached("leagues", 6 * 60 * 60 * 1000, async () => {
    const data = await esportsFetch("/getLeagues");
    return data.data.leagues.map(normalizeLeague);
  });
}
function effectiveLeagueIds() {
  if (selectedLeagueIds.size > 0) return [...selectedLeagueIds];
  return curatedLeagues.map((l) => l.id);
}
function findLeagueIdByName(name) {
  if (!name) return null;
  const lower = name.toLowerCase();
  const found = [...curatedLeagues, ...allLeagues].find((l) => (l.name || "").toLowerCase() === lower);
  return found ? found.id : null;
}
async function fetchScheduleRaw(params) {
  const data = await esportsFetch("/getSchedule", params);
  const schedule = data.data.schedule || {};
  return {
    events: (schedule.events || []).filter(isMatchEvent).map(normalizeEvent),
    older: schedule.pages ? schedule.pages.older : null,
    newer: schedule.pages ? schedule.pages.newer : null,
  };
}
const SCHEDULE_AWAITED_OLDER_PAGES = 2;
const SCHEDULE_MAX_OLDER_PAGES = 16;
const OLDER_PAGE_CACHE_MS = 6 * 60 * 60 * 1000;
const historyLoading = new Map();
function olderPageKey(leagueId, token) {
  return `older:${leagueId || "all"}:${token}`;
}
function olderPageIsCached(leagueId, token) {
  const hit = cache.get(olderPageKey(leagueId, token));
  return !!hit && hit.expiresAt > Date.now();
}
async function walkOlderPages(baseParams, leagueId, startToken, addAll, awaitedPages) {
  let token = startToken;
  for (let i = 0; token && i < SCHEDULE_MAX_OLDER_PAGES; i++) {
    if (i >= awaitedPages && !olderPageIsCached(leagueId, token)) return token;
    const page = await cached(olderPageKey(leagueId, token), OLDER_PAGE_CACHE_MS, () => fetchScheduleRaw({ ...baseParams, pageToken: token }));
    if (page.events.length && page.events.every((e) => !isOnOrAfterCutoff(e.startTime))) return null;
    addAll(page.events);
    token = page.older;
  }
  return null;
}
function loadOlderHistory(baseParams, leagueId, startToken) {
  if (historyLoading.has(leagueId)) return;
  const loading = walkOlderPages(baseParams, leagueId, startToken, () => {}, Infinity)
    .then(() => cache.delete(leagueId ? `schedule:${leagueId}` : "schedule:"))
    .catch(() => {})
    .finally(() => historyLoading.delete(leagueId));
  historyLoading.set(leagueId, loading);
}
async function fetchScheduleFreshForLeague(leagueId) {
  const baseParams = leagueId ? { leagueId } : {};
  const byId = new Map();
  const addAll = (events) => {
    for (const e of events) {
      if (isOnOrAfterCutoff(e.startTime)) byId.set(e.id, e);
    }
  };
  const basePage = await fetchScheduleRaw(baseParams);
  addAll(basePage.events);

  await Promise.all([
    (async () => {
      let newerToken = basePage.newer;
      for (let i = 0; newerToken && i < 6; i++) {
        const page = await fetchScheduleRaw({ ...baseParams, pageToken: newerToken });
        addAll(page.events);
        newerToken = page.newer;
      }
    })(),
    (async () => {
      const rest = await walkOlderPages(baseParams, leagueId, basePage.older, addAll, SCHEDULE_AWAITED_OLDER_PAGES);
      if (rest) loadOlderHistory(baseParams, leagueId, rest);
    })(),
  ]);
  return [...byId.values()];
}
async function fetchScheduleFresh(leagueIds) {
  if (!leagueIds || !leagueIds.length) return cached("schedule:", SCHEDULE_CACHE_MS, () => fetchScheduleFreshForLeague(null));
  const perLeague = await Promise.all(
    leagueIds.map((id) => {
      const key = `schedule:${id}`;
      return cached(key, SCHEDULE_CACHE_MS, () => fetchScheduleFreshForLeague(id)).catch(() => (cache.has(key) ? cache.get(key).value : []));
    })
  );
  const byId = new Map();
  for (const events of perLeague) for (const e of events) byId.set(e.id, e);
  return [...byId.values()];
}
async function getSupplementalCompletedEvents(leagueIds) {
  const leaguesToCheck =
    leagueIds && leagueIds.length ? allLeagues.filter((l) => leagueIds.includes(l.id)) : curatedLeagues;
  const results = await Promise.all(
    leaguesToCheck.map(async (league) => {
      try {
        const active = findActiveTournament(await getTournamentsForLeague(league.id));
        if (!active) return [];
        const events = await getCompletedEventsForTournament(active.id).catch(() => []);
        return events.map((e) => ({ ...e, league: e.league || league }));
      } catch {
        return [];
      }
    })
  );
  return results.flat();
}
async function getSchedule(leagueIds) {
  for (const id of leagueIds || []) loadedLeagueIds.add(id);
  const [events, supplemental] = await Promise.all([
    fetchScheduleFresh(leagueIds),
    getSupplementalCompletedEvents(leagueIds).catch(() => []),
  ]);

  const freshEvents = events.filter((e) => isOnOrAfterCutoff(e.startTime));
  const freshSupplemental = supplemental.filter((e) => isOnOrAfterCutoff(e.startTime));
  const byId = new Map(scheduleCache.filter((e) => isOnOrAfterCutoff(e.startTime)).map((e) => [e.id, e]));
  for (const e of freshSupplemental) byId.set(e.id, e);

  for (const e of freshEvents) byId.set(e.id, e);
  scheduleCache = [...byId.values()];
  const combined = new Map(freshSupplemental.map((e) => [e.id, e]));
  for (const e of freshEvents) combined.set(e.id, e);
  return [...combined.values()];
}
function hasTeamData(e) {
  return !!(e && e.teams && e.teams.length);
}
function mergeLiveEvent(scheduleCacheVersion, liveEndpointVersion) {
  if (liveEndpointVersion && hasTeamData(liveEndpointVersion)) return liveEndpointVersion;
  if (scheduleCacheVersion && hasTeamData(scheduleCacheVersion)) return scheduleCacheVersion;
  return liveEndpointVersion || scheduleCacheVersion;
}
async function getLive(leagueIds) {
  const [fromLiveEndpoint, scheduleEvents] = await Promise.all([
    cached("live", 15 * 1000, async () => {
      const data = await esportsFetch("/getLive");
      return (data.data.schedule.events || []).filter(isMatchEvent).map(normalizeEvent);
    }),
    getSchedule(leagueIds).catch(() => scheduleCache),
  ]);
  const byId = new Map();
  for (const e of scheduleEvents) {
    if (e.state === "inProgress") byId.set(e.id, e);
  }
  for (const e of fromLiveEndpoint) {
    byId.set(e.id, mergeLiveEvent(byId.get(e.id), e));
  }
  const events = [...byId.values()];
  if (!leagueIds || !leagueIds.length) return events;
  return events.filter((e) => e.league && leagueIds.includes(e.league.id));
}
function normalizeVod(v) {
  return { provider: v.provider, parameter: v.parameter, locale: v.locale };
}
async function getEventDetails(id) {
  return cached(`event:${id}`, 15 * 1000, async () => {
    const data = await esportsFetch("/getEventDetails", { id });
    const event = data.data.event;
    const streams = (event.streams || []).map(normalizeVod);
    const games = (event.match && event.match.games ? event.match.games : []).map((g) => ({
      id: g.id,
      number: g.number,
      state: g.state,
      teams: (g.teams || []).map((t) => ({ id: t.id, side: t.side })),
      vods: (g.vods || []).map(normalizeVod),
    }));

    const bestOf = event.match && event.match.strategy ? event.match.strategy.count : null;
    const teams = event.match && event.match.teams ? deriveMissingOutcomes(event.match.teams.map(normalizeTeam), bestOf) : [];
    const gameLive = games.some((g) => g.state === "inProgress");
    const state = computeEffectiveState(event.state, teams) || (gameLive ? "inProgress" : undefined);
    return { id: event.id, state, streams, games, teams, bestOf, startTime: event.startTime || null };
  });
}

const LATE_START_GRACE_MS = 5 * 60 * 60 * 1000;
function nearStartTime(startTime) {
  if (!startTime) return false;
  const diffMs = new Date(startTime).getTime() - Date.now();
  return diffMs > -LATE_START_GRACE_MS && diffMs <= 60 * 60 * 1000;
}
async function checkEarlyLiveMatches() {
  const candidates = scheduleCache.filter((e) => e.state === "unstarted" && nearStartTime(e.startTime));
  if (!candidates.length) return;
  await Promise.all(
    candidates.map(async (e) => {
      try {
        const detail = await getEventDetails(e.id);
        const liveNow = detail.state === "inProgress" || (detail.games || []).some((g) => g.state === "inProgress");
        if (!liveNow) return;
        const idx = scheduleCache.findIndex((x) => x.id === e.id);
        if (idx !== -1) scheduleCache[idx] = { ...scheduleCache[idx], state: "inProgress" };
      } catch {
      }
    })
  );
}
function scheduleCacheEventState(id) {
  const e = scheduleCache.find((x) => x.id === id);
  return e ? e.state : null;
}
function pickCurrentLiveGame(games) {
  const list = games || [];
  return list.find((g) => g.state === "inProgress") || list.find((g) => g.state !== "completed") || list[list.length - 1] || null;
}
async function getTournamentsForLeague(leagueId) {
  return cached(`tournaments:${leagueId}`, 6 * 60 * 60 * 1000, async () => {
    const data = await esportsFetch("/getTournamentsForLeague", { leagueId });
    const league = ((data.data && data.data.leagues) || [])[0];
    return ((league && league.tournaments) || []).filter((t) => isOnOrAfterCutoff(t.startDate));
  }).catch(() => []);
}

async function getCompletedEventsForTournament(tournamentId) {
  return cached(`completed:${tournamentId}`, 60 * 1000, async () => {
    try {
      const data = await esportsFetch("/getCompletedEvents", { tournamentId });
      const events = (data.data && data.data.schedule && data.data.schedule.events) || [];
      return events
        .filter(isMatchEvent)
        .filter((e) => isOnOrAfterCutoff(e.startTime))
        .map((e) => {
          const bestOf = e.match && e.match.strategy ? e.match.strategy.count : null;
          const teams = e.match && e.match.teams ? deriveMissingOutcomes(e.match.teams.map(normalizeTeam), bestOf) : [];
          return {
            id: e.match ? e.match.id : e.id,
            startTime: e.startTime,
            state: e.state || "completed",
            blockName: e.blockName,
            bestOf,
            league: e.league ? normalizeLeague(e.league) : null,
            teams,
          };
        })
        .filter((e) => seriesOutcomeDecided(e.teams));
    } catch {
      return [];
    }
  });
}
async function getTeamByQuery(value) {
  return cached(`teamByQuery:${value}`, 6 * 60 * 60 * 1000, async () => {
    const data = await esportsFetch("/getTeams", { id: value });
    return ((data.data && data.data.teams) || [])[0] || null;
  }).catch(() => null);
}
async function loadTeamHistory(teamId) {
  const team = teamId ? await getTeamByQuery(teamId) : null;
  const leagueId = findLeagueIdByName(team && team.homeLeague ? team.homeLeague.name : null);
  if (leagueId && !loadedLeagueIds.has(leagueId)) await getSchedule([leagueId]).catch(() => []);
  return team;
}
function findEventForCode(code, leagueId) {
  return curatedFirst(scheduleCache).find((e) => (!leagueId || (e.league && e.league.id === leagueId)) && e.teams.some((t) => t.code === code));
}
async function teamIdForCode(code, leagueId = null) {
  const seen = findEventForCode(code, leagueId);
  const detail = seen ? await getEventDetails(seen.id).catch(() => null) : null;
  const team = (detail ? detail.teams.find((t) => t.code === code) : null) || WORLDS_2026_QUALIFIED.find((t) => t.code === code);
  return team ? team.id : null;
}
async function resolveMissingTeamRef(t) {
  if (t.id) {
    const byId = await getTeamByQuery(t.id).catch(() => null);
    if (byId) return byId;
  }
  if (t.slug) {
    const bySlug = await getTeamByQuery(t.slug).catch(() => null);
    if (bySlug) return bySlug;
  }
  return null;
}
function tournamentRange(t) {
  return t && t.startDate && t.endDate ? { start: t.startDate, end: t.endDate } : null;
}
function startOfUtcDay(dateStr) {
  const d = new Date(dateStr);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0);
}
function endOfUtcDay(dateStr) {
  const d = new Date(dateStr);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999);
}
function findActiveTournament(tournaments) {
  const now = Date.now();
  return (
    tournaments.find((t) => {
      if (!t.startDate || !t.endDate) return false;
      return now >= startOfUtcDay(t.startDate) && now <= endOfUtcDay(t.endDate);
    }) || null
  );
}
const TOURNAMENT_DATE_SLACK_MS = 3 * 86400000;
function upcomingTournamentFirstMatchMs(t, leagueId) {
  const from = startOfUtcDay(t.startDate);
  const to = endOfUtcDay(t.endDate || t.startDate);
  const matches = scheduleCache.filter((e) => leagueId && e.league && e.league.id === leagueId && Date.parse(e.startTime) >= from && Date.parse(e.startTime) <= to);
  return matches.length && matches.every((e) => e.state === "unstarted") ? Math.min(...matches.map((e) => Date.parse(e.startTime))) : null;
}
function tournamentDateRangeLabel(t, leagueId) {
  if (!t) return "";
  if (!t.startDate) return "Date not announced";
  const firstMatchMs = upcomingTournamentFirstMatchMs(t, leagueId);
  const times = scheduleCache.filter((e) => leagueId && e.league && e.league.id === leagueId && e.startTime).map((e) => Date.parse(e.startTime));
  const matchDay = (from, to, pick) => {
    const ms = pick(...times.filter((x) => x >= from && x <= to));
    return Number.isFinite(ms) ? { ms, timeZone: getActiveTimeZone() || undefined } : null;
  };
  const start = matchDay(startOfUtcDay(t.startDate), startOfUtcDay(t.startDate) + TOURNAMENT_DATE_SLACK_MS, Math.min) || (firstMatchMs ? { ms: firstMatchMs, timeZone: getActiveTimeZone() || undefined } : { ms: Date.parse(t.startDate), timeZone: "UTC" });
  const end = !t.endDate
    ? null
    : matchDay(endOfUtcDay(t.endDate) - TOURNAMENT_DATE_SLACK_MS, endOfUtcDay(t.endDate), Math.max) || { ms: Date.parse(t.endDate), timeZone: "UTC" };
  const fmt = (d, year) => new Date(d.ms).toLocaleDateString(TEXT_LOCALE, { month: "short", day: "numeric", year: year ? "numeric" : undefined, timeZone: d.timeZone });
  if (!end) return fmt(start, true);
  const sameYear = new Date(start.ms).getUTCFullYear() === new Date(end.ms).getUTCFullYear();
  return `${fmt(start, !sameYear)} to ${fmt(end, true)}`;
}
function pickDisplayTournament(tournaments) {
  if (!tournaments || !tournaments.length) return null;
  const active = findActiveTournament(tournaments);
  if (active) return active;
  const now = Date.now();
  const withDates = tournaments.filter((t) => t.startDate);
  const past = withDates.filter((t) => new Date(t.startDate).getTime() <= now).sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
  const future = withDates.filter((t) => new Date(t.startDate).getTime() > now).sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
  if (future.length && new Date(future[0].startDate).getTime() - now <= 14 * 86400000) return future[0];
  return past[0] || future[0] || null;
}
function nearestTournamentToTime(tournaments, time) {
  const withDates = tournaments.filter((t) => t.startDate);
  if (!withDates.length) return null;
  let best = null;
  let bestDist = Infinity;
  for (const t of withDates) {
    const mid = (startOfUtcDay(t.startDate) + endOfUtcDay(t.endDate || t.startDate)) / 2;
    const dist = Math.abs(time - mid);
    if (dist < bestDist) {
      bestDist = dist;
      best = t;
    }
  }
  return best;
}
async function resolveTournamentForEvent(event) {
  if (!event || !event.league) return null;
  let tournaments = [];
  try {
    tournaments = await getTournamentsForLeague(event.league.id);
  } catch {
    return null;
  }
  if (!tournaments.length) return null;
  const eventTime = event.startTime ? new Date(event.startTime).getTime() : null;
  if (eventTime) {
    const containing = tournaments.find((t) => {
      if (!t.startDate || !t.endDate) return false;
      return eventTime >= startOfUtcDay(t.startDate) && eventTime <= endOfUtcDay(t.endDate);
    });
    if (containing) return containing;
    const nearest = nearestTournamentToTime(tournaments, eventTime);
    if (nearest) return nearest;
  }
  return pickDisplayTournament(tournaments);
}
async function getStandingsV3(tournamentId) {
  return cached(`standingsv3:${tournamentId}`, 30 * 1000, async () => {
    try {
      const data = await esportsFetch("/getStandingsV3", { tournamentId });
      return ((data.data && data.data.standings) || [])[0] || null;
    } catch {
      return null;
    }
  });
}
async function getStandings(tournamentId) {
  return cached(`standings:${tournamentId}`, 30 * 1000, async () => {
    try {
      const data = await esportsFetch("/getStandings", { tournamentId });
      const standings = (data.data && data.data.standings) || [];
      return standings[0] || null;
    } catch {
      return null;
    }
  });
}
function buildStandingsTeamLookup(standings) {
  const byKey = new Map();
  for (const stage of standings.stages || []) {
    for (const section of stage.sections || []) {
      for (const r of section.rankings || []) {
        for (const t of r.teams || []) {
          if (t.id) byKey.set(`id:${t.id}`, t);
          if (t.slug) byKey.set(`slug:${t.slug}`, t);
        }
      }
    }
  }
  return byKey;
}
function slugToTitleCase(slug) {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
function resolveMatchTeam(t, lookup) {
  if (!t) return null;
  const found = (t.id && lookup.get(`id:${t.id}`)) || (t.slug && lookup.get(`slug:${t.slug}`));
  if (found) return { ...found, result: t.result };
  if (t.code) return t;

  const looksLikeRealSlug = t.slug && /[a-z]/i.test(t.slug);
  return { code: null, name: looksLikeRealSlug ? slugToTitleCase(t.slug) : null, result: t.result };
}
function normalizeStandingsMatchState(m) {
  const teams = m.teams || [];
  const decided = teams.length === 2 && teams.every((t) => t.result && (t.result.outcome === "win" || t.result.outcome === "loss"));
  if (decided) return "completed";
  if (m.state === "completed") return "completed";
  if (m.state === "inProgress") return "inProgress";
  return "unstarted";
}

function standingsBracketEvents(standings, teamLookup, league) {
  if (!standings || !standings.stages) return [];
  const events = [];
  for (const stage of standings.stages || []) {
    for (const section of stage.sections || []) {
      for (const m of section.matches || []) {
        const teams = (m.teams || []).map((t) => resolveMatchTeam(t, teamLookup)).filter(Boolean);
        if (teams.length !== 2 || !teams.some((t) => !isTbdPlaceholderTeam(t))) continue;
        events.push({
          id: m.id || null,
          startTime: null,
          state: normalizeStandingsMatchState(m),
          blockName: section.name || stage.name || "Bracket",
          bestOf: null,
          league,
          teams: teams.map((t) => ({
            id: t.id || null,
            name: t.name || t.code || null,
            code: t.code || null,
            image: t.image || null,
            gameWins: t.result && t.result.gameWins !== undefined ? t.result.gameWins : null,
            outcome: t.result ? t.result.outcome : null,
          })),
          fromStandings: true,
        });
      }
    }
  }
  return events;
}
function collectStandingsTeamRefs(standings) {
  const refs = [];
  for (const stage of standings.stages || []) {
    for (const section of stage.sections || []) {
      for (const r of section.rankings || []) {
        for (const t of r.teams || []) refs.push(t);
      }
      for (const m of section.matches || []) {
        for (const t of m.teams || []) refs.push(t);
      }
    }
  }
  return refs;
}
async function buildFullTeamLookup(standings) {
  const lookup = buildStandingsTeamLookup(standings);
  const refs = collectStandingsTeamRefs(standings);
  const missing = refs.filter(
    (t) => (t.id || t.slug) && !(t.slug && lookup.has(`slug:${t.slug}`)) && !(t.id && lookup.has(`id:${t.id}`))
  );
  const uniqueMissing = [];
  const seenKeys = new Set();
  for (const t of missing) {
    const key = t.id || t.slug;
    if (key && !seenKeys.has(key)) {
      seenKeys.add(key);
      uniqueMissing.push(t);
    }
  }
  if (uniqueMissing.length) {
    try {
      const resolved = await Promise.all(uniqueMissing.map((t) => resolveMissingTeamRef(t).catch(() => null)));
      uniqueMissing.forEach((t, idx) => {
        const found = resolved[idx];
        if (!found) return;
        if (t.slug) lookup.set(`slug:${t.slug}`, found);
        if (t.id) lookup.set(`id:${t.id}`, found);
        if (found.slug) lookup.set(`slug:${found.slug}`, found);
        if (found.id) lookup.set(`id:${found.id}`, found);
      });
    } catch {
    }
  }
  return lookup;
}
const GENERIC_BRACKET_BLOCK_NAMES = ["playoffs", "playoff", "bracket", "matches", "knockouts", "knockout"];
function isUsefulRoundName(name) {
  const n = (name || "").trim().toLowerCase();
  if (!n) return false;
  if (isRegularSeasonBlockName(name)) return false;
  return !GENERIC_BRACKET_BLOCK_NAMES.includes(n);
}
function bracketLane(name) {
  const n = (name || "").toLowerCase();
  if (/play[\s_-]*in/.test(n)) return "playin";
  if (/upper|winner(?:['’]?s)?['’]?[\s_-]*(bracket|round|final)|\bwb\b/.test(n)) return "upper";
  if (/lower|loser(?:['’]?s)?['’]?[\s_-]*(bracket|round|final)|\blb\b|elimination/.test(n)) return "lower";
  if (/qualifier|qualifying/.test(n)) return "qualifier";
  if (/grand[\s_-]*final|^final(s)?$|3rd[\s_-]*place|third[\s_-]*place/.test(n)) return "final";
  return "main";
}
const POSTSEASON_TRAILING_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
function eventInTournamentWindow(e, range) {
  const t = new Date(e.startTime).getTime();
  if (!Number.isFinite(t)) return false;
  const start = startOfUtcDay(range.start);
  const end = endOfUtcDay(range.end);
  if (t >= start && t <= end) return true;
  return !isRegularSeasonBlockName(e.blockName) && t > end && t <= end + POSTSEASON_TRAILING_WINDOW_MS;
}
const BRACKET_LANE_ORDER = ["playin", "upper", "main", "lower", "final", "qualifier"];
const BRACKET_LANE_LABELS = {
  playin: "Play-In",
  upper: "Upper Bracket",
  lower: "Lower Bracket",
  final: "Finals",
  qualifier: "Regional Qualifier",
  main: "Bracket",
};
const BRACKET_LANE_HINTS = {
  playin: "Winners here claim the last spots in the main bracket.",
  upper: "Win and you stay here. Lose once and you drop to the Lower Bracket.",
  lower: "Elimination round. One more loss and the run is over.",
  final: "The last match of the tournament decides the title.",
  qualifier: "A separate run for the region's remaining Worlds spots, played after the final.",
  main: "",
};
function standingsTableRowHtml(ordinal, t) {
  const teamCell = t.code
    ? `<a class="standings-team-link" href="${teamHref(t)}">${teamLogoHtml(t)}<span class="standings-team-name">${escapeHtml(t.name || t.code)}</span></a>`
    : `${teamLogoHtml(t)}<span class="standings-team-name">${escapeHtml(t.name || "TBD")}</span>`;
  return `
    <tr>
      <td class="standings-rank">${ordinal ?? ""}</td>
      <td class="standings-team-cell">${teamCell}</td>
      <td class="standings-record">${t.record ? `${t.record.wins}-${t.record.losses}` : ""}</td>
    </tr>`;
}

function swissRecordRankings(section) {
  const byCode = new Map();
  for (const m of section.matches || []) {
    if (m.state !== "completed") continue;
    for (const t of m.teams || []) {
      const outcome = t.result && t.result.outcome;
      if (isTbdPlaceholderTeam(t) || (outcome !== "win" && outcome !== "loss")) continue;
      const row = byCode.get(t.code) || { ...t, record: { wins: 0, losses: 0 } };
      row.record[outcome === "win" ? "wins" : "losses"] += 1;
      byCode.set(t.code, row);
    }
  }
  const teams = [...byCode.values()].sort((a, b) => b.record.wins - a.record.wins || a.record.losses - b.record.losses || a.code.localeCompare(b.code));
  return teams.map((t) => ({ ordinal: 1 + teams.findIndex((x) => x.record.wins === t.record.wins && x.record.losses === t.record.losses), teams: [t] }));
}
function standingsHtml(standings, providedLookup) {
  if (!standings || !standings.stages || !standings.stages.length) {
    return `<p class="idle">No standings/bracket data available for this tournament yet.</p>`;
  }
  const stagesHtml = standings.stages
    .map((stage) => {
      const sections = stage.sections || [];
      const renderedSections = sections
        .map((section) => {
          let rankingsHtml = "";
          const counted = !(section.rankings && section.rankings.length) && /swiss/i.test(`${stage.name} ${section.name}`);
          const rankings = counted ? swissRecordRankings(section) : section.rankings || [];
          if (rankings.length) {
            const rows = rankings
              .flatMap((r) => (r.teams || []).filter((t) => !isTbdPlaceholderTeam(t)).map((t) => ({ ordinal: r.ordinal, t })))
              .map(({ ordinal, t }) => standingsTableRowHtml(ordinal, t))
              .join("");
            if (rows) {
              rankingsHtml = `<table class="standings-table"><thead><tr><th>#</th><th>Team</th><th class="standings-th-record">W-L</th></tr></thead><tbody>${rows}</tbody></table>${counted ? `<p class="hint">Records counted from finished Swiss matches.</p>` : ""}`;
            }
          }
          if (!rankingsHtml) return null;
          return `<div class="standings-section">${section.name ? `<h4>${escapeHtml(section.name)}</h4>` : ""}${rankingsHtml}</div>`;
        })
        .filter(Boolean);
      if (!renderedSections.length) return "";
      return `<div class="standings-stage">${stage.name ? `<h4 class="stage-name">${escapeHtml(stage.name)}</h4>` : ""}${renderedSections.join("")}</div>`;
    })
    .filter(Boolean)
    .join("");
  return stagesHtml || `<p class="idle">Riot hasn't published standings for this tournament.</p>`;
}

const LIVE_STATS_DELAY_SECONDS = 90;
let liveStatsDelaySeconds = LIVE_STATS_DELAY_SECONDS;
let liveStatsDelayGameId = null;
function ensureLiveStatsDelayForGame(gameId) {
  if (gameId !== liveStatsDelayGameId) {
    liveStatsDelayGameId = gameId;
    liveStatsDelaySeconds = LIVE_STATS_DELAY_SECONDS;
  }
}
function isoTimeWithDelay(delaySeconds) {
  const date = new Date();
  date.setMilliseconds(0);
  const secs = date.getSeconds();
  if (secs % 10 !== 0) date.setSeconds(secs - (secs % 10));
  date.setSeconds(date.getSeconds() - delaySeconds);
  return date.toISOString();
}
function bumpLiveStatsDelay() {
  liveStatsDelaySeconds = Math.min(liveStatsDelaySeconds + 10, 180);
}
async function getGameWindow(gameId) {
  ensureLiveStatsDelayForGame(gameId);
  const startingTime = isoTimeWithDelay(liveStatsDelaySeconds);
  dropExpiredLiveStats();
  return cached(`window:${gameId}:${startingTime}`, 5 * 1000, async () => {
    try {
      const url = new URL(`${LIVESTATS_BASE}/window/${gameId}`);
      url.searchParams.set("startingTime", startingTime);
      const res = await fetch(url);
      if (!res.ok) {
        try {
          const body = await res.json();
          if (body && body.message && body.message.includes("window with end time less than")) {
            bumpLiveStatsDelay();
          }
        } catch {
        }
        return null;
      }
      return await res.json();
    } catch {
      return null;
    }
  });
}
async function getGameDetailsFeed(gameId) {
  ensureLiveStatsDelayForGame(gameId);
  const startingTime = isoTimeWithDelay(liveStatsDelaySeconds);
  return cached(`detailsfeed:${gameId}:${startingTime}`, 5 * 1000, async () => {
    try {
      const url = new URL(`${LIVESTATS_BASE}/details/${gameId}`);
      url.searchParams.set("startingTime", startingTime);
      const res = await fetch(url);
      if (!res.ok) {
        try {
          const body = await res.json();
          if (body && body.message && body.message.includes("window with end time less than")) {
            bumpLiveStatsDelay();
          }
        } catch {
        }
        return null;
      }
      return await res.json();
    } catch {
      return null;
    }
  });
}
function formatChampionName(id) {
  if (!id) return "";
  return String(id)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}
function participantRoleOrder(role) {
  const order = ["top", "jungle", "mid", "bottom", "support"];
  const idx = order.indexOf((role || "").toLowerCase());
  return idx === -1 ? 99 : idx;
}
function buildRosterLookup(teamMetadata) {
  const map = new Map();
  for (const p of (teamMetadata && teamMetadata.participantMetadata) || []) {
    map.set(p.participantId, p);
  }
  return map;
}

function extractItemsByParticipant(detailsData) {
  const itemsByParticipant = new Map();
  try {
    const detailFrames = (detailsData && detailsData.frames) || [];
    const latestDetailFrame = detailFrames[detailFrames.length - 1];
    if (!latestDetailFrame) return itemsByParticipant;
    const flatParticipants =
      latestDetailFrame.participants ||
      [...((latestDetailFrame.blueTeam && latestDetailFrame.blueTeam.participants) || []), ...((latestDetailFrame.redTeam && latestDetailFrame.redTeam.participants) || [])];
    for (const p of flatParticipants || []) {
      if (p && p.participantId && Array.isArray(p.items)) itemsByParticipant.set(p.participantId, p.items);
    }
  } catch {
  }
  return itemsByParticipant;
}
async function getLiveStats(gameId) {
  const [data, detailsData] = await Promise.all([getGameWindow(gameId), getGameDetailsFeed(gameId).catch(() => null)]);
  const frames = data && data.frames ? data.frames : [];
  const gameMetadata = (data && data.gameMetadata) || (detailsData && detailsData.gameMetadata) || null;
  const itemsByParticipant = extractItemsByParticipant(detailsData);
  if (frames.length) {
    const latest = frames[frames.length - 1];
    return {
      timestamp: latest.rfc460Timestamp || null,
      gameState: latest.gameState || null,
      blueTeam: latest.blueTeam || null,
      redTeam: latest.redTeam || null,
      gameMetadata,
      itemsByParticipant,
    };
  }
  const detailFrames = detailsData && detailsData.frames ? detailsData.frames : [];
  if (!detailFrames.length) return null;
  const latestDetail = detailFrames[detailFrames.length - 1];
  if (!latestDetail.blueTeam && !latestDetail.redTeam) return null;
  return {
    timestamp: latestDetail.rfc460Timestamp || null,
    gameState: latestDetail.gameState || null,
    blueTeam: latestDetail.blueTeam || null,
    redTeam: latestDetail.redTeam || null,
    gameMetadata,
    itemsByParticipant,
  };
}
const LOCAL_TZ = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "";
  }
})();

const COMMON_TIMEZONES = [
  "America/Los_Angeles",
  "America/New_York",
  "America/Sao_Paulo",
  "Europe/London",
  "Europe/Paris",
  "Europe/Istanbul",
  "Asia/Shanghai",
  "Asia/Seoul",
  "Asia/Tokyo",
  "Asia/Ho_Chi_Minh",
  "Australia/Sydney",
];
function timeZoneLabel(tz) {
  const city = tz.split("/").pop().replace(/_/g, " ");
  try {
    const off = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName").value;
    return `${city} (${off})`;
  } catch {
    return city;
  }
}
function timeZoneOptionsHtml() {
  const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : COMMON_TIMEZONES;
  const opt = (tz) => `<option value="${escapeHtml(tz)}">${escapeHtml(timeZoneLabel(tz))}</option>`;
  const groups = {};
  all.forEach((tz) => (groups[tz.split("/")[0]] = groups[tz.split("/")[0]] || []).push(tz));
  return (
    `<option value="auto">Auto</option><optgroup label="Common">${COMMON_TIMEZONES.map(opt).join("")}</optgroup>` +
    Object.keys(groups)
      .sort()
      .map((g) => `<optgroup label="${escapeHtml(g)}">${groups[g].map(opt).join("")}</optgroup>`)
      .join("")
  );
}
function getStoredTimeZone() {
  try {
    return localStorage.getItem("lolgg_tz") || "auto";
  } catch {
    return "auto";
  }
}
function setStoredTimeZone(tz) {
  try {
    localStorage.setItem("lolgg_tz", tz);
  } catch {
  }
}
function getActiveTimeZone() {
  const stored = getStoredTimeZone();
  return stored && stored !== "auto" ? stored : LOCAL_TZ;
}

function getHideScores() {
  try {
    return localStorage.getItem("lolgg_hide_scores") === "1";
  } catch {
    return false;
  }
}
function applyHideScores(on) {
  try {
    localStorage.setItem("lolgg_hide_scores", on ? "1" : "0");
  } catch {
  }
  document.documentElement.classList.toggle("hide-scores", on);
  const btn = document.getElementById("scores-toggle");
  if (btn) {
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.textContent = on ? "Show scores" : "Hide scores";
  }
}
function initHideScores() {
  applyHideScores(getHideScores());
  const btn = document.getElementById("scores-toggle");
  if (btn) btn.addEventListener("click", () => applyHideScores(!getHideScores()));
}
function getStoredTheme() {
  try {
    return localStorage.getItem("lolgg_theme") || "auto";
  } catch {
    return "auto";
  }
}
function setStoredTheme(theme) {
  try {
    localStorage.setItem("lolgg_theme", theme);
  } catch {
  }
}
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.querySelectorAll(".theme-btn[data-theme-choice]").forEach((btn) => {
    const active = btn.getAttribute("data-theme-choice") === theme;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}
function initThemePicker() {
  applyTheme(getStoredTheme());
  document.querySelectorAll(".theme-btn[data-theme-choice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const theme = btn.getAttribute("data-theme-choice");
      setStoredTheme(theme);
      applyTheme(theme);
    });
  });
}

const FAVORITES_KEY = "lolgg_favorite_teams";
function getFavoriteTeams() {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
function isFavoriteTeam(code) {
  if (!code) return false;
  return getFavoriteTeams().includes(code);
}
function setFavoriteTeams(codes) {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(codes));
  } catch {
  }
}

function toggleFavoriteTeam(code) {
  if (!code) return false;
  const current = getFavoriteTeams();
  const idx = current.indexOf(code);
  let nowFavorite;
  if (idx === -1) {
    current.push(code);
    nowFavorite = true;
  } else {
    current.splice(idx, 1);
    nowFavorite = false;
  }
  setFavoriteTeams(current);
  try {
    document.dispatchEvent(new CustomEvent("lolgg:favorites-changed", { detail: { code, favorite: nowFavorite } }));
  } catch {
  }
  return nowFavorite;
}
function favoriteStarHtml(code, extraClass = "") {
  if (!code) return "";
  const active = isFavoriteTeam(code);
  return `<button type="button" class="favorite-star ${active ? "active" : ""} ${extraClass}" data-favorite-code="${encodeURIComponent(code)}" aria-pressed="${active}" aria-label="${active ? "Remove from favorites" : "Add to favorites"}" title="${active ? "Remove from favorites" : "Add to favorites"}">${active ? "★" : "☆"}</button>`;
}

function wireFavoriteStarDelegation() {
  document.body.addEventListener("click", (e) => {
    const btn = e.target.closest(".favorite-star");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const code = decodeURIComponent(btn.getAttribute("data-favorite-code") || "");
    if (!code) return;
    const nowFavorite = toggleFavoriteTeam(code);

    document.querySelectorAll(`.favorite-star[data-favorite-code="${encodeURIComponent(code)}"]`).forEach((el) => {
      el.classList.toggle("active", nowFavorite);
      el.textContent = nowFavorite ? "★" : "☆";
      el.setAttribute("aria-pressed", String(nowFavorite));
      el.setAttribute("aria-label", nowFavorite ? "Remove from favorites" : "Add to favorites");
      el.title = nowFavorite ? "Remove from favorites" : "Add to favorites";
    });
  });
}

function curatedFirst(events) {
  const curatedIds = new Set(curatedLeagues.map((l) => l.id));
  const isCurated = (e) => !!e.league && curatedIds.has(e.league.id);
  return [...events.filter(isCurated), ...events.filter((e) => !isCurated(e))];
}
let sharedCodeIndex = { events: null, leagues: null };
function sharedCodes() {
  if (sharedCodeIndex.events === scheduleCache && sharedCodeIndex.leagues === curatedLeagues) return sharedCodeIndex.others;
  const curatedIds = new Set(curatedLeagues.map((l) => l.id));
  const mainNames = new Map();
  const others = new Map();
  for (const e of curatedFirst(scheduleCache)) {
    for (const t of e.teams || []) {
      if (!t.code || !t.name || !e.league) continue;
      if (curatedIds.has(e.league.id)) mainNames.set(t.code, t.name);
      else if (mainNames.has(t.code) && mainNames.get(t.code) !== t.name && !others.has(`${t.code}|${t.name}`)) others.set(`${t.code}|${t.name}`, e.league.id);
    }
  }
  sharedCodeIndex = { events: scheduleCache, leagues: curatedLeagues, others };
  return others;
}
function favoriteKey(team) {
  const key = `${team.code}|${team.name}`;
  return sharedCodes().has(key) ? key : team.code;
}
function teamHref(team) {
  const leagueId = sharedCodes().get(`${team.code}|${team.name}`);
  return `#/team/${encodeURIComponent(team.code)}${leagueId ? `/${encodeURIComponent(leagueId)}` : ""}`;
}
function knownTeamsForSearch() {
  const byCode = new Map();
  for (const e of curatedFirst(scheduleCache)) {
    for (const t of e.teams || []) {
      if (t.code && !byCode.has(favoriteKey(t))) byCode.set(favoriteKey(t), { code: t.code, name: t.name || t.code, image: t.image || null });
    }
  }
  return [...byCode.values()];
}
function siteSearchResults(query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return [];
  const leagueResults = [...curatedLeagues, ...allLeagues.filter((l) => !curatedLeagues.includes(l) && !/tft/i.test(l.name))]
    .filter((l) => (l.name || "").toLowerCase().includes(q))
    .map((l) => ({ type: "league", id: l.id, label: l.name, hint: "League" }));
  const teamResults = knownTeamsForSearch()
    .filter((t) => t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q))
    .map((t) => ({ type: "team", id: t.code, label: t.name, hint: t.code }));
  return [...leagueResults, ...teamResults].slice(0, 8);
}
function siteSearchResultHref(result) {
  return result.type === "league" ? `#/tournament/${encodeURIComponent(result.id)}` : teamHref({ code: result.id, name: result.label });
}
function initSiteSearch() {
  const input = document.getElementById("site-search-input");
  const resultsEl = document.getElementById("site-search-results");
  if (!input || !resultsEl) return;
  const render = () => {
    const results = siteSearchResults(input.value);
    if (!results.length) {
      const typed = !!input.value.trim();
      resultsEl.innerHTML = typed ? `<div class="site-search-result hint">No teams or leagues match.</div>` : "";
      resultsEl.classList.toggle("open", typed);
      return;
    }
    resultsEl.innerHTML = results
      .map(
        (r) =>
          `<a class="site-search-result" role="option" href="${siteSearchResultHref(r)}" data-close-search="1"><span>${escapeHtml(r.label)}</span><span class="hint">${escapeHtml(r.hint)}</span></a>`
      )
      .join("");
    resultsEl.classList.add("open");
  };
  input.addEventListener("input", render);
  input.addEventListener("focus", render);
  resultsEl.addEventListener("click", (e) => {
    if (e.target.closest("[data-close-search]")) {
      input.value = "";
      resultsEl.innerHTML = "";
      resultsEl.classList.remove("open");
    }
  });
  document.addEventListener("click", (e) => {
    if (e.target !== input && !resultsEl.contains(e.target)) {
      resultsEl.classList.remove("open");
    }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      input.value = "";
      resultsEl.innerHTML = "";
      resultsEl.classList.remove("open");
      input.blur();
    }
  });
}
function icsEscapeText(s) {
  return String(s || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}
function icsDateStamp(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}
const SITE_URL = typeof location !== "undefined" ? location.origin + location.pathname : "";
function icsEventLines(event) {
  const start = new Date(event.startTime);
  const end = new Date(start.getTime() + (event.bestOf || 3) * 45 * 60000);
  const summary = (event.teams || []).map((t) => t.name || t.code).filter(Boolean).join(" vs ") || "LoL Esports Match";
  const leagueName = event.league && event.league.name ? event.league.name : "";
  const matchUrl = `${SITE_URL}#/match/${event.id}`;
  return [
    "BEGIN:VEVENT",
    `UID:lolgg-${event.id}@hle0110.github.io`,
    `DTSTAMP:${icsDateStamp(new Date().toISOString())}`,
    `DTSTART:${icsDateStamp(event.startTime)}`,
    `DTEND:${icsDateStamp(end.toISOString())}`,
    `SUMMARY:${icsEscapeText(summary + (leagueName ? ` (${leagueName})` : ""))}`,
    `DESCRIPTION:${icsEscapeText(`Watch on lolgg: ${matchUrl}`)}`,
    `URL:${matchUrl}`,
    "END:VEVENT",
  ];
}
function buildIcs(events) {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//lolgg//match//EN", "CALSCALE:GREGORIAN", ...events.flatMap(icsEventLines), "END:VCALENDAR", ""].join("\r\n");
}
function buildMatchIcs(event) {
  return buildIcs([event]);
}
function downloadIcs(events, filename) {
  const blob = new Blob([buildIcs(events)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadIcsForEvent(event) {
  if (event && event.startTime) downloadIcs([event], `lolgg-match-${event.id}.ics`);
}
function localTimeLabel(iso) {
  const tz = getActiveTimeZone();
  return new Date(iso).toLocaleString(TEXT_LOCALE, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: HOUR_CYCLE,
    timeZone: tz || undefined,
  });
}

function bracketTimeLabel(iso) {
  const tz = getActiveTimeZone();
  return new Date(iso).toLocaleString(TEXT_LOCALE, {
    month: "short",
    day: "numeric",
    year: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: HOUR_CYCLE,
    timeZone: tz || undefined,
  });
}
function teamInitials(name) {
  if (!name) return "?";
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
const TEAM_NAME_ABBREVIATIONS = {
  "cloud9": "C9",
  "100 thieves": "100T",
  "flyquest": "FLY",
  "team liquid": "TL",
  "evil geniuses": "EG",
  "dignitas": "DIG",
  "shopify rebellion": "SR",
  "ninjas in pyjamas": "NIP",
  "movistar koi": "MKOI",
  "team bds": "BDS",
  "shifters": "SHIFT",
  "karmine corp": "KC",
  "giantx": "GX",
  "sk gaming": "SK",
  "team vitality": "VIT",
  "fnatic": "FNC",
  "g2 esports": "G2",
  "rogue": "RGE",
  "gen.g esports": "GEN",
  "gen.g": "GEN",
  "dplus kia": "DK",
  "hanwha life esports": "HLE",
  "kt rolster": "KT",
  "bnk fearx": "BFX",
  "kiwoom drx": "DRX",
  "nongshim red force": "NS",
  "hanjin brion": "BRO",
  "top esports": "TES",
  "jd gaming": "JDG",
  "bilibili gaming": "BLG",
  "weibo gaming": "WBG",
  "lng esports": "LNG",
  "edward gaming": "EDG",
  "royal never give up": "RNG",
  "invictus gaming": "IG",
  "funplus phoenix": "FPX",
  "team we": "WE",
  "loud": "LOUD",
  "paineleiras": "PAIN",
  "pain gaming": "PAIN",
  "furia esports": "FUR",
  "kabum esports": "KBM",
  "vivo keyd stars": "VKS",
  "mad lions": "MAD",
  "gam esports": "GAM",
  "sentinels": "SEN",
  "team secret": "TS",
  "lyon gaming": "LYON",
  "dwg kia": "DK",
};
function shortTeamLabel(team) {
  return escapeHtml(shortTeamText(team));
}
function shortTeamText(team) {
  if (!team) return "TBD";
  if (team.code && team.code.length <= 5) return team.code;
  const rawName = (team.name || team.code || "TBD").trim();
  const normalized = rawName.replace(/-/g, " ");
  const mapped = TEAM_NAME_ABBREVIATIONS[normalized.toLowerCase()];
  if (mapped) return mapped;
  const words = normalized.split(/\s+/).filter(Boolean);
  if (words.length > 1) return words.map((w) => w[0]).join("").toUpperCase().slice(0, 5);
  if (team.code && team.code.length <= 8) return team.code;
  return normalized.slice(0, 4).toUpperCase();
}

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function safeImageUrl(url) {
  const value = String(url || "").trim();
  if (!/^https?:\/\//i.test(value)) return "";
  return escapeHtml(value.replace(/^http:\/\//i, "https://"));
}
function teamLogoHtml(team) {
  const safeSrc = safeImageUrl(team.image);
  if (safeSrc) {
    const label = escapeHtml(team.name || team.code || "Team");
    const fallback = escapeHtml(team.code || teamInitials(team.name));
    return `<img src="${safeSrc}" alt="${label}" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" /><div class="team-avatar-fallback" style="display:none">${fallback}</div>`;
  }
  return `<div class="team-avatar-fallback">${escapeHtml(team.code || teamInitials(team.name))}</div>`;
}

function teamHtml(team, hideScore) {
  const showScore = !hideScore && team.gameWins !== null && team.gameWins !== undefined;
  return `
    <div class="esports-team ${team.outcome === "win" ? "won" : team.outcome === "loss" ? "lost" : ""}">
      ${teamLogoHtml(team)}
      <div class="team-name">${escapeHtml(team.name || team.code || "TBD")}</div>
      ${showScore ? `<div class="game-wins">${escapeHtml(team.gameWins)}</div>` : ""}
    </div>`;
}
function resolveLeagueImage(league) {
  if (!league) return "";
  if (league.image) return league.image;
  const found = allLeagues.find((l) => l.id === league.id) || curatedLeagues.find((l) => l.id === league.id);
  return found?.image || "";
}
function leagueLogoHtml(league, extraClass) {
  const img = resolveLeagueImage(league);
  if (!img) return "";
  const cls = `league-logo${extraClass ? ` ${extraClass}` : ""}`;

  const safeSrc = safeImageUrl(img);
  if (!safeSrc) return "";
  const safeName = escapeHtml(league?.name || "");
  return `<img class="${cls}" src="${safeSrc}" alt="${safeName}" title="${safeName}" loading="lazy" onerror="this.style.display='none';" />`;
}
function matchCardHtml(event) {
  const stateLabel = event.state === "inProgress" ? "Live" : event.state === "completed" ? "Final" : "";
  const bestOf = event.bestOf ? `Bo${event.bestOf}` : "";
  return `
    <a class="schedule-row ${event.state}" href="#/match/${encodeURIComponent(event.id)}">
      ${leagueLogoHtml(event.league)}
      <div class="league-name">${escapeHtml(event.league?.name || "")}${event.blockName ? ` · ${escapeHtml(event.blockName)}` : ""}</div>
      <div class="match-teams">${event.teams.map((t) => teamHtml(t, event.state === "unstarted")).join('<div class="vs">vs</div>')}</div>
      <div class="match-meta">
        ${stateLabel ? `<span class="state-badge ${event.state}">${stateLabel}</span>` : ""}
        ${event.state === "inProgress" ? "" : `<span class="match-time">${localTimeLabel(event.startTime)}</span>`}
        <span class="best-of">${bestOf}</span>
      </div>
    </a>`;
}
function groupByDay(events) {
  const groups = new Map();
  for (const e of events) {
    const day = dayLabel(e.startTime);
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(e);
  }
  return groups;
}

let myTeamsOnlyFilter = false;
function eventInvolvesFavoriteTeam(event) {
  const favorites = getFavoriteTeams();
  if (!favorites.length) return false;
  return (event.teams || []).some((t) => t.code && favorites.includes(favoriteKey(t)));
}
const NOTIFY_KEY = "lolgg_notify_favorites";
function getNotifyPreference() {
  try {
    return localStorage.getItem(NOTIFY_KEY) === "1";
  } catch {
    return false;
  }
}
function setNotifyPreference(on) {
  try {
    localStorage.setItem(NOTIFY_KEY, on ? "1" : "0");
  } catch {
  }
}
function notificationsSupported() {
  return typeof Notification !== "undefined";
}
async function enableFavoriteNotifications() {
  if (!notificationsSupported()) return false;
  if (Notification.permission === "granted") {
    setNotifyPreference(true);
    return true;
  }
  if (Notification.permission === "denied") {
    setNotifyPreference(false);
    return false;
  }
  let permission;
  try {
    permission = await Notification.requestPermission();
  } catch {
    permission = "denied";
  }
  const granted = permission === "granted";
  setNotifyPreference(granted);
  return granted;
}
function disableFavoriteNotifications() {
  setNotifyPreference(false);
}
let notifiedLiveEventIds = new Set();
let favoriteNotifyBaselineSeeded = false;
function favoriteNotificationsOn() {
  return notificationsSupported() && Notification.permission === "granted" && getNotifyPreference();
}
function checkFavoriteTeamLiveNotifications() {
  if (!favoriteNotificationsOn()) return;
  const favorites = getFavoriteTeams();
  if (!favorites.length) return;
  const liveFavoriteEvents = scheduleCache.filter((e) => e.state === "inProgress" && eventInvolvesFavoriteTeam(e));
  if (!favoriteNotifyBaselineSeeded) {
    for (const e of liveFavoriteEvents) notifiedLiveEventIds.add(e.id);
    favoriteNotifyBaselineSeeded = true;
    return;
  }
  for (const event of liveFavoriteEvents) {
    if (notifiedLiveEventIds.has(event.id)) continue;
    notifiedLiveEventIds.add(event.id);
    const teamNames = (event.teams || []).map((t) => t.name || t.code).join(" vs ");
    try {
      new Notification("lolgg", {
        body: `${teamNames} is live now${event.league && event.league.name ? ` (${event.league.name})` : ""}`,
        icon: "icons/icon-192.png",
      });
    } catch {
    }
  }
}
function setPressed(el, on) {
  el.classList.toggle("active", on);
  el.setAttribute("aria-pressed", on ? "true" : "false");
}
function toggleMoreLeagues(open) {
  const box = leagueFilterEl.querySelector(".more-leagues");
  const btn = leagueFilterEl.querySelector(".more-leagues-pill");
  if (!box || !btn) return;
  const show = open === undefined ? box.classList.contains("hidden") : open;
  box.classList.toggle("hidden", !show);
  btn.setAttribute("aria-expanded", show ? "true" : "false");
  btn.textContent = show ? "Fewer leagues" : "More leagues";
}
function syncLeaguePills() {
  if (!leagueFilterEl) return;
  if ([...selectedLeagueIds].some((id) => !curatedLeagues.some((l) => l.id === id))) toggleMoreLeagues(true);
  leagueFilterEl.querySelectorAll(".league-pill[data-id]").forEach((b) => {
    const id = b.dataset.id;
    setPressed(b, id === "__all__" ? selectedLeagueIds.size === 0 : selectedLeagueIds.has(id));
  });
  const mine = leagueFilterEl.querySelector(".my-teams-pill");
  if (mine) setPressed(mine, myTeamsOnlyFilter);
}
async function loadLeagueFilter() {
  allLeagues = await getLeagues();
  curatedLeagues = allLeagues.filter(isMajorLeague);
  const byName = (a, b) => a.name.localeCompare(b.name);
  const pill = (l) => `<button class="league-pill" data-id="${escapeHtml(l.id)}" aria-pressed="false">${escapeHtml(l.name)}</button>`;
  const others = allLeagues.filter((l) => !curatedLeagues.includes(l) && !/tft/i.test(l.name)).sort(byName);
  leagueFilterEl.innerHTML =
    `<button class="league-pill my-teams-pill" data-my-teams="1" aria-pressed="false">★ My Teams</button>` +
    `<button class="league-pill" data-id="__all__" aria-pressed="true">All Leagues</button>` +
    [...curatedLeagues].sort(byName).map(pill).join("") +
    (others.length
      ? `<button class="league-pill more-leagues-pill" data-more="1" aria-expanded="false">More leagues</button><span class="more-leagues hidden">${others.map(pill).join("")}</span>`
      : "");
  syncLeaguePills();
  leagueFilterEl.onclick = async (ev) => {
    const btn = ev.target.closest(".league-pill");
    if (!btn) return;
    if (btn.dataset.more) return toggleMoreLeagues();
    if (btn.dataset.myTeams) myTeamsOnlyFilter = !myTeamsOnlyFilter;
    else if (btn.dataset.id === "__all__") selectedLeagueIds.clear();
    else if (selectedLeagueIds.has(btn.dataset.id)) selectedLeagueIds.delete(btn.dataset.id);
    else selectedLeagueIds.add(btn.dataset.id);
    goHome();
  };
}
const TOURNAMENT_STATUS = { live: "ongoing", today: "ongoing", upcoming: "upcoming", completed: "completed" };
const EVENT_STATE = { upcoming: "unstarted", completed: "completed" };
const HOME_STATUSES = ["live", "today", "upcoming", "completed"];
function homeQuery() {
  const p = new URLSearchParams();
  if (homeView !== "matches") p.set("view", homeView);
  if (homeStatus !== "live") p.set("status", homeStatus);
  const slugs = allLeagues.filter((l) => selectedLeagueIds.has(l.id)).map((l) => l.slug);
  if (slugs.length) p.set("leagues", slugs.join(","));
  if (myTeamsOnlyFilter) p.set("mine", "1");
  return p.toString();
}
function readHomeState() {
  const p = new URLSearchParams(window.location.hash.replace(/^#\/?\??/, ""));
  homeView = p.get("view") === "tournaments" ? "tournaments" : "matches";
  homeStatus = HOME_STATUSES.includes(p.get("status")) ? p.get("status") : "live";
  const slugs = (p.get("leagues") || "").split(",");
  selectedLeagueIds.clear();
  allLeagues.filter((l) => slugs.includes(l.slug)).forEach((l) => selectedLeagueIds.add(l.id));
  myTeamsOnlyFilter = p.get("mine") === "1";
}
function goHome() {
  const q = homeQuery();
  const current = window.location.hash.replace(/^#\/?\??/, "");
  if (current === q) loadActiveTab();
  else window.location.hash = q ? `#/?${q}` : "#/";
}
document.addEventListener("click", (ev) => {
  const back = ev.target && ev.target.closest ? ev.target.closest(".back-link") : null;
  if (!back || ev.metaKey || ev.ctrlKey) return;
  ev.preventDefault();
  goHome();
});
function syncNav() {
  if (!tabsEl) return;
  tabsEl.dataset.activeView = homeView;
  tabsEl.querySelectorAll("[data-view]").forEach((b) => setPressed(b, b.dataset.view === homeView));
  tabsEl.querySelectorAll("[data-status]").forEach((b) => setPressed(b, b.dataset.status === homeStatus));
  syncLeaguePills();
}
if (tabsEl) {
  tabsEl.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-view],[data-status]");
    if (!btn) return;
    if (btn.dataset.view) homeView = btn.dataset.view;
    else homeStatus = btn.dataset.status;
    goHome();
  });
}
function pickTournamentByStatus(tournaments, status) {
  if (!tournaments || !tournaments.length) return null;
  const now = Date.now();
  if (status === "ongoing") return findActiveTournament(tournaments);
  const withDates = tournaments.filter((t) => t.startDate);
  const isFuture = (t) => new Date(t.startDate).getTime() > now && (!t.endDate || new Date(t.endDate).getTime() > now);
  const isPast = (t) => (t.endDate ? new Date(t.endDate).getTime() <= now : new Date(t.startDate).getTime() <= now);
  if (status === "upcoming") {
    const future = withDates.filter(isFuture).sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
    return future[0] || null;
  }
  if (status === "completed") {
    const past = withDates.filter(isPast).sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
    return past[0] || null;
  }
  return null;
}

let lastTabContentHtml = null;
function setTabContent(html, shownHtml) {
  if (html === lastTabContentHtml) return false;
  lastTabContentHtml = html;
  tabContentEl.innerHTML = shownHtml || html;
  return true;
}
function setPagedTabContent(prefixHtml, blocks, pageSize) {
  const view = homeQuery();
  const kept = tabContentEl.dataset.pagedView === view ? tabContentEl.querySelectorAll(".pg-item").length : 0;
  let shown = Math.min(blocks.length, Math.max(pageSize, kept));
  const items = (from, to) => blocks.slice(from, to).map((b) => `<div class="pg-item">${b}</div>`).join("");
  const button = blocks.length > shown ? `<button class="load-more-btn">Show more</button>` : "";
  if (!setTabContent(prefixHtml + blocks.join(""), `${prefixHtml}<div class="pg-list">${items(0, shown)}</div>${button}`)) return;
  tabContentEl.dataset.pagedView = view;
  const btn = tabContentEl.querySelector(".load-more-btn");
  if (!btn) return;
  btn.addEventListener("click", () => {
    btn.previousElementSibling.insertAdjacentHTML("beforeend", items(shown, shown + pageSize));
    shown += pageSize;
    if (shown >= blocks.length) btn.remove();
  });
}
async function loadTournamentsTab(silent = false) {
  if (!silent) setTabContent(`<p class="loading">Loading tournaments…</p>`);
  const status = TOURNAMENT_STATUS[homeStatus];
  try {
    const leaguesToShow =
      selectedLeagueIds.size > 0 ? allLeagues.filter((l) => selectedLeagueIds.has(l.id)) : curatedLeagues;
    const results = await Promise.all(
      leaguesToShow.map(async (league) => {
        const tournaments = await getTournamentsForLeague(league.id);
        return { league, tournament: pickTournamentByStatus(tournaments, status) };
      })
    );
    const withTournament = results.filter((r) => r.tournament);
    setTabContent(
      withTournament.length
        ? `<div class="tournaments-grid">${withTournament
            .map(
              ({ league, tournament }) => `
            <a class="tournament-card" href="#/tournament/${encodeURIComponent(league.id)}/${encodeURIComponent(tournament.id)}">
              ${leagueLogoHtml(league, "tournament-card-logo")}
              <div class="tournament-card-name">${escapeHtml(league.name)}</div>
              <div class="tournament-card-dates hint">${tournamentDateRangeLabel(tournament, league.id)}</div>
            </a>`
            )
            .join("")}</div>`
        : `<p class="idle">No ${status} tournaments ${selectedLeagueIds.size > 0 ? "found for the selected leagues" : "right now"}.</p>`
    );
  } catch {
    if (!silent) setTabContent(`<p class="idle">Couldn't load tournaments right now.</p>`);
  }
}

async function eventIsGenuinelyLive(event) {
  try {
    const detail = await getEventDetails(event.id);
    return computeEffectiveState(detail.state || event.state, detail.teams) === "inProgress";
  } catch {
    return false;
  }
}
function dayLabel(time) {
  const tz = getActiveTimeZone();
  return new Date(time).toLocaleDateString(TEXT_LOCALE, { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: tz || undefined });
}
async function loadTodayTab(silent = false) {
  if (!silent) setTabContent(`<p class="loading">Loading…</p>`);
  try {
    const today = dayLabel(Date.now());
    const events = (await getSchedule(effectiveLeagueIds()))
      .filter((e) => e.startTime && dayLabel(e.startTime) === today)
      .filter((e) => !myTeamsOnlyFilter || eventInvolvesFavoriteTeam(e))
      .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
    setTabContent(
      events.length
        ? `<h3 class="day-heading">${today}</h3>${events.map(matchCardHtml).join("")}`
        : `<p class="idle">No matches today.</p>${(await noLiveHtml()).replace(`<p class="idle">No matches are live right now.</p>`, "")}`
    );
  } catch {
    if (!silent) setTabContent(`<p class="idle">Couldn't load the schedule right now.</p>`);
  }
}
async function noLiveHtml() {
  const msg = `<p class="idle">No matches are live right now.</p>`;
  try {
    const now = Date.now();
    const next = (await getSchedule(effectiveLeagueIds()))
      .filter((e) => e.state === "unstarted" && new Date(e.startTime).getTime() > now - LATE_START_GRACE_MS)
      .filter((e) => !myTeamsOnlyFilter || eventInvolvesFavoriteTeam(e))
      .sort((a, b) => new Date(a.startTime) - new Date(b.startTime))[0];
    return next ? `${msg}<h3 class="day-heading">Next up</h3>${matchCardHtml(next)}` : msg;
  } catch {
    return msg;
  }
}
async function loadLiveTab(silent = false) {
  if (!silent) setTabContent(`<p class="loading">Checking for live matches…</p>`);
  try {
    const events = await getLive(effectiveLeagueIds());
    if (!events.length) return setTabContent(await noLiveHtml());
    const checked = await Promise.all(events.map(async (e) => ((await eventIsGenuinelyLive(e)) ? e : null)));
    let genuinelyLive = checked.filter(Boolean);
    if (!genuinelyLive.length) return setTabContent(await noLiveHtml());
    if (myTeamsOnlyFilter) {
      genuinelyLive = genuinelyLive.filter(eventInvolvesFavoriteTeam);
      if (!genuinelyLive.length) {
        setTabContent(
          getFavoriteTeams().length
            ? `<p class="idle">None of your favorited teams are live right now.</p>`
            : `<p class="idle">You haven't favorited any teams yet. Star a team on its team page or the Teams grid to filter matches down to just them.</p>`
        );
        return;
      }
    }
    setTabContent(`<div class="live-grid">${genuinelyLive.map(matchCardHtml).join("")}</div>`);
  } catch (err) {
    console.error(err);
    if (!silent) setTabContent(`<p class="idle">Couldn't load live matches right now.</p>`);
  }
}
async function loadScheduleTab(state, silent = false) {
  if (!silent) setTabContent(`<p class="loading">Loading…</p>`);
  try {
    const events = await getSchedule(effectiveLeagueIds());
    const now = Date.now();
    let filtered = events.filter((e) => e.state === state);
    if (state === "unstarted") {
      filtered = filtered.filter((e) => new Date(e.startTime).getTime() > now - LATE_START_GRACE_MS);
      filtered.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
    } else if (state === "completed") {
      filtered.sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
    }
    if (myTeamsOnlyFilter) {
      filtered = filtered.filter(eventInvolvesFavoriteTeam);
    }
    if (!filtered.length) {
      setTabContent(
        myTeamsOnlyFilter && !getFavoriteTeams().length
          ? `<p class="idle">You haven't favorited any teams yet. Star a team on its team page or the Teams grid to filter matches down to just them.</p>`
          : selectedLeagueIds.size > 0 || myTeamsOnlyFilter
          ? `<p class="idle">No matches found for this filter.</p>`
          : `<p class="idle">${state === "unstarted" ? "No upcoming matches are scheduled yet." : "No results yet."}</p>`
      );
      return;
    }
    const groups = groupByDay(filtered);
    const dayBlocks = [...groups.entries()].map(
      ([day, dayEvents]) => `<h3 class="day-heading">${day}</h3>${dayEvents.map(matchCardHtml).join("")}`
    );
    upcomingForCalendar = state === "unstarted" ? filtered : [];
    const calendarBtn = upcomingForCalendar.length
      ? `<button type="button" class="league-pill calendar-all-btn" title="Downloads a calendar file. Times can change, so download again later for updates.">Add these ${upcomingForCalendar.length} matches to calendar</button>`
      : "";
    setPagedTabContent(calendarBtn, dayBlocks, 5);
  } catch (err) {
    console.error(err);
    if (!silent) setTabContent(`<p class="idle">Couldn't load the schedule right now.</p>`);
  }
}
let upcomingForCalendar = [];
if (tabContentEl) {
  tabContentEl.addEventListener("click", (ev) => {
    if (ev.target.closest && ev.target.closest(".calendar-all-btn")) downloadIcs(upcomingForCalendar, "lolgg-upcoming.ics");
  });
}
function loadActiveTab(silent = false) {
  syncNav();
  const load =
    homeView === "tournaments"
      ? loadTournamentsTab(silent)
      : homeStatus === "live"
      ? loadLiveTab(silent)
      : homeStatus === "today"
      ? loadTodayTab(silent)
      : loadScheduleTab(EVENT_STATE[homeStatus], silent);
  Promise.resolve(load).then(() => {
    updateHomeFreshness();
    updateChampionBanner();
  });
}
const CHAMPION_BANNER_MS = 30 * 24 * 60 * 60 * 1000;
function updateChampionBanner() {
  const el = document.getElementById("champion-banner");
  if (!el) return;
  const final = scheduleCache
    .filter((e) => e.state === "completed" && e.blockName === "Finals" && e.league && e.league.slug === "worlds" && Date.now() - new Date(e.startTime).getTime() < CHAMPION_BANNER_MS)
    .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))[0];
  const winner = final && final.teams.find((t) => t.outcome === "win");
  el.classList.toggle("hidden", !winner);
  el.innerHTML = winner
    ? `<a class="champion-banner-link" href="#/tournament/${encodeURIComponent(final.league.id)}">${teamLogoHtml(winner)}<span>Your Worlds ${new Date(final.startTime).getUTCFullYear()} winner is ${escapeHtml(winner.code || winner.name)}</span></a>`
    : "";
}
function updateHomeFreshness() {
  const times = homeView === "tournaments" ? [] : scheduleFetchedAt(effectiveLeagueIds());
  if (homeView !== "tournaments" && homeStatus === "live") times.push(fetchedAt("/getLive"));
  setFreshness(document.getElementById("home-freshness"), times);
}
const EXCLUDED_LOCALES = ["ar-ae"];
function localeRank(locale) {
  if (locale && locale.toLowerCase().startsWith("en")) return 0;
  const idx = LOCALE_PRIORITY.indexOf(locale);
  return idx === -1 ? 999 : idx + 1;
}

function streamDedupeKey(s) {
  const provider = providerName(s.provider);
  if (provider === "youtube") return `youtube:${extractYoutubeId(s.parameter)}`;
  return `${provider}:${String(s.parameter || "").trim().toLowerCase()}`;
}
function pickStreams(streams) {
  if (!streams || streams.length === 0) return [];
  const sorted = [...streams]
    .filter((s) => !EXCLUDED_LOCALES.includes((s.locale || "").toLowerCase()))
    .sort((a, b) => localeRank(a.locale) - localeRank(b.locale));

  const seen = new Set();
  const deduped = [];
  for (const s of sorted) {
    const key = streamDedupeKey(s);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(s);
  }
  return deduped;
}
function providerName(provider) {
  return (provider || "").toLowerCase();
}
function providerDisplayName(provider) {
  const p = providerName(provider);
  if (p === "twitch") return "Twitch";
  if (p === "youtube") return "YouTube";
  if (!p) return "Stream";
  return p.charAt(0).toUpperCase() + p.slice(1);
}
function extractYoutubeId(param) {
  if (!param) return param;
  const value = String(param).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(value)) return value;
  const patterns = [/[?&]v=([a-zA-Z0-9_-]{11})/, /youtu\.be\/([a-zA-Z0-9_-]{11})/, /embed\/([a-zA-Z0-9_-]{11})/];
  for (const re of patterns) {
    const m = value.match(re);
    if (m) return m[1];
  }
  return value;
}
function embedUrlForStream(stream) {
  const parentHost = window.location.hostname || "localhost";
  const provider = providerName(stream.provider);
  if (provider === "twitch") {
    return `https://player.twitch.tv/?channel=${encodeURIComponent(stream.parameter)}&parent=${parentHost}&muted=true`;
  }
  if (provider === "youtube") {
    return `https://www.youtube.com/embed/${encodeURIComponent(extractYoutubeId(stream.parameter))}?autoplay=1&mute=1`;
  }
  if (provider === "huya") return `https://liveshare.huya.com/iframe/${encodeURIComponent(stream.parameter)}`;
  return null;
}
function watchUrlFor(item, kind) {
  const provider = providerName(item.provider);
  const isVod = !!kind && kind !== "live";
  if (provider === "twitch") {
    if (isVod) return `https://www.twitch.tv/videos/${encodeURIComponent(item.parameter)}`;
    return `https://twitch.tv/${encodeURIComponent(item.parameter)}`;
  }
  if (provider === "youtube") return `https://www.youtube.com/watch?v=${encodeURIComponent(extractYoutubeId(item.parameter))}`;
  if (provider === "huya") return `https://www.huya.com/${encodeURIComponent(item.parameter)}`;
  return null;
}
function embedUrlForVod(vod) {
  const parentHost = window.location.hostname || "localhost";
  const provider = providerName(vod.provider);
  if (provider === "twitch") {
    return `https://player.twitch.tv/?video=${encodeURIComponent(vod.parameter)}&parent=${parentHost}`;
  }
  if (provider === "youtube") {
    return `https://www.youtube.com/embed/${encodeURIComponent(extractYoutubeId(vod.parameter))}`;
  }
  return null;
}

function isPlayableVod(v) {
  const provider = providerName(v.provider);
  if (provider === "twitch") return !!(v.parameter && String(v.parameter).trim());
  if (provider === "youtube") return /^[a-zA-Z0-9_-]{11}$/.test(extractYoutubeId(v.parameter) || "");
  return false;
}
function isPlayableStream(s) {
  const provider = providerName(s.provider);
  if (provider === "twitch") return !!(s.parameter && String(s.parameter).trim());
  if (provider === "youtube") return /^[a-zA-Z0-9_-]{11}$/.test(extractYoutubeId(s.parameter) || "");
  if (provider === "huya") return /^\d+$/.test(String(s.parameter || ""));
  return false;
}

const HIGHLIGHT_CHANNELS = ["oplolreplay", "OniviaHighlights"];
function highlightsChannelSearchUrl(channel, league, teams) {
  const teamCodes = (teams || []).map((t) => t.code || t.name).filter(Boolean).join(" vs ");
  return `https://www.youtube.com/@${channel}/search?query=${encodeURIComponent(teamCodes)}`;
}
function highlightsSearchLinksHtml(league, teams) {
  return HIGHLIGHT_CHANNELS.map(
    (channel) =>
      `<a class="watch-link" href="${highlightsChannelSearchUrl(channel, league, teams)}" target="_blank" rel="noopener">Search for highlights on ${channel} (YouTube) ↗</a>`
  ).join("");
}

function streamPosterHtml(label) {
  return `<button type="button" class="stream-poster"><span class="stream-poster-play">&#9654;</span><span class="stream-poster-label">${label}</span></button>`;
}
function mountStreamPoster(wrap, label, onPlay) {
  wrap.innerHTML = streamPosterHtml(label);
  const btn = wrap.querySelector(".stream-poster");
  if (btn) btn.addEventListener("click", onPlay);
}

function mountStreamPlayer(wrap, url, onReload) {
  if (!url) {
    wrap.innerHTML = `<div class="no-stream">This stream provider isn't supported for embedding.</div>`;
    return;
  }
  wrap.innerHTML = `
    <div class="stream-embed-frame">
      <iframe src="${url}" allowfullscreen class="stream-embed"></iframe>
      ${onReload ? `<button type="button" class="stream-reload-btn" title="Stream frozen or stuck? Reload it.">&#8635; Reload</button>` : ""}
    </div>`;
  if (onReload) {
    const btn = wrap.querySelector(".stream-reload-btn");
    if (btn) btn.addEventListener("click", onReload);
  }
}
function streamSectionHtml(items, kind) {
  if (!items || !items.length) {
    return `<div class="no-stream">${kind === "live" ? "No official stream link available for this match yet." : "No VOD available yet."}</div>`;
  }
  const first = items[0];
  const firstWatchUrl = watchUrlFor(first, kind);
  const buttons = items.map(
    (s, idx) => `<button class="locale-btn ${idx === 0 ? "active" : ""}" data-idx="${idx}" data-kind="${kind}">${providerDisplayName(s.provider)} (${escapeHtml(s.locale)})</button>`
  );
  const isEnglish = (s) => (s.locale || "").toLowerCase().startsWith("en");
  const collapse = kind === "live" && items.some(isEnglish) && !items.every(isEnglish);
  const moreButtons = collapse ? buttons.filter((b, idx) => !isEnglish(items[idx])) : [];
  const localeButtons =
    items.length > 1
      ? `<div class="locale-switch">${collapse ? buttons.filter((b, idx) => isEnglish(items[idx])).join("") : buttons.join("")}${
          moreButtons.length
            ? `<button type="button" class="locale-more-btn" aria-expanded="false">More languages (${moreButtons.length})</button><div class="locale-more hidden">${moreButtons.join("")}</div>`
            : ""
        }</div>`
      : "";
  const providerLabel = providerDisplayName(first.provider);
  return `
    ${localeButtons}
    <div class="stream-embed-wrap" id="${kind}-embed-wrap">${streamPosterHtml(`Click to play on ${providerLabel}`)}</div>
    <div class="stream-controls-row">
      <div id="${kind}-watch-link-wrap">${firstWatchUrl ? `<a class="watch-link" href="${firstWatchUrl}" target="_blank" rel="noopener">If the player above doesn't load, watch on ${providerLabel} directly ↗</a>` : ""}</div>
      <button class="theatre-toggle-btn" type="button">Theatre Mode</button>
    </div>`;
}

function wireTheatreToggle(container) {
  const btns = container.querySelectorAll(".theatre-toggle-btn");
  if (!btns.length) return;
  const label = () => (matchViewEl.classList.contains("theatre-mode") ? "Exit Theatre Mode" : "Theatre Mode");
  const syncAll = () => btns.forEach((b) => { b.textContent = label(); });
  syncAll();
  btns.forEach((btn) => {
    btn.addEventListener("click", () => {
      matchViewEl.classList.toggle("theatre-mode");
      syncAll();
    });
  });
}
function wireStreamSection(container, items, kind) {
  const urlFor = kind === "live" ? embedUrlForStream : embedUrlForVod;
  const wrap = container.querySelector(`#${kind}-embed-wrap`);
  if (!wrap || !items || !items.length) return;
  const state = { idx: 0, playing: false };
  const remount = () => {
    const base = urlFor(items[state.idx]);
    const bustUrl = base ? `${base}${base.includes("?") ? "&" : "?"}_r=${Date.now()}` : base;
    mountStreamPlayer(wrap, bustUrl, remount);
  };
  const play = () => {
    remount();
    state.playing = true;
  };
  const showPoster = () => {
    const providerLabel = providerDisplayName(items[state.idx].provider);
    mountStreamPoster(wrap, `Click to play on ${providerLabel}`, play);
  };
  showPoster();
  container.querySelectorAll(`.locale-btn[data-kind="${kind}"]`).forEach((btn) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll(`.locale-btn[data-kind="${kind}"]`).forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.idx = Number(btn.dataset.idx);
      const item = items[state.idx];
      const watchWrap = container.querySelector(`#${kind}-watch-link-wrap`);
      const watchUrl = watchUrlFor(item, kind);
      if (watchWrap) {
        watchWrap.innerHTML = watchUrl
          ? `<a class="watch-link" href="${watchUrl}" target="_blank" rel="noopener">If the player above doesn't load, watch on ${providerDisplayName(item.provider)} directly ↗</a>`
          : "";
      }
      if (state.playing) play();
      else showPoster();
    });
  });
}
function costreamSectionHtml() {
  return `
    <div class="costream-section">
      <h3>Community Co-Streams</h3>
      <div id="costream-list" class="costream-list"><p class="loading">Checking who's live…</p></div>
    </div>`;
}
let matchPageCostreamKey = null;
async function isCostreamerLive(twitchLogin) {
  const sentinel = "LOL_ESPORTS_HUB_OFFLINE_SENTINEL";
  try {
    const url = `https://decapi.me/twitch/uptime?channel=${encodeURIComponent(twitchLogin)}&offline_msg=${encodeURIComponent(sentinel)}`;
    const res = await fetch(url);
    if (!res.ok) return false;
    const text = (await res.text()).trim();
    return text.length > 0 && text !== sentinel && !/error/i.test(text);
  } catch {
    return false;
  }
}
function costreamEmbedUrl(twitchLogin) {
  const parentHost = window.location.hostname || "localhost";
  return `https://player.twitch.tv/?channel=${encodeURIComponent(twitchLogin)}&parent=${parentHost}&muted=true`;
}

function costreamBlockHtml(liveOnes) {
  if (!liveOnes.length) {
    return `<p class="idle">No community co-streams are live right now.</p>`;
  }
  const switcher =
    liveOnes.length > 1
      ? `<div class="costream-select-row">
          <label for="costream-select" class="costream-select-label">Choose stream</label>
          <select id="costream-select" class="costream-select">
            ${liveOnes.map((c, idx) => `<option value="${idx}">${escapeHtml(c.name)}</option>`).join("")}
          </select>
        </div>`
      : "";
  return `
    ${switcher}
    <div class="stream-embed-wrap" id="costream-embed-wrap"></div>
    <div class="stream-controls-row">
      <span></span>
      <button class="theatre-toggle-btn" type="button">Theatre Mode</button>
    </div>`;
}
function wireCostreamSwitch(container, liveOnes) {
  const wrap = container.querySelector("#costream-embed-wrap");
  if (!wrap) return;
  const state = { idx: 0, playing: false };
  const remount = () => {
    const base = costreamEmbedUrl(liveOnes[state.idx].twitch);
    mountStreamPlayer(wrap, `${base}&_r=${Date.now()}`, remount);
  };
  const play = () => {
    remount();
    state.playing = true;
  };
  const showPoster = () => mountStreamPoster(wrap, `Click to play ${liveOnes[state.idx].name} on Twitch`, play);
  showPoster();
  const select = container.querySelector("#costream-select");
  if (select) {
    select.addEventListener("change", () => {
      state.idx = Number(select.value);
      if (state.playing) play();
      else showPoster();
    });
  }
}

async function loadCostreamStatuses(container, force, teams) {
  const section = container.querySelector(".costream-section");
  const slot = container.querySelector("#costream-list");
  if (!slot) return;
  try {
    const results = await Promise.all(
      COSTREAMERS.map(async (c) => ({ ...c, live: await isCostreamerLive(c.twitch) }))
    );
    const liveOnes = results.filter((c) => c.live);
    let confirmedOnes = liveOnes;
    if (teams && teams.length === 2 && liveOnes.length) {
      const titles = await Promise.all(liveOnes.map((c) => decapiTwitchTitle(c.twitch)));
      confirmedOnes = liveOnes.filter((c, i) => teams.every((t) => titleMentionsTeam(titles[i], t)));
    }
    const key = confirmedOnes.map((c) => c.twitch).sort().join(",");
    if (!force && key === matchPageCostreamKey) return;
    matchPageCostreamKey = key;
    if (!confirmedOnes.length) {
      if (section) section.style.display = "none";
      return;
    }
    if (section) section.style.display = "";
    slot.innerHTML = costreamBlockHtml(confirmedOnes);
    wireCostreamSwitch(slot, confirmedOnes);
    wireTheatreToggle(container);
  } catch {
    if (!matchPageCostreamKey) slot.innerHTML = `<p class="idle">Couldn't check co-stream status right now.</p>`;
  }
}
function resultsCutoff(eventId) {
  const e = eventId ? scheduleCache.find((x) => x.id === eventId) : null;
  return e && e.startTime ? new Date(e.startTime).getTime() : Infinity;
}
function isTeam(t, team) {
  if (typeof team === "string") return t.code === team;
  return t.code === team.code && (!t.name || !team.name || t.name === team.name);
}
function recentResults(team, n = 20, before = Infinity) {
  if (!team) return [];
  return scheduleCache
    .filter((e) => e.state === "completed" && new Date(e.startTime).getTime() < before && e.teams.some((t) => isTeam(t, team)))
    .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))
    .slice(0, n);
}
function outcomeFor(e, team) {
  return e.teams.find((t) => isTeam(t, team)).outcome;
}
function formPipHtml(outcome) {
  const known = outcome === "win" || outcome === "tie" ? outcome : "loss";
  return `<span class="form-pip ${known}">${{ win: "W", tie: "T", loss: "L" }[known]}</span>`;
}
function recentFormHtml(team, n = 20, before = Infinity) {
  if (!team) return "";
  const results = recentResults(team, n, before).map((e) => outcomeFor(e, team));
  if (!results.length) return `<span class="form-empty">No recent results loaded</span>`;
  return results.map(formPipHtml).join("");
}
function recentWinRate(team, n = 20, before = Infinity) {
  const games = recentResults(team, n, before);
  if (!games.length) return null;
  const outcomes = games.map((e) => outcomeFor(e, team));
  const wins = outcomes.filter((o) => o === "win").length;
  const ties = outcomes.filter((o) => o === "tie").length;
  return { games: games.length, wins, ties, winRatePct: Math.round((wins / games.length) * 100), leagueId: mainLeagueId(games) };
}
function recordText(form) {
  return `${form.wins}W-${form.games - form.wins - form.ties}L${form.ties ? `-${form.ties}T` : ""}`;
}
function mainLeagueId(games) {
  const counts = new Map();
  for (const e of games) if (e.league) counts.set(e.league.id, (counts.get(e.league.id) || 0) + 1);
  return [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a))[0] || null;
}
function formComparable(formA, formB) {
  return !formA || !formB || formA.leagueId === formB.leagueId;
}

function headToHeadGames(teamA, teamB, currentEventId, n = 10) {
  if (!teamA || !teamB) return [];
  const before = resultsCutoff(currentEventId);
  return scheduleCache
    .filter(
      (e) =>
        e.state === "completed" &&
        e.id !== currentEventId &&
        new Date(e.startTime).getTime() < before &&
        e.teams.some((t) => isTeam(t, teamA)) &&
        e.teams.some((t) => isTeam(t, teamB))
    )
    .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))
    .slice(0, n);
}
function headToHeadScore(games, a, b) {
  return [a, b].map((team) => games.filter((e) => outcomeFor(e, team) === "win").length);
}

const RATING_STEP = 24;
const REGION_RATING_STEP = 16;
const NEW_YEAR_RATING_KEEP = 0.75;
function gameWinChance(ratingGap) {
  return 1 / (1 + 10 ** (-ratingGap / 400));
}
function seriesWinChance(gameChance, bestOf, winsA = 0, winsB = 0) {
  const target = bestOf % 2 ? seriesWinThreshold(bestOf) : 1;
  const needA = target - winsA;
  const needB = target - winsB;
  if (needA <= 0) return 1;
  let total = 0;
  let ways = 1;
  for (let losses = 0; losses < needB; losses++) {
    total += ways * gameChance ** needA * (1 - gameChance) ** losses;
    ways = (ways * (needA + losses)) / (losses + 1);
  }
  return total;
}
function startYearFor(rating, year) {
  if (rating.year !== null && rating.year !== year) rating.rating *= NEW_YEAR_RATING_KEEP;
  rating.year = year;
}
function ratingPoints(rating, homeLeagueId, regionRatings) {
  return Math.round(1500 + rating.rating + (regionRatings.get(homeLeagueId) || 0));
}
function replayRatings(before, onMatch) {
  const teamRatings = new Map();
  const regionRatings = new Map();
  const entry = (t) => {
    const key = `${t.code}|${t.name}`;
    if (!teamRatings.has(key)) teamRatings.set(key, { team: t, rating: 0, year: null, lastPlayed: null, leagues: new Map(), history: [] });
    return teamRatings.get(key);
  };
  const homeLeague = (r) => [...r.leagues].reduce((best, x) => (x[1] > best[1] ? x : best), [null, 0])[0];
  const gap = (a, b, homeA, homeB) => a.rating - b.rating + (homeA === homeB ? 0 : (regionRatings.get(homeA) || 0) - (regionRatings.get(homeB) || 0));
  const gapFor = (teamA, teamB, year) => {
    const [a, b] = [teamA, teamB].map((team) => [...teamRatings.values()].find((r) => r.leagues.size && isTeam(r.team, team)));
    if (!a || !b) return null;
    startYearFor(a, year);
    startYearFor(b, year);
    return gap(a, b, homeLeague(a), homeLeague(b));
  };
  const played = scheduleCache
    .filter((e) => e.state === "completed" && e.league && e.teams.length === 2 && seriesOutcomeDecided(e.teams) && new Date(e.startTime).getTime() < before)
    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  played.forEach((e, i) => {
    const year = new Date(e.startTime).getUTCFullYear();
    if (onMatch && (i === 0 || played[i - 1].startTime !== e.startTime)) {
      for (let j = i; j < played.length && played[j].startTime === e.startTime; j++) onMatch(played[j], gapFor(...played[j].teams, year));
    }
    const [a, b] = e.teams.map(entry);
    startYearFor(a, year);
    startYearFor(b, year);
    const homeA = homeLeague(a) || e.league.id;
    const homeB = homeLeague(b) || e.league.id;
    const winsA = e.teams[0].gameWins || 0;
    const surprise = winsA - (winsA + (e.teams[1].gameWins || 0)) * gameWinChance(gap(a, b, homeA, homeB));
    a.rating += RATING_STEP * surprise;
    b.rating -= RATING_STEP * surprise;
    if (homeA !== homeB) {
      regionRatings.set(homeA, (regionRatings.get(homeA) || 0) + REGION_RATING_STEP * surprise);
      regionRatings.set(homeB, (regionRatings.get(homeB) || 0) - REGION_RATING_STEP * surprise);
    }
    for (const r of [a, b]) {
      r.leagues.set(e.league.id, (r.leagues.get(e.league.id) || 0) + 1);
      r.lastPlayed = e.startTime;
      r.history.push({ time: new Date(e.startTime).getTime(), points: ratingPoints(r, homeLeague(r), regionRatings), event: e });
    }
  });
  return { gapFor, teams: [...teamRatings.values()].map((r) => ({ ...r, homeLeagueId: homeLeague(r) })), regionRatings };
}
function ratingGapBefore(teamA, teamB, before) {
  return replayRatings(before).gapFor(teamA, teamB, new Date(before === Infinity ? Date.now() : before).getUTCFullYear());
}
function estimatePct(ratingGap, bestOf) {
  return Math.min(92, Math.max(8, Math.round(seriesWinChance(gameWinChance(ratingGap), bestOf) * 100)));
}
function computePredictionPct(teams, currentEventId, bestOf = null) {
  if (!teams || teams.length !== 2 || teams.some(isTbdPlaceholderTeam)) return null;
  const [a, b] = teams;
  const before = resultsCutoff(currentEventId);
  const ratingGap = ratingGapBefore(a, b, before);
  if (ratingGap === null) return null;
  const event = scheduleCache.find((e) => e.id === currentEventId);
  const pctA = estimatePct(ratingGap, event ? event.bestOf : bestOf);
  const h2hGames = headToHeadGames(a, b, currentEventId, 10);
  const [h2hAWins, h2hBWins] = headToHeadScore(h2hGames, a, b);
  return { pctA, pctB: 100 - pctA, formA: recentWinRate(a, 20, before), formB: recentWinRate(b, 20, before), h2hGames, h2hAWins, h2hBWins };
}
function predictionHtml(teams, currentEventId, bestOf = null) {
  if (!teams || teams.length !== 2) return "";
  const [a, b] = teams;
  const nameA = escapeHtml(a.code || a.name || "Team A");
  const nameB = escapeHtml(b.code || b.name || "Team B");
  const result = computePredictionPct(teams, currentEventId, bestOf);
  if (!result) {
    return `<h3>Form estimate</h3><p class="hint prediction-basis">${
      teams.some(isTbdPlaceholderTeam)
        ? "The estimate appears once both teams are decided."
        : "No completed match history loaded yet for both teams, so there's nothing to base a prediction on."
    }</p>`;
  }
  const { pctA, pctB, formA, formB, h2hGames, h2hAWins, h2hBWins } = result;
  const basisParts = [];
  if (formA) basisParts.push(`${nameA} ${recordText(formA)} in their last ${formA.games}`);
  if (formB) basisParts.push(`${nameB} ${recordText(formB)} in their last ${formB.games}`);
  const formBasis = basisParts.length ? `Recent form: ${basisParts.join(", ")}.` : "";
  const h2hBasis = h2hGames.length
    ? ` Head-to-head: ${nameA} ${h2hAWins}-${h2hBWins} ${nameB} over their last ${h2hGames.length} meeting${h2hGames.length === 1 ? "" : "s"}.`
    : "";
  const leagueNote = formComparable(formA, formB) ? "" : " These teams play in different leagues, so treat this as a rough guide.";
  const methodNote = ` Estimated ${currentEventId ? "before the match from earlier results" : "from all results so far"}, counting how strong each opponent was.`;
  const favored = pctA === pctB ? "" : pctA > pctB ? nameA : nameB;
  return `
    <h3>Form estimate</h3>
    <div class="prediction-bar" role="img" aria-label="${nameA} ${pctA}%, ${nameB} ${pctB}%">
      <div class="prediction-bar-fill prediction-bar-a" style="width:${pctA}%">${pctA >= 20 ? `${nameA} ${pctA}%` : ""}</div>
      <div class="prediction-bar-fill prediction-bar-b" style="width:${pctB}%">${pctB >= 20 ? `${nameB} ${pctB}%` : ""}</div>
    </div>
    <p class="prediction-basis">${favored ? `${favored} favored ${Math.max(pctA, pctB)}% to win. ` : ""}${formBasis}${h2hBasis}${methodNote}${leagueNote} <a href="#/predictions">How often is this right?</a></p>`;
}
function liveChanceHtml(eventId, teams) {
  const event = scheduleCache.find((e) => e.id === eventId);
  if (!event || !(event.bestOf % 2) || event.bestOf < 3 || !teams || teams.length !== 2 || teams.some(isTbdPlaceholderTeam)) return "";
  const [a, b] = teams;
  const [winsA, winsB] = [a.gameWins || 0, b.gameWins || 0];
  if (!winsA && !winsB) return "";
  const ratingGap = ratingGapBefore(a, b, resultsCutoff(eventId));
  if (ratingGap === null) return "";
  const pctA = Math.min(99, Math.max(1, Math.round(seriesWinChance(gameWinChance(ratingGap), event.bestOf, winsA, winsB) * 100)));
  const [nameA, nameB] = [a, b].map((t) => escapeHtml(t.code || t.name));
  return `<h3>Series win chance now</h3>
    <div class="prediction-bar" role="img" aria-label="${nameA} ${pctA}%, ${nameB} ${100 - pctA}%">
      <div class="prediction-bar-fill prediction-bar-a" style="width:${pctA}%">${pctA >= 20 ? `${nameA} ${pctA}%` : ""}</div>
      <div class="prediction-bar-fill prediction-bar-b" style="width:${100 - pctA}%">${100 - pctA >= 20 ? `${nameB} ${100 - pctA}%` : ""}</div>
    </div>
    <p class="prediction-basis">${pctA >= 50 ? `${nameA} ${pctA}%` : `${nameB} ${100 - pctA}%`} to win the series from ${winsA}-${winsB}. Counts finished games only, not what is happening in the current game.</p>`;
}
function headToHeadHtml(teams, currentEventId) {
  if (!teams || teams.length !== 2) return "";
  const [a, b] = teams;
  if (!a.code || !b.code || teams.some(isTbdPlaceholderTeam)) return "";
  const games = headToHeadGames(a, b, currentEventId, 10);
  if (!games.length) {
    return `<h3>Head-to-Head</h3><p class="hint prediction-basis">No previous meetings between these two teams loaded yet.</p>`;
  }
  const [aWins, bWins] = headToHeadScore(games, a, b);
  const rows = games
    .map((e) => {
      const winnerCode = escapeHtml(e.teams.find((t) => t.outcome === "win")?.code);
      return `
      <a class="game-row recent-match-row" href="#/match/${encodeURIComponent(e.id)}">
        ${leagueLogoHtml(e.league, "recent-match-league-logo")}
        <div class="match-teams">${teamHtml(e.teams.find((t) => t.code === a.code))}<div class="vs">vs</div>${teamHtml(e.teams.find((t) => t.code === b.code))}</div>
        <div class="match-meta">
          <span class="hint">${winnerCode ? `${winnerCode} won` : "Tie"}</span>
          <span class="match-time">${localTimeLabel(e.startTime)}</span>
        </div>
      </a>`;
    })
    .join("");
  return `
    <h3>Head-to-Head <span class="hint">(last ${games.length} meeting${games.length === 1 ? "" : "s"})</span></h3>
    <p class="prediction-basis">${escapeHtml(a.code)} ${aWins} - ${bWins} ${escapeHtml(b.code)}</p>
    <div class="games-list">${rows}</div>`;
}

function ddragonVersionFromPatch(patchVersion) {
  if (!patchVersion) return null;
  const parts = String(patchVersion).split(".");
  if (parts.length < 2) return null;
  return `${parts[0]}.${parts[1]}.1`;
}
function itemIconUrl(itemId, ddragonVersion) {
  if (!itemId || !ddragonVersion) return null;
  return `https://ddragon.leagueoflegends.com/cdn/${encodeURIComponent(ddragonVersion)}/img/item/${encodeURIComponent(itemId)}.png`;
}

function championIconUrl(championId, ddragonVersion) {
  if (!championId || !ddragonVersion) return null;
  return `https://ddragon.leagueoflegends.com/cdn/${encodeURIComponent(ddragonVersion)}/img/champion/${encodeURIComponent(championId)}.png`;
}
function playerRowHtml(participant, meta, side, items, ddragonVersion, goldDiff) {
  const gold = participant && typeof participant.totalGold === "number" ? participant.totalGold.toLocaleString(TEXT_LOCALE) : "-";
  const cs = participant && participant.creepScore != null ? participant.creepScore : "-";
  const kda = participant ? `${participant.kills ?? 0}/${participant.deaths ?? 0}/${participant.assists ?? 0}` : "-/-/-";
  const level = participant && participant.level != null ? participant.level : null;
  const hpPct =
    participant && participant.maxHealth
      ? Math.max(0, Math.min(100, Math.round((participant.currentHealth / participant.maxHealth) * 100)))
      : null;
  const champion = formatChampionName(meta && meta.championId) || "-";
  const championIcon = championIconUrl(meta && meta.championId, ddragonVersion);
  const summoner = (meta && meta.summonerName) || "";
  const itemIds = (items || []).filter((id) => id);
  const itemsHtml =
    itemIds.length && ddragonVersion
      ? `<div class="liveplayer-items">${itemIds
          .map((id) => `<img src="${itemIconUrl(id, ddragonVersion)}" alt="" class="liveplayer-item-icon" loading="lazy" onerror="this.style.visibility='hidden'">`)
          .join("")}</div>`
      : "";
  const champIconHtml = championIcon
    ? `<span class="liveplayer-champ-icon-wrap">
        <img src="${championIcon}" alt="${escapeHtml(champion)}" class="liveplayer-champ-icon" loading="lazy" onerror="this.style.visibility='hidden'">
        ${level !== null ? `<span class="liveplayer-champ-level">${level}</span>` : ""}
      </span>`
    : "";
  const goldDiffHtml =
    goldDiff != null && goldDiff !== 0
      ? `<span class="liveplayer-golddiff ${goldDiff >= 0 ? "pos" : "neg"}">${goldDiff >= 0 ? "+" : "-"}${Math.abs(Math.round(goldDiff)).toLocaleString(TEXT_LOCALE)}</span>`
      : "";
  return `
    <div class="liveplayer-card">
      <div class="liveplayer-row ${side}">
        ${champIconHtml}
        <div class="liveplayer-id">
          <span class="liveplayer-champ">${escapeHtml(champion)}</span>
          <span class="liveplayer-name">${escapeHtml(summoner)}</span>
        </div>
        ${hpPct !== null ? `<div class="liveplayer-hp"><div class="liveplayer-hp-fill ${side}" style="width:${hpPct}%"></div></div>` : ""}
        <span class="liveplayer-kda">${kda}</span>
        <span class="liveplayer-cs">${cs} CS</span>
        <span class="liveplayer-gold">${gold}${goldDiffHtml}</span>
      </div>
      ${itemsHtml}
    </div>`;
}
function buildSortedRoster(teamMetadata) {
  const roster = buildRosterLookup(teamMetadata);
  return [...roster.values()].sort((a, b) => participantRoleOrder(a.role) - participantRoleOrder(b.role));
}

function rosterTableHtml(sortedMetas, participants, side, itemsByParticipant, ddragonVersion, laneGoldDiffs) {
  if (!sortedMetas.length) return "";
  return `<div class="liveplayer-list ${side}">${sortedMetas
    .map((meta, idx) => {
      const p = (participants || []).find((x) => x.participantId === meta.participantId);
      const items = itemsByParticipant && itemsByParticipant.get(meta.participantId);
      const diff = laneGoldDiffs ? laneGoldDiffs[idx] : null;
      return playerRowHtml(p, meta, side, items, ddragonVersion, diff);
    })
    .join("")}</div>`;
}

function teamNameForSide(gm, sideKey, teams) {
  const meta = gm && gm[sideKey];
  const teamId = meta && meta.esportsTeamId;
  const match = teamId && (teams || []).find((t) => t.id === teamId);
  if (match) return match.code || match.name;
  return sideKey === "blueTeamMetadata" ? "Blue Side" : "Red Side";
}

const DRAGON_ICON_KEY = {
  infernal: "fire",
  ocean: "water",
  mountain: "earth",
  cloud: "air",
  hextech: "hextech",
  chemtech: "chemtech",
  elder: "elder",
};
const DRAGON_FALLBACK_TEXT = {
  infernal: "Infernal",
  ocean: "Ocean",
  mountain: "Mountain",
  cloud: "Cloud",
  hextech: "Hextech",
  chemtech: "Chemtech",
  elder: "Elder",
};
function objectiveIconHtml(iconUrl, fallbackText, alt) {
  const safeFallback = String(fallbackText).replace(/'/g, "");
  if (!iconUrl) return `<span class="obj-badge-text">${fallbackText}</span>`;
  return `<span class="obj-badge"><img src="${iconUrl}" alt="${alt}" class="obj-badge-icon" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'obj-badge-text',textContent:'${safeFallback}'}))"></span>`;
}
function dragonBadgeHtml(d) {
  const type = (typeof d === "string" ? d : d && (d.type || d.dragonType || d.name)) || "";
  const key = String(type).toLowerCase();
  const iconKey = DRAGON_ICON_KEY[key];
  const fallback = DRAGON_FALLBACK_TEXT[key] || "Dragon";
  const iconUrl = iconKey ? `https://raw.communitydragon.org/latest/game/assets/hud/icons2d/scoreboard_dragon_${iconKey}.png` : null;
  return objectiveIconHtml(iconUrl, fallback, `${fallback} Dragon`);
}
function dragonBadgesHtml(dragons) {
  const list = dragons || [];
  if (!list.length) return "-";
  return `<span class="obj-badge-row">${list.map(dragonBadgeHtml).join("")}</span>`;
}
function baronBadgeHtml(count) {
  if (!count) return "0";
  const icon = objectiveIconHtml("https://raw.communitydragon.org/latest/game/assets/hud/icons2d/scoreboard_baron.png", "Baron", "Baron");
  return `<span class="obj-badge-row">${icon}<span class="obj-badge-count">${count}</span></span>`;
}
document.addEventListener("click", (ev) => {
  const btn = ev.target.closest ? ev.target.closest(".locale-more-btn") : null;
  if (!btn) return;
  const more = btn.nextElementSibling;
  const open = btn.getAttribute("aria-expanded") !== "true";
  btn.setAttribute("aria-expanded", String(open));
  more.classList.toggle("hidden", !open);
  btn.textContent = open ? "Fewer languages" : `More languages (${more.children.length})`;
});
function liveStatsHtml(stats, teams) {
  if (!stats || (!stats.blueTeam && !stats.redTeam)) {
    return `<p class="idle">Live stats will appear once the game is running.</p>`;
  }
  const row = (label, blue, red) => `
    <div class="livestat-row">
      <span class="livestat-val blue">${blue ?? "-"}</span>
      <span class="livestat-label">${label}</span>
      <span class="livestat-val red">${red ?? "-"}</span>
    </div>`;
  const b = stats.blueTeam || {};
  const r = stats.redTeam || {};
  const gm = stats.gameMetadata;
  const ddragonVersion = gm ? ddragonVersionFromPatch(gm.patchVersion) : null;
  let rosterHtml = "";
  if (gm) {
    const blueSorted = buildSortedRoster(gm.blueTeamMetadata);
    const redSorted = buildSortedRoster(gm.redTeamMetadata);
    const laneCount = Math.max(blueSorted.length, redSorted.length);
    const laneGoldDiffsBlue = [];
    const laneGoldDiffsRed = [];
    for (let i = 0; i < laneCount; i++) {
      const bp = blueSorted[i] && (b.participants || []).find((x) => x.participantId === blueSorted[i].participantId);
      const rp = redSorted[i] && (r.participants || []).find((x) => x.participantId === redSorted[i].participantId);
      const bg = bp && typeof bp.totalGold === "number" ? bp.totalGold : null;
      const rg = rp && typeof rp.totalGold === "number" ? rp.totalGold : null;
      const diff = bg != null && rg != null ? bg - rg : null;
      laneGoldDiffsBlue.push(diff);
      laneGoldDiffsRed.push(diff != null ? -diff : null);
    }
    const blueTeamName = teamNameForSide(gm, "blueTeamMetadata", teams);
    const redTeamName = teamNameForSide(gm, "redTeamMetadata", teams);
    rosterHtml = `<div class="liveplayer-panel">
        <div class="liveplayer-column">
          <div class="liveplayer-team-header blue">${escapeHtml(blueTeamName)}</div>
          ${rosterTableHtml(blueSorted, b.participants, "blue", stats.itemsByParticipant, ddragonVersion, laneGoldDiffsBlue)}
        </div>
        <div class="liveplayer-column">
          <div class="liveplayer-team-header red">${escapeHtml(redTeamName)}</div>
          ${rosterTableHtml(redSorted, r.participants, "red", stats.itemsByParticipant, ddragonVersion, laneGoldDiffsRed)}
        </div>
      </div>`;
  }
  const patchHtml = gm && gm.patchVersion ? `<span class="livestats-patch">Patch ${gm.patchVersion.split(".").slice(0, 2).join(".")}</span>` : "";

  return `
    ${patchHtml ? `<div class="livestats-clock">${patchHtml}</div>` : ""}
    <p class="hint stats-delay">${stats.gameState === "finished" ? "This game has ended. Waiting for Riot to post the result." : "Stats run about 90 seconds behind the broadcast."}</p>
    <div class="livestats-panel">
      ${row("Gold", typeof b.totalGold === "number" ? b.totalGold.toLocaleString(TEXT_LOCALE) : b.totalGold, typeof r.totalGold === "number" ? r.totalGold.toLocaleString(TEXT_LOCALE) : r.totalGold)}
      ${row("Kills", b.totalKills, r.totalKills)}
      ${row("Towers", b.towers, r.towers)}
      ${row("Dragons", dragonBadgesHtml(b.dragons), dragonBadgesHtml(r.dragons))}
      ${row("Barons", baronBadgeHtml(b.barons), baronBadgeHtml(r.barons))}
    </div>
    ${rosterHtml}`;
}

function detectLiveEvents(prevStats, currStats, teams) {
  const events = [];
  if (!prevStats || !currStats) return events;
  const gm = currStats.gameMetadata;
  const sides = [
    { key: "blueTeam", metaKey: "blueTeamMetadata" },
    { key: "redTeam", metaKey: "redTeamMetadata" },
  ];
  const killerHits = [];
  const victimHits = [];
  let totalKillDelta = 0;
  for (const side of sides) {
    const p = prevStats[side.key] || {};
    const c = currStats[side.key] || {};
    const sideName = gm ? teamNameForSide(gm, side.metaKey, teams) : side.key === "blueTeam" ? "Blue Side" : "Red Side";
    const towerDelta = (c.towers || 0) - (p.towers || 0);
    if (towerDelta > 0) events.push({ text: `${sideName} destroys a tower${towerDelta > 1 ? ` (x${towerDelta})` : ""}`, type: "tower" });
    const baronDelta = (c.barons || 0) - (p.barons || 0);
    if (baronDelta > 0) events.push({ text: `${sideName} takes Baron Nashor`, type: "baron" });
    const prevDragonCount = (p.dragons || []).length;
    const currDragons = c.dragons || [];
    if (currDragons.length > prevDragonCount) {
      for (const d of currDragons.slice(prevDragonCount)) {
        const type = (typeof d === "string" ? d : d && (d.type || d.dragonType || d.name)) || "";
        const label = DRAGON_FALLBACK_TEXT[String(type).toLowerCase()] || "a";
        events.push({ text: `${sideName} takes the ${label} Drake`, type: "dragon" });
      }
    }
    const roster = gm ? buildRosterLookup(gm[side.metaKey]) : null;
    const pParts = p.participants || [];
    for (const cp of c.participants || []) {
      const pp = pParts.find((x) => x.participantId === cp.participantId);
      if (!pp) continue;
      const killDelta = (cp.kills || 0) - (pp.kills || 0);
      const deathDelta = (cp.deaths || 0) - (pp.deaths || 0);
      if (killDelta > 0) {
        const meta = roster && roster.get(cp.participantId);
        killerHits.push({ name: (meta && meta.summonerName) || "A player", count: killDelta });
        totalKillDelta += killDelta;
      }
      if (deathDelta > 0) {
        const meta = roster && roster.get(cp.participantId);
        victimHits.push({ name: (meta && meta.summonerName) || "a player", count: deathDelta });
      }
    }
  }
  if (killerHits.length === 1 && victimHits.length === 1 && killerHits[0].count === 1 && victimHits[0].count === 1) {
    events.push({ text: `${killerHits[0].name} kills ${victimHits[0].name}`, type: "kill" });
  } else if (totalKillDelta > 0) {
    events.push({ text: `Team fight! ${totalKillDelta} kill${totalKillDelta > 1 ? "s" : ""}`, type: "kill" });
  }
  return events;
}
function showEventToast(text, variant) {
  if (typeof document === "undefined") return;
  const container = document.getElementById("event-toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = `event-toast${variant ? ` event-toast-${variant}` : ""}`;
  el.textContent = text;
  container.appendChild(el);
  requestAnimationFrame(() => el.classList.add("event-toast-show"));
  setTimeout(() => {
    el.classList.add("event-toast-hide");
    setTimeout(() => el.remove(), 400);
  }, 5000);
}

function playVictoryChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.16;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.6);
    });
    setTimeout(() => ctx.close(), (notes.length * 0.16 + 0.7) * 1000);
  } catch {
  }
}
let liveStatsPollTimer = null;
let currentLiveStatsGameId = null;
let liveEventPrevStats = null;

function stopLiveStatsExtras() {
  if (liveStatsPollTimer) {
    clearInterval(liveStatsPollTimer);
    liveStatsPollTimer = null;
  }
  currentLiveStatsGameId = null;
  liveEventPrevStats = null;
}

function countdownPartsFromNow(targetMs) {
  const diffMs = targetMs - Date.now();
  if (diffMs <= 0) return null;
  const totalSeconds = Math.floor(diffMs / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}
function countdownDigitsHtml(parts) {
  const pad = (n) => String(n).padStart(2, "0");
  const segments = parts.days > 0 ? [`${parts.days}d`, pad(parts.hours) + "h"] : [pad(parts.hours) + "h"];
  segments.push(pad(parts.minutes) + "m", pad(parts.seconds) + "s");
  return segments.map((s) => `<span class="countdown-segment">${s}</span>`).join('<span class="countdown-sep">:</span>');
}
function stopMatchPageCountdown() {
  if (matchPageCountdownTimer) {
    clearInterval(matchPageCountdownTimer);
    matchPageCountdownTimer = null;
  }
}
function startMatchPageCountdown(startTimeIso) {
  stopMatchPageCountdown();
  const targetMs = new Date(startTimeIso).getTime();
  if (Number.isNaN(targetMs)) return;
  const tick = () => {
    const el = matchMainEl.querySelector("#match-countdown-slot");

    if (!el) {
      stopMatchPageCountdown();
      return;
    }
    const parts = countdownPartsFromNow(targetMs);
    if (!parts) {
      el.innerHTML = `<span class="countdown-segment countdown-imminent">Starting any moment…</span>`;
      stopMatchPageCountdown();
      return;
    }
    el.innerHTML = countdownDigitsHtml(parts);
  };
  tick();
  matchPageCountdownTimer = setInterval(tick, 1000);
}

function startLiveStatsPolling(eventId, gameId, hintStartTime, teams) {
  if (liveStatsPollTimer) {
    clearInterval(liveStatsPollTimer);
    liveStatsPollTimer = null;
  }
  currentLiveStatsGameId = gameId;
  liveEventPrevStats = null;

  let consecutiveMisses = 0;
  liveStatsPollTimer = setInterval(async () => {
    const r = getRoute();
    if (!(r.view === "match" && r.id === eventId)) {
      clearInterval(liveStatsPollTimer);
      liveStatsPollTimer = null;
      return;
    }
    if (document.hidden) return;
    const slot = matchMainEl.querySelector("#live-stats-slot");
    if (!slot) return;
    try {
      const stats = await getLiveStats(gameId);
      if (stats) {
        consecutiveMisses = 0;
        for (const evt of detectLiveEvents(liveEventPrevStats, stats, teams)) {
          showEventToast(evt.text, evt.type);
        }
        liveEventPrevStats = stats;
        slot.innerHTML = liveStatsHtml(stats, teams);
      } else {
        consecutiveMisses += 1;
        if (consecutiveMisses >= 3) slot.innerHTML = liveStatsHtml(null, teams);
      }
    } catch {
      consecutiveMisses += 1;
      if (consecutiveMisses >= 3) slot.innerHTML = liveStatsHtml(null, teams);
    }
  }, 8 * 1000);
}
function stopMatchPagePolling() {
  if (matchPagePollTimer) {
    clearInterval(matchPagePollTimer);
    matchPagePollTimer = null;
  }
  stopLiveStatsExtras();
  stopMatchPageCountdown();
}
let matchPageToken = 0;
async function findEventInLeague(leagueId, eventId) {
  await getSchedule([leagueId]);
  if (!scheduleCache.some((e) => e.id === eventId)) {
    await historyLoading.get(leagueId);
    await getSchedule([leagueId]);
  }
  return scheduleCache.find((e) => e.id === eventId);
}
async function renderMatchPage(eventId) {
  const token = ++matchPageToken;
  stopMatchPagePolling();
  stopTournamentPagePolling();
  matchPageStreamState = null;
  matchPageCostreamKey = null;
  homeViewEl.classList.add("hidden");
  tournamentViewEl.classList.add("hidden");
  teamViewEl.classList.add("hidden");
  matchViewEl.classList.remove("hidden");
  matchViewEl.classList.remove("theatre-mode");
  matchMainEl.innerHTML = `<a class="back-link" href="#/">&larr; Back to schedule</a><p class="loading">Loading match…</p>`;
  setPageTitle();
  window.scrollTo(0, 0);
  let event = scheduleCache.find((e) => e.id === eventId);
  if (!event) {
    try {
      const events = await getLive([]);
      event = events.find((e) => e.id === eventId);
    } catch {
    }
  }
  if (!event) {
    try {
      const events = await getSchedule(effectiveLeagueIds());
      event = events.find((e) => e.id === eventId);
    } catch {
    }
  }

  if (!event) {
    const data = await esportsFetch("/getEventDetails", { id: eventId }).catch(() => null);
    if (token !== matchPageToken) return;
    if (data && !data.data.event) {
      matchMainEl.innerHTML = `<a class="back-link" href="#/">&larr; Back to schedule</a><p class="idle">This match isn't available on lolgg.</p>`;
      return;
    }
    const league = data && data.data.event.league;
    if (league && league.id) event = await findEventInLeague(league.id, eventId).catch(() => undefined);
  }
  if (token !== matchPageToken) return;
  await paintMatchPage(eventId, event);
  if (token !== matchPageToken) return;
  loadMatchTeamHistory(eventId, event ? event.teams : []).catch(() => {});
  matchPagePollTimer = setInterval(() => {
    const r = getRoute();
    if (token === matchPageToken && r.view === "match" && r.id === eventId) {
      refreshMatchPage(eventId, event);
    } else {
      stopMatchPagePolling();
    }
  }, 30 * 1000);
}
const GAME_STATE_LABELS = { completed: "done", inProgress: "live", unstarted: "not started", unneeded: "not needed" };
function paintSeriesStatus(games, teams, eventId) {
  const stateEl = matchMainEl.querySelector("#match-live-state");
  const stripEl = matchMainEl.querySelector("#game-strip-slot");
  const chanceEl = matchMainEl.querySelector("#live-chance-slot");
  if (chanceEl) chanceEl.innerHTML = liveChanceHtml(eventId, teams);
  const list = games || [];
  const live = list.find((g) => g.state === "inProgress");
  const [a, b] = teams || [];
  const score = a && b ? ` · ${escapeHtml(a.code || a.name)} ${a.gameWins || 0}-${b.gameWins || 0} ${escapeHtml(b.code || b.name)}` : "";
  if (stateEl) stateEl.innerHTML = live ? `Game ${escapeHtml(live.number)} live${score}` : "Live";
  if (stripEl) {
    stripEl.innerHTML = live
      ? `<div class="game-strip">${list.map((g) => `<span class="game-strip-item ${escapeHtml(g.state)}">Game ${escapeHtml(g.number)} ${GAME_STATE_LABELS[g.state] || escapeHtml(g.state)}</span>`).join("")}</div>`
      : "";
  }
}
function updateMatchFreshness(eventId, league) {
  setFreshness(matchMainEl.querySelector("#match-freshness"), [fetchedAt("/getEventDetails", { id: eventId }), ...(league && league.id ? scheduleFetchedAt([league.id]) : [])]);
}
async function refreshMatchPage(eventId, event) {
  const token = matchPageToken;
  event = scheduleCache.find((e) => e.id === eventId) || event;
  let detail;
  try {
    detail = await getEventDetails(eventId);
  } catch {
    return;
  }
  if (token !== matchPageToken) return;
  updateMatchFreshness(eventId, event && event.league);
  const newState = detail.state || (event ? event.state : "unstarted");
  if (newState !== matchPageStreamState) {
    await paintMatchPage(eventId, event);
    return;
  }
  if (newState === "inProgress") {
    paintSeriesStatus(detail.games, detail.teams && detail.teams.length === 2 ? detail.teams : event ? event.teams : [], eventId);
    const liveGame = pickCurrentLiveGame(detail.games);
    const slot = matchMainEl.querySelector("#live-stats-slot");
    if (slot) {
      if (liveGame && liveGame.state !== "completed") {
        if (liveGame.id !== currentLiveStatsGameId) {
          const stats = await getLiveStats(liveGame.id);
          if (token !== matchPageToken) return;
          slot.innerHTML = liveStatsHtml(stats, event ? event.teams : []);
          startLiveStatsPolling(eventId, liveGame.id, event ? event.startTime : null, event ? event.teams : []);
        }
      } else {
        stopLiveStatsExtras();
        slot.innerHTML = liveStatsHtml(null);
      }
    }
  }
  const teams = event ? event.teams : [];
  paintFormSlots(teams, eventId);
  if (newState === "inProgress") loadCostreamStatuses(matchMainEl, false, teams);
}
function recentFormRowsHtml(teams, eventId) {
  const before = resultsCutoff(eventId);
  return teams
    .map((t) => `<div class="recent-form-row"><span class="form-team">${escapeHtml(t.code || t.name)}</span><span class="form-pips">${isTbdPlaceholderTeam(t) ? `<span class="form-empty">Not decided yet</span>` : recentFormHtml(t, 20, before)}</span></div>`)
    .join("");
}
function paintFormSlots(teams, eventId) {
  const slots = { "#recent-form-slot": recentFormRowsHtml(teams, eventId), "#prediction-slot": predictionHtml(teams, eventId), "#h2h-slot": headToHeadHtml(teams, eventId) };
  for (const [selector, html] of Object.entries(slots)) {
    const el = matchMainEl.querySelector(selector);
    if (el) el.innerHTML = html;
  }
}
async function loadMatchTeamHistory(eventId, teams) {
  const detail = await getEventDetails(eventId).catch(() => null);
  const missing = ((detail && detail.teams) || []).filter((t) => t.id && !isTbdPlaceholderTeam(t) && recentResults(t, 20, resultsCutoff(eventId)).length < 20);
  if (!missing.length) return;
  await Promise.all(missing.map((t) => loadTeamHistory(t.id)));
  const r = getRoute();
  if (r.view === "match" && r.id === eventId) paintFormSlots(teams, eventId);
}
async function paintMatchPage(eventId, event) {
  const token = matchPageToken;
  let detail = { streams: [], games: [], state: event ? event.state : undefined };
  try {
    detail = await getEventDetails(eventId);
  } catch {
    if (token === matchPageToken) matchMainEl.innerHTML = `<a class="back-link" href="#/">&larr; Back to schedule</a><p class="idle">Couldn't load this match right now.</p>`;
    return;
  }
  const state = detail.state || (event ? event.state : "unstarted");

  const prevPageState = matchPageStreamState;
  const teams = event ? event.teams : [];
  const league = event ? event.league : null;
  const startTime = event ? event.startTime : null;

  const streams = isEwcLeague(league)
    ? pickStreams(detail.streams).filter((s) => providerName(s.provider) === "twitch")
    : pickStreams(detail.streams);
  const allVods = (detail.games || []).flatMap((g) => g.vods || []);
  const vods = pickStreams(allVods);
  let liveStreamItems = streams.filter(isPlayableStream);
  let streamFallbackHint = "";
  if (!liveStreamItems.length && isEwcLeague(league) && state === "inProgress") {
    let matched = null;
    try {
      matched = await resolveEwcStreamForMatch(teams);
    } catch {
    }
    if (matched) {
      liveStreamItems = [matched];
      streamFallbackHint = `<p class="hint">Matched from the arena stream's live title (no per-match EWC stream link yet).</p>`;
    } else {
      liveStreamItems = ewcArenaStreamItems();
      streamFallbackHint = `<p class="hint">No per-match EWC stream link yet. Pick whichever arena stage this match is on.</p>`;
    }
  } else if (!liveStreamItems.length && state === "inProgress") {
    const knownLeagueTwitch = officialLeagueStreamEntry(league);
    const officialTwitchLogin = knownLeagueTwitch
      ? twitchLoginFromUrl((knownLeagueTwitch.links.find((l) => l.label === "Twitch") || {}).url)
      : null;
    if (officialTwitchLogin) {
      const huyaRoom = huyaRoomFromUrl((knownLeagueTwitch.links.find((l) => l.label === "Huya") || {}).url);
      liveStreamItems = [{ provider: "twitch", parameter: officialTwitchLogin, locale: "English" }];
      if (huyaRoom) liveStreamItems.push({ provider: "huya", parameter: huyaRoom, locale: "Chinese" });
      streamFallbackHint = `<p class="hint">No per-match stream link yet. Showing the official ${escapeHtml(league.name)} Twitch channel.</p>`;
    }
  }
  let streamBlockHtml;
  if (state === "inProgress") {
    streamBlockHtml = `<h3>Live Stream</h3>${streamSectionHtml(liveStreamItems, "live")}${streamFallbackHint}${await officialStreamLinksHtml(league, startTime)}${costreamSectionHtml()}`;
  } else if (state === "completed") {
    const seenLabels = new Set();
    const playableVods = vods.filter(isPlayableVod).filter((v) => {
      const key = `${providerName(v.provider)}:${v.locale}`;
      return !seenLabels.has(key) && seenLabels.add(key);
    });
    streamBlockHtml = playableVods.length
      ? `<h3>Watch VOD</h3>${streamSectionHtml(playableVods, "vod")}`
      : `<h3>Watch Highlights</h3><div class="no-stream">No official VOD link available for this match.</div>${highlightsSearchLinksHtml(league, teams)}`;
  } else {
    const when = startTime
      ? `Scheduled for ${localTimeLabel(startTime)} (${getActiveTimeZone() || "your local time"}). The stream will appear here automatically once the match goes live.`
      : "The stream will appear here automatically once the match goes live.";

    const countdownHtml = startTime
      ? `<div class="match-countdown" id="match-countdown-slot">${(() => {
          const parts = countdownPartsFromNow(new Date(startTime).getTime());
          return parts ? countdownDigitsHtml(parts) : `<span class="countdown-segment countdown-imminent">Starting any moment…</span>`;
        })()}</div>`
      : "";

    const addToCalendarHtml = startTime
      ? `<button type="button" class="add-to-calendar-btn" id="match-ics-btn">Add to Calendar</button>`
      : "";
    streamBlockHtml = `<h3>Stream</h3>${countdownHtml}${addToCalendarHtml}<div class="no-stream">${when}</div><p class="hint">If this match already started, but the streams are not showing, please use the links below to access.</p>${await officialStreamLinksHtml(league, startTime)}`;
  }
  const liquipediaQuery = `${league?.name || ""} ${teams.map((t) => t.name).join(" ")}`.trim();
  const liquipediaSearchUrl = `https://liquipedia.net/leagueoflegends/Special:Search?search=${encodeURIComponent(liquipediaQuery)}`;

  let tournamentHref = null;
  if (event) {
    const resolvedTournament = await resolveTournamentForEvent(event);
    if (resolvedTournament && league && league.id) {
      tournamentHref = `#/tournament/${encodeURIComponent(league.id)}/${encodeURIComponent(resolvedTournament.id)}`;
    } else if (league && league.id) {
      tournamentHref = `#/tournament/${encodeURIComponent(league.id)}`;
    }
  }
  const bracketLinkHtml = tournamentHref
    ? `<a class="watch-link" href="${tournamentHref}">Full bracket ↗</a>`
    : `<a class="watch-link" href="${liquipediaSearchUrl}" target="_blank" rel="noopener">Full bracket on Liquipedia ↗</a>`;
  const modalHeaderInner = `
      ${leagueLogoHtml(league, "modal-league-logo")}
      <div>
        <div class="modal-league">${escapeHtml(league?.name || "")}${event?.blockName ? ` · ${escapeHtml(event.blockName)}` : ""}</div>
        <div class="modal-state">${state === "inProgress" ? `<span id="match-live-state">Live</span>` : state === "completed" ? "Final" : startTime ? localTimeLabel(startTime) : ""}${event?.bestOf ? ` · Bo${event.bestOf}` : ""}</div>
      </div>`;
  if (token !== matchPageToken) return;
  const titleTeams = teams.filter((t) => !isTbdPlaceholderTeam(t)).map((t) => t.code || t.name);
  setPageTitle([titleTeams.length === 2 ? titleTeams.join(" vs ") : "", league && league.name].filter(Boolean).join(" · "));
  matchMainEl.innerHTML = `
    <a class="back-link" href="#/">&larr; Back to schedule</a>${SHARE_BTN}
    <div class="modal-header">
      ${
        tournamentHref
          ? `<a class="modal-header-link" href="${tournamentHref}" title="View full tournament">${modalHeaderInner}</a>`
          : modalHeaderInner
      }
    </div>
    <p class="data-freshness" id="match-freshness"></p>
    <div class="match-teams modal-teams">${teams
      .map((t, idx) => {
        const star = t.code ? favoriteStarHtml(favoriteKey(t), "match-team-star") : "";
        const info = teamHtml(t, state === "unstarted");
        const inner = idx === 0 ? `${star}${info}` : `${info}${star}`;
        return t.code ? `<a class="team-link" href="${teamHref(t)}">${inner}</a>` : info;
      })
      .join('<div class="vs">vs</div>')}</div>
    ${state === "inProgress" ? `<div id="game-strip-slot"></div>` : ""}
    ${streamBlockHtml}
    ${
      state === "inProgress"
        ? `<h3>Live In-Game Stats</h3><div id="live-stats-slot"><p class="loading">Loading live stats…</p></div>`
        : ""
    }
    ${state === "inProgress" ? `<div id="live-chance-slot"></div>` : ""}
    <h3>Recent Form <span class="hint">(last 20 results${state === "unstarted" ? "" : " before this match"})</span></h3>
    <div id="recent-form-slot" class="recent-form-grid">${recentFormRowsHtml(teams, eventId)}</div>
    <div id="prediction-slot">${predictionHtml(teams, eventId)}</div>
    <div id="h2h-slot">${headToHeadHtml(teams, eventId)}</div>
    ${bracketLinkHtml}
  `;
  const icsBtn = matchMainEl.querySelector("#match-ics-btn");
  if (icsBtn && event) icsBtn.addEventListener("click", () => downloadIcsForEvent(event));
  if (state === "inProgress" && liveStreamItems.length) wireStreamSection(matchMainEl, liveStreamItems, "live");
  if (state === "completed" && vods.length) wireStreamSection(matchMainEl, vods, "vod");
  if (state === "inProgress") loadCostreamStatuses(matchMainEl, true, teams);
  updateMatchFreshness(eventId, league);
  paintSeriesStatus(detail.games, detail.teams && detail.teams.length === 2 ? detail.teams : teams, eventId);
  if (state === "unstarted" && startTime) startMatchPageCountdown(startTime);
  else stopMatchPageCountdown();
  if (state === "inProgress") {
    const liveGame = pickCurrentLiveGame(detail.games);
    const slot = matchMainEl.querySelector("#live-stats-slot");
    if (slot) {
      if (liveGame && liveGame.state !== "completed") {
        const stats = await getLiveStats(liveGame.id);
        if (token !== matchPageToken) return;
        slot.innerHTML = liveStatsHtml(stats, teams);
        startLiveStatsPolling(eventId, liveGame.id, startTime, teams);
      } else {
        stopLiveStatsExtras();
        slot.innerHTML = liveStatsHtml(null);
      }
    }
  } else {
    stopLiveStatsExtras();
  }
  wireTheatreToggle(matchMainEl);
  if (prevPageState && prevPageState !== state) {
    if (state === "inProgress") {
      showEventToast("Match is live!", "start");
    } else if (state === "completed" && prevPageState === "inProgress") {
      showEventToast("Game complete!", "end");
      playVictoryChime();
    }
  }
  matchPageStreamState = state;
}
function safeDecode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
function getRoute() {
  const hash = window.location.hash.replace(/^#\/?/, "");
  if (hash.startsWith("match/")) {
    return { view: "match", id: safeDecode(hash.slice("match/".length)) };
  }
  if (hash.startsWith("tournament/")) {
    const rest = hash.slice("tournament/".length);
    const [leagueIdRaw, tournamentIdRaw] = rest.split("/");
    return {
      view: "tournament",
      id: safeDecode(leagueIdRaw || ""),
      tournamentId: tournamentIdRaw ? safeDecode(tournamentIdRaw) : null,
    };
  }
  if (hash.startsWith("team/")) {
    const [code, leagueId] = hash.slice("team/".length).split("/");
    return { view: "team", id: safeDecode(code), leagueId: leagueId ? safeDecode(leagueId) : null };
  }
  if (hash === "season/2027" || hash.startsWith("season/2027/")) {
    return { view: "season", slug: hash.split("/")[2] ? safeDecode(hash.split("/")[2]) : null };
  }
  if (hash === "predictions") return { view: "predictions" };
  if (hash === "rankings" || hash.startsWith("rankings/")) return { view: "rankings", slug: safeDecode(hash.slice("rankings/".length)) };
  if (hash === "compare" || hash.startsWith("compare/")) {
    const [codeA, codeB, bestOf] = hash.slice("compare/".length).split("/").map(safeDecode);
    return { view: "compare", codeA, codeB, bestOf: Number(bestOf) };
  }
  return { view: "home" };
}
function setPageTitle(text) {
  document.title = text ? `${text} · lolgg` : "lolgg";
}
const SHARE_BTN = `<button type="button" class="league-pill share-btn">Share</button>`;
document.addEventListener("click", async (ev) => {
  const btn = ev.target && ev.target.closest ? ev.target.closest(".share-btn") : null;
  if (!btn) return;
  const url = window.location.href;
  try {
    if (navigator.share) return await navigator.share({ title: document.title, url });
    await navigator.clipboard.writeText(url);
    showEventToast("Link copied");
  } catch (e) {
    if (!e || e.name !== "AbortError") showEventToast("Couldn't share. Copy the link from the address bar.");
  }
});
function renderHome() {
  stopMatchPagePolling();
  stopTournamentPagePolling();
  matchViewEl.classList.add("hidden");
  matchMainEl.innerHTML = "";
  tournamentViewEl.classList.add("hidden");
  teamViewEl.classList.add("hidden");
  homeViewEl.classList.remove("hidden");
  setPageTitle();
  readHomeState();
  loadActiveTab();
}
const WORLDS_2026_TEAM_LOGO_BASE = "https://static.lolesports.com/teams/";
const WORLDS_2026_QUALIFIED = [
  { id: "100205573495116443", code: "GEN", name: "Gen.G Esports", file: "1773829250929_GENGLOGO_GOLD.png" },
  { id: "98767991853197861", code: "T1", name: "T1", file: "1726801573959_539px-T1_2019_full_allmode.png" },
  { id: "100205573496804586", code: "HLE", name: "Hanwha Life Esports", file: "1631819564399_hle-2021-worlds.png" },
  { id: "100725845018863243", code: "DK", name: "Dplus KIA", file: "1673260049703_DPlusKIALOGO11.png" },
  { id: "99566404856367466", code: "AL", name: "Anyone's Legend", file: "1641199582689_.png" },
  { id: "99566404853854212", code: "BLG", name: "BILIBILI GAMING", file: "1682322954525_Bilibili_Gaming_logo_20211.png" },
  { id: "99566404854685458", code: "TES", name: "TOP ESPORTS", file: "1592592064571_TopEsportsTES-01-FullonDark.png" },
  { id: "99566404848691211", code: "IG", name: "Invictus Gaming", file: "1634762917340_300px-Invictus_Gaming_logo.png" },
  { id: "98767991926151025", code: "G2", name: "G2 Esports", file: "G2-FullonDark.png" },
  { id: "111692118851466302", code: "KC", name: "Karmine Corp", file: "1704714951336_KC.png" },
  { id: "103461966965149786", code: "MKOI", name: "Movistar KOI", file: "1734012609283_MKOI_FullColor_Blue.png" },
  { id: "98767991877340524", code: "C9", name: "Cloud9 Kia", file: "1736924120254_C9Kia_IconBlue_Transparent_2000x2000.png" },
  { id: "98926509885559666", code: "TLAW", name: "Team Liquid Alienware", file: "1769357207762_TLAlienware_Minimal_Bug-White.png" },
  { id: "99566405941863385", code: "LYON", name: "LYON", file: "1743717443673_isotypelyon-03.png" },
  { id: "107700199633958891", code: "CFO", name: "CTBC Flying Oyster", file: "1656307849320_CFO_Logo.png" },
  { id: "107251245690956393", code: "MVK", name: "MVK Esports", file: "1767089709161_White_Logo.png" },
  { id: "113661839307879869", code: "TSW", name: "Team Secret Whales", file: "1774598000328_White_EyeText_600p.png" },
  { id: "109480204628225868", code: "LOS", name: "LOS", file: "1784013312149_LOS-OLaranja.png" },
  { id: "100205576309502431", code: "FUR", name: "FURIA", file: "FURIA---black.png" },
];
function isWorldsLeague(league) {
  const n = ((league && league.name) || "").toLowerCase();
  return n.includes("worlds") || n.includes("world championship");
}
function knownQualifiedTeams(league, tournament) {
  if (!isWorldsLeague(league)) return [];
  const start = tournament && tournament.startDate ? new Date(tournament.startDate) : null;
  if (!start || start.getUTCFullYear() !== 2026) return [];
  return WORLDS_2026_QUALIFIED.map((t) => ({
    id: t.code,
    slug: t.code.toLowerCase(),
    code: t.code,
    name: t.name,
    image: WORLDS_2026_TEAM_LOGO_BASE + t.file,
  }));
}
function extractTeamsFromStandings(standings, providedLookup) {
  if (!standings || !standings.stages) return [];
  const lookup = providedLookup || buildStandingsTeamLookup(standings);
  const byId = new Map();
  for (const stage of standings.stages) {
    for (const section of stage.sections || []) {
      for (const r of section.rankings || []) {
        for (const t of r.teams || []) {
          if (isTbdPlaceholderTeam(t)) continue;
          const key = t.id || t.code || t.name;
          if (key && !byId.has(key)) byId.set(key, t);
        }
      }
      for (const m of section.matches || []) {
        for (const t of m.teams || []) {
          const resolved = resolveMatchTeam(t, lookup) || t;
          if (isTbdPlaceholderTeam(resolved)) continue;
          const key = resolved.id || resolved.code || resolved.name;
          if (key && !byId.has(key)) byId.set(key, resolved);
        }
      }
    }
  }
  return [...byId.values()];
}
function paginatedBlocksHtml(blocksHtml, pageSize, wrapperClass = "") {
  if (!blocksHtml.length) return "";
  const rows = blocksHtml
    .map((html, idx) => `<div class="pg-item${idx >= pageSize ? " pg-hidden" : ""}">${html}</div>`)
    .join("");
  const btn = blocksHtml.length > pageSize ? `<button class="load-more-btn" data-pg-size="${pageSize}">Show more</button>` : "";
  return `<div class="pg-list ${wrapperClass}">${rows}</div>${btn}`;
}
function wirePagination(container) {
  container.querySelectorAll(".load-more-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pageSize = parseInt(btn.dataset.pgSize, 10) || 10;
      const list = btn.previousElementSibling;
      if (!list) return;
      const hidden = list.querySelectorAll(".pg-hidden");
      for (let i = 0; i < Math.min(pageSize, hidden.length); i++) hidden[i].classList.remove("pg-hidden");
      if (list.querySelectorAll(".pg-hidden").length === 0) btn.remove();
    });
  });
}
function teamsGridHtml(teams) {
  if (!teams.length) return `<p class="idle">No team list available yet for this tournament.</p>`;
  return `<div class="teams-grid">${teams
    .map((t) => {
      const inner = `${t.code ? favoriteStarHtml(favoriteKey(t), "team-card-star") : ""}${teamLogoHtml(t)}<div class="team-name">${escapeHtml(t.name || t.code || "TBD")}</div>${t.code && t.name && t.code !== t.name ? `<div class="hint">${escapeHtml(t.code)}</div>` : ""}`;
      return t.code
        ? `<a class="team-card" href="${teamHref(t)}">${inner}</a>`
        : `<div class="team-card">${inner}</div>`;
    })
    .join("")}</div>`;
}

function vodLikelyAvailable(startTime) {
  if (!startTime) return true;
  const ageMs = Date.now() - new Date(startTime).getTime();
  return ageMs < 7 * 24 * 60 * 60 * 1000;
}
function tournamentGameRowHtml(e, actionLabel) {
  const isCompleted = actionLabel === "Watch VOD ↗";
  const teams = e.teams.map((t) => (isCompleted ? t : { ...t, gameWins: null }));
  const label = isCompleted && !vodLikelyAvailable(e.startTime) ? "View match ↗" : actionLabel;
  return `
    <a class="game-row recent-match-row" href="#/match/${encodeURIComponent(e.id)}">
      <div class="match-teams">${teams.map((t) => teamHtml(t)).join('<div class="vs">vs</div>')}</div>
      <div class="match-meta">
        <span class="hint">${e.bestOf ? `Bo${e.bestOf}` : ""}</span>
        <span class="match-time">${localTimeLabel(e.startTime)}</span>
        <span class="watch-link">${label}</span>
      </div>
    </a>`;
}

function tournamentLiveGameRowHtml(e) {
  const teams = e.teams.map((t) => ({ ...t, gameWins: null }));
  return `
    <a class="game-row recent-match-row tournament-live-row" href="#/match/${encodeURIComponent(e.id)}">
      <span class="state-badge inProgress">Live</span>
      <div class="match-teams">${teams.map((t) => teamHtml(t)).join('<div class="vs">vs</div>')}</div>
      <div class="match-meta">
        <span class="hint">${e.bestOf ? `Bo${e.bestOf}` : ""}</span>
        <span class="watch-link">Watch Live ↗</span>
      </div>
    </a>`;
}
async function getLiveEventsForTournament(leagueId, tournament, league) {
  try {
    const events = await getSchedule([leagueId]);
    const range = tournamentRange(tournament);
    const inRange = events.filter((e) => {
      if (e.state !== "inProgress") return false;
      if (!range) return true;
      const t = new Date(e.startTime).getTime();
      return t >= startOfUtcDay(range.start) && t <= endOfUtcDay(range.end);
    });

    const checked = await Promise.all(inRange.map(async (e) => ((await eventIsGenuinelyLive(e)) ? e : null)));
    return checked.filter(Boolean).sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  } catch {
    return [];
  }
}
async function getUpcomingEventsForTournament(leagueId, tournament, league) {
  try {
    const events = await getSchedule([leagueId]);
    const range = tournamentRange(tournament);
    return events
      .filter((e) => {
        if (e.state !== "unstarted") return false;
        if (!range) return true;
        const t = new Date(e.startTime).getTime();
        return t >= startOfUtcDay(range.start) && t <= endOfUtcDay(range.end);
      })
      .sort((a, b) => new Date(a.startTime) - new Date(b.startTime))
      .slice(0, 40);
  } catch {
    return [];
  }
}

async function getAllTournamentBracketEvents(leagueId, tournament, league, recentGames, standings, teamLookup) {
  try {
    const events = await getSchedule([leagueId]);
    const range = tournamentRange(tournament);
    const inRange = range ? events.filter((e) => eventInTournamentWindow(e, range)) : events;
    const byId = new Map(inRange.map((e) => [e.id, e]));

    for (const e of recentGames) byId.set(e.id, e);

    const eventsWithTeamPair = (list, a, b) =>
      list.filter((e) => {
        const codes = (e.teams || []).map((t) => (t.code || "").toUpperCase()).filter(Boolean);
        return codes.includes(a) && codes.includes(b);
      });

    const scheduleSoFar = [...byId.values()];
    for (const e of standingsBracketEvents(standings, teamLookup, league)) {
      const codes = (e.teams || []).map((t) => (t.code || "").toUpperCase()).filter(Boolean);
      const pairMatches = codes.length === 2 ? eventsWithTeamPair(scheduleSoFar, codes[0], codes[1]) : [];
      const target = (e.id && byId.get(e.id)) || (pairMatches.length === 1 ? pairMatches[0] : null);
      if (target) {
        if (isUsefulRoundName(e.blockName) && !isUsefulRoundName(target.blockName)) target.blockName = e.blockName;
        continue;
      }
      if (pairMatches.length) continue;
      byId.set(e.id || `standings:${codes.join("-")}`, e);
    }

    const unresolvedSeenAtTime = new Map();
    for (const e of [...byId.values()]) {
      const isUnresolved = isUnresolvedMatch(e.teams);
      if (!isUnresolved || !e.startTime) continue;
      const key = new Date(e.startTime).getTime();
      const existing = unresolvedSeenAtTime.get(key);
      if (existing === undefined) {
        unresolvedSeenAtTime.set(key, e.id);
      } else if (String(e.id) > String(existing)) {
        byId.delete(e.id);
      } else {
        byId.delete(existing);
        unresolvedSeenAtTime.set(key, e.id);
      }
    }

    const resolvedBlockNames = new Set(
      [...byId.values()]
        .filter((e) => (e.teams || []).some((t) => !isTbdPlaceholderTeam(t)))
        .map((e) => e.blockName || "")
    );
    for (const e of [...byId.values()]) {
      const isUnresolved = isUnresolvedMatch(e.teams);
      if (isUnresolved && resolvedBlockNames.has(e.blockName || "")) {
        byId.delete(e.id);
      }
    }

    return [...byId.values()];
  } catch {
    return recentGames.slice();
  }
}

async function getAllTournamentRecentGames(leagueId, tournament, league, recentGames) {
  try {
    const events = await getSchedule([leagueId]);
    const range = tournamentRange(tournament);
    const inRange = range ? events.filter((e) => eventInTournamentWindow(e, range)) : events;
    const scheduleCompleted = inRange.filter((e) => e.state === "completed");
    const byId = new Map(scheduleCompleted.map((e) => [e.id, e]));

    for (const e of recentGames) byId.set(e.id, e);
    return [...byId.values()];
  } catch {
    return recentGames.slice();
  }
}

function isRegularSeasonBlockName(name) {
  const n = (name || "").toLowerCase().trim();
  if (!n) return false;

  return /^week\s*\d+$/.test(n) || n === "regular season" || n === "groups" || n === "group stage";
}

function teamSlotHtml(t, feederMatch, feederOutcome = "win", hideScore = false, excludeCode = null) {
  const known = t && !isTbdPlaceholderTeam(t);
  if (known) {
    const showScore = !hideScore && t.gameWins !== null && t.gameWins !== undefined;
    return `
      <div class="bracket-match-team ${t.outcome === "win" ? "won" : ""}">
        ${teamLogoHtml(t)}
        <span class="bracket-team-name">${shortTeamLabel(t)}</span>
        <span class="bracket-team-score">${showScore ? t.gameWins : ""}</span>
      </div>`;
  }
  const feederTeams = (feederMatch && feederMatch.teams) || [];

  const feederPick = feederTeams.length === 2
    ? feederTeams.find((ft) => ft.outcome === feederOutcome && (ft.code || ft.name || "").toUpperCase() !== excludeCode)
    : null;
  if (feederPick) {
    return `
      <div class="bracket-match-team bracket-match-team-pending">
        ${teamLogoHtml(feederPick)}
        <span class="bracket-team-name">${shortTeamLabel(feederPick)}</span>
      </div>`;
  }
  if (feederTeams.length === 2 && feederTeams.every((ft) => !isTbdPlaceholderTeam(ft))) {
    const label = `${feederOutcome === "loss" ? "Loser" : "Winner"} of ${shortTeamLabel(feederTeams[0])} vs ${shortTeamLabel(feederTeams[1])}`;
    return `
      <div class="bracket-match-team bracket-match-team-pending">
        <span class="bracket-team-name bracket-team-name-pending">${label}</span>
      </div>`;
  }
  return `
    <div class="bracket-match-team bracket-match-team-pending">
      <span class="bracket-team-name bracket-team-name-pending">TBD</span>
    </div>`;
}

function bracketColumnMatchHtml(event, advanceInfo, feeders, feederOutcome = "win") {
  const stateLabel = event.state === "inProgress" ? "Live" : event.state === "completed" ? "Final" : "";
  const eventTeams = event.teams || [];
  const teamsHtml = eventTeams
    .map((t, idx) => {
      const sibling = eventTeams.find((other, otherIdx) => otherIdx !== idx && other && !isTbdPlaceholderTeam(other));
      const excludeCode = sibling ? (sibling.code || sibling.name || "").toUpperCase() : null;
      let feederForSlot = feeders ? feeders[idx] : null;

      if (feeders && feeders.length === 2 && isTbdPlaceholderTeam(t) && excludeCode) {
        const correctFeeder = feeders.find(
          (f) => f && !(f.teams || []).some((ft) => (ft.code || ft.name || "").toUpperCase() === excludeCode)
        );
        if (correctFeeder) feederForSlot = correctFeeder;
      }
      return teamSlotHtml(t, feederForSlot, feederOutcome, event.state === "unstarted", excludeCode);
    })
    .join("");
  const advanceHtml = advanceInfo
    ? `<div class="bracket-advance">&rarr; ${advanceInfo.opponent ? `vs ${shortTeamLabel(advanceInfo.opponent)} next` : "advances"}</div>`
    : "";
  const metaHtml = `
    <div class="bracket-match-meta">
      ${stateLabel ? `<span class="state-badge ${event.state}">${stateLabel}</span>` : `<span class="match-time">${event.startTime ? bracketTimeLabel(event.startTime) : "Date not announced"}</span>`}
      ${event.bestOf ? `<span class="best-of">Bo${event.bestOf}</span>` : ""}
    </div>
    ${advanceHtml}`;

  return `<a class="bracket-match ${event.state || ""}" href="#/match/${encodeURIComponent(event.id)}">${teamsHtml}${metaHtml}</a>`;
}

function matchWinnerTeam(event) {
  const teams = event.teams || [];
  if (teams.length !== 2) return null;
  return teams.find((t) => t.outcome === "win") || null;
}
function findNextRoundOpponentInfo(winnerTeam, nextColumnEvents) {
  if (!winnerTeam || !nextColumnEvents) return null;
  const key = winnerTeam.code || winnerTeam.name;
  if (!key) return null;
  for (const e of nextColumnEvents) {
    const teams = e.teams || [];
    if (teams.some((t) => (t.code || t.name) === key)) {
      const opponent = teams.find((t) => (t.code || t.name) !== key);
      return { nextEvent: e, opponent };
    }
  }
  return null;
}

function tournamentBracketByBlockHtml(events) {
  const realEvents = events.filter((e) => e.teams && e.teams.length && !isRegularSeasonBlockName(e.blockName));
  if (!realEvents.length) return "";
  const groups = new Map();
  for (const e of realEvents) {
    let key = e.blockName || "Matches";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }

  const timeOrEnd = (e) => (e.startTime ? new Date(e.startTime).getTime() : Infinity);
  const ordered = [...groups.entries()]
    .map(([name, evts]) => {
      const sorted = evts.slice().sort((a, b) => timeOrEnd(a) - timeOrEnd(b));
      return { name, events: sorted, earliest: timeOrEnd(sorted[0]) };
    })
    .sort((a, b) => a.earliest - b.earliest);

  if (ordered.length <= 1 && !realEvents.some((e) => e.fromStandings)) return "";

  const semifinalsGroup = ordered.find((o) => /semifinal/i.test(o.name));
  const grandFinalGroup = ordered.find((o) => o.name === "Grand Final");
  const lastLaneGroup = (lane) => {
    const inLane = ordered.filter((o) => bracketLane(o.name) === lane);
    return inLane.length ? inLane[inLane.length - 1] : null;
  };
  const lastUpperGroup = lastLaneGroup("upper");
  const lastLowerGroup = lastLaneGroup("lower");
  const columnsHtml = ordered
    .map((g, colIdx) => {
      const isSemifinals = /semifinal/i.test(g.name);
      const isFinalsSplit = g.name === "3rd Place Match" || g.name === "Grand Final";
      const isDoubleElimFinal =
        bracketLane(g.name) === "final" && lastUpperGroup && lastLowerGroup && g.events.length === 1;

      const nextEvents = isSemifinals && grandFinalGroup
        ? grandFinalGroup.events
        : colIdx < ordered.length - 1 ? ordered[colIdx + 1].events : null;

      const prevEvents = isFinalsSplit && semifinalsGroup
        ? semifinalsGroup.events
        : colIdx > 0 ? ordered[colIdx - 1].events : null;
      const feedsThisRound = !!prevEvents && prevEvents.length === g.events.length * 2;
      const matchesHtml = g.events
        .map((e, i) => {
          const winner = matchWinnerTeam(e);
          const advanceInfo = winner ? findNextRoundOpponentInfo(winner, nextEvents) : null;
          let feeders = feedsThisRound ? [prevEvents[2 * i] || null, prevEvents[2 * i + 1] || null] : null;

          if (isDoubleElimFinal) {
            feeders = [
              lastUpperGroup.events[lastUpperGroup.events.length - 1] || null,
              lastLowerGroup.events[lastLowerGroup.events.length - 1] || null,
            ];
          }

          const feederOutcome = g.name === "3rd Place Match" ? "loss" : "win";
          return bracketColumnMatchHtml(e, advanceInfo, feeders, feederOutcome);
        })
        .join("");
      const roundNo = g.events.length;
      return {
        lane: bracketLane(g.name),
        html: `<div class="bracket-column">
        <h4 class="bracket-column-title">${escapeHtml(g.name)}</h4>
        <div class="bracket-column-count">${roundNo} ${roundNo === 1 ? "match" : "matches"}</div>
        <div class="bracket-column-matches">${matchesHtml}</div>
      </div>`,
      };
    });

  const lanesPresent = [...new Set(columnsHtml.map((c) => c.lane))];
  const isDoubleElim = lanesPresent.some((l) => l === "upper" || l === "lower") && lanesPresent.length > 1;
  if (!isDoubleElim) {
    return `<div class="bracket-columns">${columnsHtml.map((c) => c.html).join("")}</div>`;
  }

  const impliedUpper = lanesPresent.includes("lower") && !lanesPresent.includes("upper");
  const laneSections = BRACKET_LANE_ORDER.filter((lane) => lanesPresent.includes(lane))
    .map((lane) => {
      const cols = columnsHtml.filter((c) => c.lane === lane);
      const effective = lane === "main" && impliedUpper ? "upper" : lane;
      const hint = BRACKET_LANE_HINTS[effective];
      return `<section class="bracket-lane bracket-lane-${effective}">
        <div class="bracket-lane-header">
          <h4 class="bracket-lane-title">${BRACKET_LANE_LABELS[effective]}</h4>
          ${hint ? `<p class="bracket-lane-hint">${hint}</p>` : ""}
        </div>
        <div class="bracket-columns">${cols.map((c) => c.html).join("")}</div>
      </section>`;
    })
    .join("");

  return `<div class="bracket-board">
    <p class="bracket-legend">Double elimination: a team is only knocked out after losing twice. Winners are highlighted in gold; scroll a row sideways to follow it round by round.</p>
    ${laneSections}
  </div>`;
}

let bracketFollowCode = "";
function bracketCellName(name) {
  const clean = (name || "").trim();
  const m = /^(upper|lower|loser'?s)\s+bracket\s*-\s*(.+)$/i.exec(clean);
  return m ? { lane: /^upper/i.test(m[1]) ? "upper" : "lower", round: m[2].trim() } : { lane: "main", round: clean };
}
function bracketSlotV3Html(t, origin, byStruct, hideScore) {
  if (!isTbdPlaceholderTeam(t)) return teamSlotHtml(t, null, "win", hideScore);
  const feeder = origin && origin.type === "match" ? byStruct.get(origin.structuralId) : null;
  if (!feeder) return teamSlotHtml(t, null);
  const outcome = origin.slot === 2 ? "loss" : "win";
  const feederTeams = feeder.m.teams.map(normalizeTeam);
  if (feederTeams.some((x) => x.outcome === outcome) || !feederTeams.some(isTbdPlaceholderTeam)) {
    return teamSlotHtml(t, { teams: feederTeams }, outcome);
  }
  return `
    <div class="bracket-match-team bracket-match-team-pending">
      <span class="bracket-team-name bracket-team-name-pending">${outcome === "win" ? "Winner" : "Loser"} of ${escapeHtml(feeder.label)}</span>
    </div>`;
}
function bracketMatchV3Html(x, byStruct, eventsById) {
  const ev = eventsById.get(x.m.id) || {};
  const teams = x.m.teams.map(normalizeTeam);
  const state = ev.state || computeEffectiveState(x.m.state, teams);
  const slots = x.m.teams.map((raw, i) => bracketSlotV3Html(teams[i], raw.origin, byStruct, state === "unstarted")).join("");
  const status =
    state === "inProgress"
      ? `<span class="state-badge inProgress">Live</span>`
      : state === "completed"
      ? `<span class="state-badge completed">Final</span>`
      : `<span class="match-time">${ev.startTime ? bracketTimeLabel(ev.startTime) : "Date not announced"}</span>`;
  const codes = teams.filter((t) => !isTbdPlaceholderTeam(t)).map((t) => escapeHtml(t.code || t.name));
  const followed = bracketFollowCode && codes.includes(bracketFollowCode) ? " followed" : "";
  return `<a class="bracket-match ${state}${followed}" data-teams="${codes.join(" ")}" href="#/match/${encodeURIComponent(x.m.id)}">${slots}
    <div class="bracket-match-meta">${status}${ev.bestOf ? `<span class="best-of">Bo${ev.bestOf}</span>` : ""}</div></a>`;
}
function bracketSectionV3Html(title, columns, eventsById, swiss) {
  const items = [];
  columns.forEach((c, col) =>
    (c.cells || []).forEach((cell) => {
      const { lane, round } = bracketCellName(cell.name);
      const prefix = lane === "upper" ? "Upper " : lane === "lower" ? "Lower " : "";
      (cell.matches || []).forEach((m, i) =>
        items.push({ m, lane, round, col, cell, prefix, label: `${prefix}${round}${cell.matches.length > 1 ? ` ${i + 1}` : ""}` })
      );
    })
  );
  if (!items.length) return "";
  const byStruct = new Map(items.map((x) => [x.m.structuralId, x]));
  const hasLower = items.some((x) => x.lane === "lower");
  const groups = new Map();
  for (const x of items) {
    const key = `${x.col}:${x.lane === "lower" ? 2 : 1}`;
    if (!groups.has(key)) groups.set(key, new Map());
    const cells = groups.get(key);
    if (!cells.has(x.cell)) cells.set(x.cell, []);
    cells.get(x.cell).push(x);
  }
  const blocks = [...groups.entries()].map(([key, cells]) => {
    const [col, row] = key.split(":").map(Number);
    const cellsHtml = [...cells.values()]
      .map((list) => {
        const { lane, round } = list[0];
        const tag = lane === "main" ? "" : `<span class="lane-tag ${lane}">${lane === "upper" ? "Upper" : "Lower"}</span>`;
        return `<h4 class="bracket-column-title">${tag}${escapeHtml(round)}</h4>
          <div class="bracket-column-matches">${list.map((x) => bracketMatchV3Html(x, byStruct, eventsById)).join("")}</div>`;
      })
      .join("");
    return `<div class="bracket-column" style="grid-column:${col + 1};grid-row:${row}">${cellsHtml}</div>`;
  });
  const roundNames = columns.map((c, i) => {
    const first = items.find((x) => x.col === i && x.lane !== "lower") || items.find((x) => x.col === i);
    return first ? `${first.prefix}${first.round}` : "";
  });
  const chips = `<div class="bracket-round-chips" role="group" aria-label="Rounds">${roundNames
    .map((r, i) => (r ? `<button type="button" class="league-pill" data-col="${i + 1}">${escapeHtml(r)}</button>` : ""))
    .join("")}</div>`;
  const hint = hasLower
    ? "Double elimination: a team is out after its second loss. Upper bracket on top, lower bracket below."
    : swiss
    ? "Swiss: each round pairs teams with the same record."
    : "";
  return `<section class="bracket-v3-section">
    <h4 class="bracket-lane-title">${escapeHtml(title)}</h4>
    ${hint ? `<p class="bracket-lane-hint">${hint}</p>` : ""}
    ${chips}
    <div class="bracket-grid">${blocks.join("")}</div>
  </section>`;
}
function roundStageColumns(standings, st) {
  if (!/^round \d+$/i.test(st.name || "")) return [];
  const stage = ((standings && standings.stages) || []).find((s) => s.id === st.id);
  const matches = ((stage && stage.sections) || []).flatMap((sec) => sec.matches || []);
  return matches.length ? [{ cells: [{ name: st.name, matches }] }] : [];
}
function bracketV3Html(standingsV3, eventsById, standings) {
  const sections = ((standingsV3 && standingsV3.stages) || []).flatMap((st) =>
    (st.sections || [])
      .map((sec) => ({
        title: sec.name && sec.name !== st.name ? `${st.name}: ${sec.name}` : (st.name || sec.name || "Bracket"),
        swiss: /swiss/i.test(`${st.name} ${sec.name}`),
        columns: (sec.columns || []).length ? sec.columns : roundStageColumns(standings, st),
      }))
      .filter((sec) => sec.columns.length)
  );
  const html = sections.map((sec) => bracketSectionV3Html(sec.title, sec.columns, eventsById, sec.swiss)).join("");
  if (!html) return "";
  const codes = [...new Set([...html.matchAll(/data-teams="([^"]*)"/g)].flatMap((m) => m[1].split(" ")).filter(Boolean))].sort();
  const follow = codes.length
    ? `<label class="bracket-follow-label">Follow a team <select class="bracket-follow"><option value="">All teams</option>${codes
        .map((c) => `<option value="${c}"${c === bracketFollowCode ? " selected" : ""}>${c}</option>`)
        .join("")}</select></label>`
    : "";
  return `<div class="bracket-v3${codes.includes(bracketFollowCode) ? " following" : ""}">${follow}${html}</div>`;
}
document.addEventListener("click", (ev) => {
  const chip = ev.target && ev.target.closest ? ev.target.closest(".bracket-round-chips [data-col]") : null;
  if (!chip) return;
  const grid = chip.closest(".bracket-v3-section").querySelector(".bracket-grid");
  const col = grid && grid.querySelector(`.bracket-column[style*="grid-column:${chip.dataset.col};"]`);
  if (col) grid.scrollTo({ left: col.offsetLeft - grid.offsetLeft, behavior: window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
});
document.addEventListener("change", (ev) => {
  const sel = ev.target && ev.target.closest ? ev.target.closest(".bracket-follow") : null;
  if (!sel) return;
  bracketFollowCode = sel.value;
  const board = sel.closest(".bracket-v3");
  board.classList.toggle("following", !!bracketFollowCode);
  board.querySelectorAll(".bracket-match").forEach((m) => m.classList.toggle("followed", !!bracketFollowCode && (m.dataset.teams || "").split(" ").includes(bracketFollowCode)));
});
function externalBracketFallbackHtml(league, finished) {
  const name = league ? league.name : "";
  const liquipediaUrl = `https://liquipedia.net/leagueoflegends/Special:Search?search=${encodeURIComponent(name)}`;
  const leaguepediaUrl = `https://lol.fandom.com/wiki/Special:Search?search=${encodeURIComponent(name)}`;
  return `
    <p class="idle">${
      finished
        ? "Riot didn't publish a bracket for this tournament. Liquipedia and Leaguepedia may have more:"
        : "Bracket isn't available from our data source yet. It usually fills in once playoffs start. Liquipedia and Leaguepedia tend to have it earlier:"
    }</p>
    <div class="watch-links-row">
      <a class="watch-link" href="${liquipediaUrl}" target="_blank" rel="noopener">Look it up on Liquipedia ↗</a>
      <a class="watch-link" href="${leaguepediaUrl}" target="_blank" rel="noopener">Look it up on Leaguepedia ↗</a>
    </div>
  `;
}

async function buildTournamentContentHtml(leagueId, tournament, league) {
  let standings = null;
  try {
    standings = await getStandings(tournament.id);
  } catch {
  }
  let teamLookup = new Map();
  if (standings) {
    try {
      teamLookup = await buildFullTeamLookup(standings);
    } catch {
    }
  }
  let recentGames = [];
  try {
    const rawRecentGames = await getCompletedEventsForTournament(tournament.id);
    recentGames = await getAllTournamentRecentGames(leagueId, tournament, league, rawRecentGames);
    recentGames = recentGames
      .slice()
      .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))
      .slice(0, 40);
  } catch {
  }
  const upcomingGames = await getUpcomingEventsForTournament(leagueId, tournament, league);
  const liveGames = await getLiveEventsForTournament(leagueId, tournament, league);
  const bracketEvents = await getAllTournamentBracketEvents(leagueId, tournament, league, recentGames, standings, teamLookup);
  const liveGamesHtml = liveGames.length
    ? `<h3>Live Now</h3><div class="games-list">${liveGames.map(tournamentLiveGameRowHtml).join("")}</div>`
    : "";
  const recentGamesHtml = recentGames.length
    ? paginatedBlocksHtml(recentGames.map((e) => tournamentGameRowHtml(e, "Watch VOD ↗")), 10, "games-list")
    : `<p class="idle">No completed games loaded yet for this tournament.</p>`;
  const finished = tournamentStatus(tournament) === "completed" && !upcomingGames.length;
  const upcomingGamesHtml = upcomingGames.length
    ? paginatedBlocksHtml(upcomingGames.map((e) => tournamentGameRowHtml(e, "View match ↗")), 10, "games-list")
    : `<p class="idle">${fetchedAt("/getSchedule", { leagueId }) ? "Riot hasn't listed any upcoming matches for this tournament." : "No upcoming games loaded yet for this tournament."}</p>`;
  const standingsV3 = await getStandingsV3(tournament.id);
  const eventsById = new Map([...bracketEvents, ...recentGames, ...upcomingGames, ...liveGames].map((e) => [e.id, e]));
  const bracketByBlockHtml = bracketV3Html(standingsV3, eventsById, standings) || tournamentBracketByBlockHtml(bracketEvents);

  const bracketSectionHtml = bracketByBlockHtml
    ? `<h3>Bracket</h3>${bracketByBlockHtml}`
    : `<h3>Bracket</h3>${externalBracketFallbackHtml(league, finished)}`;
  const standingsTeams = extractTeamsFromStandings(standings, teamLookup);
  const knownTeams = knownQualifiedTeams(league, tournament);
  const fallbackTeams = standingsTeams.length < knownTeams.length ? knownTeams : [];
  const teams = fallbackTeams.length ? fallbackTeams : standingsTeams;
  const teamsNoteHtml = fallbackTeams.length
    ? `<p class="hint">All ${fallbackTeams.length} qualified teams, from the official Worlds team list.</p>`
    : "";

  const standingsBlockHtml = standingsHtml(standings, teamLookup);
  const standingsSectionHtml = isEwcLeague(league) || (bracketByBlockHtml && !standingsBlockHtml.includes("standings-table"))
    ? ""
    : `<h3>Standings</h3>${standingsBlockHtml}`;
  const officialStreamHtml = await officialStreamLinksHtml(league);
  return `
    <h3>Official Stream</h3>
    <p class="hint">Official channels for this tournament, shown whether live or not. Per-match stream links (once a specific game goes live) show up on that match's own page instead.</p>
    ${officialStreamHtml}
    ${liveGamesHtml}
    <h3>Teams</h3>
    ${teamsNoteHtml}
    ${teams.length || !standings ? teamsGridHtml(teams) : `<p class="idle">Riot hasn't announced the teams for this tournament.</p>`}
    ${finished ? "" : `<h3>Upcoming Games <span class="hint">(format and dates)</span></h3>${upcomingGamesHtml}`}
    ${bracketSectionHtml}
    ${standingsSectionHtml}
    <h3>Recent Games <span class="hint">(VODs)</span></h3>
    ${recentGamesHtml}
  `;
}
let tournamentPagePollTimer = null;
function stopTournamentPagePolling() {
  if (tournamentPagePollTimer) {
    clearInterval(tournamentPagePollTimer);
    tournamentPagePollTimer = null;
  }
}

function tournamentStatus(t, leagueId) {
  if (!t || !t.startDate) return "unknown";
  const now = Date.now();
  if (upcomingTournamentFirstMatchMs(t, leagueId) > now) return "upcoming";
  const start = startOfUtcDay(t.startDate);
  const end = t.endDate ? endOfUtcDay(t.endDate) : start;
  if (now < start) return "upcoming";
  if (now > end) return "completed";
  return "ongoing";
}
function tournamentSwitcherHtml(leagueId, tournaments, league, currentTournamentId) {
  const sorted = (tournaments || []).filter((t) => t.startDate).sort((a, b) => new Date(a.startDate) - new Date(b.startDate));

  if (sorted.length < 2) return "";
  const items = sorted.map((t) => {
    const status = tournamentStatus(t, leagueId);
    const isCurrent = String(t.id) === String(currentTournamentId);
    const statusLabel = status.charAt(0).toUpperCase() + status.slice(1);
    return `<a class="tournament-switcher-pill ${status} ${isCurrent ? "active" : ""}" href="#/tournament/${encodeURIComponent(leagueId)}/${encodeURIComponent(t.id)}">${statusLabel}: ${tournamentDateRangeLabel(t, leagueId)}</a>`;
  });
  return `<div class="tournament-switcher">${items.join("")}</div>`;
}
let tournamentPageToken = 0;
function updateTournamentFreshness(leagueId, tournamentId) {
  setFreshness(tournamentMainEl.querySelector("#tournament-freshness"), [fetchedAt("/getStandings", { tournamentId }), fetchedAt("/getStandingsV3", { tournamentId }), ...scheduleFetchedAt([leagueId])]);
}
async function renderTournamentPage(leagueId, tournamentId) {
  const token = ++tournamentPageToken;
  stopMatchPagePolling();
  stopTournamentPagePolling();
  homeViewEl.classList.add("hidden");
  matchViewEl.classList.add("hidden");
  matchMainEl.innerHTML = "";
  teamViewEl.classList.add("hidden");
  tournamentViewEl.classList.remove("hidden");
  tournamentMainEl.innerHTML = `<a class="back-link" href="#/">&larr; Back to schedule</a><p class="loading">Loading tournament…</p>`;
  setPageTitle();
  window.scrollTo(0, 0);
  const league = allLeagues.find((l) => l.id === leagueId);
  const liquipediaSearchUrl = `https://liquipedia.net/leagueoflegends/Special:Search?search=${encodeURIComponent(league ? league.name : "")}`;
  let tournaments = [];
  try {
    tournaments = await getTournamentsForLeague(leagueId);
  } catch {
  }
  if (token !== tournamentPageToken) return;
  const tournament = (tournamentId && tournaments.find((t) => String(t.id) === String(tournamentId))) || pickDisplayTournament(tournaments);
  if (!tournament) {
    tournamentMainEl.innerHTML = `
      <a class="back-link" href="#/">&larr; Back to schedule</a>
      <div class="modal-header">
        ${leagueLogoHtml(league, "modal-league-logo")}
        <div><div class="modal-league">${escapeHtml(league?.name || "Tournament")}</div></div>
      </div>
      <p class="idle">No tournament data available right now.</p>
      <a class="watch-link" href="${liquipediaSearchUrl}" target="_blank" rel="noopener">Look it up on Liquipedia ↗</a>
    `;
    return;
  }
  const contentHtml = await buildTournamentContentHtml(leagueId, tournament, league);
  if (token !== tournamentPageToken) return;
  const switcherHtml = tournamentSwitcherHtml(leagueId, tournaments, league, tournament.id);
  setPageTitle(league && league.name);
  tournamentMainEl.innerHTML = `
    <a class="back-link" href="#/">&larr; Back to schedule</a>${SHARE_BTN}
    <div class="modal-header">
      ${leagueLogoHtml(league, "modal-league-logo")}
      <div>
        <div class="modal-league">${escapeHtml(league?.name || "Tournament")}</div>
        <div class="modal-state">${league && is2027(tournament) ? `${escapeHtml(seasonSplitName(league, tournament))} · ` : ""}${tournamentDateRangeLabel(tournament, leagueId)}</div>
      </div>
    </div>
    <p class="data-freshness" id="tournament-freshness"></p>
    ${switcherHtml}
    <div id="tournament-content-slot">${contentHtml}</div>
  `;
  wirePagination(tournamentMainEl);
  updateTournamentFreshness(leagueId, tournament.id);

  tournamentPagePollTimer = setInterval(async () => {
    const r = getRoute();
    if (token !== tournamentPageToken || !(r.view === "tournament" && r.id === leagueId && (r.tournamentId || "") === (tournamentId || ""))) {
      stopTournamentPagePolling();
      return;
    }
    const slot = tournamentMainEl.querySelector("#tournament-content-slot");
    if (!slot) return;
    try {
      const html = await buildTournamentContentHtml(leagueId, tournament, league);
      if (token !== tournamentPageToken) return;
      slot.innerHTML = html;
      wirePagination(tournamentMainEl);
      updateTournamentFreshness(leagueId, tournament.id);
    } catch {
    }
  }, 30 * 1000);
}
function recentGamesForTeam(team, n = 60) {
  return scheduleCache
    .filter((e) => e.state === "completed" && e.teams.some((t) => isTeam(t, team)))
    .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))
    .slice(0, n)
    .map((e) => ({
      event: e,
      self: e.teams.find((t) => isTeam(t, team)),
      opponent: e.teams.find((t) => !isTeam(t, team)),
    }));
}
function teamRecentGamesHtml(team) {
  const games = recentGamesForTeam(team, 60);
  if (!games.length) return `<p class="idle">No completed games loaded yet for this team.</p>`;
  const rows = games.map(({ event, self, opponent }) => {
    const opponentTeam = opponent || { name: "TBD", code: null, image: null, gameWins: null, outcome: null };
    return `
    <a class="game-row recent-match-row" href="#/match/${encodeURIComponent(event.id)}">
      ${formPipHtml(self.outcome)}
      <div class="match-teams">${teamHtml(self)}<div class="vs">vs</div>${teamHtml(opponentTeam)}</div>
      <div class="match-meta">
        <span class="hint">${event.bestOf ? `Bo${event.bestOf}` : ""}</span>
        <span class="match-time">${localTimeLabel(event.startTime)}</span>
        <span class="watch-link">${vodLikelyAvailable(event.startTime) ? "Watch VOD ↗" : "View match ↗"}</span>
      </div>
    </a>`;
  });
  return paginatedBlocksHtml(rows, 10, "games-list");
}
const SEASON_2027_SOURCE = { url: "https://lolesports.com/en-GB/news/lol-esports-2027-and-beyond", title: "LoL Esports 2027 and Beyond", date: "13 November 2026" };
const SEASON_2027_EVENTS = [
  { slug: "first-stand", leagueSlug: "first_stand", name: "First Stand: All In", places: ["China"], note: "Riot says the format, qualification process and more event details come in January." },
  { slug: "msi", leagueSlug: "msi", name: "MSI", places: ["Feria de Valencia in Valencia, Spain"], note: "Riot says dates and tickets will be shared in the coming months." },
  {
    slug: "worlds",
    leagueSlug: "worlds",
    name: "Worlds",
    places: ["Swiss Stage: Nagoya, Japan", "Quarterfinals & Semifinals: Suwon Convention Center, Suwon, South Korea", "Worlds Final: Seoul Arena, Seoul, South Korea"],
    note: "Riot is evaluating whether the Demacia Cup could replace the Play-In Stage. No decision has been made.",
  },
];
function is2027(t) {
  return String(t.startDate || "").startsWith("2027") || /_2027$/.test(t.slug);
}
function seasonSplitName(league, t) {
  const leagueWords = String(league.slug || "").split(/[-_]/);
  const words = String(t.slug || "").replace(/_?2027$/, "").split("_").filter((w) => w && !leagueWords.includes(w));
  return words.length ? `${words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")} 2027` : "2027";
}
function seasonSourceHtml() {
  return `<a class="watch-link" href="${SEASON_2027_SOURCE.url}" target="_blank" rel="noopener">Source: ${escapeHtml(SEASON_2027_SOURCE.title)}, LoL Esports, ${SEASON_2027_SOURCE.date} ↗</a>`;
}
function seasonCardHtml(href, league, name, dates, region = "") {
  return `<a class="tournament-card" href="${href}">${leagueLogoHtml(league, "tournament-card-logo")}<div class="tournament-card-name">${escapeHtml(name)}</div><div class="tournament-card-dates hint">${dates}</div>${region ? `<div class="tournament-card-dates hint">${escapeHtml(region)}</div>` : ""}</a>`;
}
function openInfoPage(loadingText) {
  stopMatchPagePolling();
  stopTournamentPagePolling();
  homeViewEl.classList.add("hidden");
  matchViewEl.classList.add("hidden");
  matchMainEl.innerHTML = "";
  teamViewEl.classList.add("hidden");
  tournamentViewEl.classList.remove("hidden");
  tournamentMainEl.innerHTML = `<a class="back-link" href="#/">&larr; Back to schedule</a><p class="loading">${loadingText}</p>`;
  window.scrollTo(0, 0);
  return ++tournamentPageToken;
}
async function renderSeasonPage(slug) {
  const token = openInfoPage("Loading the 2027 season…");
  if (slug) {
    const ev = SEASON_2027_EVENTS.find((e) => e.slug === slug);
    const league = ev && allLeagues.find((l) => l.slug === ev.leagueSlug);
    const t = league ? (await getTournamentsForLeague(league.id)).find(is2027) : null;
    if (token !== tournamentPageToken) return;
    if (t) {
      location.replace(`#/tournament/${encodeURIComponent(league.id)}/${encodeURIComponent(t.id)}`);
      return;
    }
    setPageTitle(ev ? `${ev.name} 2027` : "2027 season");
    tournamentMainEl.innerHTML = ev
      ? `<a class="back-link" href="#/season/2027">&larr; 2027 season</a>
        <div class="modal-header">
          ${leagueLogoHtml(league, "modal-league-logo")}
          <div>
            <div class="modal-league">${escapeHtml(ev.name)} 2027</div>
            <div class="modal-state">2027 schedule not yet announced</div>
          </div>
        </div>
        <h3>Where</h3>
        <ul class="season-places">${ev.places.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>
        <h3>Schedule</h3>
        <p class="idle">2027 schedule not yet announced. ${escapeHtml(ev.note)}</p>
        ${seasonSourceHtml()}`
      : `<a class="back-link" href="#/season/2027">&larr; 2027 season</a><p class="idle">There is no 2027 page here.</p>`;
    return;
  }
  const leagues = allLeagues.filter((l) => !/tft/i.test(l.name));
  const lists = await Promise.all(leagues.map(async (league) => ({ league, splits: (await getTournamentsForLeague(league.id)).filter(is2027) })));
  await getSchedule(lists.filter((x) => x.splits.length).map((x) => x.league.id)).catch(() => []);
  if (token !== tournamentPageToken) return;
  const eventSlugs = SEASON_2027_EVENTS.map((e) => e.leagueSlug);
  const eventsHtml = SEASON_2027_EVENTS.map((ev) => {
    const found = lists.find((x) => x.league.slug === ev.leagueSlug);
    const t = found && found.splits.sort((a, b) => new Date(a.startDate) - new Date(b.startDate))[0];
    return t
      ? seasonCardHtml(`#/tournament/${encodeURIComponent(found.league.id)}/${encodeURIComponent(t.id)}`, found.league, `${ev.name} 2027`, tournamentDateRangeLabel(t, found.league.id))
      : seasonCardHtml(`#/season/2027/${ev.slug}`, found && found.league, `${ev.name} 2027`, "2027 schedule not yet announced");
  }).join("");
  const splits = lists
    .filter((x) => !eventSlugs.includes(x.league.slug))
    .flatMap(({ league, splits }) => splits.map((t) => ({ league, t, startMs: t.startDate ? upcomingTournamentFirstMatchMs(t, league.id) || Date.parse(t.startDate) : Number.MAX_SAFE_INTEGER })))
    .sort((a, b) => a.startMs - b.startMs);
  const splitsHtml = splits.length
    ? `<div class="tournaments-grid">${splits
        .map(({ league, t }) => seasonCardHtml(`#/tournament/${encodeURIComponent(league.id)}/${encodeURIComponent(t.id)}`, league, `${league.name} ${seasonSplitName(league, t)}`, tournamentDateRangeLabel(t, league.id), league.region))
        .join("")}</div>`
    : leagues.some((l) => fetchedAt("/getTournamentsForLeague", { leagueId: l.id }))
    ? `<p class="idle">No league has a 2027 split in Riot's data yet.</p>`
    : `<p class="idle">Couldn't load Riot's 2027 league splits right now.</p>`;
  setPageTitle("2027 season");
  tournamentMainEl.innerHTML = `
    <a class="back-link" href="#/">&larr; Back to schedule</a>
    <div class="modal-header">
      <div>
        <div class="modal-league">2027 season</div>
        <div class="modal-state">International events from Riot's announcement, league splits from Riot's data</div>
      </div>
    </div>
    <p class="data-freshness" id="tournament-freshness"></p>
    <h3>International events</h3>
    <div class="tournaments-grid">${eventsHtml}</div>
    <h3>League splits</h3>
    ${splitsHtml}
    <p class="hint">Regional leagues publish their 2027 schedules one by one, and each appears here once Riot lists it. Riot says that First Stand: All In will change how Split 1 looks across regional leagues.</p>
    ${seasonSourceHtml()}`;
  setFreshness(tournamentMainEl.querySelector("#tournament-freshness"), leagues.map((l) => fetchedAt("/getTournamentsForLeague", { leagueId: l.id })));
}
async function loadFullHistory() {
  const ids = curatedLeagues.map((l) => l.id);
  await getSchedule(ids);
  await Promise.all(ids.map((id) => historyLoading.get(id)));
  await getSchedule(ids);
}
const RANKING_ACTIVE_MS = 180 * 24 * 60 * 60 * 1000;
const RANKING_MIN_MATCHES = 10;
function powerRankings() {
  const { teams, regionRatings } = replayRatings(Infinity);
  const year = new Date(Date.now()).getUTCFullYear();
  const rows = teams
    .filter((r) => curatedLeagues.some((l) => l.id === r.homeLeagueId))
    .filter((r) => [...r.leagues.values()].reduce((sum, n) => sum + n, 0) >= RANKING_MIN_MATCHES)
    .filter((r) => Date.now() - new Date(r.lastPlayed).getTime() < RANKING_ACTIVE_MS);
  for (const r of rows) {
    startYearFor(r, year);
    r.points = ratingPoints(r, r.homeLeagueId, regionRatings);
  }
  return rows.sort((a, b) => b.points - a.points).map((r, i) => ({ ...r, rank: i + 1 }));
}
function rankingTableHtml(rows, rankOf) {
  const body = rows.map((r) => {
    const league = curatedLeagues.find((l) => l.id === r.homeLeagueId);
    const { team } = r;
    return `
    <tr>
      <td class="standings-rank">${rankOf(r)}</td>
      <td class="standings-team-cell"><a class="standings-team-link" href="${teamHref(team)}">${teamLogoHtml(team)}<span class="standings-team-name">${escapeHtml(team.name || team.code)}</span></a></td>
      <td>${escapeHtml(league.name)}</td>
      <td class="standings-record">${recordText(recentWinRate(team, 20))}</td>
      <td class="standings-record rating-points">${r.points}</td>
    </tr>`;
  });
  return `<table class="standings-table"><thead><tr><th>#</th><th>Team</th><th>League</th><th class="standings-th-record">Last 20</th><th class="standings-th-record">Rating</th></tr></thead><tbody>${body.join("")}</tbody></table>`;
}
async function renderRankingsPage(slug) {
  const token = openInfoPage("Loading every result…");
  setPageTitle("Power rankings");
  await loadFullHistory();
  if (token !== tournamentPageToken) return;
  const all = powerRankings();
  const leagues = curatedLeagues.filter((l) => all.some((r) => r.homeLeagueId === l.id)).sort((a, b) => a.name.localeCompare(b.name));
  tournamentMainEl.innerHTML = `
    <a class="back-link" href="#/">&larr; Back to schedule</a>${SHARE_BTN}
    <div class="modal-header"><div>
      <div class="modal-league">Power rankings</div>
      <div class="modal-state">Teams that played in the last 180 days, rated by lolgg from Riot's results</div>
    </div></div>
    <p class="data-freshness" id="tournament-freshness"></p>
    ${
      all.length
        ? `<div class="page-controls" id="ranking-leagues" role="group" aria-label="League">${[{ slug: "", name: "All" }, ...leagues].map((l) => `<button type="button" class="league-pill" data-slug="${escapeHtml(l.slug)}">${escapeHtml(l.name)}</button>`).join("")}<a class="league-pill" href="#/compare">Compare two teams</a></div><div id="ranking-table"></div>`
        : `<p class="idle">Couldn't load enough results to rank teams right now.</p>`
    }
    <p class="hint">Beating a strong team earns more points than beating a weak one. International matches also move the whole region, so a rating can change without playing. A team rated 100 points higher has about a 64% chance to win a single game. Roster changes are not counted, so a team with new players starts from its old results. This is lolgg's own rating, not an official Riot ranking.</p>
    <a class="watch-link" href="#/predictions">How often is the estimate right?</a>`;
  setFreshness(tournamentMainEl.querySelector("#tournament-freshness"), scheduleFetchedAt(curatedLeagues.map((l) => l.id)));
  const pills = tournamentMainEl.querySelector("#ranking-leagues");
  if (!pills) return;
  const show = (wanted) => {
    const league = leagues.find((l) => l.slug === wanted);
    const rows = league ? all.filter((r) => r.homeLeagueId === league.id) : all;
    tournamentMainEl.querySelector("#ranking-table").innerHTML = rankingTableHtml(rows, (r) => rows.indexOf(r) + 1);
    for (const btn of pills.querySelectorAll("button")) setPressed(btn, btn.dataset.slug === (league ? league.slug : ""));
    setPageTitle(league ? `${league.name} power rankings` : "Power rankings");
  };
  pills.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button");
    if (!btn) return;
    history.replaceState(null, "", btn.dataset.slug ? `#/rankings/${encodeURIComponent(btn.dataset.slug)}` : "#/rankings");
    show(btn.dataset.slug);
  });
  show(slug);
}
const COMPARE_FORMATS = [1, 3, 5];
async function renderComparePage(wanted) {
  const token = openInfoPage("Loading every result…");
  setPageTitle("Compare teams");
  await loadFullHistory();
  if (token !== tournamentPageToken) return;
  const all = powerRankings();
  if (all.length < 2) {
    tournamentMainEl.innerHTML = `<a class="back-link" href="#/">&larr; Back to schedule</a><p class="idle">Couldn't load enough results to compare teams right now.</p>`;
    return;
  }
  const byCode = (code) => all.find((r) => r.team.code === code);
  let a = byCode(wanted.codeA) || all.find((r) => r.team.code !== wanted.codeB);
  let b = byCode(wanted.codeB);
  if (!b || b === a) b = all.find((r) => r !== a);
  let bestOf = COMPARE_FORMATS.includes(wanted.bestOf) ? wanted.bestOf : 3;
  const leagues = curatedLeagues.filter((l) => all.some((r) => r.homeLeagueId === l.id)).sort((x, y) => x.name.localeCompare(y.name));
  const teamOptions = (selected) =>
    leagues
      .map((l) => {
        const teams = all.filter((r) => r.homeLeagueId === l.id).sort((x, y) => x.team.name.localeCompare(y.team.name));
        return `<optgroup label="${escapeHtml(l.name)}">${teams.map((r) => `<option value="${escapeHtml(r.team.code)}"${r === selected ? " selected" : ""}>${escapeHtml(r.team.name)}</option>`).join("")}</optgroup>`;
      })
      .join("");
  tournamentMainEl.innerHTML = `
    <a class="back-link" href="#/rankings">&larr; Power rankings</a>${SHARE_BTN}
    <div class="modal-header"><div>
      <div class="modal-league">Compare two teams</div>
      <div class="modal-state">Who would win if they played today, from Riot's results</div>
    </div></div>
    <p class="data-freshness" id="tournament-freshness"></p>
    <div class="page-controls">
      <select id="compare-a" class="tz-select" aria-label="First team">${teamOptions(a)}</select>
      <span class="vs">vs</span>
      <select id="compare-b" class="tz-select" aria-label="Second team">${teamOptions(b)}</select>
      <select id="compare-format" class="tz-select" aria-label="Format">${COMPARE_FORMATS.map((n) => `<option value="${n}"${n === bestOf ? " selected" : ""}>Best of ${n}</option>`).join("")}</select>
    </div>
    <div id="compare-result"></div>`;
  setFreshness(tournamentMainEl.querySelector("#tournament-freshness"), scheduleFetchedAt(curatedLeagues.map((l) => l.id)));
  const [selectA, selectB, selectFormat] = ["#compare-a", "#compare-b", "#compare-format"].map((id) => tournamentMainEl.querySelector(id));
  const show = () => {
    const teams = [a.team, b.team];
    setPageTitle(`${a.team.code} vs ${b.team.code} comparison`);
    tournamentMainEl.querySelector("#compare-result").innerHTML = `
      ${rankingTableHtml([a, b], (r) => r.rank)}
      <div id="prediction-slot">${predictionHtml(teams, null, bestOf)}</div>
      <h3>Recent Form <span class="hint">(last 20 results)</span></h3>
      <div class="recent-form-grid">${recentFormRowsHtml(teams, null)}</div>
      <div id="h2h-slot">${headToHeadHtml(teams, null)}</div>`;
  };
  tournamentMainEl.querySelector(".page-controls").addEventListener("change", (ev) => {
    const [oldA, oldB] = [a, b];
    a = byCode(selectA.value);
    b = byCode(selectB.value);
    if (a === b) {
      if (ev.target === selectA) b = oldA;
      else a = oldB;
    }
    selectA.value = a.team.code;
    selectB.value = b.team.code;
    bestOf = Number(selectFormat.value);
    history.replaceState(null, "", `#/compare/${encodeURIComponent(a.team.code)}/${encodeURIComponent(b.team.code)}/${bestOf}`);
    show();
  });
  show();
}
function ratingHistoryHtml(points, width) {
  const height = 200;
  const left = 40;
  const right = 48;
  const top = 12;
  const bottom = 24;
  const times = points.map((p) => p.time);
  const values = points.map((p) => p.points);
  const [t0, t1] = [Math.min(...times), Math.max(...times)];
  const low = Math.floor((Math.min(...values) - 20) / 100) * 100;
  const high = Math.ceil((Math.max(...values) + 20) / 100) * 100;
  const step = high - low > 500 ? 200 : 100;
  const x = (t) => left + ((t - t0) / (t1 - t0 || 1)) * (width - left - right);
  const y = (v) => top + ((high - v) / (high - low)) * (height - top - bottom);
  const gridHtml = Array.from({ length: Math.floor((high - low) / step) + 1 }, (_, i) => low + i * step)
    .map((v) => `<line class="chart-grid" x1="${left}" x2="${width - right}" y1="${y(v)}" y2="${y(v)}"/><text class="chart-label" x="${left - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`)
    .join("");
  const years = [];
  for (let year = new Date(t0).getUTCFullYear(); year <= new Date(t1).getUTCFullYear(); year++) {
    const from = Math.max(Date.UTC(year, 0, 1), t0);
    const to = Math.min(Date.UTC(year + 1, 0, 1), t1);
    if (x(to) - x(from) < 30) continue;
    years.push(`<text class="chart-label" x="${(x(from) + x(to)) / 2}" y="${height - 6}" text-anchor="middle">${year}</text>${from > t0 ? `<line class="chart-grid" x1="${x(from)}" x2="${x(from)}" y1="${top}" y2="${height - bottom}"/>` : ""}`);
  }
  const last = points[points.length - 1];
  return `<div class="rating-chart">
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Rating from ${values[0]} to ${last.points}, highest ${Math.max(...values)}, lowest ${Math.min(...values)}">
      ${gridHtml}${years.join("")}
      <polyline class="chart-line" points="${points.map((p) => `${x(p.time).toFixed(1)},${y(p.points).toFixed(1)}`).join(" ")}"/>
      <circle class="chart-dot" cx="${x(last.time)}" cy="${y(last.points)}" r="4"/>
      <text class="chart-value" x="${x(last.time) + 8}" y="${y(last.points) + 4}">${last.points}</text>
      <line class="chart-cursor" y1="${top}" y2="${height - bottom}" visibility="hidden"/>
      <circle class="chart-dot chart-cursor-dot" r="4" visibility="hidden"/>
    </svg>
    <div class="chart-tooltip hidden"></div>
  </div>`;
}
function wireRatingHistory(slot, points, width, team) {
  const svg = slot.querySelector("svg");
  const tooltip = slot.querySelector(".chart-tooltip");
  const cursor = slot.querySelector(".chart-cursor");
  const dot = slot.querySelector(".chart-cursor-dot");
  const spots = slot.querySelector(".chart-line").getAttribute("points").split(" ").map((pair) => pair.split(",").map(Number));
  const hide = () => {
    tooltip.classList.add("hidden");
    cursor.setAttribute("visibility", "hidden");
    dot.setAttribute("visibility", "hidden");
  };
  svg.addEventListener("pointermove", (ev) => {
    const box = svg.getBoundingClientRect();
    const at = ((ev.clientX - box.left) / box.width) * width;
    let nearest = 0;
    spots.forEach(([sx], i) => {
      if (Math.abs(sx - at) < Math.abs(spots[nearest][0] - at)) nearest = i;
    });
    const [sx, sy] = spots[nearest];
    const { event, points: value, time } = points[nearest];
    cursor.setAttribute("x1", sx);
    cursor.setAttribute("x2", sx);
    dot.setAttribute("cx", sx);
    dot.setAttribute("cy", sy);
    cursor.setAttribute("visibility", "visible");
    dot.setAttribute("visibility", "visible");
    const self = event && event.teams.find((t) => isTeam(t, team));
    const other = event && event.teams.find((t) => t !== self);
    tooltip.innerHTML = `<strong>${value}</strong> ${escapeHtml(new Date(time).toLocaleDateString(TEXT_LOCALE, { month: "short", day: "numeric", year: "numeric", timeZone: getActiveTimeZone() }))}${event ? `<br>${escapeHtml(`${self.code} ${self.gameWins || 0}-${other.gameWins || 0} ${other.code}`)}` : "<br>Rating today"}`;
    tooltip.classList.remove("hidden");
    const half = tooltip.offsetWidth / 2;
    tooltip.style.left = `${Math.min(box.width - half, Math.max(half, (sx / width) * box.width))}px`;
  });
  svg.addEventListener("pointerleave", hide);
}
function monthlyRatings(points) {
  const byMonth = new Map();
  for (const p of points) byMonth.set(new Date(p.time).toLocaleDateString(TEXT_LOCALE, { month: "short", year: "numeric", timeZone: "UTC" }), p.points);
  return [...byMonth].reverse();
}
async function paintRatingHistory(team, left) {
  await loadFullHistory();
  const slot = teamMainEl.querySelector("#rating-slot");
  if (left() || !slot) return;
  const { teams, regionRatings } = replayRatings(Infinity);
  const rating = teams.find((r) => isTeam(r.team, team));
  if (!rating || rating.history.length < RANKING_MIN_MATCHES || !curatedLeagues.some((l) => l.id === rating.homeLeagueId)) return;
  const points = [...rating.history];
  startYearFor(rating, new Date(Date.now()).getUTCFullYear());
  const today = ratingPoints(rating, rating.homeLeagueId, regionRatings);
  if (today !== points[points.length - 1].points) points.push({ time: Date.now(), points: today, event: null });
  const ranked = powerRankings();
  const row = ranked.find((r) => isTeam(r.team, team));
  const width = slot.clientWidth || 640;
  slot.innerHTML = `
    <h3>Rating history <span class="hint">(after each match)</span></h3>
    ${row ? `<p class="prediction-basis">Rated ${row.points}, number ${row.rank} of ${ranked.length} in the <a href="#/rankings">power rankings</a>. <a href="#/compare/${encodeURIComponent(team.code)}">Compare with another team</a></p>` : ""}
    ${ratingHistoryHtml(points, width)}
    <details class="chart-table"><summary>Show as a table</summary><table class="standings-table"><thead><tr><th>Month</th><th class="standings-th-record">Rating at the end</th></tr></thead><tbody>${monthlyRatings(points).map(([month, value]) => `<tr><td>${month}</td><td class="standings-record rating-points">${value}</td></tr>`).join("")}</tbody></table></details>`;
  wireRatingHistory(slot, points, width, team);
}
const RECORD_WINDOW_MS = 365 * 24 * 60 * 60 * 1000;
const ESTIMATE_LAUNCH = "2026-12-24T06:25:00Z";
function predictionRecord() {
  const curatedIds = new Set(curatedLeagues.map((l) => l.id));
  const picks = [];
  replayRatings(Infinity, (event, ratingGap) => {
    if (ratingGap === null || !curatedIds.has(event.league.id) || !event.teams.some((t) => t.outcome === "win")) return;
    const pctA = estimatePct(ratingGap, event.bestOf);
    if (pctA === 50) return;
    const favorite = event.teams[pctA > 50 ? 0 : 1];
    picks.push({ event, favorite, pct: Math.max(pctA, 100 - pctA), right: favorite.outcome === "win" });
  });
  return picks;
}
function pickSummaryRowHtml(label, picks) {
  const right = picks.filter((p) => p.right).length;
  return `<tr><td>${label}</td><td class="standings-record">${picks.length}</td><td class="standings-record">${right}</td><td class="standings-record rating-points">${picks.length ? `${((right / picks.length) * 100).toFixed(1)}%` : "No matches yet"}</td></tr>`;
}
function pickTableHtml(firstColumn, rows) {
  return `<table class="standings-table"><thead><tr><th>${firstColumn}</th><th class="standings-th-record">Matches</th><th class="standings-th-record">Right</th><th class="standings-th-record">Share</th></tr></thead><tbody>${rows.map(([label, picks]) => pickSummaryRowHtml(label, picks)).join("")}</tbody></table>`;
}
async function renderPredictionsPage() {
  const token = openInfoPage("Checking the estimate against every result…");
  setPageTitle("Prediction track record");
  await loadFullHistory();
  if (token !== tournamentPageToken) return;
  const picks = predictionRecord();
  const yearOf = (p) => new Date(p.event.startTime).getUTCFullYear();
  const newest = picks.length ? new Date(picks[picks.length - 1].event.startTime).getTime() : 0;
  const years = [...new Set(picks.map(yearOf))].sort((a, b) => b - a);
  const latest = picks.filter((p) => newest - new Date(p.event.startTime).getTime() < RECORD_WINDOW_MS);
  const live = picks.filter((p) => new Date(p.event.startTime) >= new Date(ESTIMATE_LAUNCH));
  const bands = [[51, 59], [60, 69], [70, 79], [80, 92]].map(([low, high]) => [`${low}% to ${high}%`, latest.filter((p) => p.pct >= low && p.pct <= high)]);
  const leagues = curatedLeagues.map((l) => [escapeHtml(l.name), latest.filter((p) => p.event.league.id === l.id)]).filter(([, list]) => list.length).sort((a, b) => b[1].length - a[1].length);
  const recentHtml = picks.slice(-20).reverse().map(({ event, favorite, pct, right }) => `
      <a class="game-row recent-match-row" href="#/match/${encodeURIComponent(event.id)}">
        ${leagueLogoHtml(event.league, "recent-match-league-logo")}
        <div class="match-teams">${event.teams.map((t) => teamHtml(t)).join('<div class="vs">vs</div>')}</div>
        <div class="match-meta">
          <span>${escapeHtml(favorite.code || favorite.name)} ${pct}%</span>
          <span class="hint">${right ? "Right" : "Wrong"}</span>
          <span class="match-time">${localTimeLabel(event.startTime)}</span>
        </div>
      </a>`).join("");
  tournamentMainEl.innerHTML = `
    <a class="back-link" href="#/">&larr; Back to schedule</a>${SHARE_BTN}
    <div class="modal-header"><div>
      <div class="modal-league">Prediction track record</div>
      <div class="modal-state">How often the form estimate's favorite won</div>
    </div></div>
    <p class="data-freshness" id="tournament-freshness"></p>
    ${
      picks.length
        ? `<h3>Overall</h3>
    ${pickTableHtml("Period", [["Since launch, Dec 24, 2026", live], ...years.map((y) => [y, picks.filter((p) => yearOf(p) === y)])])}
    <p class="hint">Each estimate uses only results from before that match. The formula was finished on Dec 24, 2026 with earlier results in view, so matches before that date are a test on past results, not predictions made at the time. "Since launch" is the fair score.</p>
    <h3>By confidence <span class="hint">(last 12 months played)</span></h3>
    ${pickTableHtml("Favorite's chance", bands)}
    <p class="hint">If the estimate is honest, the share on the right should fall inside the range on the left.</p>
    <h3>By league <span class="hint">(last 12 months played)</span></h3>
    ${pickTableHtml("League", leagues)}
    <h3>Latest matches</h3>
    <div class="games-list prediction-log">${recentHtml}</div>
    <p class="hint">Matches rated exactly 50% have no favorite and are left out.</p>`
        : `<p class="idle">Couldn't load enough results to check the estimate right now.</p>`
    }
    <a class="watch-link" href="#/rankings">Power rankings</a>`;
  setFreshness(tournamentMainEl.querySelector("#tournament-freshness"), scheduleFetchedAt(curatedLeagues.map((l) => l.id)));
}
let teamPageToken = 0;
const ROSTER_SEASON = "2027";
const ROLE_LABELS = { top: "Top", jungle: "Jungle", mid: "Mid", bottom: "Bot", support: "Support" };
const PLACEHOLDER_PHOTO = /default-headshot|silhouette|download|placeholder|noplayer|pobrane/i;
async function lastLineup(team, teamId, season) {
  const [last] = scheduleCache
    .filter((e) => e.state === "completed" && e.startTime >= season && e.teams.some((t) => isTeam(t, team)))
    .sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
  const detail = last ? await getEventDetails(last.id).catch(() => null) : null;
  const game = detail && detail.games.filter((g) => g.state === "completed").pop();
  if (!game) return null;
  const meta = await cached(`lineup:${game.id}`, 6 * 60 * 60 * 1000, async () => (await (await fetch(`${LIVESTATS_BASE}/window/${game.id}`)).json()).gameMetadata).catch(() => null);
  const side = meta && [meta.blueTeamMetadata, meta.redTeamMetadata].find((m) => m.esportsTeamId === teamId);
  return side ? { startTime: last.startTime, players: buildSortedRoster(side) } : null;
}
function playerCardHtml(p) {
  const photo = PLACEHOLDER_PHOTO.test(p.image) ? "" : safeImageUrl(p.image);
  const realName = `${p.firstName || ""} ${p.lastName || ""}`.replace(/\s+/g, " ").trim();
  return `<div class="player-card">
    ${photo ? `<img src="https://am-a.akamaihd.net/image?resize=160:&amp;f=${encodeURIComponent(p.image)}" data-original="${photo}" alt="" loading="lazy" onerror="this.onerror=null;this.src=this.dataset.original;" />` : ""}
    <div><div class="player-name">${escapeHtml(p.summonerName.trim())}</div>${realName ? `<div class="hint">${escapeHtml(realName)}</div>` : ""}</div>
  </div>`;
}
function playersByRoleHtml(players) {
  const roles = [...Object.keys(ROLE_LABELS), "none"].map((role) => [role, players.filter((p) => (ROLE_LABELS[p.role] ? p.role : "none") === role)]);
  return `<div class="lineup">${roles
    .filter(([, list]) => list.length)
    .map(([role, list]) => `<div class="lineup-role">${ROLE_LABELS[role] || "Role not listed"}</div><div class="lineup-players">${list.map(playerCardHtml).join("")}</div>`)
    .join("")}</div>`;
}
function lineupHtml(teamCode, details, lineup) {
  if (!details) return `<h3>Lineup</h3><p class="idle">Couldn't load Riot's player list right now.</p>`;
  const day = (when) => new Date(when).toLocaleDateString(TEXT_LOCALE, { month: "short", day: "numeric", year: "numeric", timeZone: getActiveTimeZone() || undefined });
  const checked = `Checked ${day(fetchedAt("/getTeams", { id: details.id }) || Date.now())}.`;
  const listed = details.players || [];
  if (!lineup) {
    return `<h3>Lineup</h3>
      <p class="prediction-basis"><strong>${ROSTER_SEASON} roster not confirmed.</strong> ${listed.length ? "This is Riot's current player list, which may still be from 2026." : "Riot lists no players for this team."} ${checked}</p>
      ${playersByRoleHtml(listed)}`;
  }
  const played = lineup.players.map((p) => listed.find((x) => x.id === p.esportsPlayerId) || { summonerName: p.summonerName.replace(`${teamCode} `, "") }).map((p, i) => ({ ...p, role: lineup.players[i].role }));
  const others = listed.filter((x) => !lineup.players.some((p) => p.esportsPlayerId === x.id));
  return `<h3>Lineup <span class="hint">(played on ${day(lineup.startTime)})</span></h3>
    ${playersByRoleHtml(played)}
    ${others.length ? `<h3>Also on Riot's list</h3><p class="hint">Riot does not say if these players are substitutes. ${checked}</p>${playersByRoleHtml(others)}` : ""}`;
}
async function paintLineup(team, details, left) {
  const lineup = details ? await lastLineup(team, details.id, ROSTER_SEASON) : null;
  if (!left()) teamMainEl.querySelector("#lineup-slot").innerHTML = lineupHtml(team.code, details, lineup);
}
async function renderTeamPage(teamCode, leagueId = null) {
  const token = ++teamPageToken;
  const openedAt = window.location.hash;
  const left = () => token !== teamPageToken || window.location.hash !== openedAt;
  stopMatchPagePolling();
  stopTournamentPagePolling();
  homeViewEl.classList.add("hidden");
  matchViewEl.classList.add("hidden");
  matchMainEl.innerHTML = "";
  tournamentViewEl.classList.add("hidden");
  teamViewEl.classList.remove("hidden");
  teamMainEl.innerHTML = `<a class="back-link" href="#/">&larr; Back to schedule</a><p class="loading">Loading team…</p>`;
  setPageTitle();
  window.scrollTo(0, 0);

  try {
    await getSchedule(curatedLeagues.map((l) => l.id));
    if (leagueId) await getSchedule([leagueId]);
  } catch {
  }
  if (left()) return;
  const seen = findEventForCode(teamCode, leagueId);
  const fallbackTeam = seen ? seen.teams.find((t) => t.code === teamCode) : null;
  const details = await loadTeamHistory(await teamIdForCode(teamCode, leagueId)).catch(() => null);
  if (left()) return;
  if (!fallbackTeam && !details) {
    teamMainEl.innerHTML = `<a class="back-link" href="#/">&larr; Back to schedule</a><p class="idle">No team with the code ${escapeHtml(teamCode)} was found in Riot's data.</p>`;
    return;
  }
  const name = (details && details.name) || (fallbackTeam && fallbackTeam.name) || teamCode;
  const image = (details && details.image) || (fallbackTeam && fallbackTeam.image) || "";
  const teamForLogo = { name, image, code: teamCode };
  const team = { code: teamCode, name: (fallbackTeam || details || {}).name };
  const winRate = recentWinRate(team, 20);
  const liquipediaSearchUrl = `https://liquipedia.net/leagueoflegends/Special:Search?search=${encodeURIComponent(name)}`;
  const socialLinks = [
    details?.homeLeague?.name ? `<span class="hint">${escapeHtml(details.homeLeague.name)}${details.homeLeague.region ? ` · ${escapeHtml(details.homeLeague.region)}` : ""}</span>` : "",
  ]
    .filter(Boolean)
    .join("");
  setPageTitle(name);
  teamMainEl.innerHTML = `
    <a class="back-link" href="#/">&larr; Back to schedule</a>${SHARE_BTN}
    <div class="modal-header">
      ${teamLogoHtml(teamForLogo)}
      <div>
        <div class="modal-league">${escapeHtml(name)} ${favoriteStarHtml(favoriteKey(team), "team-header-star")}</div>
        ${socialLinks}
      </div>
    </div>
    <p class="data-freshness" id="team-freshness"></p>
    <div id="lineup-slot"></div>
    <h3>Win Rate <span class="hint">(last ${winRate ? winRate.games : 0} completed games)</span></h3>
    ${
      winRate
        ? `<p class="prediction-basis">${winRate.winRatePct}% (${recordText(winRate)})</p>`
        : `<p class="idle">No completed match history loaded yet for this team.</p>`
    }
    <h3>Recent Form <span class="hint">(last 20 results)</span></h3>
    <div class="recent-form-grid">
      <div class="recent-form-row"><span class="form-team">${escapeHtml(name)}</span><span class="form-pips">${recentFormHtml(team)}</span></div>
    </div>
    <div id="rating-slot"></div>
    <h3>Game History <span class="hint">(scores and VODs)</span></h3>
    ${teamRecentGamesHtml(team)}
    <a class="watch-link" href="${liquipediaSearchUrl}" target="_blank" rel="noopener">Full team page on Liquipedia ↗</a>
  `;
  wirePagination(teamMainEl);
  const teamLeagueIds = [...new Set(scheduleCache.filter((e) => e.league && e.league.id && e.teams.some((t) => isTeam(t, team))).map((e) => e.league.id))];
  setFreshness(teamMainEl.querySelector("#team-freshness"), scheduleFetchedAt(teamLeagueIds));
  await Promise.all([paintLineup(team, details, left), paintRatingHistory(team, left)]);
}
function showFatalErrorBanner() {
  const el = document.getElementById("fatal-error-banner");
  if (!el) return;
  el.innerHTML = `Something went wrong loading this page. <button type="button" class="fatal-error-reload">Reload</button>`;
  el.classList.remove("hidden");
  const btn = el.querySelector(".fatal-error-reload");
  if (btn) btn.addEventListener("click", () => window.location.reload());
}
function hideFatalErrorBanner() {
  const el = document.getElementById("fatal-error-banner");
  if (!el) return;
  el.classList.add("hidden");
}
function updateOfflineBanner() {
  const el = document.getElementById("offline-banner");
  if (!el) return;
  el.classList.toggle("hidden", navigator.onLine);
}
function route() {
  try {
    const r = getRoute();
    for (const link of document.querySelectorAll("#tabs a.seg-btn")) {
      const current = link.getAttribute("href") === `#/${r.view}`;
      link.classList.toggle("active", current);
      if (current) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    const result =
      r.view === "match"
        ? renderMatchPage(r.id)
        : r.view === "tournament"
        ? renderTournamentPage(r.id, r.tournamentId)
        : r.view === "team"
        ? renderTeamPage(r.id, r.leagueId)
        : r.view === "season"
        ? renderSeasonPage(r.slug)
        : r.view === "rankings"
        ? renderRankingsPage(r.slug)
        : r.view === "compare"
        ? renderComparePage(r)
        : r.view === "predictions"
        ? renderPredictionsPage()
        : renderHome();
    hideFatalErrorBanner();
    Promise.resolve(result).catch(() => showFatalErrorBanner());
  } catch {
    showFatalErrorBanner();
  }
}
window.addEventListener("hashchange", route);
window.addEventListener("online", () => {
  updateOfflineBanner();
  route();
});
window.addEventListener("offline", updateOfflineBanner);

function updateLocalClock() {
  const tz = getActiveTimeZone();
  const now = new Date();

  const cornerTime = document.getElementById("top-clock-time");
  const cornerDate = document.getElementById("top-clock-date");
  if (cornerTime) {
    cornerTime.textContent = now.toLocaleTimeString(TEXT_LOCALE, {
      hour: "numeric",
      minute: "2-digit",
      hourCycle: HOUR_CYCLE,
      timeZone: tz || undefined,
    });
  }
  if (cornerDate) {
    cornerDate.textContent = now.toLocaleDateString(TEXT_LOCALE, {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: tz || undefined,
    });
  }
}
let localClockTimer = null;
function startLocalClockTicker() {
  if (localClockTimer) clearInterval(localClockTimer);
  updateLocalClock();
  localClockTimer = setInterval(updateLocalClock, 1000);
}
function isUsableTimeZone(tz) {
  if (tz === "auto") return true;
  try {
    new Intl.DateTimeFormat(TEXT_LOCALE, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
function initTimezonePicker() {
  const el = document.getElementById("tz-select");
  if (!el) return;
  el.innerHTML = timeZoneOptionsHtml();
  if (!isUsableTimeZone(getStoredTimeZone())) setStoredTimeZone("auto");
  el.value = getStoredTimeZone();
  el.addEventListener("change", () => {
    setStoredTimeZone(el.value);
    updateLocalClock();
    route();
  });
}
async function init() {
  initTimezonePicker();
  initThemePicker();
  initHideScores();
  initSettings();
  wireFavoriteStarDelegation();
  initSiteSearch();
  startLocalClockTicker();
  updateOfflineBanner();
  await loadLeagueFilter();
  await getSchedule(effectiveLeagueIds());
  await checkEarlyLiveMatches();
  checkFavoriteTeamLiveNotifications();
  route();
  setInterval(() => {
    if (!document.hidden || favoriteNotificationsOn()) backgroundRefresh();
  }, 20 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) backgroundRefresh();
  });
}
async function backgroundRefresh() {
  await getSchedule(effectiveLeagueIds());
  await checkEarlyLiveMatches();
  checkFavoriteTeamLiveNotifications();
  if (!document.hidden && getRoute().view === "home") loadActiveTab(true);
}
init().catch(() => showFatalErrorBanner());
