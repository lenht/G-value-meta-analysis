/* ─────────────────────────────────────────────
   format.js
   Turning numbers into the text shown on the page: p-values, odds,
   percentages, observed values, the τ line and the hierarchy letters.
   Pure functions — no DOM.
   ───────────────────────────────────────────── */

const DASH = "—";

/* ΠI (the product of the likelihood ratios) as text: a plain number near 1, otherwise mantissa × power of ten. */
function formatProductI(j) {
  if (j.L === null) return "—";
  const e = j.log10I;
  if (Math.abs(e) < 3) return Math.exp(j.lnI).toPrecision(3);
  let ex = Math.floor(e), man = Math.pow(10, e - ex);
  if (man.toFixed(2) === "10.00") { man = 1; ex += 1; }
  return `${man.toFixed(2)} × 10${toSuperscript(ex)}`;
}

/* The odds of the joint likelihood as text (L ≥ 0.5: GR is not beaten). */
function formatJointOdds(j) {
  if (j.L === null) return "—";
  return j.L >= 0.5 ? "no advantage over GR" : formatOdds(j.L);
}

/* The joint comparative likelihood as one line: its value, the odds and ΠI. */
function formatJointLikelihood(j) {
  if (j.L === null) return "—";
  return `${formatP(j.L)}  ·  odds ${formatJointOdds(j)}  ·  ΠI = ${formatProductI(j)}  ·  n=${j.k}`;
}

/* Observed value as text: rows with an "obDec" field keep their trailing zero(s), e.g. 6.67260
   (a JSON number cannot carry them). */
function formatObserved(m) { return m.obDec ? m.ob.toFixed(m.obDec) : String(m.ob); }

function toSuperscript(n) {
  const map = { "0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹","-":"⁻" };
  return String(n).split("").map(c => map[c] || c).join("");
}

function formatP(p) {
  if (p === null || isNaN(p)) return "—";
  // Only a value too small for a double (below ~1e-300) is shown as a bound;
  // everything else is displayed at full three-digit precision.
  if (p < 1e-300) return "< 10⁻³⁰⁰";
  if (p < 0.001) {
    // toExponential handles mantissa rounding (e.g. 9.996e-5 -> 1.00e-4)
    const [man, exp] = p.toExponential(2).split("e");
    return `${man} × 10${toSuperscript(parseInt(exp, 10))}`;
  }
  return p.toFixed(6);
}

function formatOdds(p) {
  if (p === null || isNaN(p) || p < 0) return "—";
  if (p < 1e-300) return "> 1 in 10³⁰⁰";
  if (p === 0) return "—";
  if (p >= 0.5) return "< 2 : 1";
  const odds = 1 / p;
  // A double carries ~15-16 significant digits, so very large odds are
  // shown in scientific notation instead of with meaningless trailing digits.
  if (odds >= 1e15) {
    const [man, exp] = odds.toExponential(2).split("e");
    return `1 in ${man} × 10${toSuperscript(parseInt(exp, 10))}`;
  }
  return "1 in " + Math.round(odds).toLocaleString("en-US");
}

/* Accuracy as a percentage with enough decimals to show at least two
   significant digits of the shortfall from 100 % (so 99.999955 is not
   rounded to 100.0000). */
function formatAccuracy(acc) {
  const shortfall = 100 - acc;
  if (!(shortfall > 0)) return "100";
  const decimals = Math.min(10, Math.max(2, Math.ceil(-Math.log10(shortfall)) + 1));
  return acc.toFixed(decimals);
}

// "τ-b+: 0.12345" or, when the next-higher tau-a differs, "τ-b+: 0.12345 / τ-a: 0.12500".
function formatTauLine(label, tau, adjustedTau) {
  const base = `${label}: ${tau.toFixed(5)}`;
  return adjustedTau !== tau ? `${base} / τ-a: ${adjustedTau.toFixed(5)}` : base;
}

/* Observed hierarchy as a string of letters. Each experiment gets a unique
   letter A, B, C, … in order of predicted value (prediction ties get
   consecutive letters, being different experiments). The letters are then
   listed in observed order, with observation-tied groups in parentheses. */
function hierarchySequence(data) {
  if (data.length < 2)  return DASH;
  if (data.length > 26) return "(too many elements for letter display)";

  const byPred = [...data].sort(byPredictedThenObserved);
  const letterOf = new Map(byPred.map((m, i) => [m, String.fromCharCode(65 + i)]));
  const byObs = [...byPred].sort((a, b) => a.ob - b.ob);
  const tied = (a, b) => Math.abs(a.ob - b.ob) < TIE_EPS;

  let seq = "";
  byObs.forEach((m, i) => {
    const tiedWithPrev = i > 0 && tied(m, byObs[i - 1]);
    const tiedWithNext = i < byObs.length - 1 && tied(m, byObs[i + 1]);
    if (!tiedWithPrev && tiedWithNext) seq += "(";
    seq += letterOf.get(m);
    if (tiedWithPrev && !tiedWithNext)       seq += ") ";
    else if (!tiedWithPrev && !tiedWithNext) seq += " ";
  });
  return seq.trim();
}
