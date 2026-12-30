/* ─────────────────────────────────────────────
   selection.js
   Which measurements are in the analysis: the loaded data, the selected ids,
   the active quick filters and the Pontikis composition switch.
   State only — no DOM, and nothing is drawn here.
   ───────────────────────────────────────────── */

let META_DATA = [];   // set by loadMeasurements()

let speculativeMode = SPECULATIVE_DEFAULT_MODE;

// True when m is a speculative entry belonging to the group that is
// currently switched off.
function isSpeculativeLocked(m) {
  if (m.type !== "speculative") return false;
  return !SPECULATIVE_GROUPS[speculativeMode].ids.includes(m.id);
}

// The measurement that GR is judged against in the within-margins check:
// for an alleged Pontikis entry its reported counterpart, otherwise m itself.
function grReading(m) {
  const id = REPORTED_READING_OF[m.id];
  return id === undefined ? m : META_DATA.find(x => x.id === id) || m;
}

function setSpeculativeMode(mode) {
  if (!SPECULATIVE_GROUPS[mode]) return;
  speculativeMode = mode;
  // Deselect the group that is now off; select everything in the group now on.
  Object.entries(SPECULATIVE_GROUPS).forEach(([key, group]) => {
    group.ids.forEach(id => (key === mode ? activeIds.add(id) : activeIds.delete(id)));
  });
}

// Default filters: SD ≥ 0.01 and "Outside 6.666 – 6.676" (as in the paper's default selection).
let activeIds;   // set by loadMeasurements()
let activeFilters = new Set(["bigsd", "outofrange"]);

const FILTER_BY_KEY = new Map(FILTERS.map(f => [f.key, f]));

function isFilteredOut(m) {
  return [...activeFilters].some(key => FILTER_BY_KEY.get(key).fn(m));
}

function getActiveData() {
  // Return the active filtered set directly — no averaging.
  // Entries that share the same predicted value are handled correctly
  // by tau-b via the T1 (prediction-tie) count; their relationships
  // with all other entries are still fully counted as concordant or
  // discordant pairs.
  // Locked speculative entries (the composition currently switched off)
  // are excluded here as a safety net, so the two mutually exclusive
  // readings of Pontikis (1971) can never both reach the statistics.
  const active = META_DATA.filter(
    m => activeIds.has(m.id) && !isFilteredOut(m) && !isSpeculativeLocked(m)
  );

  // Safety net: if the same underlying measurement is ever stored under
  // two different ids (as Hubler 1995-A once was, in both the
  // lowest-value and large-scale categories), this makes sure it is
  // never counted twice. Currently no such duplicates exist.
  const seen = new Set();
  const deduped = [];
  for (const m of active) {
    const key = `${m.label}|${m.pair}|${m.pr}|${m.ob}|${m.sd}|${m.year}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(m);
  }
  return deduped;
}

// Default selection: every category not excluded by type, minus the
// speculative composition that is switched off by default — the two
// readings of Pontikis (1971) are mutually exclusive and must never
// both start out selected.
function defaultActiveIds() {
  const lockedAtStart = new Set(
    Object.entries(SPECULATIVE_GROUPS)
      .filter(([key]) => key !== SPECULATIVE_DEFAULT_MODE)
      .flatMap(([, g]) => g.ids)
  );
  return new Set(
    META_DATA
      .filter(m => !DEFAULT_EXCLUDED_TYPES.has(m.type) && !lockedAtStart.has(m.id))
      .map(m => m.id)
  );
}

// Install the dataset and reset the selection to the paper's default.
function loadMeasurements(measurements) {
  META_DATA = measurements;
  activeIds = defaultActiveIds();
}
