const fs = require("fs");

const style = fs.readFileSync("/tmp/jsdomtest/style.css", "utf8");
const esports = fs.readFileSync("/tmp/jsdomtest/esports.css", "utf8");
const app = fs.readFileSync("/tmp/jsdomtest/app.js", "utf8");
const css = style + "\n" + esports;
const block = (source, selector) => {
  const m = new RegExp(`(?:^|\\n)${selector.replace(/[.]/g, "\\.")} {`).exec(source);
  return m ? source.slice(m.index, source.indexOf("}", m.index)) : "";
};

const results = [];
const check = (name, cond) => results.push({ name, pass: !!cond });

check("The brand word is solid gold text, not gradient clipped text", /color:\s*var\(--gold\)/.test(block(style, ".brand-link")) && !/background-clip|text-fill-color|gradient/.test(block(style, ".brand-link")));
check("No stylesheet clips a background to text", !/background-clip:\s*text/.test(css));

const thick = [...css.matchAll(/border-(?:left|right):\s*(\d+)px\s+solid/g)].filter((m) => Number(m[1]) >= 2);
check("No card has a thick one-sided colored border", thick.length === 0);
check("Match rows use a full thin border", /border:\s*1px solid var\(--border\)/.test(block(esports, ".schedule-row")) && !/border-left/.test(block(esports, ".schedule-row")));
check("A live match row is marked with a red border and a tinted background", /\.schedule-row\.inProgress\s*{[^}]*border-color:\s*var\(--red-team\)[^}]*linear-gradient/.test(esports));
check("Alert toasts use a full border and the colored variants change its color", /border:\s*1px solid var\(--gold\)/.test(block(esports, ".event-toast")) && ["kill", "tower", "dragon", "baron", "start", "end"].every((v) => new RegExp(`\\.event-toast-${v}\\s*{\\s*border-color:`).test(esports)));

const minHeight = Number((block(style, ".theme-btn").match(/min-height:\s*(\d+)px/) || [])[1]);
check("The Day, Night and Auto buttons are at least 24 px tall", minHeight >= 24);

const reduce = (css.match(/@media \(prefers-reduced-motion: reduce\)\s*{[\s\S]*?\n}\n/) || [""])[0];
check("A reduced motion setting turns off animations, transitions and smooth scrolling", /animation-duration/.test(reduce) && /transition-duration/.test(reduce) && /scroll-behavior:\s*auto/.test(reduce));
check("The bracket round chips scroll without animation when reduced motion is on", /window\.matchMedia && window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches \? "auto" : "smooth"/.test(app));
check("The page still sets its focus ring for buttons and pills", /\.seg-btn:focus-visible/.test(esports) && !/outline:\s*(none|0)\b/.test(css));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.name}`);
process.exit(failed.length ? 1 : 0);
