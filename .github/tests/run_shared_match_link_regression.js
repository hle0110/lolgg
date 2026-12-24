const fs = require("fs");
const { JSDOM } = require("jsdom");

const MIX = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/ties_and_shared_codes_2026-12-24.json", "utf8"));
const TIED = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/tied_match_details_2026-12-24.json", "utf8"));
const LECFX = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/lec_schedule_pages_2026-12-08.json", "utf8"));
const OLD = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/old_lec_match_details_2026-12-24.json", "utf8"));
const LEC = { id: "98767991302996019", slug: "lec", name: "LEC", image: "" };
const HELLENIC = MIX.leagues.data.leagues.find((l) => l.slug === "hellenic_legends_league");
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const EMPTY = { data: { schedule: { events: [], pages: { older: null, newer: null } } } };
const T = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
const older = new Map(LECFX.older.map((o) => [o.token, o.page]));

async function open(details) {
  const id = details.data.event.id;
  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const w = new JSDOM(html, { url: `https://example.com/#/match/${id}`, runScripts: "outside-only", pretendToBeVisual: true }).window;
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.scrollTo = () => {};
  w.fetch = async (u) => {
    const s = String(u);
    const p = new URL(s).searchParams;
    if (s.includes("/getLeagues")) return J({ data: { leagues: [LEC, HELLENIC] } });
    if (s.includes("/getEventDetails")) return J(p.get("id") === id ? details : { data: { event: null } });
    if (s.includes("/getSchedule")) {
      if (p.get("leagueId") === HELLENIC.id) return J(p.get("pageToken") ? EMPTY : MIX.hellenic);
      if (p.get("leagueId") === LEC.id) return J(p.get("pageToken") ? older.get(p.get("pageToken")) || EMPTY : LECFX.base);
      return J(EMPTY);
    }
    if (s.includes("/getLive")) return J(EMPTY);
    if (s.includes("decapi")) return { ok: true, status: 200, text: async () => "OFFLINE", json: async () => ({}) };
    return J({ data: {} });
  };
  w.eval(fs.readFileSync("/tmp/jsdomtest/app.js", "utf8"));
  await new Promise((r) => setTimeout(r, 2500));
  return w.document.getElementById("match-main");
}

(async () => {
  const results = [];
  const check = (name, cond) => results.push({ name, pass: !!cond });

  const [small, old] = await Promise.all([open(TIED), open(OLD)]);
  check("A direct link to a match outside the main leagues shows its league", /Hellenic Legends League/.test(T(small.querySelector(".modal-header"))));
  check("It shows both teams and the 1-1 score", TIED.data.event.match.teams.every((t) => T(small).includes(`${t.name} ${t.result.gameWins}`)));
  check("It reads Final, not Live", /^Final · Bo2$/.test(T(small.querySelector(".modal-state"))));

  const id = OLD.data.event.id;
  const near = [LECFX.base, LECFX.older[0].page, LECFX.older[1].page].flatMap((p) => p.data.schedule.events);
  const deep = LECFX.older.flatMap((o) => o.page.data.schedule.events).find((e) => e.match && e.match.id === id);
  check("Real capture: the old LEC match is beyond the pages loaded first", deep && !near.some((e) => e.match && e.match.id === id));
  check("A direct link to an old LEC match shows its league, teams and result", /LEC/.test(T(old.querySelector(".modal-header"))) && /^Final/.test(T(old.querySelector(".modal-state"))) && deep.match.teams.every((t) => T(old).includes(`${t.name} ${t.result.gameWins}`)));

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
