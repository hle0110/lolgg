const fs = require("fs");
const { JSDOM } = require("jsdom");

const FX = JSON.parse(fs.readFileSync("/tmp/jsdomtest/fixtures/team_rosters_2026-12-31.json", "utf8"));
const LEC = { id: "98767991302996019", slug: "lec", name: "LEC", region: "EMEA", image: "" };
const [VIT, DIG, LOS] = ["99322214695067838", "98926509883054987", "109480204628225868"].map((id) => FX.teams[id].data.teams[0]);
const J = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => "" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

(async () => {
  const results = [];
  const check = (name, cond) => results.push({ name, pass: !!cond });

  const html = fs.readFileSync("/tmp/jsdomtest/index.html", "utf8").replace(/<script src="app\.js[^"]*"><\/script>/, "");
  const w = new JSDOM(html, { url: "https://example.com/#/team/VIT", runScripts: "outside-only", pretendToBeVisual: true }).window;
  const skew = Date.parse(FX.capturedAt) - Date.now();
  w.Date.now = () => Date.now() + skew;
  w.console = { ...console, error: () => {}, warn: () => {}, log: () => {}, info: () => {}, debug: () => {} };
  w.scrollTo = () => {};
  w.fetch = async (u) => {
    const s = String(u);
    const p = new URL(s).searchParams;
    if (s.includes("/getLeagues")) return J({ data: { leagues: [LEC] } });
    if (s.includes("/getSchedule")) {
      const tok = p.get("pageToken");
      const page = tok ? FX.schedulePages[FX.schedulePages.findIndex((x) => x.data.schedule.pages.newer === tok) + 1] : FX.schedulePages[0];
      return J(page || { data: { schedule: { events: [], pages: { older: null, newer: null } } } });
    }
    if (s.includes("/getEventDetails")) return FX.eventDetails[p.get("id")] ? J(FX.eventDetails[p.get("id")]) : { ok: false, status: 404, json: async () => ({}), text: async () => "" };
    if (s.includes("/getTeams")) return J(FX.teams[p.get("id")] || { data: { teams: [] } });
    if (s.includes(`/window/${FX.lastGameId}`)) return J(FX.window);
    if (s.includes("decapi")) return { ok: true, status: 200, text: async () => "OFFLINE", json: async () => ({}) };
    return J({ data: {} });
  };
  w.eval(fs.readFileSync("/tmp/jsdomtest/app.js", "utf8"));
  await wait(3000);
  const box = w.document.createElement("div");
  const show = (code, details, lineup) => {
    box.innerHTML = w.lineupHtml(code, details, lineup);
    return T(box);
  };

  check("Real capture: Vitality's last 2026 match had Naak Nako, who is no longer on Riot's list", FX.window.gameMetadata.redTeamMetadata.participantMetadata[0].summonerName === "VIT Naak Nako" && !VIT.players.some((p) => p.summonerName === "Naak Nako"));

  show("VIT", VIT, null);
  const names = [...box.querySelectorAll(".player-name")].map(T);
  const roles = [...box.querySelectorAll(".lineup-role")].map(T);
  check("Without a 2027 match the roster is called not confirmed, with the date checked", /2027 roster not confirmed\./.test(T(box)) && /Checked Dec 3[01], 2026\./.test(T(box)));
  check("Every player Riot lists is shown once", names.length === VIT.players.length && VIT.players.every((p) => names.includes(p.summonerName)));
  check("Roles run jungle, mid, bot, support, then players without a role", roles.join("|") === "Jungle|Mid|Bot|Support|Role not listed");
  const card = (name) => [...box.querySelectorAll(".player-card")].find((c) => T(c.querySelector(".player-name")) === name);
  check("Riot's photo is used when there is one", card("Lyncas").querySelector("img").dataset.original.endsWith("_Lyncas-01.png") && decodeURIComponent(card("Lyncas").querySelector("img").src).endsWith("_Lyncas-01.png"));
  check("Riot's generic picture is not shown as a photo", VIT.players.find((p) => p.summonerName === "Lukezy").image.endsWith("/download.png") && !card("Lukezy").querySelector("img"));

  check("A team with no players says so", /2027 roster not confirmed\. Riot lists no players for this team\./.test(show("DIG", DIG, null)) && !box.querySelector(".player-card"));
  show("LOS", LOS, null);
  check("A missing role is left out, not filled in", LOS.players.length === 4 && [...box.querySelectorAll(".lineup-role")].map(T).join("|") === "Top|Jungle|Mid|Bot");
  check("When Riot's list fails to load, the page says that", /Couldn't load Riot's player list/.test(show("VIT", null, null)));

  const team = { code: "VIT", name: VIT.name };
  check("A 2026 match never confirms the 2027 roster", (await w.lastLineup(team, VIT.id, "2027")) === null);
  const lineup = await w.lastLineup(team, VIT.id, "2026");
  check("The players of a season's last match come from Riot's match record", lineup && lineup.players.map((p) => p.role).join() === "top,jungle,mid,bottom,support" && lineup.players[0].summonerName === "VIT Naak Nako");
  show("VIT", VIT, lineup);
  const [played, others] = [...box.querySelectorAll(".lineup")];
  check("After a match the lineup is the five who played", played.querySelectorAll(".player-card").length === 5 && T(played.querySelector(".player-name")) === "Naak Nako" && !/not confirmed/.test(T(box)));
  check("The rest of Riot's list is kept apart, without repeats", others && [...others.querySelectorAll(".player-name")].every((n) => ![...played.querySelectorAll(".player-name")].some((m) => T(m) === T(n))));

  const page = w.document.getElementById("team-main");
  check("The team page shows the lineup", /Lineup 2027 roster not confirmed\./.test(T(page)) && page.querySelectorAll(".player-card").length === VIT.players.length);

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
  process.exit(failed.length ? 1 : 0);
})();
