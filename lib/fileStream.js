// A download sent in pieces instead of in one go: the host refuses a single answer over 4.5 MB, and the list of every shop can be bigger.

const PIECE = 256 * 1024;

/** A file that is already made (a Buffer or text). */
export function inPieces(file) {
  const buf = typeof file === "string" ? Buffer.from(file, "utf8") : file;
  let at = 0;
  return new ReadableStream({
    pull(c) {
      if (at < buf.length) c.enqueue(new Uint8Array(buf.subarray(at, (at += PIECE))));
      if (at >= buf.length) c.close();
    },
  });
}

/** A text file that is made while it is sent: `parts` is an async generator of texts. If it fails half way, the download fails too (never a file that looks complete but isn't). */
export function asMade(parts) {
  const it = parts[Symbol.asyncIterator]();
  const enc = new TextEncoder();
  return new ReadableStream({
    async pull(c) {
      const { value, done } = await it.next();
      if (done) c.close();
      else c.enqueue(enc.encode(value));
    },
    async cancel() {
      await it.return?.();
    },
  });
}
