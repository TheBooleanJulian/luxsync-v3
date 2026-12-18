import assert from "node:assert/strict";
import { test } from "node:test";
import * as drive from "../src/providers/drive.js";
import { isPeopleManifest, parsePeopleManifest } from "../src/people.js";

const FOLDER = "application/vnd.google-apps.folder";

test("parsePeopleManifest keeps named and unnamed groups and sanitises fields", () => {
  const doc = {
    version: 1,
    people: [
      { id: "p1", name: "Alice", photos: ["a.jpg", "b.jpg", "a.jpg"], cover: { file: "a.jpg", x: 0.1, y: 0.2, w: 0.3, h: 0.4 } },
      { id: "p2", name: null, photos: ["b.jpg"], cover: { file: "missing.jpg", x: 0, y: 0, w: 1, h: 1 } },
      { id: "p3", name: "  ", photos: ["../bad.jpg", "c.jpg", 5, ""], cover: { file: "c.jpg", x: -1, y: 2, w: 0.5, h: 0 } },
      { name: "No photos", photos: [] },
      null,
    ],
  };
  const people = parsePeopleManifest(JSON.stringify(doc));
  assert.equal(people.length, 3);
  assert.equal(people[0].name, "Alice");
  assert.deepEqual(people[0].photos, ["a.jpg", "b.jpg"]);
  assert.deepEqual(people[0].cover, { file: "a.jpg", x: 0.1, y: 0.2, w: 0.3, h: 0.4 });
  assert.equal(people[1].name, null);
  assert.deepEqual(people[1].photos, ["b.jpg"]);
  assert.equal(people[1].cover, null); // cover file not among the photos is dropped
  assert.equal(people[2].name, null);
  assert.deepEqual(people[2].photos, ["c.jpg"]); // path traversal and non-strings rejected
  assert.equal(people[2].cover, null); // invalid h drops the cover, group still usable
});

test("parsePeopleManifest rejects invalid or foreign documents", () => {
  assert.deepEqual(parsePeopleManifest("not json"), []);
  assert.deepEqual(parsePeopleManifest(null), []);
  assert.deepEqual(parsePeopleManifest(JSON.stringify({ version: 2, people: [] })), []);
  assert.deepEqual(parsePeopleManifest(JSON.stringify({ version: 1, people: "nope" })), []);
  assert.ok(isPeopleManifest("_PEOPLE.json") && isPeopleManifest("_people.json"));
  assert.ok(!isPeopleManifest("people.json") && !isPeopleManifest("_people.json.bak"));
});

test("drive listGallery reads _people.json and leaves it out of the photos", async () => {
  const manifest = {
    version: 1,
    people: [
      { id: "p1", name: "Alice", photos: ["a.jpg"], cover: { file: "a.jpg", x: 0.1, y: 0.2, w: 0.3, h: 0.4 } },
      { id: "p2", name: null, photos: ["a.jpg", "b.jpg"], cover: { file: "b.jpg", x: 0.2, y: 0.2, w: 0.2, h: 0.2 } },
    ],
  };
  const tree = {
    rootpeople01: [
      { id: "file_a_0001", name: "a.jpg", mimeType: "image/jpeg" },
      { id: "manifest001", name: "_people.json", mimeType: "application/json" },
      { id: "file_b_0001", name: "b.jpg", mimeType: "image/jpeg" },
    ],
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    if (u.pathname.endsWith("/files/rootpeople01")) return Response.json({ name: "People Gallery" });
    if (u.pathname.includes("/files/manifest001") && u.searchParams.get("alt") === "media") {
      return new Response(JSON.stringify(manifest), { status: 200, headers: { "content-type": "application/json" } });
    }
    const m = /'([^']+)' in parents/.exec(u.searchParams.get("q") || "");
    return Response.json({ files: tree[m?.[1]] || [] });
  };
  try {
    const result = await drive.listGallery({ DRIVE_API_KEY: "k" }, "rootpeople01");
    assert.equal(result.name, "People Gallery");
    assert.deepEqual(result.files.map((f) => f.name), ["a.jpg", "b.jpg"]);
    assert.equal(result.people.length, 2);
    assert.equal(result.people[0].name, "Alice");
    assert.equal(result.people[1].name, null);
    assert.deepEqual(result.people[1].photos, ["a.jpg", "b.jpg"]);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("drive listGallery still loads when the manifest is corrupt", async () => {
  const tree = {
    rootbroken01: [
      { id: "file_a_0001", name: "a.jpg", mimeType: "image/jpeg" },
      { id: "manifestbad", name: "_people.json", mimeType: "application/json" },
    ],
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    if (u.pathname.endsWith("/files/rootbroken01")) return Response.json({ name: "Broken Manifest" });
    if (u.pathname.includes("/files/manifestbad") && u.searchParams.get("alt") === "media") {
      return new Response("{not json", { status: 200, headers: { "content-type": "application/json" } });
    }
    const m = /'([^']+)' in parents/.exec(u.searchParams.get("q") || "");
    return Response.json({ files: tree[m?.[1]] || [] });
  };
  try {
    const result = await drive.listGallery({ DRIVE_API_KEY: "k" }, "rootbroken01");
    assert.equal(result.name, "Broken Manifest");
    assert.deepEqual(result.files.map((f) => f.name), ["a.jpg"]);
    assert.equal("people" in result, false);
  } finally {
    globalThis.fetch = realFetch;
  }
});
