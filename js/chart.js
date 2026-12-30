/* ─────────────────────────────────────────────
   chart.js
   The canvas chart of the selected measurements: "gap" view (predicted ring,
   observed dot, SD band) and "residual" view (observed − predicted).
   Reads the selection through getActiveData(); draws into #meta-canvas.
   ───────────────────────────────────────────── */

/* ══════════════════════════════════════════════
   CHART
   ══════════════════════════════════════════════
   The canvas height is controlled in CSS (a fixed 2:1 aspect ratio —
   see #meta-canvas in g-value-meta-analysis.html), so
   the chart keeps a screenshot-friendly shape at any window width
   instead of stretching into a very wide, flat strip. Everything below
   simply draws into whatever size the canvas ends up with.             */

// Two views of the same data (the user switches with the buttons above the chart):
//   "gap"      – predicted value as a ring, observed value as a dot, a thin
//                line for the gap between them and a soft band for the SD
//   "residual" – observed − predicted; the horizontal line is the prediction,
//                the dot's height is the gap and the whisker is the SD
let chartMode = "gap";

const CHART_MODE_BUTTONS = [["gap", "mode-gap"], ["residual", "mode-res"]];

// Error bars / bands are for observed values only. A prediction's own
// uncertainty (±0.000228) is about the size of its marker and is not drawn.
const CHART_NOTES = {
  gap:      "G in 10⁻¹¹ m³ kg⁻¹ s⁻². Ordered by predicted value. The band is the standard deviation of the observed value; the line is the gap between observed and predicted. Predictions have no error bars: their uncertainty (±0.000228) is about the size of the ring. Bands longer than the chart are cut at its edge.",
  residual: "Observed minus predicted, in 10⁻¹¹ m³ kg⁻¹ s⁻². Ordered by predicted value. The horizontal line is the prediction; the whisker is the standard deviation of the observed value. Predictions have no error bars: their uncertainty (±0.000228) is about the width of the line. Whiskers longer than the chart are cut at its edge."
};

const CHART_KEYS = {
  gap: [
    ['<span class="key-ring"></span>', "Predicted"],
    ['<span class="key-dot"></span>', "Observed"],
    ['<span class="key-line"></span>', "Gap"],
    ['<span class="key-band"></span>', "±SD"]
  ],
  residual: [
    ['<span class="key-zero"></span>', "Prediction"],
    ['<span class="key-dot"></span>', "Observed − predicted"],
    ['<span class="key-whisker"></span>', "±SD"]
  ]
};

// The chart always renders on a fixed white background (as in the paper),
// so ink colors are always the dark-on-white variants.
const CHART_COLORS = {
  bg:       "#ffffff",
  tickText: "#4A4E52",
  grid:     "#ECE6DC",
  axis:     "#8B8478",
  label:    "#22313C",
  pred:     "#3D5A6E",   // predicted: blue
  obs:      "#A65E2E",   // observed: orange
  whisker:  "#6B3A1C",   // SD whisker (residual view)
};

const CHART_SIZES = {
  labelAngle: Math.PI * 55 / 180,
  labelPx: 11,    // x-axis material-pair labels
  tickPx:  11,    // y-axis value labels
  ringR:   5,     // predicted ring radius
  dotR:    3.8,   // observed dot radius
  bandW:   8,     // SD band width
  cap:     4,     // whisker cap half-width
};

function updateChartKey() {
  const key  = document.getElementById("chart-legend");
  const note = document.getElementById("chart-note");
  if (key)  key.innerHTML = CHART_KEYS[chartMode].map(([sw, t]) => `<span class="chart-key-item">${sw}${t}</span>`).join("");
  if (note) note.textContent = CHART_NOTES[chartMode];
  CHART_MODE_BUTTONS.forEach(([mode, id]) => {
    const b = document.getElementById(id);
    if (!b) return;
    b.classList.toggle("active", chartMode === mode);
    b.setAttribute("aria-pressed", String(chartMode === mode));
  });
}

function buildChartModes() {
  CHART_MODE_BUTTONS.forEach(([mode, id]) => {
    const b = document.getElementById(id);
    if (!b) return;
    b.addEventListener("click", () => {
      chartMode = mode;
      updateChartKey();
      drawChart(getActiveData());
    });
  });
  updateChartKey();
}

// A tick step that gives at most about ten labelled lines.
function niceStep(range) {
  return [0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1].find(q => range / q <= 10) || 1;
}

// Size the canvas to its CSS pixel size × dpr (for crispness) and clear it.
function sizeCanvas(canvas, ctx) {
  const dpr  = Math.round(window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const W = Math.round(rect.width);
  const H = Math.round(rect.height);
  canvas.width  = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  return { W, H };
}

// Vertical range. Short SDs (< 0.01) widen the axis so their bars fit;
// longer ones are cut at the plot edge so one very imprecise value cannot
// flatten the chart.
function chartValueRange(sorted, residual) {
  if (!residual) {
    const vals = sorted.flatMap(d => [d.pr, d.ob, ...(d.sd < 0.01 ? [d.ob - d.sd, d.ob + d.sd] : [])]);
    return { minV: Math.min(...vals) - 0.0006, maxV: Math.max(...vals) + 0.0006 };
  }
  const res = sorted.flatMap(d => {
    const r = d.ob - d.pr;
    return [r, ...(d.sd < 0.01 ? [r - d.sd, r + d.sd] : [])];
  });
  const m = Math.max(...res.map(Math.abs)) * 1.1 || 0.001;
  return { minV: -m, maxV: m };
}

// Everything the drawing steps share: data order, value range, plot margins and scales.
function makeChartView(ctx, sorted, residual, W, H) {
  const { minV, maxV } = chartValueRange(sorted, residual);
  const { labelAngle, labelPx, tickPx } = CHART_SIZES;

  // Bottom margin is sized to the longest rotated material label, so
  // long pairs (e.g. Dy₆Fe₂₃–Dy₆Fe₂₃) are never clipped no matter how
  // short or tall the canvas is.
  ctx.font = `${labelPx}px Arial`;
  const maxLabelW = Math.max(...sorted.map(d => ctx.measureText(d.pair).width));
  const labelDrop = Math.ceil(maxLabelW * Math.sin(labelAngle) + labelPx * Math.cos(labelAngle));

  // Left margin must fit the widest y tick label ("+0.0050") plus its gap.
  ctx.font = `${tickPx}px monospace`;
  const tickW = Math.ceil(ctx.measureText("+0.0050").width);
  const PL = Math.max(62, tickW + 18), PR = 18, PT = 18;
  const PB = Math.max(62, labelDrop + 18);
  const pw = W - PL - PR;
  const ph = H - PT - PB;

  // Keep the first and last points off the axis and the right edge, so no marker is cut.
  const XPAD = 14;
  const xOf = i => PL + XPAD + (sorted.length < 2 ? (pw - 2 * XPAD) / 2 : (i / (sorted.length - 1)) * (pw - 2 * XPAD));
  const yOf = v => PT + ph - ((v - minV) / (maxV - minV)) * ph;

  const fmtTick = t => residual
    ? (t > 1e-12 ? "+" : t < -1e-12 ? "−" : "") + Math.abs(t).toFixed(4)
    : t.toFixed(4);

  return { sorted, residual, minV, maxV, PL, PT, pw, ph, xOf, yOf, fmtTick };
}

// y-axis grid lines and tick labels
function drawGrid(ctx, v) {
  const step = niceStep(v.maxV - v.minV);
  const k0 = Math.ceil(v.minV / step - 1e-9), k1 = Math.floor(v.maxV / step + 1e-9);
  for (let k = k0; k <= k1; k++) {
    const t = k * step;
    const y = Math.round(v.yOf(t)) + 0.5;   // half-pixel for crisp lines
    ctx.strokeStyle = CHART_COLORS.grid;
    ctx.lineWidth   = 1;
    ctx.beginPath(); ctx.moveTo(v.PL, y); ctx.lineTo(v.PL + v.pw, y); ctx.stroke();
    ctx.fillStyle    = CHART_COLORS.tickText;
    ctx.font         = `${CHART_SIZES.tickPx}px monospace`;
    ctx.textAlign    = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(v.fmtTick(t), v.PL - 5, y);
  }
}

function drawAxes(ctx, v) {
  ctx.strokeStyle = CHART_COLORS.axis;
  ctx.lineWidth   = 1.5;
  ctx.beginPath(); ctx.moveTo(v.PL + 0.5, v.PT); ctx.lineTo(v.PL + 0.5, v.PT + v.ph); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(v.PL, v.PT + v.ph + 0.5); ctx.lineTo(v.PL + v.pw, v.PT + v.ph + 0.5); ctx.stroke();
}

// x-axis material-pair labels, rotated
function drawPairLabels(ctx, v) {
  ctx.fillStyle    = CHART_COLORS.label;
  ctx.font         = `${CHART_SIZES.labelPx}px Arial`;
  ctx.textBaseline = "top";
  v.sorted.forEach((d, i) => {
    ctx.save();
    ctx.translate(v.xOf(i), v.PT + v.ph + 6);
    ctx.rotate(-CHART_SIZES.labelAngle);
    ctx.textAlign = "right";
    ctx.fillText(d.pair, 0, 0);
    ctx.restore();
  });
}

function disc(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); }

// "gap" view: SD bands, dotted gap lines, predicted rings, observed dots.
function drawGapMarks(ctx, v) {
  const { sorted, xOf, yOf } = v;
  const { bandW, ringR, dotR } = CHART_SIZES;

  ctx.fillStyle = "rgba(166,94,46,0.26)";   // 1. SD band behind the dot
  sorted.forEach((d, i) => {
    const y0 = yOf(d.ob + d.sd), y1 = yOf(d.ob - d.sd);
    ctx.fillRect(xOf(i) - bandW / 2, y0, bandW, y1 - y0);
  });

  ctx.strokeStyle = "rgba(166,94,46,0.9)";  // 2. a thin dotted line from prediction to observation
  ctx.lineWidth   = 1.6;
  ctx.lineCap     = "round";
  ctx.setLineDash([0.1, 3.6]);
  sorted.forEach((d, i) => {
    ctx.beginPath(); ctx.moveTo(xOf(i), yOf(d.pr)); ctx.lineTo(xOf(i), yOf(d.ob)); ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.lineCap = "butt";

  ctx.lineWidth = 2;                        // 3. predicted rings, then observed dots on top
  sorted.forEach((d, i) => {
    disc(ctx, xOf(i), yOf(d.pr), ringR);
    ctx.fillStyle = CHART_COLORS.bg; ctx.fill();
    ctx.strokeStyle = CHART_COLORS.pred; ctx.stroke();
  });
  ctx.fillStyle = CHART_COLORS.obs;
  sorted.forEach((d, i) => { disc(ctx, xOf(i), yOf(d.ob), dotR); ctx.fill(); });
}

// "residual" view: the prediction as the zero line, SD whiskers with caps, residual dots.
function drawResidualMarks(ctx, v) {
  const { sorted, xOf, yOf } = v;
  const { cap, dotR } = CHART_SIZES;

  ctx.strokeStyle = CHART_COLORS.pred;      // 1. the prediction is the zero line
  ctx.lineWidth   = 2;
  ctx.beginPath(); ctx.moveTo(v.PL, yOf(0)); ctx.lineTo(v.PL + v.pw, yOf(0)); ctx.stroke();

  ctx.strokeStyle = CHART_COLORS.whisker;   // 2. SD whiskers with caps
  ctx.lineWidth   = 1.5;
  sorted.forEach((d, i) => {
    const x = xOf(i), r = d.ob - d.pr;
    const y0 = yOf(r + d.sd), y1 = yOf(r - d.sd);
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - cap, y0); ctx.lineTo(x + cap, y0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - cap, y1); ctx.lineTo(x + cap, y1); ctx.stroke();
  });

  ctx.fillStyle = CHART_COLORS.obs;         // 3. observed − predicted dots on top
  sorted.forEach((d, i) => { disc(ctx, xOf(i), yOf(d.ob - d.pr), dotR + 0.4); ctx.fill(); });
}

function drawChart(data) {
  const canvas = document.getElementById("meta-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const { W, H } = sizeCanvas(canvas, ctx);

  if (data.length === 0) {
    ctx.fillStyle    = CHART_COLORS.tickText;
    ctx.font         = "13px Arial";
    ctx.textAlign    = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("No measurements selected", W / 2, H / 2);
    return;
  }

  const residual = chartMode === "residual";
  const view = makeChartView(ctx, [...data].sort(byPredictedThenObserved), residual, W, H);

  drawGrid(ctx, view);
  drawAxes(ctx, view);
  drawPairLabels(ctx, view);

  // Everything below is clipped to the plot area, so long bands and whiskers
  // are cut at its edge.
  ctx.save();
  ctx.beginPath(); ctx.rect(view.PL, view.PT, view.pw, view.ph); ctx.clip();
  (residual ? drawResidualMarks : drawGapMarks)(ctx, view);
  ctx.restore();
}
