# MarkSure — Project Stage-II Report

- `MarkSure_Stage-II_Report.pdf` is the compiled report (99 pages). It uses the same college format as the Stage-I
  report, with the Sandip University emblem.
- `MarkSure_Stage-II_Report.docx` is the same report as an editable Word document (94 pages in Word). After any
  edit, right-click the INDEX and choose *Update Field* → *Update entire table*.
- `MarkSure_Stage-II_Report_latex_source.zip` is the complete LaTeX source. Build it in `report/` with
  `bash build.sh`, or upload the zip to Overleaf.

## What is new compared with Stage I
| Part | Content |
|---|---|
| Title page, abstract, Chapter 1 | "Stage II"; the abstract and the introduction describe the second stage |
| Chapter 8 Software Testing | "Planned test cases" became "Test plan"; the results section is now a summary that points to Chapter 9 |
| **Chapter 9 Results and Performance Evaluation** (new) | Four guarantees and six experiments (E1–E6) on the first release, a summary of verdicts, every weakness found with its remedy and the measured effect of the remedy (9.9), and the re-measurement of the remedied code (9.10) |
| **Chapter 10 Deployment and User Manual** (new) | Requirements, installation, deployment on a college server, a manual for every role, maintenance |
| **Chapter 11 Conclusion** (updated) | Conclusion, lessons learned, future scope |
| **Annexure A** | The research paper (8 pages, as images) |
| **Annexure B** | Plagiarism report: attach the university's similarity report here and fill in the table |
| **Annexure C** | Points to the project log book (a separate document) |

## Status of the remedies
All twelve remedies of Section 9.9 are implemented in the MarkSure code, on the git branch `stage2-remedies`
(worktree `E:\Final Year Projects\Lokesh Patil - stage2-remedies`), and every affected experiment was repeated on that
code (Section 9.10, raw outputs in `03_experiments/results/round3/`). Sections 9.2–9.8 and the research paper describe
the **first release** (commit `ca0a847`); keep them as they are.
Section 9.10 states what the remedies do **not** fix: a database owner who rolls back a revaluation and also deletes
the newer card gets a card that the public verifier accepts (only the ledger audit shows it); ledger entries written
after the last anchor can be deleted unnoticed; the new examiner test flags the other examiners of a course more often;
and publication is slower. Do not claim more than that section does.

## Where the numbers come from
Chapter 9 is generated from `report/parts_src/ch9_results.in.tex` by `tools/fill_results.py`. The script fills in
every number from `07_figures_tables/results_macros.tex` (first release, the same outputs as in the research paper)
and `07_figures_tables/results_macros_round3.tex` (remedied code, keys `rThree…`, written by
`03_experiments/code/aggregate_round3.py`), and every table from `07_figures_tables/tables/`. To edit the chapter, edit the `.in.tex` file and re-run the
script; do not edit `parts/ch9_results.tex` directly. The script also renders the paper pages for Annexure A.

## Blanks to fill in
The PRNs are filled in (as in Stage I). The blanks are the HoD and Dean names (macros at the top of `report/main.tex`, or type
over `____________` in Word) and the Member column of the team table (Chapter 6). In Annexure B, add the plagiarism
percentages.

## Rebuild
```
python -X utf8 tools/fill_results.py
cd report && bash build.sh && cd ..
python -X utf8 tools\report_tex_to_docx_marksure.py report MarkSure_Stage-II_Report.docx report\assets\SandipUniversity_emblem.png
powershell -ExecutionPolicy Bypass -File ..\..\_tools\update_docx_fields.ps1 MarkSure_Stage-II_Report.docx
```
