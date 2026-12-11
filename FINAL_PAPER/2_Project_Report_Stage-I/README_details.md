# MarkSure — Project Stage-I Report

- `MarkSure_Stage-I_Report.pdf` — the compiled report (63 pages), in the format of the college Stage-I template
  (`template_original/LatexR - Stage-I.tex`, `Report-Stage-I.pdf`), with the **Sandip University emblem** instead of
  the template's institute logo.
- `MarkSure_Stage-I_Report_latex_source.zip` — complete LaTeX source (`report/main.tex`, `report/parts/*.tex`,
  `report/references.bib`, `report/assets/`). Build in `report/` with `bash build.sh`
  (pdflatex + bibtex + pdflatex x2), or upload the zip to Overleaf.

## Blanks to fill in (all at the top of `report/main.tex`)

| Macro | Currently | Replace with |
|---|---|---|
| `\prnRohit`, `\prnLokesh`, `\prnAayush`, `\prnVaishnavi` | filled in (11 Dec 2026: 230105131045, 230105131064, 230105131081, 230101431007) | change only if a PRN is corrected |
| `\hodname` | blank line | Head of Department's name |
| `\deanname`, `\deantitle` | blank line, "Dean" | Dean/Director name and exact title |
| `\degree`, `\branch` | Bachelor of Technology, Computer Science and Engineering | as per your programme |
| `\school` | School of Engineering and Technology | exact school name if different |
| `\guidename` | Prof. Mayur Mahajan | guide's exact title/name |

Student names are printed in full as on the official roll list (Rohit Dhananjay Girase, Lokesh Devidas Patil,
Aayush Lotan Gawali, Vaishnavi Balasaheb Sawale). The team-structure table (Chapter 6) has a blank "Member" column so that the team can
enter who owned which area.

## Logo
`report/assets/SandipUniversity_emblem.png` is the Sandip University lion emblem (1237 x 1237 px, from the
"Sun Internship Cell | Sandip University, Nashik" web page), with "SANDIP UNIVERSITY" typeset beneath it. The official
banner logo found on this PC (`assets/SandipUniversity_banner_lowres.png`, from a university circular) is only
300 x 51 px and would print blurred; if the department provides a high-resolution official logo, replace the file
and keep the name, or change `\includegraphics{...}` in `parts/front.tex`.

## Sources of content
- Chapters describe the implemented system (code snapshot `ca0a847`) and the project specification (README).
- Diagrams (Chapter 5) are drawn in TikZ from the actual code and database schema (32 tables).
- KLOC (Table 6.1) is counted from the code; COCOMO effort is computed from it.
- Screenshots (Section 8.4) were captured from the running system on a fresh demo database (`marksure_demo`) with
  `tools/capture_screens.mjs` (headless Edge); names on screen are fictional seed data.
- All test results (Chapter 8) come from `03_experiments/results/` (same numbers as the research paper), plus the new
  smoke-test stability run (`03_experiments/code/e7b_smoke_flakiness.py` → 6 of 10 fresh runs passed).
- References are the DOI-verified bibliography of the research paper.

## Word version
- `MarkSure_Stage-I_Report.docx` — the same report as an editable Word document (61 pages in Word: US Letter,
  Times New Roman 12 pt, 1.5 spacing, the template's margins, header with short title and page number, footer with
  the department). Title page, certificate, acknowledgement and abstract are native Word paragraphs with the Sandip
  University emblem; the INDEX, List of Figures and List of Tables are Word fields with real page numbers (after
  editing, right-click them and choose *Update Field* → *Update entire table*). Diagrams are high-resolution images
  rendered from the LaTeX diagrams; tables are editable Word tables. The PRNs are filled in; the remaining blanks (HoD, Dean, team members) appear as
  `____________`.
- Regenerate after editing the LaTeX source:
  `python tools\report_tex_to_docx_marksure.py report MarkSure_Stage-I_Report.docx report\assets\SandipUniversity_emblem.png`
  then `powershell -ExecutionPolicy Bypass -File E:\Reaserch_Paper_work\_tools\update_docx_fields.ps1 MarkSure_Stage-I_Report.docx`
  (uses Microsoft Word to fill the page numbers and writes a `*.word_check.pdf`). Intermediate files are in `docx_build/`.
- The LaTeX PDF and the Word file have the same content; page numbers differ slightly (63 vs 61 pages) because Word
  and LaTeX lay out text differently.
