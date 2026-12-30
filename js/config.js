/* ─────────────────────────────────────────────
   config.js
   Static configuration of the meta-analysis: category labels and order,
   the two mutually exclusive readings of Pontikis (1971), the quick
   filters and the default selection. No state, no DOM.
   ───────────────────────────────────────────── */

/* ══════════════════════════════════════════════
   DATA
   Each entry:
     id       – unique integer
     label    – researcher(s) + year, shown on card
     pair     – "SourceMass–TestMass" material label
     pr       – SPD-predicted G-value
     ob       – measured (observed) G-value
     sd       – standard deviation of measurement
     year     – year of publication
     type     – category key (see below)
   ══════════════════════════════════════════════ */

/* ══════════════════════════════════════════════
   CATEGORIES (type field) — the 12 sections of the data file
   and of the paper, in the same order:
     "high"            – mutually agreeing values from high precision Cavendish
                          experiments
     "speculative"     – speculative test mass (Pontikis Pb & Hg)
     "lowestval"       – lowest value selected (insufficient isolation)
     "conflictingHigh" – conflicting with other high precision values
     "conflictingPub"  – conflicting only with other values from the same publication
     "conflicting"     – values conflicting both externally and internally
                          ("double conflicting")
     "largescale"      – Poynting type experiments with large field masses
                          (several tons), intermediate range gravity
     "smallfield"      – Poynting type experiments with small field masses
     "homogenized"     – "Averages of missing values": averages of mixed/heterogeneous
                          compositions (Pontikis 1972,
                          and the two 19th-century multi-material trials Reich 1838 & Bailey 1843)
     "century19"       – 19th century Cavendish experiments
     "lowprec20"       – 20th century Cavendish experiments with low precision
                          but within the normal range
     "unique"          – experiments with unique designs
   Individual values behind a "conflicting" average (e.g. Luther 1997
   coated / uncoated) are not listed; only the average is.
   Notation for damping disks:
     SM – [TM ≪ DD]  means source mass – [test mass ≪ dominant damping disk]
     DD  = damping disk (aluminum)
     ECD = eddy current damper (steel/iron)
   ══════════════════════════════════════════════ */

/* The measurements themselves live in data/g-value-meta-analysis-data.json
   (also embedded as data/g-value-meta-analysis-data.js so the page opens
   from disk). Each entry has the fields id, label, pair, pr, ob, sd, year,
   type, scale, and optionally pAgr, pComp, obDec, note — see data/SCHEMA.md. */

const TYPE_LABELS = {
  high:            "Mutually agreeing values from high precision Cavendish experiments",
  speculative:     "Speculative test mass (Pontikis Pb & Hg)",
  lowestval:       "Lowest value selected (insufficient isolation)",
  conflictingHigh: "Conflicting with other high precision values",
  conflictingPub:  "Conflicting only with other values from the same publication",
  conflicting:     "Values conflicting both externally and internally",
  largescale:      "Poynting type experiments with large field masses (several tons) - intermediate range gravity",
  smallfield:      "Poynting type experiments with small field masses",
  homogenized:     "Averages of missing values",
  century19:       "19th century Cavendish experiments",
  lowprec20:       "20th century Cavendish experiments with low precision but within the normal range",
  unique:          "Experiments with unique designs",
};

const SCALE_LABELS = {
  lab:   "Laboratory",
  large: "Large-scale / long-range",
};

/* Categories and their order follow the paper and the data file;
   the titles use the same wording. */
const CATEGORIES = [
  { key: "high",            color: "#3F7F6B", title: TYPE_LABELS.high },
  { key: "speculative",     color: "#7A6A8E", title: TYPE_LABELS.speculative },
  { key: "lowestval",       color: "#8B7D6B", title: TYPE_LABELS.lowestval },
  { key: "conflictingHigh", color: "#A65E2E", title: TYPE_LABELS.conflictingHigh },
  { key: "conflictingPub",  color: "#C08A55", title: TYPE_LABELS.conflictingPub },
  { key: "conflicting",     color: "#7E4A2C", title: TYPE_LABELS.conflicting },
  { key: "largescale",      color: "#5B8FA8", title: TYPE_LABELS.largescale },
  { key: "smallfield",      color: "#8DB3C4", title: TYPE_LABELS.smallfield },
  { key: "homogenized",     color: "#3D5A6E", title: TYPE_LABELS.homogenized },
  { key: "century19",       color: "#9A948A", title: TYPE_LABELS.century19 },
  { key: "lowprec20",       color: "#6E6A64", title: TYPE_LABELS.lowprec20 },
  { key: "unique",          color: "#B5A27A", title: TYPE_LABELS.unique },
].map(c => ({ ...c, fn: m => m.type === c.key }));

/* ══════════════════════════════════════════════
   SPECULATIVE TEST MASS — MUTUALLY EXCLUSIVE COMPOSITIONS
   ══════════════════════════════════════════════
   Pontikis (1971) reported lead and mercury source masses paired with
   brass test masses ("reported"). Sky Darmos' re-evaluation is that he
   most likely also ran identical-material trials, lead–lead and
   mercury–mercury ("alleged"). Each source mass therefore has two
   candidate readings of the SAME experiment, and only one can be true,
   so they must never be selected together — doing so would count one
   source mass twice in the rank correlation and the Fisher
   combinations.

   The switch below picks exactly one group; entries in the other group
   are locked (greyed, not selectable) until the switch is flipped.
   Default is "alleged" (lead–lead, mercury–mercury).                    */

const SPECULATIVE_GROUPS = {
  alleged: {
    label: "Alleged",
    ids: [60, 61],   // Pb–Pb?, Hg–Hg?
    note: "Alleged composition: lead–lead and mercury–mercury, i.e. identical-material source and test masses.",
  },
  reported: {
    label: "Reported",
    ids: [62, 63],   // Pb–Brass, Hg–Brass
    note: "Reported composition: lead–brass and mercury–brass, exactly as published.",
  },
};
const SPECULATIVE_DEFAULT_MODE = "alleged";

/* The two readings pair up in order: alleged Pb–Pb ↔ reported Pb–brass,
   alleged Hg–Hg ↔ reported Hg–brass. For the count "GR agrees within
   margins of error", GR is always judged against the REPORTED reading
   (what was actually published, with its own standard deviation),
   whichever composition the switch is on. The average percent
   agreement in value is the same for both readings and is unaffected. */
const REPORTED_READING_OF = Object.fromEntries(
  SPECULATIVE_GROUPS.alleged.ids.map((id, i) => [id, SPECULATIVE_GROUPS.reported.ids[i]])
);

const FILTERS = [
  { key: "bigsd",       label: "SD ≥ 0.01",                        fn: m => m.sd >= 0.01 },
  { key: "outofrange",  label: "Outside 6.666 – 6.676",            fn: m => m.ob < 6.666 || m.ob > 6.676 },
  { key: "largescale",  label: "Poynting, large field masses",      fn: m => m.type === "largescale" },
  { key: "smallfield",  label: "Poynting, small field masses",      fn: m => m.type === "smallfield" },
  { key: "lowprec",     label: "Low precision (19th & 20th century)", fn: m => m.type === "century19" || m.type === "lowprec20" },
  { key: "unique",      label: "Unique designs",                    fn: m => m.type === "unique" },
  { key: "homogenized", label: "Averages of missing values",        fn: m => m.type === "homogenized" },
  { key: "speculative", label: "Speculative test mass",             fn: m => m.type === "speculative" },
  { key: "lowestval",   label: "Lowest value selected",             fn: m => m.type === "lowestval" },
  { key: "conflicting", label: "Double conflicting values",         fn: m => m.type === "conflicting" },
];

// Default selection (the paper's): every category except the double
// conflicting values ("conflicting"), the Poynting experiments with large
// field masses ("largescale", intermediate range gravity) and the averages
// of missing values ("homogenized"). The SD ≥ 0.01 and "Outside 6.666 –
// 6.676" filters (below) are then applied on top.
const DEFAULT_EXCLUDED_TYPES = new Set(["conflicting","largescale","homogenized"]);
