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
const ids = (parts) => parts.flat().map((p) => p.id);

test("every file lands in exactly one part, in the original order, and no part is empty", () => {
  const list = photos([5, 300, 20, 700, 1, 1, 1, 600]);
  const parts = splitZipParts(list, 3, 512 * MiB);
  assert.deepEqual(ids(parts), list.map((p) => p.id));
  assert.ok(parts.every((part) => part.length > 0));
});

test("the file-count cap still applies when files are small", () => {
  const parts = splitZipParts(photos(Array(450).fill(1)), 200, 512 * MiB);
  assert.deepEqual(parts.map((p) => p.length), [200, 200, 50]);
});

test("a part closes before it would pass the byte cap", () => {
  // 10 files of 100 MiB with a 512 MiB cap: 5 per part, never 6.
  const parts = splitZipParts(photos(Array(10).fill(100 * MiB)), 200, 512 * MiB);
  assert.deepEqual(parts.map((p) => p.length), [5, 5]);
});

test("a single file bigger than the cap gets a part of its own", () => {
  const parts = splitZipParts(photos([10 * MiB, 900 * MiB, 10 * MiB]), 200, 512 * MiB);
  assert.deepEqual(parts.map((p) => p.length), [1, 1, 1]);
});

test("files with no known size count as zero bytes, so only the file cap applies to them", () => {
  const parts = splitZipParts(photos([0, 0, 0, 0]), 2, 512 * MiB);
  assert.deepEqual(parts.map((p) => p.length), [2, 2]);
});

test("a realistic gallery of 15 MB RAW files, 129 long, stays within the cap", () => {
  // 34 × 15 MiB = 510 MiB fits; 35 would be 525 MiB. So 34 + 34 + 34 + 27.
  const list = photos(Array(129).fill(15 * MiB));
  const parts = splitZipParts(list, 200, 512 * MiB);
  assert.ok(parts.every((part) => part.reduce((n, p) => n + p.size, 0) <= 512 * MiB));
  assert.deepEqual(ids(parts), list.map((p) => p.id));
  assert.deepEqual(parts.map((p) => p.length), [34, 34, 34, 27]);
});

test("an empty list gives no parts", () => {
  assert.deepEqual(splitZipParts([], 200, 512 * MiB), []);
});
