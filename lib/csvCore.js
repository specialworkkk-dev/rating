// A CSV file the admin can open in Excel or Google Sheets. Pure, so tests can use it.

/** One cell. Numbers stay numbers (so a spreadsheet can add them up); text that starts like a formula is neutralised so a spreadsheet never runs it. */
export function csvCell(v) {
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^\+[\d ]+$/.test(s)) s = `'${s}`; // a plain "+91 98765 43210" is safe and stays as it is
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Rows (arrays) to the text of a CSV file. The byte-order mark makes Excel read Hindi and Gujarati names correctly. */
export const csvFile = (rows) => `\uFEFF${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;

/** A safe, short file name part from any text ("Shree Ram Dairy" -> "shree-ram-dairy"). */
export const fileSlug = (s, fallback = "file") => {
  const t = String(s || "").normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 40);
  return t || fallback;
};
