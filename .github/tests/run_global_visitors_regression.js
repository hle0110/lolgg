const fs = require("fs");
const { execFileSync } = require("child_process");
const { JSDOM } = require("jsdom");

const FINAL = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/worlds_final_2026-11-15.json", "utf8"));
const LIVE = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/worlds_live_2026-10-29.json", "utf8"));
const WORLDS = { id: "98767975604431411", slug: "worlds", name: "Worlds", image: "" };
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const empty = { data: { schedule: { events: [], pages: { older: null, newer: null } } } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

async function boot(hash, storage) {
  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const dom = new JSDOM(html, { url: "https://example.com/" + hash, runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  for (const [k, v] of Object.entries(storage || {})) w.localStorage.setItem(k, v);
  const errors = [];
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.addEventListener("error", (e) => errors.push(e.message));
  w.scrollTo = () => {};
  w.fetch = async (u) => {
    const s = String(u);
    const p = new URL(s).searchParams;
    if (s.includes("/getLeagues")) return J({ data: { leagues: [WORLDS] } });
    if (s.includes("/getSchedule")) return J(p.get("pageToken") ? empty : FINAL.schedule);
    if (s.includes("/getTournamentsForLeague")) return J(FINAL.tournaments);
    if (s.includes("/getEventDetails")) return J({ data: { event: null } });
    if (s.includes("decapi")) return { ok: true, status: 200, text: async () => "OFFLINE", json: async () => ({}) };
    return J({ data: {} });
  };
  w.eval(fs.readFileSync("/tmp/jsdomtest/app.js", "utf8"));
  await wait(1200);
  const fatal = () => !w.document.getElementById("fatal-error-banner").classList.contains("hidden");
  return { w, errors, fatal };
}

async function child() {
  const { w, fatal } = await boot("#/?status=completed");
  const t2026 = FINAL.tournaments.data.leagues[0].tournaments.find((t) => t.slug === "worlds_2026");
  const frame = LIVE.statsWindow.frames[LIVE.statsWindow.frames.length - 1];
  const stats = w.liveStatsHtml({ blueTeam: frame.blueTeam, redTeam: frame.redTeam, gameMetadata: null, itemsByParticipant: {} }, []);
  process.stdout.write(
    JSON.stringify({
      locale: Intl.DateTimeFormat().resolvedOptions().locale,
      fatal: fatal(),
      day: T(w.document.querySelector("#tab-content .day-heading")),
      time: T(w.document.querySelector("#tab-content .match-time")),
      clockDate: T(w.document.getElementById("top-clock-date")),
      clockTime: T(w.document.getElementById("top-clock-time")),
      freshness: T(w.document.getElementById("home-freshness")),
      range: w.tournamentDateRangeLabel(t2026, WORLDS.id),
      bracket: w.bracketTimeLabel("2026-11-14T19:00:00Z"),
      gold: [...new JSDOM(stats).window.document.querySelectorAll(".livestat-val")].slice(0, 2).map(T),
    })
  );
  process.exit(0);
}

if (process.env.LOLGG_CHILD) {
  child();
} else {
  (async () => {
    const results = [];
    const check = (name, cond) => results.push({ name, pass: !!cond });
    const run = (locale) => {
      const tag = `${locale.replace("-", "_")}.UTF-8`;
      return JSON.parse(execFileSync(process.execPath, [__filename], { env: { ...process.env, LANG: tag, LC_ALL: tag, TZ: "Europe/Berlin", LOLGG_CHILD: "1" }, timeout: 20000 }).toString());
    };
    const frame = LIVE.statsWindow.frames[LIVE.statsWindow.frames.length - 1];
    const goldText = [frame.blueTeam.totalGold.toLocaleString("en-US"), frame.redTeam.totalGold.toLocaleString("en-US")].join();
    for (const [locale, clock] of [["en-US", "12"], ["de-DE", "24"], ["th-TH", "24"], ["ar-EG", "12"]]) {
      const r = run(locale);
      check(`${locale}: the test really ran with that browser language`, r.locale.startsWith(locale));
      const at = clock === "24" ? "20:00" : "8:00 PM";
      check(`${locale}: day heading is in English with the normal year`, r.day === "Saturday, November 14, 2026");
      check(`${locale}: match time is English and keeps the visitor's ${clock} hour clock`, r.time === `Sat, Nov 14, 2026, ${at}`);
      check(`${locale}: header clock is English`, /^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(r.clockDate) && (clock === "24" ? /^\d{1,2}:\d{2}$/ : /^\d{1,2}:\d{2}\s[AP]M$/).test(r.clockTime));
      check(`${locale}: freshness line has an English time`, (clock === "24" ? /^Data as of \d{1,2}:\d{2}, source: Riot esports API$/ : /^Data as of \d{1,2}:\d{2}\s[AP]M, source: Riot esports API$/).test(r.freshness));
      check(`${locale}: tournament dates read "Oct 15 to Nov 14, 2026"`, r.range === "Oct 15 to Nov 14, 2026");
      check(`${locale}: bracket date is English with the two digit year`, r.bracket.replace(/’/g, "") === `Nov 14, 26, ${at}`);
      check(`${locale}: gold totals use English number formatting`, r.gold.join() === goldText);
      check(`${locale}: no error banner`, !r.fatal);
    }

    const bad = await boot("#/?status=completed", { lolgg_tz: "Not/AZone" });
    check("A bad saved time zone no longer breaks the site", !bad.fatal() && bad.w.document.querySelectorAll("#tab-content .schedule-row").length > 0);
    check("The bad time zone is reset to Auto", bad.w.localStorage.getItem("lolgg_tz") === "auto" && bad.w.document.getElementById("tz-select").value === "auto");
    const good = await boot("#/?status=completed", { lolgg_tz: "Asia/Tokyo" });
    check("A valid saved time zone is kept", good.w.localStorage.getItem("lolgg_tz") === "Asia/Tokyo" && /Sunday, November 15, 2026/.test(T(good.w.document.querySelector("#tab-content .day-heading"))));

    for (const hash of ["#/team/%E0%A4%A", "#/match/%", "#/tournament/%", "#/season/2027/%"]) {
      const b = await boot(hash);
      check(`A damaged link (${hash}) does not show "Something went wrong"`, !b.fatal() && b.errors.length === 0);
    }

    const nav = await boot("#/season/2027");
    nav.w.location.hash = "#/match/does-not-exist";
    await wait(800);
    check("The unavailable match page drops the previous page's tab title", /isn't available/.test(T(nav.w.document.getElementById("match-main"))) && nav.w.document.title === "lolgg");

    const failed = results.filter((r) => !r.pass);
    console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
    for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
    process.exit(failed.length ? 1 : 0);
  })();
}
