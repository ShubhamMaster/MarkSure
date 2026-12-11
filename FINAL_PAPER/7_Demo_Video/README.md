# MarkSure demo video

`MarkSure_Demo_Video.mp4` - about 66 s, 1280x720, H.264 + AAC, Windows SAPI voice-over (Microsoft Zira), burnt-in captions and a visible cursor.
Narration text with timestamps: `MarkSure_Demo_Video.narration.txt`. Poster stills (1280x720): `screenshots/`.

## What the video shows (all recorded from the real app, run from source)
1. Title card.
2. Student `2025CSE003` signs in using the login page's demo-account button (seeded credentials from the project README).
3. My Results: Semester I grade card (grades, grace marks, SGPA/CGPA, credits), produced by the seeded rule-engine run.
4. Post-Result Services: a scan copy for CS101 is requested and paid through the simulated test gateway ("no real money is charged"); the request completes and the scan copy is issued.
5. Documents -> public "MarkSure Verify" page: "Authentic and current", SHA-256 content hash, Ed25519 signature and live-record checks all Passed.
6. Sign out, sign in as CoE `coe` -> Exam Sessions -> Semester I session page (processing run stats, 4-stage lifecycle: marks capture, processed and scrutinised, approved, published).
7. Audit Ledger -> "Verify entire chain" -> "Chain intact".
8. Closing card.

## Limits / what is NOT shown
- Semester I was already processed, approved and published by the project's own seed routine; the video does not show the faculty marks entry, HoD approval, examiner on-screen marking, scrutiny flags or the CoE Process/Approve/Publish clicks (these are in the project README's 5-minute walkthrough).
- Revaluation / question-level revaluation and the version-2 grade card / SUPERSEDED verification are not shown; only the scan-copy service is.
- The QR code image itself is not shown on screen (the PDF grade card is not opened); the Verify page it points to is shown.
- Voice is a Windows text-to-speech voice; the video is recorded headless (no real mouse), the cursor is drawn by an overlay.

## How to re-run
The project is NOT modified. The video uses a separate, throw-away PostgreSQL database (`marksure_video_demo_tmp`) so your own `marksure` database is untouched. PostgreSQL (service `postgresql-x64-18`, port 5432) must be running; `DB_PASSWORD` comes from the project's `server/.env`.

```bash
# 1. fresh demo DB (drops the temp DB if present; the server recreates + seeds it on start)
node reset_demo_db.cjs
# 2. start the MarkSure server from source on port 5000 against that DB
cd "E:/Final Year Projects/Lokesh Patil/server"
DB_NAME=marksure_video_demo_tmp PORT=5000 node src/server.js      # PowerShell: $env:DB_NAME=...; $env:PORT=5000; node src/server.js
# 3. record (needs a FRESH db each time, because the video creates and pays a scan-copy request)
cd "E:/Reaserch_Paper_work/MarkSure/FINAL_PAPER/7_Demo_Video"
python -X utf8 make_demo.py
# 4. stop the server, then: node reset_demo_db.cjs   (drops the temp DB)
```
Needs Python with `playwright` (Chromium installed), `imageio-ffmpeg`, `numpy`, and the toolkit `E:\Reaserch_Paper_work\_tools\demo_video.py`. `make_demo.py` also re-creates the screenshots in an un-recorded session.
