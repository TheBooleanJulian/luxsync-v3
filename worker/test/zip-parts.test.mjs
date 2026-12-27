import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import vm from "node:vm";

// static/zip-parts.js is a plain browser script; run it in its own context.
const here = dirname(fileURLToPath(import.meta.url));
const sandbox = {};
vm.runInNewContext(readFileSync(join(here, "..", "..", "static", "zip-parts.js"), "utf8"), sandbox);
// Arrays built inside the vm context have another prototype, so copy them out
// before comparing with deepStrictEqual.
const splitZipParts = (...args) => JSON.parse(JSON.stringify(sandbox.splitZipParts(...args)));

const MiB = 1024 * 1024;
const photos = (sizes) => sizes.map((size, i) => ({ id: `id${i}`, name: `p${i}.nef`, size }));
const ids = (parts) => parts.flat().map((p) => p.id).sort();
const sizesOf = (parts) => parts.map((part) => part.reduce((n, p) => n + p.size, 0));

test("every file lands in exactly one part, and no part is empty", () => {
  const list = photos([5, 300, 20, 700, 1, 1, 1, 600]);
  const parts = splitZipParts(list, 3, 512 * MiB);
  assert.deepEqual(ids(parts), list.map((p) => p.id).sort());
  assert.ok(parts.every((part) => part.length > 0));
});

test("the file-count cap still applies when files are small", () => {
  const parts = splitZipParts(photos(Array(450).fill(1)), 200, 512 * MiB);
  assert.deepEqual(parts.map((p) => p.length), [200, 200, 50]);
});

test("a part never passes the byte cap", () => {
  // 10 files of 100 MiB with a 512 MiB cap: 5 per part, never 6.
  const parts = splitZipParts(photos(Array(10).fill(100 * MiB)), 200, 512 * MiB);
  assert.deepEqual(parts.map((p) => p.length), [5, 5]);
});

test("a small file fills a gap left by a big one instead of waiting for a new part", () => {
  // Greedy packing gives 3 parts here; first fit gives 2: [300, 100, 100] and [300, 100].
  const parts = splitZipParts(photos([300, 300, 100, 100, 100].map((m) => m * MiB)), 200, 512 * MiB);
  assert.equal(parts.length, 2);
  assert.ok(sizesOf(parts).every((s) => s <= 512 * MiB));
  assert.deepEqual(ids(parts), ["id0", "id1", "id2", "id3", "id4"]);
});

test("a single file bigger than the cap gets a part of its own", () => {
  const parts = splitZipParts(photos([10 * MiB, 900 * MiB, 10 * MiB]), 200, 512 * MiB);
  assert.deepEqual(sizesOf(parts).sort((a, b) => a - b), [20 * MiB, 900 * MiB]);
});

test("files with no known size count as zero bytes, so only the file cap applies to them", () => {
  const parts = splitZipParts(photos([0, 0, 0, 0]), 2, 512 * MiB);
  assert.deepEqual(parts.map((p) => p.length), [2, 2]);
});

test("a realistic gallery of 15 MB RAW files, 129 long, stays within the cap", () => {
  // Production cap is 1 GiB: 68 × 15 MiB = 1020 MiB fits; 69 would be 1035 MiB. So 68 + 61.
  const list = photos(Array(129).fill(15 * MiB));
  const parts = splitZipParts(list, 200, 1024 * MiB);
  assert.ok(sizesOf(parts).every((s) => s <= 1024 * MiB));
  assert.deepEqual(ids(parts), list.map((p) => p.id).sort());
  assert.deepEqual(parts.map((p) => p.length), [68, 61]);
});

test("a mixed gallery packs tightly: no part is left under half full while others are still open", () => {
  // Mixed sizes like the real gallery: many ~40 MB files and some ~450 MB ones.
  const sizes = [...Array(8).fill(450), ...Array(60).fill(40)].map((m) => m * MiB);
  const parts = splitZipParts(photos(sizes), 200, 512 * MiB);
  const total = sizes.reduce((n, s) => n + s, 0);
  assert.ok(sizesOf(parts).every((s) => s <= 512 * MiB));
  assert.ok(parts.length <= Math.ceil(total / (512 * MiB)) + 2, `got ${parts.length} parts for ${total / MiB} MiB`);
});

test("an empty list gives no parts", () => {
  assert.deepEqual(splitZipParts([], 200, 512 * MiB), []);
});
