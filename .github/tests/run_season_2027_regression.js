const fs = require("fs");
const { JSDOM } = require("jsdom");

const API = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/season_2027_api_2026-11-30.json", "utf8"));
const ARTICLE = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/season_2027_article_2026-11-13.json", "utf8"));
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const empty = { data: { schedule: { events: [], pages: { older: null, newer: null } } } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
const leagues = API.leagues.data.leagues;
const bySlug = (slug) => leagues.find((l) => l.slug === slug);
const tournaments = (slug) => API.tournamentsByLeagueId[bySlug(slug).id].data.leagues[0].tournaments;

(async () => {
  const results = [];
  const check = (name, cond) => results.push({ name, pass: !!cond });

  check("Real API: First Stand, MSI and Worlds have no 2027 tournament yet", ["first_stand", "msi", "worlds"].every((s) => !tournaments(s).some((t) => t.startDate.startsWith("2027"))));
  check("Real API: LEC lists Winter, Spring and Summer 2027", ["lec_winter_2027", "lec_spring_2027", "lec_summer_2027"].every((s) => tournaments("lec").some((t) => t.slug === s)));
  check("Real API: LJL lists Splits 1 to 3 for 2027", ["ljl_split_1_2027", "ljl_split_2_2027", "ljl_split_3_2027"].every((s) => tournaments("ljl-japan").some((t) => t.slug === s)));
  check("Real API: no 2027 matches in the LEC or LJL schedule yet", ["lec", "ljl-japan"].every((s) => !API.schedule[s].data.schedule.events.some((e) => e.startTime.startsWith("2027"))));

  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const dom = new JSDOM(html, { url: "https://example.com/#/season/2027", runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.scrollTo = () => {};
  w.fetch = async (u) => {
    const s = String(u);
    const p = new URL(s).searchParams;
    if (s.includes("/getLeagues")) return J(API.leagues);
    if (s.includes("/getTournamentsForLeague")) return J(API.tournamentsByLeagueId[p.get("leagueId")]);
    if (s.includes("/getSchedule")) {
      const slug = (leagues.find((l) => l.id === p.get("leagueId")) || {}).slug;
      return J(!p.get("pageToken") && API.schedule[slug] ? API.schedule[slug] : empty);
    }
    if (s.includes("decapi")) return { ok: true, status: 200, text: async () => "OFFLINE", json: async () => ({}) };
    return J({ data: {} });
  };
  w.eval(fs.readFileSync("/tmp/jsdomtest/app.js", "utf8"));
  await wait(2500);
  const main = w.document.getElementById("tournament-main");

  const cards = [...main.querySelectorAll("a.tournament-card")].map((a) => ({ href: a.getAttribute("href"), name: T(a.querySelector(".tournament-card-name")), dates: T(a.querySelector(".tournament-card-dates")) }));
  const intl = cards.slice(0, 3);
  check("Hub lists First Stand: All In, MSI and Worlds for 2027", intl.map((c) => c.name).join("|") === "First Stand: All In 2027|MSI 2027|Worlds 2027");
  check("Each international event says its 2027 schedule is not yet announced", intl.every((c) => c.dates === "2027 schedule not yet announced"));
  check("Each international event opens its own 2027 page", intl.map((c) => c.href).join("|") === "#/season/2027/first-stand|#/season/2027/msi|#/season/2027/worlds");
  const splits = cards.slice(3);
  check("Hub lists the six 2027 splits from Riot's data, in date order", splits.map((c) => c.name).join("|") === "LEC Winter 2027|LJL Split 1 2027|LJL Split 2 2027|LEC Spring 2027|LEC Summer 2027|LJL Split 3 2027");
  const winter = tournaments("lec").find((t) => t.slug === "lec_winter_2027");
  check("Each split opens the existing tournament page for that tournament", splits[0] && splits[0].href === `#/tournament/${bySlug("lec").id}/${winter.id}`);
  check("Split dates come from Riot (LEC Winter 2027: Jan 15 to Mar 14, 2027)", splits[0] && splits[0].dates === "Jan 15 to Mar 14, 2027");
  check("Hub links to the source article", [...main.querySelectorAll("a")].some((a) => a.getAttribute("href") === ARTICLE.source));
  check("Hub shows no matches", !main.querySelector(".schedule-row, .bracket-match"));

  const places = {};
  for (const slug of ["first-stand", "msi", "worlds"]) {
    w.location.hash = `#/season/2027/${slug}`;
    await wait(600);
    places[slug] = [...main.querySelectorAll(".season-places li")].map(T);
    check(`${slug} page says the 2027 schedule is not yet announced, shows no matches and links the source`, /2027 schedule not yet announced/.test(T(main)) && !main.querySelector(".schedule-row, .bracket-match") && [...main.querySelectorAll("a")].some((a) => a.getAttribute("href") === ARTICLE.source));
  }
  check("Worlds page lists the three venues from the article", places.worlds.join("|") === "Swiss Stage: Nagoya, Japan|Quarterfinals & Semifinals: Suwon Convention Center, Suwon, South Korea|Worlds Final: Seoul Arena, Seoul, South Korea");
  const allPlaces = Object.values(places).flat();
  check("Every place shown on the 2027 pages appears word for word in the article", allPlaces.length === 5 && allPlaces.every((p) => ARTICLE.lines.some((line) => line.includes(p))));

  w.location.hash = "#/season/2027/lck";
  await wait(400);
  check("An unknown 2027 page says so instead of inventing one", /There is no 2027 page here\./.test(T(main)));

  w.location.hash = "#/";
  await wait(800);
  check("The menu lists every tab, then Rankings and Predictions", [...w.document.querySelectorAll("#tabs .seg-btn")].map(T).join("|") === "Matches|Tournaments|Live|Today|Upcoming|Results|Rankings|Predictions");
  check("The footer links to the 2027 season page", !!w.document.querySelector('footer a[href="#/season/2027"]'));

  const html2 = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const dom2 = new JSDOM(html2, { url: "https://example.com/#/season/2027", runScripts: "outside-only", pretendToBeVisual: true });
  const w2 = dom2.window;
  w2.console = w.console;
  w2.scrollTo = () => {};
  w2.fetch = async (u) => {
    const s = String(u);
    if (s.includes("/getLeagues")) return J(API.leagues);
    if (s.includes("/getTournamentsForLeague")) return { ok: false, status: 500, json: async () => ({}), text: async () => "" };
    if (s.includes("/getSchedule")) return J(empty);
    return J({ data: {} });
  };
  w2.eval(fs.readFileSync("/tmp/jsdomtest/app.js", "utf8"));
  await wait(2500);
  const down = T(w2.document.getElementById("tournament-main"));
  check("When Riot's tournament lists fail, the hub says it couldn't load them instead of saying none exist", /Couldn't load Riot's 2027 league splits right now\./.test(down) && !/No league has a 2027 split/.test(down));
  check("When Riot fails, the article's events still show as not yet announced", (down.match(/2027 schedule not yet announced/g) || []).length === 3);

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
