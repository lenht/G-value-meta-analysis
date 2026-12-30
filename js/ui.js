/* ─────────────────────────────────────────────
   ui.js
   The page: statistics panel, filter buttons, measurement cards and boot.
   All DOM access lives here and in chart.js.
   ───────────────────────────────────────────── */

// Display state: which measurement cards are expanded, which categories are folded away.
let openDetails   = new Set();
let collapsedCats = new Set();

/* ══════════════════════════════════════════════
   STATS PANEL
   ══════════════════════════════════════════════ */

// Write text into an element, if the page has it.
function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

// Rank-correlation results: tau_b+, z, p, odds, concordant/discordant, ties.
function showRankTest(s) {
  setText("s-n",    s.n);
  setText("s-tau",  s.tau !== null ? formatTauLine("τ-b+", s.tau, s.adjustedTau) : DASH);
  setText("s-z",    s.z   !== null ? s.z.toFixed(4) : DASH);
  setText("s-p",    formatP(s.p));
  setText("s-odds", formatOdds(s.p));
  setText("s-cd",   `${s.C} – ${s.D}`);
  setText("s-ties", `${s.T1} pred / ${s.T2} obs`);

  // Standard tau-b (joint ties dropped) with its own z / p / odds, for comparison.
  setText("s-tau-std", s.tauStd !== null
    ? `${formatTauLine("τ-b", s.tauStd, s.adjustedTauStd)}  ·  z ${s.zStd.toFixed(4)}  ·  p ${formatP(s.pStd)}  ·  odds ${formatOdds(s.pStd)}`
    : DASH);
}

// Average agreement (mean of min/max × 100 against SPD and against CODATA 6.6743)
// and the number of measurements agreeing within their margins of error.
function showAgreement(data) {
  const a = agreementSummary(data, grReading);
  if (a === null) {
    ["s-avg-spd", "s-avg-gr", "s-within-spd", "s-within-gr"].forEach(id => setText(id, DASH));
    return;
  }
  setText("s-avg-spd", formatAccuracy(a.avgSPD) + " %");
  setText("s-avg-gr",  formatAccuracy(a.avgGR) + " %");
  const fmt = k => `${k} of ${a.n} (${(100 * k / a.n).toFixed(1)} %)`;
  setText("s-within-spd", fmt(a.withinSPD));
  setText("s-within-gr",  fmt(a.withinGR));
}

// Fisher-combined range-based p, and the joint comparative likelihood of GR vs SPD.
function showCombinedTests(data) {
  // Not every measurement carries a pAgr, so k (combined) is reported next to n (selected).
  const fisher = fisherCombinedP(data, "pAgr");
  if (fisher.p !== null) {
    const countNote = fisher.k !== data.length ? `n=${fisher.k} of ${data.length} selected` : `n=${fisher.k}`;
    setText("s-p-fisher", `${formatP(fisher.p)}  ·  odds ${formatOdds(fisher.p)}  ·  ${countNote}`);
  } else {
    setText("s-p-fisher", "— (no selected measurement has an agreement p-value)");
  }

  // Likelihoods multiply (L_tot = 1/(1 + ΠI)); they are not p-values, so no Fisher.
  const joint = jointComparativeLikelihood(data);
  setText("s-p-fisher-comp", joint.L !== null ? formatJointLikelihood(joint) : "— (no measurement selected)");
}

function updateStats() {
  const data = getActiveData();
  showRankTest(kendallTauB(data));
  showAgreement(data);
  setText("s-seq", hierarchySequence(data));
  showCombinedTests(data);
  drawChart(data);
}

// A selection changed: recompute the statistics and redraw the cards.
function refresh() {
  updateStats();
  renderCards();
}

/* ══════════════════════════════════════════════
   FILTER BUTTONS
   ══════════════════════════════════════════════ */

// Add `id` to the set, or remove it when already there.
function toggleInSet(set, id) {
  if (set.has(id)) set.delete(id); else set.add(id);
}

function buildFilters() {
  const wrap = document.getElementById("filter-btns");
  if (!wrap) return;

  FILTERS.forEach(f => {
    const btn = document.createElement("button");
    btn.className   = "filter-btn";
    btn.textContent = f.label;
    btn.dataset.key = f.key;
    if (activeFilters.has(f.key)) btn.classList.add("active");   // defaults start active

    btn.addEventListener("click", () => {
      toggleInSet(activeFilters, f.key);
      btn.classList.toggle("active", activeFilters.has(f.key));
      refresh();
    });

    wrap.appendChild(btn);
  });
}

/* ══════════════════════════════════════════════
   MEASUREMENT CARDS
   ══════════════════════════════════════════════ */

// The composition switch shown at the top of the speculative category.
function buildSpeculativeSwitch() {
  const box = document.createElement("div");
  box.className = "spec-switch";
  box.innerHTML = `
    <div class="spec-switch-label">Pontikis (1971) composition</div>
    <div class="spec-switch-btns" role="radiogroup" aria-label="Pontikis (1971) composition">
      ${Object.entries(SPECULATIVE_GROUPS).map(([key, g]) => `
        <button type="button" role="radio"
                class="spec-switch-btn${key === speculativeMode ? " active" : ""}"
                aria-checked="${key === speculativeMode}"
                data-mode="${key}">${g.label}</button>`).join("")}
    </div>
    <p class="spec-switch-note">${SPECULATIVE_GROUPS[speculativeMode].note}
      The two readings are mutually exclusive, so only one can be selected at a time.</p>`;

  box.querySelectorAll(".spec-switch-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      if (btn.dataset.mode === speculativeMode) return;
      setSpeculativeMode(btn.dataset.mode);
      refresh();
    });
  });
  return box;
}

// Category header: collapse toggle (dot, title, "selected / total") and the "Select all" button.
// Collapsing only hides the list: every measurement keeps its selection state,
// and the count shows how much of a folded category is in the analysis.
function buildCategoryHeader(cat, items, selectable, collapsed) {
  const allOn = selectable.length > 0 && selectable.every(m => activeIds.has(m.id));
  const nOn = items.filter(m => activeIds.has(m.id) && !isSpeculativeLocked(m)).length;

  const hdr = document.createElement("div");
  hdr.className = "meas-cat-hdr";
  hdr.innerHTML = `
      <button type="button" class="meas-cat-toggle" aria-expanded="${!collapsed}"
              aria-controls="cat-body-${cat.key}"
              title="${collapsed ? "Show" : "Hide"} the measurements in this category">
        <span class="meas-cat-chev" aria-hidden="true">▾</span>
        <span class="meas-cat-title">
          <span class="meas-cat-dot" style="background:${cat.color};"></span>
          <span>${cat.title}
            <span class="meas-cat-count">(${nOn}/${items.length} selected)</span></span>
        </span>
      </button>
      <button type="button" class="meas-sel-all" data-cat="${cat.key}">
        ${allOn ? "Deselect all" : "Select all"}
      </button>`;

  hdr.querySelector(".meas-cat-toggle").addEventListener("click", () => {
    toggleInSet(collapsedCats, cat.key);
    renderCards();
  });

  hdr.querySelector(".meas-sel-all").addEventListener("click", () => {
    const shouldTurnOn = !selectable.every(m => activeIds.has(m.id));
    selectable.forEach(m => shouldTurnOn ? activeIds.add(m.id) : activeIds.delete(m.id));
    refresh();
  });
  return hdr;
}

// "Yes" / "No" in green / red.
function yesNoSpan(ok) {
  return `<span class="${ok ? "meas-within-yes" : "meas-within-no"}">${ok ? "Yes" : "No"}</span>`;
}

// The expandable detail block of one card.
function cardDetailHtml(m, isOpen) {
  const withinSPD = agreesWithinErrors(m.ob, m.sd, m.pr, SPD_SIGMA_PRED);
  const gr        = grReading(m);
  const withinGR  = agreesWithinErrors(gr.ob, gr.sd, GR_VALUE, GR_SIGMA_PRED);
  const grNote    = gr === m ? "" : ` <em>(judged on the reported reading, ${gr.pair}: ${formatObserved(gr)} ± ${gr.sd})</em>`;
  const acc       = formatAccuracy(agreementPercent(m.ob, m.pr));

  return `
        <div class="meas-detail${isOpen ? " open" : ""}">
          <strong>Material pair:</strong> ${m.pair}<br>
          <strong>SPD predicted:</strong> ${m.pr.toFixed(6)}<br>
          <strong>Observed:</strong> ${formatObserved(m)} ± ${m.sd}<br>
          <strong>SPD accuracy:</strong> ${acc}%<br>
          <strong>GR accuracy (CODATA 6.6743):</strong> ${formatAccuracy(agreementPercent(m.ob, GR_VALUE))}%<br>
          <strong>Setup:</strong> ${SCALE_LABELS[m.scale] || m.scale}<br>
          <strong>SPD agrees within margins of error:</strong>
            ${yesNoSpan(withinSPD)}<br>
          <strong>GR agrees within margins of error:</strong>
            ${yesNoSpan(withinGR)}${grNote}<br>
          <strong>Range-based p-value:</strong> ${m.pAgr !== undefined ? formatP(m.pAgr) : "not available (outside 6.666–6.676 null range, or not yet computed)"}<br>
          <strong>Comparative likelihood (GR vs. SPD):</strong> ${m.pComp !== undefined ? formatP(m.pComp) : "not available (not yet computed)"}${m.note ? `<br><strong>Note:</strong> ${m.note}` : ""}
        </div>`;
}

function buildCard(m) {
  const locked   = isSpeculativeLocked(m);
  const active   = activeIds.has(m.id) && !locked;
  const filtered = isFilteredOut(m);
  const isOpen   = openDetails.has(m.id);

  const card = document.createElement("div");
  card.className = `meas-card${active ? " active" : ""}${filtered ? " filtered" : ""}${locked ? " locked" : ""}`;

  card.innerHTML = `
        <div class="meas-row">
          <div class="meas-chk${active ? " on" : ""}">✓</div>
          <div class="meas-info">
            <div class="meas-name">${m.label}</div>
            <div class="meas-meta">${m.pair} &middot; ${m.year} &middot; ${TYPE_LABELS[m.type]}${filtered ? " &middot; <em>filtered out</em>" : ""}${locked ? " &middot; <em>switch composition to use</em>" : ""}</div>
          </div>
          <div class="meas-toggle">${isOpen ? "▲" : "▼"}</div>
        </div>${cardDetailHtml(m, isOpen)}`;

  // Toggle active on row click (locked speculative entries ignore it —
  // the composition switch is what turns them on)
  card.querySelector(".meas-row").addEventListener("click", () => {
    if (locked) return;
    toggleInSet(activeIds, m.id);
    refresh();
  });

  // Toggle detail on arrow click
  card.querySelector(".meas-toggle").addEventListener("click", e => {
    e.stopPropagation();
    toggleInSet(openDetails, m.id);
    renderCards();
  });

  return card;
}

function renderCards() {
  const wrap = document.getElementById("meas-lists");
  if (!wrap) return;
  wrap.innerHTML = "";

  CATEGORIES.forEach(cat => {
    const items = META_DATA.filter(cat.fn);
    if (!items.length) return;

    // Entries the user can actually toggle (locked speculative entries
    // are excluded, so "Select all" never turns on both compositions).
    const selectable = items.filter(m => !isSpeculativeLocked(m));

    const collapsed = collapsedCats.has(cat.key);

    const group = document.createElement("div");   // category wrapper with border
    group.className = `meas-cat-group${collapsed ? " collapsed" : ""}`;
    group.appendChild(buildCategoryHeader(cat, items, selectable, collapsed));
    if (cat.key === "speculative" && !collapsed) group.appendChild(buildSpeculativeSwitch());

    const body = document.createElement("div");
    body.className = "meas-cat-body";
    body.id = `cat-body-${cat.key}`;
    body.hidden = collapsed;
    group.appendChild(body);
    wrap.appendChild(group);

    items.forEach(m => body.appendChild(buildCard(m)));
  });
}

// "Expand all / Collapse all" above the measurement list.
function buildCollapseAll() {
  const exp = document.getElementById("expand-all");
  const col = document.getElementById("collapse-all");
  if (exp) exp.addEventListener("click", () => { collapsedCats.clear(); renderCards(); });
  if (col) col.addEventListener("click", () => { CATEGORIES.forEach(c => collapsedCats.add(c.key)); renderCards(); });
}

/* ══════════════════════════════════════════════
   BOOT
   ══════════════════════════════════════════════ */

window.addEventListener("resize", () => drawChart(getActiveData()));

(window.META_ANALYSIS_DATA
   ? Promise.resolve(window.META_ANALYSIS_DATA)          // embedded copy (works from disk)
   : fetch("data/g-value-meta-analysis-data.json").then(response => response.json()))
  .then(data => {
    loadMeasurements(data.measurements);

    buildFilters();
    buildChartModes();
    buildCollapseAll();
    renderCards();
    updateStats();
  })
  .catch(error => {
    console.error("Could not load meta-analysis data:", error);
    const list = document.getElementById("meas-lists");
    if (list) {
      list.innerHTML =
        "Could not load measurement data. Make sure g-value-meta-analysis-data.json is in the data/ folder alongside the HTML files.";
    }
  });
