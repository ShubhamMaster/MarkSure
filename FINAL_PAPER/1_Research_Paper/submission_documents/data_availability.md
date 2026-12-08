# Data and code availability (draft statement)

**Current text in the paper (Section I):** "available from the authors on request". If an archive is created, replace it with the text below.

**Proposed text for an archive:**

> The evaluated MarkSure snapshot (commit ca0a847), all evaluation scripts, the synthetic data generators and
> the raw per-case outputs behind every number in this paper are available at
> **[URL or DOI — authors to create, e.g. a GitHub release archived on Zenodo]**. The public datasets used are
> UCI Student Performance (DOI 10.24432/C5TG7T) and UCI Predict Students' Dropout and Academic Success
> (DOI 10.24432/C5MC89), both CC BY 4.0. No real student data were used.

**What exists in the project folder now**
- Code snapshot: `03_experiments/code/marksure_snapshot/` (exported with `git archive`, no `.env`, no keys).
- Experiment scripts: `03_experiments/code/` (`e1_rule_engine.py`, `ref_engine.py`, `e3_scrutiny.py`,
  `e4_e5_e7_livedb.py`, `e6_early_warning.py`, `js_bridge/*.mjs`, `aggregate.py`).
- Raw outputs: `03_experiments/results/<experiment>/` (per-case JSONL/CSV + `report.json`), logs in `results/logs/`.
- Dataset checksums: `03_experiments/data/_downloads/SHA256SUMS.txt`.

**Before publishing the archive (authors)**
- Do not publish `server/.env`, `server/keys/` or `03_experiments/data/_livedb_keys/` (experiment signing key).
- The demo seed contains invented names only; confirm no real student data were added later.
- Re-run `python 03_experiments/code/aggregate.py` after any re-run so the paper macros match the outputs.
