// Splits a Download All list into zip parts. A part stays under a file-count
// cap and a byte cap, so a dropped part is cheap to start again: the zip
// endpoint streams a fresh zip and can't resume mid-file (worker/src/index.js,
// downloadZip). Loaded as a plain script; also run by worker/test/zip-parts.test.mjs.
//
// First fit: each file goes into the first part with room for it, so a big
// file closing one part doesn't leave it half empty while smaller files wait.
// Files therefore may not keep their gallery order across parts.
(function (root) {
  function splitZipParts(list, maxFiles, maxBytes) {
    const parts = [];
    for (const item of list) {
      const size = Number(item.size) || 0;
      let part = parts.find((p) => p.files.length < maxFiles && p.bytes + size <= maxBytes);
      if (!part) {
        part = { files: [], bytes: 0 };
        parts.push(part);
      }
      part.files.push(item);
      part.bytes += size;
    }
    return parts.map((p) => p.files);
  }
  root.splitZipParts = splitZipParts;
})(typeof window !== "undefined" ? window : globalThis);
