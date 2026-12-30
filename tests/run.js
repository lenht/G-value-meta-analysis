/* Tests for the calculation scripts. Run with:   node tests/run.js
   No dependencies, no browser: the scripts are loaded exactly as the page
   loads them, minus the DOM parts. */
const { loadCalculator } = require("./load.js");

let failed = 0, passed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; return; }
  failed++;
  console.log("FAIL  " + name + (detail ? "  — " + detail : ""));
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const calc = loadCalculator();
const { run } = calc;

/* ── 1. Statistics on small cases computed by hand ────────────────────── */

// Normal upper tail
check("tail(0) = 0.5", run("normalUpperTail(0)") === 0.5);
check("tail(1.959964) ≈ 0.025", near(run("normalUpperTail(1.959964)"), 0.025, 1e-8));
check("tail(5) ≈ 2.8665157e-7", near(run("normalUpperTail(5)") / 2.8665157187919e-7, 1, 1e-9));
check("tail(-1) = 1 − tail(1)", near(run("normalUpperTail(-1)"), 1 - run("normalUpperTail(1)"), 1e-15));

// Kendall tau-b+: four measurements ranked exactly as predicted → tau = 1, no ties
const ranked = [1, 2, 3, 4].map(i => ({ pr: 6.67 + i * 1e-3, ob: 6.67 + i * 1e-3, sd: 0.001 }));
run("var __ranked = " + JSON.stringify(ranked));
const k = run("kendallTauB(__ranked)");
check("perfect ranking: tau = 1", k.tau === 1 && k.C === 6 && k.D === 0 && k.T1 === 0 && k.T2 === 0);
// reversed ranking → tau = −1
run("var __rev = " + JSON.stringify(ranked.map((m, i) => ({ ...m, ob: ranked[3 - i].ob }))));
check("reversed ranking: tau = −1", run("kendallTauB(__rev)").tau === -1);
// A joint tie counts as concordant (tau-b+), not dropped (standard tau-b)
run("var __joint = " + JSON.stringify([{ pr: 6.67, ob: 6.671, sd: 0 }, { pr: 6.67, ob: 6.671, sd: 0 }]));
const kj = run("kendallTauB(__joint)");
check("all joint ties: tau-b+ = 1, standard tau-b = 0", kj.tau === 1 && kj.Txy === 1 && kj.tauStd === 0);
// Fewer than two measurements: no statistic
check("n < 2: tau is null", run("kendallTauB([])").tau === null && run("kendallTauB([{pr:1,ob:1,sd:0}])").z === null);

// Fisher's method with k = 2 has the closed form  p = e^(−x/2)(1 + x/2),  x = −2 Σ ln p_i
run("var __ps = " + JSON.stringify([0.05, 0.2].map(p => ({ pAgr: p }))));
const half = -(Math.log(0.05) + Math.log(0.2));
check("Fisher k = 2 closed form", near(run('fisherCombinedP(__ps, "pAgr")').p, Math.exp(-half) * (1 + half), 1e-12));
check("Fisher ignores missing values", run('fisherCombinedP([{pAgr:0.5},{}], "pAgr")').k === 1);

// Margins of error: |ob − pred| ≤ sd + σ_pred, inclusive
check("within margins: exact tie counts", run("agreesWithinErrors(6.6740, 0.0002, 6.6742 + 0.000228 - 0.000228, 0.000228)") === true);
check("within margins: just outside", run("agreesWithinErrors(6.6740, 0.0001, 6.6745, 0.0001)") === false);
check("percent agreement is min/max", near(run("agreementPercent(6.6, 6.7)"), 6.6 / 6.7 * 100, 1e-12) && run("agreementPercent(6.7, 6.6)") === run("agreementPercent(6.6, 6.7)"));

// Formatting
check("formatOdds 1 in …", run("formatOdds(1e-5)") === "1 in 100,000");
check("formatOdds ≥ 0.5", run("formatOdds(0.7)") === "< 2 : 1");
check("formatOdds huge", run("formatOdds(1e-20)") === "1 in 1.00 × 10²⁰");
check("formatP small", run("formatP(2.5e-7)") === "2.50 × 10⁻⁷");
check("formatP ordinary", run("formatP(0.01234567)") === "0.012346");
check("formatAccuracy keeps two digits of the shortfall", run("formatAccuracy(99.999955)") === "99.999955");
check("formatAccuracy of 100", run("formatAccuracy(100)") === "100");

/* ── 2. The paper's selections ────────────────────────────────────────────
   Values for the four selections of the paper, each with the Pontikis (1971)
   composition "alleged" (Pb–Pb, Hg–Hg), "reported" (Pb–brass, Hg–brass), and
   "reported" without Dousse (1987). Expected: n, SPD agreement (%) to the
   decimals given, and the odds against chance of the tau-b+ test. */
const SETS = {
  "32 (default)":  { filters: ["bigsd", "outofrange"], excludeTypes: ["conflicting", "largescale", "homogenized"] },
  "39":            { filters: ["outofrange"],          excludeTypes: ["conflicting", "largescale"] },
  "43 (39 + double conflicting)": { filters: ["outofrange"], excludeTypes: ["largescale"] },
  "36 (32 + double conflicting)": { filters: ["bigsd", "outofrange"], excludeTypes: ["largescale", "homogenized"] },
};
const EXPECTED = {
  "32 (default)": {
    alleged:  { n: 32, spd: ["99.9849", 4], odds: "1 in 11,280,951", gr: ["99.9679", 4], within: [21, 14] },
    reported: { n: 31, spd: ["99.9841", 4], odds: "1 in 2,218,072" },
    noDousse: { n: 30, spd: ["99.9838", 4], odds: "1 in 739,934" },
  },
  "39": {
    alleged:  { n: 39, spd: ["99.9797", 4], odds: "1 in 3,874,682", gr: ["99.9605", 4], within: [27, 20] },
    reported: { n: 39, spd: ["99.97753", 5], odds: "1 in 1,440,431" },
    noDousse: { n: 38, spd: ["99.97715", 5], odds: "1 in 934,003" },
  },
  "43 (39 + double conflicting)": {
    alleged:  { n: 43, spd: ["99.9782", 4], odds: "1 in 460,656", gr: ["99.9629", 4], within: [27, 23] },
    reported: { n: 43, spd: ["99.97616", 5], odds: "1 in 230,540", within: [27, 23] },
    noDousse: { n: 42, spd: ["99.97578", 5], odds: "1 in 130,597" },
  },
  "36 (32 + double conflicting)": {
    alleged:  { n: 36, spd: ["99.9825", 4], odds: "1 in 549,872", within: [21, 17] },
    reported: { n: 35, spd: ["99.9817", 4], odds: "1 in 135,008" },
    noDousse: { n: 34, spd: ["99.9813", 4], odds: "1 in 43,788" },
  },
};
const MODES = {
  alleged:  { speculative: "alleged" },
  reported: { speculative: "reported" },
  noDousse: { speculative: "reported", exclude: ["Dousse"] },
};

for (const [setName, modes] of Object.entries(EXPECTED)) {
  for (const [mode, exp] of Object.entries(modes)) {
    const tag = `${setName}, ${mode}`;
    const r = calc.select({ ...SETS[setName], ...MODES[mode] }).results();
    check(tag + ": n", r.n === exp.n, `got ${r.n}`);
    check(tag + ": SPD agreement", r.avgSPD.toFixed(exp.spd[1]) === exp.spd[0], `got ${r.avgSPD.toFixed(exp.spd[1])}, expected ${exp.spd[0]}`);
    check(tag + ": odds of tau-b+", r.tauOdds === exp.odds, `got ${r.tauOdds}, expected ${exp.odds}`);
    if (exp.gr) check(tag + ": GR agreement (CODATA 6.6743)", r.avgGR.toFixed(exp.gr[1]) === exp.gr[0], `got ${r.avgGR.toFixed(exp.gr[1])}, expected ${exp.gr[0]}`);
    if (exp.within) check(tag + ": within margins (SPD, GR)", r.withinSPD === exp.within[0] && r.withinGR === exp.within[1], `got ${r.withinSPD}/${r.withinGR}`);
  }
}

/* The GR within-margins count judges alleged Pontikis rows on their reported reading. */
check("grReading: alleged Pb–Pb (60) and Hg–Hg (61) map to Pb–brass (62) and Hg–brass (63)",
  run("grReading(META_DATA.find(m => m.id === 60)).id") === 62 && run("grReading(META_DATA.find(m => m.id === 61)).id") === 63);
check("grReading: every other measurement is its own reading",
  run("META_DATA.filter(m => ![60, 61].includes(m.id)).every(m => grReading(m) === m)"));

/* ── 3. Invariants of the selection ───────────────────────────────────── */
calc.select();
const ids = run("getActiveData().map(m => m.id)");
check("the two Pontikis readings are never selected together",
  !(ids.includes(60) && ids.includes(62)) && !(ids.includes(61) && ids.includes(63)));
run('setSpeculativeMode("reported")');
const ids2 = run("getActiveData().map(m => m.id)");
check("switching to 'reported' drops Pb–Pb and Hg–Hg", !ids2.includes(60) && !ids2.includes(61));
check("data: every measurement has id, label, pair, pr, ob, sd, year, type",
  calc.measurements.every(m => ["id", "label", "pair", "pr", "ob", "sd", "year", "type"].every(f => m[f] !== undefined)));
check("data: ids are unique", new Set(calc.measurements.map(m => m.id)).size === calc.measurements.length);
check("data: every type has a label and a category", calc.measurements.every(m => run(`TYPE_LABELS[${JSON.stringify(m.type)}] !== undefined && CATEGORIES.some(c => c.key === ${JSON.stringify(m.type)})`)));

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
