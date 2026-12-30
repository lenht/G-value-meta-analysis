/* ─────────────────────────────────────────────
   stats.js
   The statistics: agreement within margins of error, Kendall tau-b+,
   range-based (Fisher) and comparative p-values, percent agreement.
   Pure functions of the selected measurements — no DOM, no formatting.
   ───────────────────────────────────────────── */

/* ══════════════════════════════════════════════
   AGREEMENT WITHIN MARGINS OF ERROR
   ══════════════════════════════════════════════
   A prediction agrees with a measurement "within margins of error"
   when the measured value ± its standard deviation overlaps the
   predicted value ± the prediction's own standard deviation:

       |G_obs − G_pred|  ≤  SD_obs + σ_pred

   Both uncertainties count, not just the measurement's. Sky Darmos'
   equivalent ratio form: divide the measurement range by the
   prediction range; the prediction agrees when 1 lies between the
   smallest ratio (G_obs − SD_obs)/(G_pred + σ_pred) and the largest
   ratio (G_obs + SD_obs)/(G_pred − σ_pred). Example (Schlamminger
   2026-servo, Cu–Cu): the largest ratio is
   (6.673642 + 0.00015)/(6.673985 − 0.000228) = 1.0000052 ≥ 1, so SPD
   agrees, although the gap (0.000343) exceeds the measurement's own
   SD (0.00015).

   σ_pred is 0.000228 for every SPD prediction, whatever the
   composition; GR is the CODATA value 6.6743 ± 0.00015.            */

const SPD_SIGMA_PRED = 0.000228;
const GR_VALUE       = 6.6743;
const GR_SIGMA_PRED  = 0.00015;

function agreesWithinErrors(ob, sd, pred, sigmaPred) {
  return Math.abs(ob - pred) <= sd + sigmaPred + 1e-12;   // 1e-12: float-rounding guard on exact ties
}

/* ══════════════════════════════════════════════
   KENDALL TAU-B+  (with tie correction)
   ══════════════════════════════════════════════

   NOTE: this is a deliberate, named departure from standard tau-b,
   not standard tau-b itself. Standard tau-b (the common convention,
   e.g. SciPy's kendalltau) drops pairs tied on BOTH predicted and
   observed value entirely: they contribute to neither C, D, T1, nor
   T2, on the reasoning that no ordering information is present when
   neither dimension varies between the pair.

   Sky Darmos' call for this dataset: a "joint tie" -- two different
   experiments, different masses/years, independently landing on the
   same predicted AND observed value -- is not uninformative here. It
   is itself a striking piece of concordant evidence (motivated by
   prior Eotvos-experiment analysis, where identical composition
   producing identical measured gravity was counted as support, not
   noise). So here, joint ties are counted as CONCORDANT -- they enter
   the numerator -- while T1 and T2 remain pure exclusive tie-counts
   (predicted-only, observed-only), unaffected by joint ties. Formula,
   with C = concordant pairs EXCLUDING joint ties (as in the page's
   method text):
     tau_b+ = (C - D + Txy) / sqrt((C+D+T1+Txy) * (C+D+T2+Txy))
   NOTATION: the variable C in the code below is C + Txy (a joint tie
   does C++), so the code computes (C - D) / sqrt((P-T2)*(P-T1)),
   which is exactly the formula above because C+D+T1+Txy = P-T2
   algebraically. The dashboard's "Concordant" count is this C + Txy.
   This keeps the denominator large enough that perfect agreement can
   never push tau_b+ above 1. In the default selection (SD ≥ 0.01
   filter on) no pair is affected. With the SD filter off (as in the paper's 39 and 43
   selections), one joint tie appears: Goldblum (1987) & Ritter (1990).

   Method (from Sky Darmos):
   ─────────────────────────
   1. Count concordant pairs C, discordant pairs D, and tied pairs
      T_X (ties on predicted only) and T_Y (ties on observed only) by
      scanning all (i,j) pairs. Joint ties add to C only (see NOTE).

   2. tau_b+ = (C − D + T_XY) / sqrt((C+D+T_X+T_XY)(C+D+T_Y+T_XY))
      — computed here as sqrt((P−T2)(P−T1)) with T1=T_X, T2=T_Y,
      which is algebraically identical (see NOTE above).

   3. Significance (z, p) does NOT use tau_b+ directly. The exact
      asymptotic variance of tau_b+ under this tie structure has no
      clean closed form, and deriving one isn't obviously more
      trustworthy than the alternative below. Instead:
        - Only the T = T_X + T_Y exclusive ties are "still ambiguous"
          (joint ties are already resolved into C, not part of this).
        - Search net = -T, -T+2, ..., T for the SMALLEST net such
          that the tau-a candidate (S+net)/P first exceeds tau_b+.
          That is the "next higher tau-a".
        - sigma = sqrt(2(2n+5) / 9n(n−1))  [simple, uncorrected tau-a
          variance — exact only when there are no ties, used here as
          a proxy]
        - z = (next higher tau-a) / sigma
        - p = right-tailed normal CDF of z
      The nearest attainable value above tau_b+ is used, not the
      maximum (S+T)/P. The result therefore sits between the two:
      slightly more favourable than plugging tau_b+ into the simple
      formula directly, and less favourable than the maximum.
   ══════════════════════════════════════════════ */

const TIE_EPS = 1e-9;   // two G values closer than this count as tied

/* Count concordant (C), discordant (D), predicted-only tied (T1),
   observed-only tied (T2) and jointly tied (Txy) pairs. As explained
   above, a joint tie is counted as concordant: it adds to C and, for the
   standard-tau-b comparison only, to Txy. T1 and T2 stay exclusive. */
function countPairs(data) {
  let C = 0, D = 0, T1 = 0, T2 = 0, Txy = 0;

  for (let i = 0; i < data.length; i++) {
    for (let j = i + 1; j < data.length; j++) {
      const dP = data[i].pr - data[j].pr;
      const dO = data[i].ob - data[j].ob;
      const tieP = Math.abs(dP) < TIE_EPS;
      const tieO = Math.abs(dO) < TIE_EPS;

      if (tieP && tieO)  { C++; Txy++; }   // joint tie (tau-b+): concordant
      else if (tieP)     T1++;             // tied on predicted only
      else if (tieO)     T2++;             // tied on observed only
      else if (dP * dO > 0) C++;
      else               D++;
    }
  }
  return { C, D, T1, T2, Txy };
}

/* "Next higher tau-a": every one of the T still-ambiguous tied pairs could
   have gone either way, so the attainable tau-a values are (S + net) / P
   for net = -T, -T+2, ..., T. Return the smallest one above `tau`
   (the nearest attainable value, not the most flattering maximum);
   `tau` itself when none exceeds it. */
function nextHigherTauA(S, T, P, tau) {
  for (let net = -T; net <= T; net += 2) {
    const candidate = (S + net) / P;
    if (candidate > tau) return candidate;
  }
  return tau;
}

function kendallTauB(data) {
  const n = data.length;
  if (n < 2) return { tau: null, z: null, p: null, n, C: 0, D: 0, T1: 0, T2: 0, Txy: 0, tauStd: null, zStd: null, pStd: null };

  const { C, D, T1, T2, Txy } = countPairs(data);
  const P = n * (n - 1) / 2;
  const S = C - D;

  // tau_b+: denominator sqrt((P-T2)(P-T1)) with T1/T2 exclusive tie-counts
  // (algebraically C+D+T1+Txy = P-T2, see the NOTE above).
  const denom = Math.sqrt((P - T2) * (P - T1));
  const tau   = denom === 0 ? 0 : S / denom;

  // Significance: z from the next higher tau-a over the simple uncorrected
  // tau-a standard deviation (see "Significance" above).
  const sigma = Math.sqrt((2 * (2 * n + 5)) / (9 * n * (n - 1)));
  const zOf   = t => (sigma === 0 ? 0 : t / sigma);

  const T = T1 + T2;   // exclusive ties only: joint ties are already in C
  const adjustedTau = T === 0 ? tau : nextHigherTauA(S, T, P, tau);
  const z = zOf(adjustedTau);
  const p = normalUpperTail(z);   // tail computed directly, so tiny p keep full precision

  // Standard tau-b, for comparison: joint ties dropped, and ambiguous
  //   tau_b = (C0 - D) / sqrt((P - T2 - Txy)(P - T1 - Txy)),  C0 = C - Txy.
  // The same "next higher tau-a" procedure applies, with the joint-tied
  // pairs now ambiguous too (T' = T1 + T2 + Txy).
  const Sstd     = (C - Txy) - D;
  const denomStd = Math.sqrt((P - T2 - Txy) * (P - T1 - Txy));
  const tauStd   = denomStd === 0 ? 0 : Sstd / denomStd;
  const Tstd     = T1 + T2 + Txy;
  const adjustedTauStd = Tstd === 0 ? tauStd : nextHigherTauA(Sstd, Tstd, P, tauStd);
  const zStd = zOf(adjustedTauStd);
  const pStd = normalUpperTail(zStd);

  return { tau, z, p, n, C, D, T1, T2, Txy, S, adjustedTau, tauStd, adjustedTauStd, zStd, pStd };
}

/* ══════════════════════════════════════════════
   NORMAL UPPER TAIL  —  P(Z > z) for a standard normal Z
   ══════════════════════════════════════════════
   Accurate to about 1e-13 relative error (usually ~1e-15) for every z,
   with no dependencies. This replaces the Abramowitz & Stegun 26.2.17
   polynomial, which only guarantees an ABSOLUTE error of 7.5e-8 (so
   p-values near 1e-8 carried a ~0.2 % relative error) and, combined
   with computing the tail as 1 − CDF, rounded p to exactly 0 once
   z ≳ 8.5.

   Two exact expansions, each used where it is numerically safe:

   • 0 ≤ z < 2.5 — Taylor series of the CDF
       Φ(z) = 1/2 + φ(z) · Σ_{n≥0} z^(2n+1) / (1·3·5···(2n+1)),
       so P(Z > z) = 1/2 − φ(z) · Σ …     (φ = standard normal density)

   • z ≥ 2.5 — continued fraction for the Mills ratio, evaluated with
     the modified Lentz algorithm
       P(Z > z) = φ(z) / ( z + 1/( z + 2/( z + 3/( z + … ))) )
     This is computed directly on the tail, so there is no
     "1 − (1 − tiny)" cancellation.

   Negative z uses P(Z > −a) = 1 − P(Z > a). For z > 38.6 the true value
   is below the smallest representable double, so 0 is returned.       */

function normalUpperTail(z) {
  if (Number.isNaN(z)) return NaN;
  if (z < 0) return 1 - normalUpperTail(-z);
  if (z === 0) return 0.5;
  if (z > 38.6) return 0;
  const phi = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);

  if (z < 2.5) {
    let term = z, sum = z;
    for (let n = 1; n < 200; n++) {
      term *= z * z / (2 * n + 1);
      sum  += term;
      if (term < sum * 1e-17) break;
    }
    return 0.5 - phi * sum;
  }

  const TINY = 1e-300;
  let f = z, Cc = z, Dd = 0;
  for (let n = 1; n < 2000; n++) {
    Dd = z + n * Dd; if (Dd === 0) Dd = TINY; Dd = 1 / Dd;
    Cc = z + n / Cc; if (Cc === 0) Cc = TINY;
    const delta = Cc * Dd;
    f *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  return phi / f;
}

/* ══════════════════════════════════════════════
   RANGE-BASED p-VALUES (Fisher) AND COMPARATIVE LIKELIHOOD (product)
   ══════════════════════════════════════════════

   Each measurement can carry up to two independent, per-measurement
   quantities (see big_g_measured_values.md for the derivation):

   • `pAgr`  — "range-based" / agreement-in-value p-value. Null
     hypothesis: big-G could be any value ("no-pattern" null). Count
     how many values in the 6.666–6.676 null range agree with the
     SPD prediction at least as well as the observed value does,
     divide by the size of that range at matching decimal precision.
     Not every measurement has one — some fall outside the
     6.666–6.676 null range the method is defined over.

   • `pComp` — comparative LIKELIHOOD (not a p-value) of GR against
     SPD. The predecessor theory is Newtonian/GR gravity, i.e. the
     CODATA-recommended G = 6.6743 ± 0.00015. Computed from the
     chi-square each theory gets for the same observation,
     χ² = (G_obs − G_pred)² / (σ_obs² + σ_pred²), the likelihood-ratio
     improvement I = exp((χ²_GR − χ²_SPD)/2), and L = 1/(1+I): the
     probability that the observation came from GR rather than SPD when
     both are equally likely beforehand. Available for every
     measurement, inside the 6.666–6.676 range or not.

   The two are combined differently. The range-based p-values are real
   p-values, so they are combined with Fisher's method. The comparative
   likelihoods are not p-values and are not Fisher-combined: independent
   measurements multiply their likelihood ratios, so the joint value is
   L_tot = 1 / (1 + Π I_i), computed in jointComparativeLikelihood() from
   ln I_i directly (a single L_i of exactly 1 or 0 cannot break it).

   Fisher's method, for the range-based p-values:
     χ² = −2 Σ ln(pᵢ),  distributed as chi-square with 2k degrees of
     freedom, k = number of p-values combined.
   Because the degrees of freedom are always even, the survival
   function (the combined p-value) has an exact closed form — no
   incomplete-gamma approximation needed:
     p = e^(−χ²/2) × Σ_{i=0}^{k−1} (χ²/2)^i / i!
   Only measurements currently selected (post-filter, post-dedup — the
   same active set kendallTauB uses) and carrying a value for the
   requested field contribute; k is reported alongside the result
   since it's often smaller than n.
   ══════════════════════════════════════════════ */

function fisherCombinedP(data, field = "pAgr") {
  const ps = data
    .map(m => m[field])
    .filter(p => typeof p === "number" && Number.isFinite(p) && p > 0 && p <= 1);

  const k = ps.length;
  if (k === 0) return { p: null, k: 0, chiSq: null };

  const chiSq  = -2 * ps.reduce((sum, p) => sum + Math.log(p), 0);
  const halfX  = chiSq / 2;

  // Exact survival function of chi-square with 2k degrees of freedom:
  // sum the Poisson-type series term by term (term_i = halfX^i / i!)
  // rather than computing halfX^i and i! separately, to stay numerically
  // stable for larger k.
  let term = 1;   // i = 0 term
  let sum  = term;
  for (let i = 1; i <= k - 1; i++) {
    term *= halfX / i;
    sum  += term;
  }
  const p = Math.exp(-halfX) * sum;

  return { p, k, chiSq };
}

/* Joint comparative likelihood of GR against SPD for the selected
   measurements: L_tot = 1 / (1 + Π I_i), with ln I_i =
   (χ²_GR − χ²_SPD) / 2 and χ² = (G_obs − G_pred)² / (σ_obs² + σ_pred²).
   Returns { L, k, lnI, log10I }; L is null when nothing is selected. */
function jointComparativeLikelihood(data) {
  const k = data.length;
  if (k === 0) return { L: null, k: 0, lnI: null, log10I: null };
  let lnI = 0;
  data.forEach(m => {
    const chiGR  = (m.ob - GR_VALUE) ** 2 / (m.sd ** 2 + GR_SIGMA_PRED ** 2);
    const chiSPD = (m.ob - m.pr)     ** 2 / (m.sd ** 2 + SPD_SIGMA_PRED ** 2);
    lnI += (chiGR - chiSPD) / 2;
  });
  // 1/(1+e^x), written so it neither overflows (x large) nor loses the tail
  const L = lnI > 700 ? Math.exp(-lnI) : 1 / (1 + Math.exp(lnI));
  return { L, k, lnI, log10I: lnI / Math.LN10 };
}

/* Percent agreement between two values A and B: min(A,B) / max(A,B) × 100,
   i.e. the smaller value divided by the larger. This is the Excel
   workbook's own definition (accuracy = A/B with A < B), it is
   symmetric in A and B, and a single division introduces less
   rounding error than 1 − |A−B|/A. */
function agreementPercent(a, b) {
  return (Math.min(a, b) / Math.max(a, b)) * 100;
}

const byPredictedThenObserved = (a, b) => a.pr - b.pr || a.ob - b.ob;
const meanOver = (data, f) => data.reduce((sum, m) => sum + f(m), 0) / data.length;

/* Average percent agreement of the selection with SPD and with GR (CODATA),
   and how many measurements agree within their margins of error.
   grReadingOf(m) says which measurement GR is judged against in that count
   (the reported reading of an alleged Pontikis entry; see grReading()).
   Null for an empty selection. */
function agreementSummary(data, grReadingOf = m => m) {
  const n = data.length;
  if (n === 0) return null;
  const withinSPD = data.filter(m => agreesWithinErrors(m.ob, m.sd, m.pr, SPD_SIGMA_PRED)).length;
  const withinGR  = data.filter(m => {
    const r = grReadingOf(m);
    return agreesWithinErrors(r.ob, r.sd, GR_VALUE, GR_SIGMA_PRED);
  }).length;
  return {
    n,
    avgSPD: meanOver(data, m => agreementPercent(m.pr, m.ob)),
    avgGR:  meanOver(data, m => agreementPercent(GR_VALUE, m.ob)),
    withinSPD,
    withinGR,
  };
}
