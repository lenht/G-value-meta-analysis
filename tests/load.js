/* Loads the page's calculation scripts into a Node vm context — the same
   classic scripts the browser runs, with no DOM. Used by the tests. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const SCRIPTS = ["config", "selection", "stats", "format"];   // everything that needs no DOM

function loadCalculator() {
  const ctx = vm.createContext({ console });
  SCRIPTS.forEach(name => {
    const file = path.join(root, "js", name + ".js");
    vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
  });
  const data = JSON.parse(fs.readFileSync(path.join(root, "data", "g-value-meta-analysis-data.json"), "utf8"));
  vm.runInContext("loadMeasurements(" + JSON.stringify(data.measurements) + ")", ctx);
  const run = code => vm.runInContext(code, ctx);

  return {
    run,
    measurements: data.measurements,

    /* Select a scenario.
         filters:      quick-filter keys that are switched on (see FILTERS in js/config.js)
         excludeTypes: categories left out of the selection
         speculative:  "alleged" (Pb–Pb, Hg–Hg) or "reported" (Pb–brass, Hg–brass)
         exclude:      labels (substrings) of measurements to leave out */
    select({ filters = ["bigsd", "outofrange"], excludeTypes = ["conflicting", "largescale", "homogenized"], speculative = "alleged", exclude = [] } = {}) {
      run(`setSpeculativeMode(${JSON.stringify(speculative)})`);
      run(`activeFilters = new Set(${JSON.stringify(filters)})`);
      const ids = data.measurements
        .filter(m => !excludeTypes.includes(m.type))
        .filter(m => !exclude.some(x => m.label.includes(x)))
        .map(m => m.id);
      run(`activeIds = new Set(${JSON.stringify(ids)})`);
      return this;
    },

    /* Everything the page shows for the current selection, as text. */
    results() {
      return JSON.parse(run(`(() => {
        const data = getActiveData();
        const s = kendallTauB(data);
        const a = agreementSummary(data, grReading);
        const j = jointComparativeLikelihood(data);
        const f = fisherCombinedP(data, "pAgr");
        return JSON.stringify({
          n: data.length,
          tau: s.tau, z: s.z, p: s.p, tauOdds: formatOdds(s.p),
          avgSPD: a.avgSPD, avgGR: a.avgGR,
          withinSPD: a.withinSPD, withinGR: a.withinGR,
          fisherOdds: formatOdds(f.p), fisherK: f.k,
          jointOdds: formatJointOdds(j), jointL: j.L,
        });
      })()`));
    },
  };
}

module.exports = { loadCalculator };
