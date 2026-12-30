# Data format

`g-value-meta-analysis-data.json` holds one object, `{ "measurements": [ … ] }`.
`g-value-meta-analysis-data.js` is the same object assigned to
`window.META_ANALYSIS_DATA`, so `index.html` also works when opened from disk
(see the README for how to regenerate it).

All G values are in 10⁻¹¹ m³ kg⁻¹ s⁻².

| Field    | Type    | Meaning |
|----------|---------|---------|
| `id`     | integer | Unique identifier. The selection is stored by id. |
| `label`  | string  | Researcher(s) and year, as shown on the card. |
| `pair`   | string  | Source mass – test mass material, e.g. `Cu–Cu`. |
| `pr`     | number  | Value predicted by SPD for this material pair. |
| `ob`     | number  | Observed (measured) value. |
| `sd`     | number  | Standard deviation of the observed value. |
| `year`   | number  | Year of publication. |
| `type`   | string  | Category key; the keys and their order are in `CATEGORIES` in `js/config.js`. |
| `scale`  | string  | `lab` (laboratory) or `large` (large-scale / long-range). |
| `pAgr`   | number  | Optional. Range-based "agreement in value" p-value: the share of values in the 6.666–6.676 null range that agree with the SPD prediction at least as well as the observation. Absent when the measurement lies outside that range. |
| `pComp`  | number  | Optional. Comparative likelihood of GR against SPD, `1/(1+I)` with `I = exp((χ²_GR − χ²_SPD)/2)`. |
| `obDec`  | integer | Optional. Number of decimals to display for `ob`, to keep trailing zeros (a JSON number cannot carry them), e.g. 6.67260. |
| `note`   | string  | Optional. Shown in the card's detail view. |

The comparison constants are in `js/stats.js`: SPD predictions carry
σ = 0.000228, and GR is the CODATA value 6.6743 ± 0.00015.
