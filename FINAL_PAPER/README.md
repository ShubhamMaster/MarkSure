# MarkSure — final documents

Project: **MarkSure — a configurable university result-lifecycle system**
Team: Rohit Dhananjay Girase, Lokesh Devidas Patil, Aayush Lotan Gawali, Vaishnavi Balasaheb Sawale · Guide: Prof. Mayur Mahajan
Department of Computer Science and Engineering, Sandip University, Nashik

```
FINAL_PAPER/
├── 1_Research_Paper/
│   ├── MarkSure_IEEE_paper_v2.pdf                 ← submit this (IEEE conference format, 8 pages)
│   ├── MarkSure_IEEE_paper_v2.docx                ← editable Word version (same text, single column, 12 pages)
│   ├── MarkSure_IEEE_paper_v2_latex_source.zip    ← upload to Overleaf or build locally
│   └── submission_documents/
│       ├── cover_letter.md                        ← fill in the conference name
│       ├── ai_disclosure.md
│       └── data_availability.md
├── 2_Project_Report_Stage-I/
│   ├── MarkSure_Stage-I_Report.pdf                ← Project Stage-I report (college format, 63 pages)
│   ├── MarkSure_Stage-I_Report.docx               ← editable Word version (61 pages in Word)
│   ├── MarkSure_Stage-I_Report_latex_source.zip
│   └── README_details.md
├── 3_Project_Report_Stage-II/
│   ├── MarkSure_Stage-II_Report.pdf               ← Project Stage-II (final) report, 99 pages
│   ├── MarkSure_Stage-II_Report.docx              ← editable Word version (94 pages in Word)
│   ├── MarkSure_Stage-II_Report_latex_source.zip
│   └── README_details.md                          ← what is new compared with Stage I
└── 4_Project_Log_Book/
    ├── MarkSure_Project_Log_Book.docx             ← weekly log, 3 Aug – 10 Dec 2026 (19 weeks)
    ├── MarkSure_Project_Log_Book.pdf
    └── README_details.md                          ← READ FIRST: yellow entries are drafts to correct
```

## 1. Research paper
*MarkSure: A Configurable University Result-Lifecycle System and a Measurement Study of What It Guarantees*

- **PDF** is the version to submit. It was compiled with IEEEtran (two columns, US Letter).
- **Word** is for editing or for venues that ask for .docx. The text, numbers, tables, figures and the 44 references
  are the same as in the PDF. Word lays it out in one column, so it runs to 12 pages. To get the IEEE two-column
  layout in Word, paste the text into the official IEEE conference Word template.
- **LaTeX source zip** is self-contained. The main file is `main.tex`. Every number in the paper comes from
  `figures_tables/results_macros.tex` and every generated table from `figures_tables/tables/`.
  - On Overleaf: New Project → Upload Project → choose the zip. The compiler is pdfLaTeX.
  - Locally: `pdflatex main && bibtex main && pdflatex main && pdflatex main`.
- **Index terms**: audit logs, differential testing, digital signatures, early warning, examination management,
  rules as code.
- **Research area (branch)**: Computer Science and Engineering. If the portal asks for a sub-area, Software
  Engineering and Information Security both fit.

Before submitting:
1. Choose the venue and put its name in `cover_letter.md`. If the venue has a page limit or its own template,
   adjust to it.
2. Check that the guide's e-mail is correct (`mayur.mahajan@sandipuniversity.edu.in`).
3. Run the paper through the university's plagiarism checker (Turnitin or similar). The text is original, but the
   official similarity report must come from that tool.
4. The Acknowledgment discloses AI assistance (IEEE policy). Keep it.

## 2. Project Stage-I report
This report is in the format of the department's Stage-I template and uses the Sandip University emblem. It has
nine chapters: introduction, literature survey, requirements, planning, design diagrams, project plan,
implementation, testing with screenshots, and conclusion, followed by the references.

Names and PRNs are filled in. Still to fill in on the title and certificate pages (in Word: type over the `____________`;
in LaTeX: the macros at the top of `report/main.tex`):
- the **Head of Department**'s name;
- the **Dean/Director**'s name and title;
- the **Member** column of the team-structure table (Chapter 6).

After editing the Word file, refresh its INDEX and page numbers: right-click the INDEX → *Update Field* →
*Update entire table*.

## 3. Project Stage-II report (final report)
This report keeps the Stage-I chapters, updated where needed, and adds:
- **Chapter 9, Results and Performance Evaluation**: six experiments on the running system, a verdict for each of the
  four guarantees, every weakness found with its remedy, and the re-measurement after the remedies were applied;
- **Chapter 10, Deployment and User Manual**: installation, deployment on a college server, and a manual for each
  role;
- **Chapter 11, Conclusion**, now with lessons learned;
- **Annexures**: A, the research paper; B, the plagiarism report (attach it); C, the log book.

The remedies in Section 9.9 are **implemented** in the MarkSure code on the git branch `stage2-remedies` and were
measured again (Section 9.10, which also states the risks that remain). The research paper reports the first release
and was not changed. The blanks are the same as in Stage I, plus the plagiarism percentages in Annexure B.

## 4. Project log book (3 Aug – 10 Dec 2026)
This is a weekly log of 19 weeks with columns for the guide's remarks and signature, and a certificate page.
**The yellow entries are drafts**: no dated record of the team's work before 7 Nov 2026 exists, so the August to
October weeks were filled from the project plan. Correct each yellow entry to what you actually did, remove the
highlight and the note on page 2, then get the guide's signatures. Entries without highlight come from dated
records.

## Where everything comes from
The full research record is in `E:\Reaserch_Paper_work\MarkSure`:
- experiments and raw outputs: `03_experiments/` (see `REPRODUCE.md`);
- drafts: `04_drafts/v2/`;
- figures and tables: `07_figures_tables/`;
- review and plagiarism rounds: `06_review_log/`;
- the full work log: `PROGRESS.md`.

To regenerate this folder after any change to the paper or a report, run:

```
python -X utf8 09_submission_package/make_final_package.py
```

That command rebuilds the Word version of the paper with `09_submission_package/paper_to_docx.py`. To rebuild a
report or the log book, see the `README_details.md` in its folder.


## Poster and demo video (added 11 Dec 2026)
- `6_Project_Poster/` - `MarkSure_Project_Poster.docx` (editable), `MarkSure_Project_Poster_A3.pdf` (the Sandip University A3 Stage-I poster template, one page) and `MarkSure_Project_Poster_A2.pdf` (the same page scaled to A2 for printing). Fill in the remaining placeholders (signatures, date; names and PRNs are already filled in) in the DOCX and re-export; `README.md` there lists where each fact comes from.
- `7_Demo_Video/` - `MarkSure_Demo_Video.mp4` (about 1 minute, narrated, recorded by running the project from its source code), the narration text, `make_demo.py` to re-record, screenshots and a `README.md` with what the video shows and does not show.


## Phase-I presentation in the "GroupID-Project Presentation" format (added 11 Dec 2026)
`5_Project_Presentation/MarkSure_Project_Phase-I_Presentation.pptx` (editable, 15 slides with speaker notes on slides 3-14) and `.pdf`. It follows the university's GroupID template
(title, outline, abstract, problem and objectives, literature review, methodology, architecture, tools, implementation and screenshots, results, challenges,
future enhancements, conclusion, references, Q&A). The group ID is CSE-A18 and the four names and PRNs are on slide 1; still to fill in: the presentation date (slide 1 and footer). Source and build files: `13_presentation_groupid/`.
