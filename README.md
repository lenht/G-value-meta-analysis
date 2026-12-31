# G-value Meta-Analysis

An interactive meta-analysis of Cavendish-type measurements of the gravitational
constant G. It tests whether the measured values follow the ranking predicted by
composition-dependent gravity (SPD) rather than a single value (GR, CODATA 6.6743).
Companion to S. Darmos, *Evidence for composition-dependent gravity from Cavendish
experiments*.

Everything is computed in your browser; there is no build step and no server.

```
├── index.html                  title block, abstract, 1 Analysis, 2 Methods, 3 Data & sources
├── css/site.css                "Coastal Calm" academic theme
├── js/                         plain scripts, loaded in this order by index.html:
│   ├── config.js               categories, labels, quick filters, Pontikis (1971) readings
│   ├── selection.js            which measurements are selected (state, no DOM)
│   ├── stats.js                Kendall tau-b+, Fisher / comparative p-values, agreement (no DOM)
│   ├── format.js               numbers → text (no DOM)
│   ├── chart.js                canvas chart ("gap" and "residual" views)
│   ├── ui.js                   statistics panel, filters, measurement cards, boot
│   └── formula-fit.js          fits MathJax formulas to their boxes
├── data/
│   ├── g-value-meta-analysis-data.json   the dataset (also offered as a download)
│   ├── g-value-meta-analysis-data.js     same data, embedded so index.html opens from disk
│   └── SCHEMA.md                         what each field means
└── tests/                      node tests/run.js — checks the paper's numbers
```

## Tests

```
node tests/run.js        # or: npm test
```

No dependencies. The tests load the same scripts as the page (minus the DOM files)
and check the statistics on small hand-computed cases, then reproduce the paper's
selections (32, 36, 39 and 43 measurements; alleged / reported / without Dousse):
SPD and GR agreement, agreement within margins of error, and the odds of the
tau-b+ test. In the within-margins count GR is always judged against the
*reported* Pontikis (1971) reading (lead–brass, mercury–brass), also when the
alleged lead–lead / mercury–mercury reading is selected.

Open `index.html` directly in a browser — no server needed. MathJax and the
web fonts (STIX Two Text, Source Sans 3, IBM Plex Mono) load from CDNs, so an
internet connection is needed for formulas and typography.

## Updating the data

Edit `data/g-value-meta-analysis-data.json`, then regenerate the embedded copy:

```
cd data
python3 -c "import json;d=json.load(open('g-value-meta-analysis-data.json'));open('g-value-meta-analysis-data.js','w').write('window.META_ANALYSIS_DATA = '+json.dumps(d,ensure_ascii=False,indent=1)+';\n')"
```

## Palette — Coastal Calm

| Role | Colour |
|---|---|
| Soft Navy — headings, masthead, predicted values | `#3D5A6E` |
| Ocean Blue — links, accents | `#5B8FA8` |
| Seafoam — highlight tints | `#A8CFC0` |
| Warm Sand — rules, borders | `#D9C9A8` |
| Pearl — page background | `#F0EAE0` |
| Driftwood — quiet labels | `#8B7D6B` |
| Ink (derived) — body text | `#22313C` |
| Clay (derived) — observed values in the chart | `#A65E2E` |

## Licence

Code (`index.html`, `css/`, `js/`, `tests/`): MIT, see `LICENSE`.
Dataset (`data/`): CC BY 4.0, see `data/LICENSE.md`.
To cite, see `CITATION.cff`.
