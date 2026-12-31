// The new look draws its own icons, so the picture letters at the start of a word are left out ("🧭 Directions" → "Directions").
export const plain = (text) => String(text ?? "").replace(/^[^\p{L}\p{N}₹]+/u, "");
/** Also without the step number in front and the "(optional)" at the end: a short name for a row in a list. */
export const short = (text) => plain(plain(text).replace(/^\d+\s*[.)]\s*/, "")).replace(/\s*\([^)]*\)\s*$/, "");
