# MarkSure - A3 project poster (Project Stage I)

Files: `MarkSure_Project_Poster.docx` (editable), `_A3.pdf` (print, one page), `_A2.pdf` (A3 scaled to A2, vector), `_preview.png`,
`content.json` (all text), `screenshots_item.json` (the two screenshots of box 08, already included in content.json), `assets/`.
Rebuild: `python -X utf8 E:\Reaserch_Paper_work\_tools\make_poster.py content.json . MarkSure_Project_Poster`
(Word must be installed; the A3 page is tight - one extra line in a box can push the approval block to page 2).

## Where each fact comes from
| Box | Source |
|---|---|
| Team, guide, domain | FINAL_PAPER/README.md; domain from the Log Book project-details page (Software engineering; information security; educational information systems) |
| 01 Abstract | Research paper abstract, shortened |
| 02 Problem | Stage-I report ch.1 and Table 3.1 (problems P1-P9), problem definition 3.2 |
| 03 Objectives | Stage-I report 3.3 (objectives 1-7), shortened |
| 04 Existing system and gap | Stage-I report ch.2 "Gaps Identified"; refs [1]-[3] |
| 05 Methodology | Stage-I report ch.4 (iterative model) and paper section IV (experiments E1-E6) |
| 06 Diagram | Redrawn with matplotlib (`assets/make_architecture.py`) from Stage-I Fig. 5.1 (three-tier architecture) and the paper's state machines (workflow strip). The original TikZ figure is too small to read at 12.5 cm. |
| 07 Technology | Stage-I Table 4.1, Table 6.1 (6.6 KLOC), paper section IV |
| 08 Outcomes | Paper section V: E1 100.00 % / 120,000; Table II 99.7 % and 22.7 %; E3 verdicts; E4 12.3 s; E5 ROC-AUC 0.860-0.974; Limitations paragraph. Screenshots: `7_Demo_Video/screenshots` (screenshot_2 public verification, screenshot_3 audit ledger), cropped copies in `assets/poster_shot_*.png` |
| 09 Plan | Log Book (3 Aug - 10 Dec 2026) and Stage-I Gantt (ch.6). The Stage-I plan is in weeks, not months; months are taken from the Log Book weeks. The Log Book itself says weeks 1-13 are draft (spread over the plan) - check them. |
| 10 References | Paper bibliography entries [2], [12], [7] (Ukaoha, Snodgrass, Turkanovic); Ed25519 paper (Bernstein) was dropped for space |

## To fill in / decide
- Signatures of guide and review panel, date (the names and PRNs of the four students are filled in).
- Co-guide is "Not applicable" (none in the documents).
- Confirm the Aug-Dec month mapping in box 09 against what the team really did.
- The screenshots are small on the poster; they are illustrative only. Replace the two files in `assets/` (same names) to change them.
