<div align="center">

![LuxSync](assets/luxsync%20banner%20v4.png)

# LuxSync v3

**A premium, dependency-free photo gallery that turns any public Google Drive or Dropbox folder into a scrollable, previewable, downloadable client gallery.**

![Version](https://img.shields.io/badge/version-0.23.4-00E5FF)
![Python](https://img.shields.io/badge/-Python-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/-FastAPI-009688?logo=fastapi&logoColor=white)
![Zeabur](https://img.shields.io/badge/-Zeabur-6C5CE7)

<!-- tbj:badges:start · managed by thebooleanjulian-brand — edits inside are overwritten -->
[![License](https://img.shields.io/badge/license-AGPLv3%20%2F%20Commercial-00E5FF)](LICENSE)
[![thebooleanjulian.dev](https://img.shields.io/badge/by-thebooleanjulian.dev-05060D)](https://thebooleanjulian.dev)
[![Accurova](https://img.shields.io/badge/part%20of-Accurova-00E5FF)](https://accurova.com)
<!-- tbj:badges:end -->

</div>

---

## What it does

LuxSync v3 lets photographers hand a client a single link — the client pastes their shared Google Drive or Dropbox folder URL into the gallery, and immediately gets a fully styled, scrollable masonry grid with lightbox preview, sort controls, multi-select, and bulk zip download. Every source's API credentials live server-side only; the browser never talks to Drive or Dropbox directly. Thumbnails and full images are cached permanently in S3-compatible object storage (Backblaze B2 or Cloudflare R2), and when a Cloudflare-proxied CDN URL is configured, repeat image requests bypass the server entirely — egress from B2 is free under the Bandwidth Alliance.

## Version history

| | Stack | Data | Outcome |
|---|---|---|---|
| **v1** (Jan 2026) | Next.js, Backblaze B2, Supabase | Photos re-uploaded through an admin panel into B2; metadata in Supabase | Archived: heavy upload workflow (size caps, sync debugging) and two backing services to maintain |
| **v2** (Mar 2026) | React + Vite, `@dnd-kit` | Sample data in browser `localStorage`, no backend | Archived 2026-10-26: a portfolio demo that never connected to real client photos |
| **v3** (this repo) | FastAPI, now also a Cloudflare Worker | Photos stay in the client's Drive/Dropbox; v3 only caches them | Current |

The reasons for v1 are inferred from its commit history; none were recorded at the time.

## Features

- **Multi-provider gallery sources** — paste a public Google Drive folder or Dropbox shared-folder link; the backend detects which one and dispatches to the matching provider (see [Adding a provider](#adding-a-provider) to add more)
- **Recursive subfolder support** — a gallery folder organized into per-person or per-shoot subfolders (with no images directly inside it) still populates correctly; both providers walk the full folder tree
- **Folder view** — when a gallery has subfolders, a "Folder View" toggle lets visitors browse them: folder tiles (cover photo, name, frame and subfolder counts) above the photos in the open folder, with a breadcrumb to go back up. The flat grid stays the default, and its lightbox shows each frame's subfolder. Selections carry across folders; Download All is always the whole gallery; Share keeps the open folder (`view=folders&path=…`)
- **People filter (optional `_people.json` from Accurova Flow)** — if a gallery folder contains a Flow people manifest, a People strip of round face cards appears above the grid (named, or "Person 1", "Person 2"… for unnamed groups). Clicking a card filters the same single grid to photos containing that person; selection, Download Selected and Download All work unchanged. One folder, no duplicate photos; galleries without the manifest look exactly as before. The Cloudflare Worker and FastAPI providers both read it.
- **Server-side API credentials** — the browser calls FastAPI endpoints; Drive/Dropbox credentials never reach the client
- **Folder metadata + file list caching** — source API quota is spent once per folder per TTL window (default 10 min), cache hits cost zero quota
- **Permanent image cache in S3-compatible storage** — thumbnails and full images are fetched from the source once and stored; every subsequent request hits the cache
- **Optional Cloudflare CDN redirect** — when `CDN_BASE_URL` is set, cache-hit responses are `302`s straight to the CDN instead of proxied bytes, dropping server bandwidth to near zero
- **True masonry layout** — photos fill rows without dead space; sorts left-to-right by row; toggle between 3 and 5 columns
- **Sort dropdown** — reorder the gallery on the fly
- **Lightbox preview** — click any photo for a full-size overlay with filename and EXIF (dimensions, camera, focal length, aperture, shutter speed, ISO where the source provides it)
- **Multi-select zip download** — click to select individual photos, or select one and Shift-click another to select the whole range in between; stream a zip built on the fly via `stream-zip`, named after the gallery, with nothing buffered in memory or on disk
- **Download All** — zips the entire gallery the same way. Over 200 files, or more than 1 GB, it comes as several zips: the first starts right away and each later part gets its own *Download part N of M* button in the panel, because mobile browsers block a second zip that isn't started by a tap
- **Single-file download** — selecting exactly one photo skips the zip and streams the original directly
- **Per-IP rate limiting** — every route is independently limited via `slowapi`; one heavy visitor degrades gracefully without burning API quota for everyone
- **Shareable gallery links** — provider + source id encoded in the URL so a gallery view is directly linkable (old Drive-only `?folder=` links still work)
- **Email-gated downloads + admin dashboard** — visitors enter an email once (remembered per browser) before any download; every download is logged to SQLite and viewable at `/admin` (see [Download tracking](#download-tracking))
- **No build step** — FastAPI backend + single self-contained HTML files (`index.html`, `admin.html`)
- **Julian Unified UI** — both pages follow the fleet design system (`thebooleanjulian-branding/julian-unified-ui-design-system.md`): tokens copied inline from `dist/tokens.css`, dark by default with a light mode that follows the OS setting and remembers the visitor's choice (`luxsync_theme` in localStorage)
- **Video files in the gallery** — both providers list video files alongside photos, with a thumbnail (Drive's and Dropbox's thumbnail APIs both generate a frame from video files, no ffmpeg needed) and a play-icon overlay in the grid; clicking one opens the lightbox and plays it inline. Streamed video is cached in S3-compatible storage the same way as images (and served via the CDN redirect when configured), so repeat views don't re-fetch from the source

## Tech Stack

| Layer | Choice |
|---|---|
| Backend | FastAPI + httpx + slowapi |
| Gallery sources | `providers/` — Google Drive (API key) and Dropbox (OAuth2 app token), talked to directly over HTTP |
| Frontend | Single-file HTML (`index.html`) |
| Image cache | S3-compatible object storage (Backblaze B2 / Cloudflare R2) via boto3 |
| Zip streaming | stream-zip |
| Hosting | Zeabur (Procfile, GitHub CI/CD, feature → dev → main) |

## Quick Start

```bash
git clone https://github.com/TheBooleanJulian/luxsync-v3
cd luxsync-v3
pip install -r requirements.txt
cp .env.example .env   # fill in required values
python main.py
```

> Drive folders must be shared as **Anyone with the link — Viewer**. Dropbox is optional — see [Dropbox setup](#dropbox-setup) below.

## Configuration

| Variable | Required | Description |
|---|---|---|
| `DRIVE_API_KEY` | ✅ | Google Drive API v3 key (never sent to the browser) |
| `DROPBOX_APP_KEY` | ❌ | Dropbox app key — only needed to support Dropbox links, see [Dropbox setup](#dropbox-setup) |
| `DROPBOX_APP_SECRET` | ❌ | Dropbox app secret |
| `DROPBOX_REFRESH_TOKEN` | ❌ | Long-lived Dropbox refresh token; the server mints its own short-lived access token from this automatically |
| `DROPBOX_ACCESS_TOKEN` | ❌ | Alternative to the three vars above for quick local testing — a token pasted straight from the app console (expires after a few hours) |
| `S3_ACCESS_KEY_ID` | ✅ | Access key for your B2 / R2 bucket |
| `S3_SECRET_ACCESS_KEY` | ✅ | Secret key for your B2 / R2 bucket |
| `S3_ENDPOINT_URL` | ✅ | S3-compatible endpoint URL (e.g. `https://s3.us-west-004.backblazeb2.com`) |
| `S3_BUCKET` | ✅ | Bucket name for image cache (e.g. `luxsync-cache`) |
| `S3_REGION` | ❌ | Region passed to the S3 client (default `auto`) |
| `CDN_BASE_URL` | ❌ | Cloudflare-proxied base URL for cached images (e.g. `https://cdn.yourdomain.com/file/luxsync-cache`). When set, cache-hit image requests are redirected to the CDN instead of proxied. |
| `FOLDER_CACHE_TTL_SECONDS` | ❌ | How long to cache folder listings (default `600`) |
| `ADMIN_PASSWORD` | ❌ | Password for the `/admin` dashboard (HTTP Basic). Unset = dashboard disabled |
| `ADMIN_USERNAME` | ❌ | Optional username for `/admin`. If set, it must match; if unset, any username is accepted |
| `DATA_DIR` | ❌ | Directory for the download-log SQLite file (default `data`) |
| `IP_HASH_SALT` | ❌ | Salt for hashing visitor IPs in the log (defaults to `ADMIN_PASSWORD`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REFRESH_TOKEN` | ❌ | Worker only, secrets. Owner sign-in to Drive (read-only): downloads and watched-folder scans run as the folders' owner, which Google's per-file cap doesn't apply to. Created by `python tools/google_oauth.py`. If unset or failing, the API key is used |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | ❌ | Worker only, secrets. Telegram alerts: a client was shown an error (once per gallery per 30 min), Google cap storm (≥ `ALERT_CAP_PER_HOUR`, default 30 cap errors in an hour; once per 6 h), Worker or cron crash (once per hour). Outbound only, no webhook |
| `ADMIN_URL` | ❌ | Worker only. Dashboard link used in alerts (default `https://luxsync-v3.accurova.com/admin`) |
| `ERROR_LOG_DAYS` | ❌ | Worker only. Days the error console keeps rows (default 30) |

### Download tracking

Before a visitor's first download the gallery asks for an email (plus an optional newsletter opt-in checkbox) and remembers it in that browser's `localStorage`. The download endpoints reject requests without a syntactically valid email, then log one row per download — time, email, gallery, type (single photo / selection / whole gallery), filenames, and a salted IP hash — to `DATA_DIR/luxsync.db` (SQLite).

Open `/admin` (set `ADMIN_PASSWORD` first) on either domain. It has four sections (`#health`, `#errors`, `#mirror` and `#downloads` in the URL):

- **Health:** errors in the last 24 h (server and client), Google cap errors in the last hour, galleries still copying, an errors-per-hour chart, a table of error codes with plain-English meanings (click one to open it in the console), and the galleries not yet fully in R2.
- **Errors:** the error console. Every server error is logged with its code, ref, HTTP status, where it happened (route, zip or cron mirror), gallery and details. So is every error report a visitor's browser shows (the "LUXSYNC ERROR REPORT" box clients screenshot), with the full report text. To find what went wrong, paste the `Ref` from a client's screenshot into the search box: the server row and the client report share it. Click a row for the full detail. It refreshes every 30 s. Kept for `ERROR_LOG_DAYS` (default 30) in D1 `error_log`. In an error storm, each Worker instance logs at most 60 server errors a minute and records the rest as one `LS-LOG-SAMPLED` row with the count.
- **Mirror:** *Prepare gallery* and the mirrored-galleries table (see *R2 mirror*).
- **Downloads:** the **Gallery** and **Single Photo** activity tabs, a deduplicated **Emails** list with opt-in status, search, and CSV export. A chunked "Download All" (over 200 files) is logged once.

Workers Logs are on too (`observability` in `worker/wrangler.jsonc`) for anything the console misses. The `console.warn` lines still go to `wrangler tail` while it's running.

Notes:
- **Persistence:** Zeabur's container disk is ephemeral. Mount a persistent volume at `DATA_DIR`, or the log resets on every deploy.
- **Emails are not verified** — the gate is a record, not an access control; a visitor can type any address.
- Emails are personal data (PDPA) — only collect them with a clear purpose, and honor the opt-in flag when emailing.

### Dropbox setup

Dropbox galleries work the same way Drive ones do — visitors never authenticate. The server holds one app-owned token that can read any public shared-folder link.

1. Create an app at [dropbox.com/developers/apps](https://www.dropbox.com/developers/apps) — "Scoped access", "App folder" or "Full Dropbox" (either works, since access is always via the shared link, not your own files).
2. Under **Permissions**, enable `sharing.read` and `files.metadata.read`, then re-generate the access token.
3. Run through the OAuth2 authorization-code flow with `token_access_type=offline` to get a **refresh token** for the app (the standard flow every Dropbox SDK's `DropboxOAuth2FlowNoRedirect` helper walks you through) — this is what `DROPBOX_REFRESH_TOKEN` expects, so the server can mint its own short-lived access tokens indefinitely instead of you re-pasting one every few hours.
4. Set `DROPBOX_APP_KEY`, `DROPBOX_APP_SECRET`, and `DROPBOX_REFRESH_TOKEN`.

Without Dropbox credentials configured, Drive links keep working exactly as before — a gallery request just 400s if someone pastes a Dropbox link.

> **Note:** the Dropbox provider is implemented against Dropbox's documented HTTP API (`files/list_folder` with a `shared_link` arg, `files/get_thumbnail_v2` with a `link` resource, `sharing/get_shared_link_file`) but hasn't been exercised against a live Dropbox app yet — test it against a real shared folder before relying on it for a client delivery.

### Cloudflare + Backblaze B2 CDN setup (optional but recommended)

1. Create a **public** B2 bucket (files are already public via the Drive share link).
2. Note the bucket **Endpoint** and **Friendly URL** host from the bucket details page.
3. Create an **App Key** scoped to that bucket (Read + Write) — this gives you `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY`.
4. In Cloudflare: add a **CNAME** record pointing to the B2 Friendly URL host, set to **Proxied** (orange cloud) — this is what triggers free egress under the [Bandwidth Alliance](https://www.cloudflare.com/bandwidth-alliance/).
5. Set SSL/TLS encryption mode to **Full**.
6. Set `CDN_BASE_URL` = `https://cdn.yourdomain.com/file/luxsync-cache`.

Without `CDN_BASE_URL`, images are still cached in B2/R2 — they're just proxied through this server on every request instead of redirected.

## Cloudflare Worker (Zeabur migration target)

`worker/` is a JavaScript port of the FastAPI backend for Cloudflare Workers (Zeabur shuts down on Dec 31). The Python app above keeps serving from Zeabur until cutover; `index.html`, `admin.html` and `static/` are shared, so the frontend needs no changes.

| Python app | Worker |
|---|---|
| FastAPI + slowapi | `worker/src/index.js` + Workers Rate Limiting bindings |
| SQLite `data/luxsync.db` | D1 (`DB` binding, `worker/schema.sql`) |
| boto3 + B2/R2 over S3 | R2 binding (`CACHE`), no S3 keys |
| stream-zip | `worker/src/zip.js` (store-only streaming ZIP) |
| in-memory zip progress | Cache API (`worker/src/jobs.js`) |

Setup (needs the **Workers Paid** plan — zips are built in-Worker and exceed the free plan's 10 ms CPU limit):

```bash
cd worker
npx wrangler d1 create luxsync-log            # paste database_id into wrangler.jsonc
npx wrangler d1 execute luxsync-log --remote --file=schema.sql
npx wrangler r2 bucket create luxsync-cache
for s in DRIVE_API_KEY ADMIN_PASSWORD ADMIN_USERNAME IP_HASH_SALT; do npx wrangler secret put $s; done
# Dropbox (optional): DROPBOX_APP_KEY, DROPBOX_APP_SECRET, DROPBOX_REFRESH_TOKEN
npm run deploy                                # copies index.html + static/ into worker/public, then wrangler deploy
```

Carrying the email log over: export the Python app's `/admin` data (`/api/admin/downloads?view=gallery&limit=500` and `view=photo`) as `gallery.json` / `photo.json`, then `node scripts/import-log.mjs <dir>` writes `import.sql`; run it with `npx wrangler d1 execute luxsync-log --remote --file=<dir>/import.sql`. It keeps original ids and is safe to re-run. The import contains emails — keep it out of git.

Local dev: put secrets in `worker/.dev.vars` (git-ignored), `npm run dev`. Tests: `cd worker && npm test` (zip output is verified with Python's `zipfile`).

Differences from the Python app to know about: Drive request pacing is per Worker isolate rather than global; zip progress is best-effort per data centre; the `CDN_BASE_URL` redirect is gone (the Worker serves R2 directly with long browser caching). Cutover (custom domain route in `wrangler.jsonc`, DNS) is a separate, explicit step.

**R2 mirror (Worker only).** Google Drive throttles bursts and caps how often a public file can be downloaded per day, so serving clients live from Drive locks them out of popular files. The Worker therefore copies every gallery into R2 (`<provider>/{thumb,full,orig}/<file id>`, see `worker/src/mirror.js`) and serves previews, single downloads (resumable, with Range) and zips from there; the `X-LuxSync-Source: r2|source` response header shows which was used.

- **Automatic:** opening a gallery registers it (D1 `mirror_galleries`, created on first use). A Cron Trigger every 5 minutes (`triggers` in `worker/wrangler.jsonc`) copies what's missing, up to 50 files per run. Galleries that have never been copied go first. Failed files are retried every 30 minutes. After 3 `LS-DRV-FILE` errors in a row, a gallery is left alone for 3 hours, since Google's cap lasts hours and can hit most of an account at once. Each pass starts at a random point among the remaining files, so files that keep failing don't block the ones after them. The mirror re-checks a finished gallery daily and whenever it's opened, so files uploaded later get picked up too.
- **Right now:** `/admin` → *Prepare gallery* copies a gallery immediately from your browser (two files at a time, with progress), for when you want it fully mirrored before sharing the link. The table below it lists every mirrored gallery with its status and a Pause/Resume switch.
- Thumbnails and previews come from Google's image CDN (`lh3.googleusercontent.com`), with `drive.google.com/thumbnail` as fallback. Until a thumbnail is mirrored, the gallery page keeps the tile's shape and retries for about 3 minutes.
- Files over 256 MB are copied in 256 MB parts (R2 multipart, one ranged download per part). Finished parts are recorded in D1 `mirror_uploads`, so a copy that outlives a cron run resumes where it stopped instead of restarting.
- **Expiry:** the originals of a gallery nobody has opened for 30 days are deleted from R2. That's every gallery, photos and video alike; `MIRROR_EXPIRE_DAYS` overrides the 30. Thumbnails and previews are kept forever, so an old link still browses instantly. Opening it again restarts the clock and the background mirror copies the originals back; downloads come from the source until it has. Files shared with a gallery opened in the last 30 days (a folder inside another) are kept. `/admin` shows each gallery's last-opened date and an *Originals expired* status.
- **Blocked by Google's per-file cap (`LS-DRV-FILE`):** the cap also blocks the mirror's own copy. Upload the file from this PC's Drive for Desktop copy instead: `python tools/r2_push.py "<local gallery folder>" <drive folder id>` (add `--dry-run` first to see the matches). It matches local files to the gallery by name, skips ones already in R2 and uses multipart, so there's no size limit. It needs an R2 S3 key in `secrets/r2-s3.env` (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`; create it under R2 → *Manage API tokens* → *Object Read & Write*, bucket `luxsync-cache` only). The next cron run marks the files as mirrored. If the gallery later expires, run it again.
- **Mirror at delivery:** in `/admin#mirror` → *Mirror new galleries automatically*, add the folder you deliver into (e.g. `#CLIENT_DELIVERABLES/2026`). Every 15 minutes the cron enrols each gallery folder created inside it, so it's copied before the client opens the link. Folders already there when it was added are ignored, so a year of old galleries doesn't hit Google's cap at once. A private folder needs the owner sign-in.
- **No-preview files:** Google can't make previews of some files (Insta360 `.insv`, `.lrv` proxies, some JPEGs). A missing thumbnail or preview counts as "none", and the file is mirrored once its original is in R2.
- Unmirrored files still come from the source. Storage therefore stays roughly at the originals of galleries opened in the last month, plus ~0.5 MB per photo of thumbnails and previews (~$0.015/GB-month beyond the free 10 GB). Anyone who opens a public folder in LuxSync enrols it, so pause any you don't want copied.

## Screenshots

![Home page with a field for a shared Drive or Dropbox folder link](docs/screenshots/home.png)

![LuxSync banner](assets/luxsync%20banner%20v3.png)

## Project Structure

```
luxsync-v3/
├── main.py                                    # FastAPI app — provider-agnostic API routes
├── providers/                                 # One module per gallery source
│   ├── __init__.py                            # Interface every provider module implements
│   ├── drive.py                               # Google Drive (API key)
│   └── dropbox_provider.py                    # Dropbox (OAuth2 app token)
├── cache.py                                   # S3-compatible cache (get/put bytes + JSON)
├── downloads.py                               # SQLite download log (emails) for the admin dashboard
├── index.html                                 # Single-file frontend (no build step)
├── admin.html                                 # Single-file admin dashboard, served at /admin
├── tests/                                     # python -m unittest discover tests
├── worker/                                    # Cloudflare Worker port (see section above)
├── requirements.txt
├── Procfile                                   # Zeabur / Heroku process definition
├── .env.example                               # Required/optional env vars
├── LICENSE                                    # AGPLv3
├── COMMERCIAL-LICENSE.md                      # Commercial licensing overview
├── COMMERCIAL-LICENSE-AGREEMENT-TEMPLATE.md   # Commercial agreement template
├── NOTICE
└── .gitignore
```

## Adding a provider

Every gallery source is a module in `providers/` exposing the same five functions (documented in `providers/__init__.py`): `parse_source(url)`, `validate_ref(ref)`, `list_gallery(source_id)`, `get_thumb(file_ref)` / `get_full(file_ref)`, and `stream_download(file_ref)`. `main.py` never contains source-specific logic — it just tries each provider's `parse_source()` against a pasted URL and dispatches every subsequent call to whichever one matched. To add a new source (Imgur, for instance):

1. Add `providers/imgur.py` implementing the interface.
2. Register it in the `PROVIDERS` dict at the top of `main.py`.
3. Nothing in `index.html` needs to change — it already treats `provider` as an opaque string round-tripped from the gallery-resolve response into every thumb/full/download/zip URL.

Not every file host fits this model. Dropbox and Imgur both expose a documented API for reading someone else's public share without OAuth-ing as them, which is what this provider shape assumes. Services like WeTransfer don't expose that (their API is for creating transfers, not reading arbitrary shared ones) and MEGA only has an unofficial client-side-decryption library — those would need a different integration shape, if they're feasible at all.

## Deployment

Deployed on Zeabur via GitHub CI/CD. The `Procfile` defines the web process. Push to `main` triggers deploy.

## Status / Roadmap

**Done**

- [x] FastAPI backend with server-side Drive API key
- [x] Folder listing and image caching in S3-compatible object storage (B2 / R2)
- [x] Optional Cloudflare CDN redirect for zero-proxy cache hits
- [x] True masonry layout with sort dropdown
- [x] Lightbox preview
- [x] Multi-select streaming zip download (stream-zip, zero buffering), including Shift-click range select and gallery-named zip files
- [x] Shareable gallery links
- [x] Per-IP rate limiting on all routes
- [x] EXIF metadata display (dimensions, camera/lens, exposure) in the lightbox
- [x] Provider abstraction (`providers/`) with Dropbox as the second gallery source alongside Drive

**Future Roadmap**

Config & testing

- No test files found — even a minimal smoke test for the cache and rate-limit logic would help catch regressions
- No CI pipeline (lint/test on push) — worth adding now that there's a `main` branch deploy trigger
- Dropbox provider needs testing against a live app + shared folder — implemented from documented API shapes but unverified end-to-end
- **Dropbox on the Cloudflare Worker is pending (parked 2026-10-30).** The Worker is live with Drive only. To enable Dropbox, set `DROPBOX_APP_KEY`, `DROPBOX_APP_SECRET` and `DROPBOX_REFRESH_TOKEN` as Worker secrets (copy from the suspended Zeabur service if they exist there, otherwise create via the OAuth flow in [Dropbox setup](#dropbox-setup)), then test end-to-end against a real shared folder. Until then Dropbox links fail with a "not configured" error.

Gallery features

- HTTP range support on `/api/stream` for proper scrubbing — right now a video plays start-to-end but seeking ahead of the buffered range may not work in every browser; revisit if this turns out to matter in practice
- A size cap or warning on `/api/stream` for very large videos — the first (uncached) view buffers the whole file in memory to populate the cache, which is fine for short clips but could be a problem for long-form video
- Imgur provider (public albums, no OAuth needed — closest fit to the existing provider interface)
- Password-protected or expiring gallery links, for clients who shouldn't get an indefinite public URL
- Client favorites/starring, so a client can flag their picks without needing the zip download
- Virtualized/paginated grid for very large folders (current masonry renders everything at once)
- Optional watermarking on preview/thumbnail images, full-res only on download

Ops & delivery

- WebP/AVIF negotiation for cached images to cut storage and bandwidth further
- Dockerfile for local/self-hosted runs outside Zeabur, relevant now that AGPLv3 self-hosting is an explicit use case
- Basic usage/audit logging per gallery (useful for the commercial-license track)

## Download error codes

When a download fails, the "Now downloading" panel shows an error box with a code, a plain-language message, a
reference and a **Copy details** button — clients can screenshot it and send it to you. The reference (`ref`)
is also written to the server log next to the details, so search Zeabur's logs for it
(`LS-DRV-RATE ref=3FA91C status=503 file=... reason=userRateLimitExceeded`).

| Code | Meaning | What to do |
|---|---|---|
| `LS-DRV-RATE` | Google Drive throttled the request and the retries ran out | Ask them to wait a minute and retry; if it recurs raise `DRIVE_MIN_INTERVAL_MS` |
| `LS-DRV-FILE` | Google's per-file download cap for that file | Only happens for files not yet mirrored to R2; the background mirror retries every 30 min until Google lifts the cap. The cap also blocks the mirror's own copy, so for an urgent client push the files from this PC with `tools/r2_push.py` (see *R2 mirror*) |
| `LS-DRV-GONE` | File deleted, moved, or no longer shared "Anyone with the link" | Check sharing in Drive |
| `LS-DRV-CFG` | `DRIVE_API_KEY` missing on the server | Fix the env var |
| `LS-NET-CUT` | Transfer from the source (or to the browser) dropped partway | Retry |
| `LS-NET-OFF` | The visitor's own connection dropped (browser-side) | Retry |
| `LS-SRC-EMPTY` | Source returned an empty file | Check the file in Drive |
| `LS-ZIP-FAIL` | A zip was interrupted (video failed mid-stream, or the connection closed) | Retry |
| `LS-JOB-LOST` | The zip never reached the server within 15 s: usually the browser blocked it as a pop-up, otherwise rejected (e.g. rate limit) | The panel offers a *Retry* button for that zip |
| `LS-LIMIT` | Our own per-IP rate limit (slowapi) | Wait a minute |
| `LS-PREP-FAIL` | Copying a file into R2 failed partway (admin Prepare / background mirror only) | Retried automatically |
| `LS-PREP-RANGE` | The source ignored a ranged request while a big file was copied in parts | Retried automatically |
| `LS-HTTP-<n>` | Any other HTTP error, `<n>` is the status | Check logs |

A photo that can't be fetched during a zip is skipped instead of aborting the zip: the zip stays valid, the panel
lists the failed files, and a `_MISSING_FILES.txt` inside the zip names them with their codes.

## Changelog

Summarised from commit history, most recent first. Versions follow `0.MINOR.PATCH` — MINOR for new features/architecture changes, PATCH for fixes.

- **v0.23.4 - 2026-12-28 (1 GB zip parts)** - The part cap goes from 512 MB to 1 GB (`MAX_ZIP_BYTES`), so a gallery of this size comes as fewer, larger zips. A dropped part is still restarted from its first byte, so a 1 GB part costs more to redo than a 512 MB one.
- **v0.23.3 - 2026-12-28 (fuller zip parts)** - v0.23.2 closed a part as soon as the next photo didn't fit, so mixed sizes left many parts half empty (a 2.5 GB gallery came as 15 parts, several under 50 MB). Parts are now packed first-fit: each photo goes in the first part with room, so parts fill up and fewer are needed. Files can be out of gallery order across parts; each part still names itself `(part N of M)`.
- **v0.23.2 - 2026-12-28 (zip parts by size)** - Large Download All zips failed partway in download managers (FDM stopped at 2 GB parts and could not resume them). Each part now also closes at 512 MB (`static/zip-parts.js`, `MAX_ZIP_BYTES`), so a restart costs far less. The zip response says `Accept-Ranges: none`, so managers restart the part instead of asking for a range the zip cannot give. An expired or unknown zip link is logged as `LS-ZIP-GONE` in `/admin#errors`. Plan and expected test outcomes: `docs/plans/2026-12-28-zip-part-size.md`.
- **v0.23.1 - 2026-12-19 (download menu position)** — The v0.23.0 download menu was right-aligned to its icon, but the theme button sits to the icon's right, so on phones the 248px menu ran off the left edge of the screen. The menu is now clamped inside the viewport when it opens (and re-clamped on resize), with `max-width: calc(100vw - 16px)` as a backstop.
- **v0.23.0 — 2026-12-19 (icon header + download menu)** — The gallery header's Refresh, Share and Download actions are now 32px icon buttons, so the action bar fits on one line on phones instead of wrapping into three rows. The primary download icon carries a badge with the selected count and opens a menu (`aria-haspopup`/`aria-expanded`, closes on outside click/Escape, arrow-key navigation) with **Download selected** (live count, disabled at 0, plus a tip hint) and **Download all** (frame count). Icon-only feedback replaces the old button text: Refresh spins while checking and reports its result (“No new photos”, “+N photos”, “Refresh failed”) in a transient bottom pill; Share flashes green and reports “Link copied!” the same way.
- **v0.22.0 — 2026-12-19 (tile controls)** — Gallery tile controls got a clearer corner layout: the download button is a circular icon at top-left (44px tap target, tooltip with original size/dimensions), the select toggle is a 28px circle at top-right that goes from a grey ring with a faint grey tick to a green `--success` fill + bold tick (and matching green tile border) when selected, and the photo number moved to bottom-left (video tiles keep recording time bottom-left and length bottom-right, with no number chip). Controls stay visible on touch devices (`hover: none` / `pointer: coarse`) while desktop reveals them on hover or keyboard focus; download/select are now real `<button>`s with `aria-label` / `aria-pressed`.
- **v0.21.0 — 2026-12-19 (previews vs originals)** — Clients twice saved the lightbox preview thinking it was the deliverable: `/api/full` is Drive's 2200px-wide (Dropbox 2048px) preview, and mobile long-press / desktop right-click quietly saved it under an opaque name. Gallery images now ignore long-press/drag and block right-click save with a brief "that's a preview — use Download" hint; the lightbox carries a **Preview** badge, labels the original's dimensions and file size (Drive/Dropbox listings now include `size`), and its button is **Download original**. `/api/full` responses also send `Content-Disposition: inline; filename="PREVIEW - <name>"`, so a browser save is named as a preview. Downloads and zips still stream the original from `/api/download` / the R2 mirror.
- **v0.20.0 — 2026-12-18 (People filter from Accurova Flow)** — Optional `_people.json` manifest written by Accurova Flow beside a gallery folder is read by the Drive and Dropbox providers (Worker and FastAPI), sanitised and returned as `people` from `/api/gallery`. `index.html` shows a People strip with face-cropped cards; clicking one filters the grid, unnamed groups fall back to "Person N". Corrupt/absent manifests are ignored, so existing galleries are unaffected.
- **v0.19.0 — 2026-12-11 (video tiles)** — Video thumbnails show when the clip was recorded (bottom left) and how long it runs (bottom right), YouTube-style. The time comes from the camera's filename stamp (`DJI_20261114193012…`, `VID_20261114_193012…`), else the earlier of the file's created and modified times, since Drive's created time is the upload time; "Date taken" sorting uses it too. The length comes from Drive's `videoMediaMetadata.durationMillis`; the Dropbox provider now passes Dropbox's video duration in the same field. A chip is left out when the value is unknown (e.g. Drive hasn't processed the video yet). Photos are unchanged.
- **v0.18.1 — 2026-11-30 (download managers)** — Multi-part zips work with download managers (Free Download Manager, IDM). They re-request a download themselves and dropped the zip form's POST body, so parts 2+ failed with a server crash. `POST /api/download-zip` now saves the file list as a 24-hour ticket in D1 (`zip_tickets`, pruned by the cron) and redirects to `GET /api/zip/<ticket>/<name>.zip`, which can be requested again. Each part of a big gallery has its own name, `<gallery> (part 2 of 3).zip`, so parts no longer overwrite each other. A zip request with no file list gets a clear 400 instead of `LS-UNHANDLED`.
- **v0.18.0 — 2026-11-27 (robustness)** — The mirror no longer retries files Google can't preview forever (57% of the error log): a missing preview counts as "none" once the original is in R2. *Mirror at delivery*: watched folders in `/admin#mirror` enrol new gallery folders every 15 min. Optional owner sign-in to Drive (`tools/google_oauth.py`, read-only) takes downloads past Google's anonymous per-file cap, falling back to the API key if it fails. Optional Telegram alerts for client errors, cap storms and crashes (throttled). A client's error box now links to the original Drive folder when LuxSync itself failed, and says to wait a few hours for Google's cap; a gallery that won't load links to it too. Tests run in GitHub Actions on every PR. Workers Logs on.
- **v0.17.0 — 2026-11-24 (admin dashboard + error console)** — `/admin` is now a dashboard with *Health*, *Errors*, *Mirror* and *Downloads* sections. Every server error (each `LS-*` code, unhandled crashes, failed cron jobs) is saved to D1 `error_log` with its ref, route, gallery and details. Browsers also send the error report they show visitors (`POST /api/client-error`, rate-limited, validated, size-capped), so a client's screenshot can be matched by its ref. *Health* shows 24-hour totals, Google cap errors in the last hour, an errors-per-hour chart, codes with plain-English meanings, and the galleries not yet fully in R2. Old rows are pruned after `ERROR_LOG_DAYS` (30) by the cron run.
- **v0.16.2 — 2026-11-23 (mirror fairness)** — About 25 old BNI galleries opened overnight all hit Google's per-file cap (`LS-DRV-FILE`). Each 5-minute run spent its whole 50-file budget re-failing the first files of one gallery, so a new gallery (Fatui, opened 09:18) was never copied, and a client's photo download from it hit the cap. Now never-copied galleries go first, 3 cap errors in a row park a gallery for 3 hours, and each pass starts at a random file.
- **v0.16.1 — 2026-11-23 (accurova.com domain)** — The Worker also answers on `luxsync-v3.accurova.com` (second custom domain, same Worker, R2 and D1). The logo links are now relative, so visitors stay on whichever domain they came in on. Social-preview tags still point at `luxsync-v3.thebooleanjulian.dev`.
- **v0.16.0 — 2026-11-20 (local upload to R2)** — `tools/r2_push.py` uploads a gallery's originals to the R2 mirror from the local Drive for Desktop copy, for files Google's per-file cap (`LS-DRV-FILE`) blocks from both clients and the mirror. Standard library only, S3 multipart, so it has no size limit, unlike the 300 MB cap of `cf`/`wrangler` uploads. It reads a bucket-scoped R2 key from `secrets/r2-s3.env`. No Worker change.
- **v0.15.2 — 2026-11-20 (zip skips blocked videos)** — A client's 8-video *Download All* ended with 0 of 8 files because the first video hit `LS-DRV-FILE` (Google's per-file download cap). A video that can't be opened at all is now skipped and listed in `_MISSING_FILES.txt`, like a photo; only a failure partway through a video still ends the zip.
- **v0.15.1 — 2026-11-20 (multi-zip Download All on phones)** — A client on Android Chrome got `LS-JOB-LOST` for 189 of 389 files. Download All sent every zip after the first from a 600 ms timer into a new tab, and mobile Chrome blocked those as pop-ups, so part 2 never reached the server. Now only part 1 starts with the tap; each later part waits in the panel for its own tap (*Download part 2 of 2*). A zip that never reaches the server gets a *Retry* button and a clearer `LS-JOB-LOST` message. Browser-only change.
- **v0.15.0 — 2026-11-19 (30-day expiry of originals)** — The background mirror deletes the R2 originals of galleries not opened for 30 days, and their done-records with them so a re-open copies them back. Thumbnails and previews are never deleted. `/admin` shows last-opened dates and an *Originals expired* status. Additive D1 columns `last_opened` / `expired_at`, added on first use.
- **v0.14.1 — 2026-11-19 (resumable big-file mirroring)** — Originals over 256 MB are copied into R2 in 256 MB parts (multipart, progress in D1 `mirror_uploads`), so a copy that outlives a cron run resumes instead of restarting. A 3.4 GB Cam 2 clip had stalled the Miku gallery's mirror at 50/126 files. The 4.9 GB single-file limit is gone.
- **v0.14.0 — 2026-11-19 (R2 mirror)** — Galleries are copied into R2 and served from there, so clients no longer hit Google Drive's burst throttling (blank thumbnails) or per-file download caps (`LS-DRV-FILE` on popular videos). There's a background Cron Trigger mirror for every opened gallery, plus *Prepare gallery* in `/admin` with a mirrored-galleries table. Thumbnails now come from Google's image CDN first. Removed a shared thumbnail queue that leaked slots when browsers cancelled image loads, which hung later thumbnails (Cloudflare error 1101). Single video downloads are resumable (Range/If-Range, logged once). Tiles keep their shape while a thumbnail retries. `.lrf`/`.lrv` proxies are treated as video.
- **v0.13.1 — 2026-11-16 (Unified UI brand assets)** — Raster assets redone in the Unified UI palette: favicon/logo mark (arrows recoloured with the signal gradient, stray edge line removed), home-screen icon, full logo, link-preview card and README banner (v4; v1–v3 kept). Sources and how to re-render them: `assets/source/`. Image URLs in the page head carry `?v=2` so cached gold previews refresh.
- **v0.13.0 — 2026-11-16 (Julian Unified UI)** — Gallery and `/admin` restyled from the legacy teal/gold palette to the Julian Unified UI design system: Chakra Petch / IBM Plex Sans / JetBrains Mono, cyan for actions, magenta for the one "special" element per region, signal-gradient brand mark, header hairline and progress bars, bracketed setup panel. New light mode plus a Light/Dark toggle. The LuxSync logo mark is recoloured in CSS (the PNG is used as a mask), so no image assets changed. The film-strip sprockets, grain overlay and looping toast animation are gone (the system allows no decorative loops). The email gate, download panel and errors keep their behaviour; errors now carry an "x" glyph so they don't rely on colour alone.
- **v0.12.0 — 2026-11-16 (folder view)** — New Folder View mode for galleries with subfolders (see Features). Every provider now returns a `folder` list per file (subfolder names from the gallery root), in both the Worker and the Python app; cached listings without it show as root-level until the folder cache expires. The header logo now links to the LuxSync home page.

- **v0.11.0 — 2026-10-26 (error codes + prominent progress)** — Failed downloads now show an error box (`LS-...` code, message, server-logged reference, "Copy details") that clients can screenshot; see "Download error codes". The "Now downloading" panel leads with a large percentage, a thick progress bar, "File N of M", elapsed time and an ETA, so big batches never look hung (long file lists collapse behind a toggle; the tab title shows progress). A photo that can't be fetched no longer aborts the whole zip (which produced "invalid" zips): it is skipped, reported, and listed in `_MISSING_FILES.txt` inside the zip. New `errors.py`; progress endpoint now returns per-file failures.
- **v0.10.1 — 2026-10-26 (Drive throttling)** — Clients hit "quota" errors on large downloads even though Drive's documented quota (325k units/user/min, 200 per download) was nowhere near. Cause: every visitor shares one API key and server IP, so a 300-photo zip looked like one heavy user bursting ~300 requests, and v0.10.0's retries stacked (stream_download x _fetch_bytes = up to 9 requests per throttled file) and treated every 403 as "missing file". Now: Drive request starts are paced globally (`DRIVE_MIN_INTERVAL_MS`, default 120), only transient errors are retried (429/5xx/rate-limit 403s, honouring `Retry-After`, with jitter, max 3 requests per file, single retry layer), a per-file `downloadQuotaExceeded` gets a clear message instead of retries, genuine 404/403-forbidden fail immediately, thumbnail fetches are capped at 10 concurrent with the same retry rules, and Google's real error reason is now logged (`luxsync.drive`) so throttling can be diagnosed from Zeabur logs.
- **v0.10.0 — 2026-10-25 (download reliability + progress panel)** — Fixed downloads that arrived as 0-byte, corrupt or "invalid" zip files: errors raised mid-stream used to surface only after a 200 + attachment header had already been sent, so Drive rate limits (403/429/5xx) or a cut-off transfer produced a broken file. Drive downloads now retry transient errors, photos are fetched whole (with retries) and sent with a correct `Content-Length` so a short transfer fails loudly instead of saving a corrupt file, and upstream failures return a real HTTP error. Zip names no longer end in `.zip.zip`. New "Now downloading" panel shows every single/selected/all download with an overall progress bar and a per-file list; single photos show real byte progress, zips report per-file status via the new `GET /api/download-progress` (in-memory job registry; `download-zip` takes an optional `job_id`). Videos still stream and are handed to the browser's download manager.
- **v0.9.0 — 2026-10-05 (inline video playback)** — Added `GET /api/stream/{provider}/{file_ref}`, which tees a video's bytes to the client while buffering them in memory, then caches the full file in S3-compatible storage the same way thumbnails/full images already are (served via the CDN redirect when `CDN_BASE_URL` is set). Clicking a video now opens the lightbox and plays it inline via a `<video>` element instead of downloading directly; the grid badge is a play icon again. No range-request support yet, so playback can't seek ahead of the buffered range.
- **v0.8.0 — 2026-10-05 (video delivery)** — Galleries can now include video files, not just photos. Both providers list files with a video mimetype/extension alongside images, and reuse their existing thumbnail APIs to generate a frame thumbnail for video files too (no ffmpeg needed) — the grid overlays a play icon on top, falling back to a generic badge if thumbnail generation 404s for an unsupported codec/container. Clicking a video downloads it directly rather than opening it in the lightbox. Download-all and multi-select zip already worked for arbitrary file types, so no changes were needed there.
- **v0.7.1 — 2026-09-20 (recursive galleries)** — Fixed galleries organized as an event folder full of per-person/per-shoot subfolders returning "no viewable images" because listing only checked the top level. Drive now BFS-walks the folder tree (capped at 300 folders); Dropbox's `list_folder` now passes `recursive: True` instead of `False`.
- **v0.7.0 — 2026-08-02 (multi-provider galleries)** — Introduced a `providers/` abstraction so `main.py` no longer hardcodes Drive-specific logic; added Dropbox as a second gallery source (public shared-folder links, read via one app-owned OAuth2 token so visitors never authenticate). Gallery resolution moved from `GET /api/gallery/{folder_id}` to `POST /api/gallery` accepting a raw pasted URL (or a `{provider, source}` pair for share-link reloads), which tries each provider in turn. All image/download routes now carry a `{provider}` segment. Old `?folder=` share links still work.
- **v0.6.0 — 2026-08-02 (gallery UX)** — Fixed the 5-column grid toggle rendering only 4 columns; renamed the toggle buttons to "View 3/5 Columns". Added a hint explaining hover-to-select and Shift-click range selection (select one photo, Shift-click another to select everything in between). Lightbox now shows filename and EXIF (dimensions, camera, focal length, aperture, shutter speed, ISO). "Download All" now zips the whole gallery instead of downloading files one by one, chunked to respect the backend's max-files-per-zip limit. Zip downloads are now named after the gallery instead of `gallery.zip`. Added a closeable, animated toast prompting for a Google review shortly after any download. Replaced the footer tagline with a "Built by TheBooleanJulian" link to GitHub.
- **v0.5.0 — 2026-07-31 (licensing + docs)** — Dual licensed the project under AGPLv3 + a commercial license (previously MIT); added `LICENSE` (AGPLv3), `COMMERCIAL-LICENSE.md`, `COMMERCIAL-LICENSE-AGREEMENT-TEMPLATE.md`, and `NOTICE`. Added `.env.example` and fixed the Configuration table, which documented a nonexistent `S3_BUCKET_NAME` instead of the actual `S3_BUCKET`/`S3_REGION` vars read in `cache.py`. Reworked the changelog to carry semver version numbers and expanded the roadmap section.
- **v0.4.1 — 2026-07-18 (cache stability)** — Dropped all S3 existence pre-checks (`exists()` and ranged `GetObject`) after both produced false positives against B2 on empty buckets; plain `GetObject` is now the only check. Cache write failures now log loudly without crashing the request; switched diagnostics to `print()` for reliable visibility in Zeabur logs.
- **v0.4.0 — 2026-07-17 (zip download + CDN)** — Added multi-select zip download (streaming via `stream-zip`, zero memory buffering) and Cloudflare-fronted B2/R2 CDN redirect for cache-hit image requests.
- **v0.3.0 — 2026-07-17 (backend)** — Moved Drive API key server-side behind a full FastAPI backend with httpx proxying, per-IP rate limiting via `slowapi`, and S3-compatible image caching (B2 / R2).
- **v0.2.0 — 2026-07-17 (frontend polish)** — Replaced CSS grid with true masonry layout; fixed single-column collapse regression; added sort dropdown; real folder name shown in the header; shareable gallery links replacing the old "New Link" button; moved the API key field from manual paste to env-backed config generated at build time.
- **v0.1.0 — 2026-07-12 (initial app)** — Added LuxSync v3 gallery app, single-file `index.html` frontend, and initial project docs.

<!-- tbj:license:start · managed by tbj-brand — edits inside are overwritten -->
## License

This project is dual licensed.

- **Community Edition** — [GNU Affero General Public License v3 (AGPLv3)](LICENSE). Free to use, modify, and self-host. If you distribute a modified version or run it as a network service, you must make the corresponding source available.
- **Commercial License** — for organisations that want to embed, modify, or distribute this software without AGPLv3's obligations. See [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).
<!-- tbj:license:end -->

<!-- tbj:footer:start · managed by thebooleanjulian-brand — edits inside are overwritten -->
---

<div align="center">
<sub>An <a href="https://accurova.com">Accurova</a> tool · Built by <a href="https://github.com/TheBooleanJulian">@TheBooleanJulian</a> · <a href="https://thebooleanjulian.dev">thebooleanjulian.dev</a></sub>
</div>
<!-- tbj:footer:end -->
