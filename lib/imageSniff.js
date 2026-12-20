// What a picture really is, from its first bytes (the "type" a browser reports can be anything).
// Plain functions, no imports, so tests can use them.

/** "jpg", "png", "webp", "svg", or null when the bytes are none of these. */
export function sniffImage(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x)) return "png";
  const ascii = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  const bom = b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? 3 : 0; // Notepad saves a UTF-8 marker first
  const head = ascii(bom, Math.min(b.length, bom + 1024)).trimStart().toLowerCase();
  // An SVG may start with the tag itself, an <?xml prolog, a comment or a <!DOCTYPE>; the <svg tag then follows soon.
  if (head.startsWith("<svg") || ((head.startsWith("<?xml") || head.startsWith("<!")) && head.includes("<svg"))) return "svg";
  return null;
}

/** True when the declared type ("image/png"…) matches what the bytes really are. */
export function imageMatches(bytes, declaredType) {
  const kind = sniffImage(bytes);
  const want = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/svg+xml": "svg" }[declaredType];
  return Boolean(kind) && kind === want;
}
