// Zip tickets: POST /api/download-zip saves the zip's file list here and
// redirects (303) to GET /api/zip/<id>/<name>.zip, which streams the zip.
//
// Why: download managers (Free Download Manager, IDM, ...) take a download
// over from the browser by requesting the same URL again themselves. A POST
// form body is lost in that hand-off, so the zip used to fail with no files.
// A plain GET link carries everything they need, can be requested again, and
// names the file in its path for managers that ignore Content-Disposition.
//
// Tickets live in D1 for TICKET_HOURS, then the cron prunes them. The id is
// 128 random bits: it only grants a zip of files the visitor could already see.
const TICKET_HOURS = 24;
const HOUR = 3_600_000;
export const TICKET_ID_RE = /^[0-9a-f]{32}$/;

const schemaDone = new WeakSet();
async function ensureSchema(env) {
  if (schemaDone.has(env.DB)) return;
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS zip_tickets (id TEXT PRIMARY KEY, created TEXT NOT NULL, payload TEXT NOT NULL)",
  ).run();
  schemaDone.add(env.DB);
}

/** Store the zip's payload; returns the ticket id. */
export async function saveTicket(env, payload, now = Date.now()) {
  await ensureSchema(env);
  const id = crypto.randomUUID().replace(/-/g, "");
  await env.DB.prepare("INSERT INTO zip_tickets (id, created, payload) VALUES (?, ?, ?)")
    .bind(id, new Date(now).toISOString(), JSON.stringify(payload)).run();
  return id;
}

/** The payload for a ticket, or null if unknown or expired. */
export async function loadTicket(env, id, now = Date.now()) {
  if (!TICKET_ID_RE.test(id || "")) return null;
  await ensureSchema(env);
  const row = await env.DB.prepare("SELECT created, payload FROM zip_tickets WHERE id = ?").bind(id).first();
  if (!row || now - Date.parse(row.created) > TICKET_HOURS * HOUR) return null;
  return JSON.parse(row.payload);
}

/** Run by the cron. */
export async function pruneTickets(env, now = Date.now()) {
  await ensureSchema(env);
  await env.DB.prepare("DELETE FROM zip_tickets WHERE created < ?").bind(new Date(now - TICKET_HOURS * HOUR).toISOString()).run();
}
