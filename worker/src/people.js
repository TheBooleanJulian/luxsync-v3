// Optional Accurova Flow people manifest (`_people.json`) inside a gallery folder.
// Flow writes one gallery folder with all photos + this small JSON (names optional,
// photo filenames, cover face box fractions). LuxSync only reads and renders it;
// face recognition stays on the photographer's workstation and no embeddings are sent.

export const PEOPLE_MANIFEST = "_people.json";
const MAX_PEOPLE = 300;
const MAX_PHOTOS_PER_PERSON = 5000;
const MAX_NAME = 120;
const MAX_FILE = 500;

export function isPeopleManifest(name) {
  return typeof name === "string" && name.trim().toLowerCase() === PEOPLE_MANIFEST;
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Parse and sanitise a manifest's JSON text. Returns [] for anything invalid. */
export function parsePeopleManifest(text) {
  if (typeof text !== "string" || text.length > 2_000_000) return [];
  let doc;
  try { doc = JSON.parse(text); } catch { return []; }
  if (!doc || doc.version !== 1 || !Array.isArray(doc.people)) return [];
  const out = [];
  for (const raw of doc.people.slice(0, MAX_PEOPLE)) {
    if (!raw || typeof raw !== "object") continue;
    const photos = [];
    const seen = new Set();
    if (Array.isArray(raw.photos)) {
      for (const value of raw.photos) {
        if (typeof value !== "string") continue;
        const file = value.trim();
        if (!file || file.length > MAX_FILE || /[\\/]/.test(file) || seen.has(file)) continue;
        seen.add(file);
        photos.push(file);
        if (photos.length >= MAX_PHOTOS_PER_PERSON) break;
      }
    }
    if (!photos.length) continue;
    const name = typeof raw.name === "string" ? raw.name.trim().slice(0, MAX_NAME) || null : null;
    let cover = null;
    if (raw.cover && typeof raw.cover === "object") {
      const file = typeof raw.cover.file === "string" ? raw.cover.file.trim() : "";
      const nums = ["x", "y", "w", "h"].map((k) => Number(raw.cover[k]));
      if (file && seen.has(file) && nums.every(Number.isFinite) && nums[2] > 0 && nums[3] > 0) {
        const [x, y, w, h] = nums.map(clamp01);
        cover = { file, x, y, w, h };
      }
    }
    out.push({ name, photos, cover });
  }
  return out;
}
