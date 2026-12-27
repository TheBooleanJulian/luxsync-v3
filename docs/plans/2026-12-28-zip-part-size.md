# Zip parts by size, and clearer failures (2026-12-28)

## Problem
Download All splits a gallery by file count only (200 per zip). A part of 200 RAW
files is about 2 GB. The zip endpoint streams a fresh zip and cannot resume
mid-file: a Range request gets the full file back, so a download manager that
drops a 2 GB part has to restart it from zero. Download managers also saw a 401
on one part, and the cause is not known from the repo.

## Change
1. Download All parts are capped by bytes as well as count (`MAX_ZIP_BYTES` = 512 MiB,
   new helper `static/zip-parts.js`). Smaller parts mean a restart costs less.
2. The zip response says `Accept-Ranges: none`, so download managers restart the part
   cleanly instead of sending a Range request that cannot be honoured.
3. An expired or unknown zip link is recorded as `LS-ZIP-GONE` in `/admin#errors`,
   so the next failure of this kind is visible.

Out of scope: byte-range resume for zips (too costly on Workers), selected-file zips
(still capped at 200 files by the server), and the browser `LS-JOB-LOST` path (already
handled per tap in v0.15.1).

## Expected test outcomes (agreed before building)
- Splitting keeps every file once, in order, with no empty part.
- The file cap (200) and byte cap (512 MiB) are never exceeded, except one file larger
  than the cap, which gets its own part.
- Files with unknown size count as 0 bytes.
- A realistic 129 × 15 MB gallery gives 5 parts, each within the cap.
- The zip GET response carries `Accept-Ranges: none` (checked by reading the code).

## Open decision
Started at 512 MiB; raised to 1 GiB in v0.23.4 because 512 MiB gave too many parts. A dropped 1 GiB part costs more to restart than a 512 MiB one; change `MAX_ZIP_BYTES` if restarts become a problem.
