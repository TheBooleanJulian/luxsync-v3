// Splits a Download All list into zip parts. A part stays under a file-count
// cap and a byte cap, so a dropped part is cheap to start again: the zip
// endpoint streams a fresh zip and can't resume mid-file (worker/src/index.js,
// downloadZip). Loaded as a plain script; also run by worker/test/zip-parts.test.mjs.
(function (root) {
  function splitZipParts(list, maxFiles, maxBytes) {
    const parts = [];
    let current = [];
    let bytes = 0;
    for (const item of list) {
      const size = Number(item.size) || 0;
      if (current.length && (current.length >= maxFiles || bytes + size > maxBytes)) {
        parts.push(current);
        current = [];
        bytes = 0;
      }
      current.push(item);
      bytes += size;
    }
    if (current.length) parts.push(current);
    return parts;
  }
  root.splitZipParts = splitZipParts;
})(typeof window !== "undefined" ? window : globalThis);
