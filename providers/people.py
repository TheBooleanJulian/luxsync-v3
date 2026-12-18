"""Optional Accurova Flow people manifest (`_people.json`) for the FastAPI app.

The Cloudflare Worker implementation lives in worker/src/people.js with the same
rules: one gallery folder, photos once, names optional, cover face box in fractions.
Face recognition stays on the photographer's machine; this only reads the manifest.
"""

from __future__ import annotations

import json

PEOPLE_MANIFEST = "_people.json"


def is_people_manifest(name: str | None) -> bool:
    return isinstance(name, str) and name.strip().lower() == PEOPLE_MANIFEST


def _clamp01(value: float) -> float:
    return min(1.0, max(0.0, value))


def parse_people_manifest(text: str | None) -> list[dict]:
    if not isinstance(text, str) or len(text) > 2_000_000:
        return []
    try:
        doc = json.loads(text)
    except ValueError:
        return []
    if not isinstance(doc, dict) or doc.get("version") != 1 or not isinstance(doc.get("people"), list):
        return []
    out: list[dict] = []
    for raw in doc["people"][:300]:
        if not isinstance(raw, dict):
            continue
        photos = []
        seen = set()
        if isinstance(raw.get("photos"), list):
            for value in raw["photos"]:
                if not isinstance(value, str):
                    continue
                name = value.strip()
                if not name or len(name) > 500 or "/" in name or "\\" in name or name in seen:
                    continue
                seen.add(name)
                photos.append(name)
                if len(photos) >= 5000:
                    break
        if not photos:
            continue
        name = raw.get("name")
        name = name.strip()[:120] or None if isinstance(name, str) else None
        cover = None
        raw_cover = raw.get("cover")
        if isinstance(raw_cover, dict):
            file = raw_cover.get("file")
            file = file.strip() if isinstance(file, str) else ""
            try:
                numbers = [float(raw_cover.get(k)) for k in ("x", "y", "w", "h")]
            except (TypeError, ValueError):
                numbers = []
            if file and file in seen and len(numbers) == 4 and numbers[2] > 0 and numbers[3] > 0:
                x, y, w, h = (_clamp01(v) for v in numbers)
                cover = {"file": file, "x": x, "y": y, "w": w, "h": h}
        out.append({"name": name, "photos": photos, "cover": cover})
    return out
