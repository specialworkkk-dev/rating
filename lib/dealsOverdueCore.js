// Overdue fixed monthly advertising payments (lari wala): which shops, and the CSV / Excel files. Pure (no database), so tests can use it.
import { csvCell, dayDiff } from "./dealsBillingCore.js";
import { isLate, moneyOf, stoppedOn } from "./feeCore.js";
import { buildXlsx, excelDay } from "./xlsx.js";

/**
 * Shop documents with a fixed fee, to the overdue ones only (due date before today), most days late first. A shop the admin stopped showing stays
 * on the list with what it owes for the days it was shown (`fee`: that amount, `stopped`: its last day) until that is settled.
 */
export function overdueRows(shops, today) {
  return shops
    .filter((s) => isLate(s, today))
    .map((s) => ({ s, stopped: stoppedOn(s) }))
    .map(({ s, stopped }) => ({
      shopId: String(s._id),
      name: s.name,
      slug: s.slug,
      contact: s.contactName || "",
      phone: s.contactPhone || "",
      phone2: s.contactPhone2 || "",
      fee: stopped ? moneyOf(s, today).rupees : s.dealsFee,
      stopped,
      due: s.dealsDue,
      daysLate: dayDiff(s.dealsDue, stopped || today),
    }))
    .sort((a, b) => b.daysLate - a.daysLate || a.name.localeCompare(b.name) || (a.shopId < b.shopId ? -1 : 1)); // (the id settles equal ones, so no shop is on two pages)
}

export const totalFee = (rows) => rows.reduce((t, r) => t + Math.round(r.fee * 100), 0) / 100;

const HEAD = ["No.", "Shop", "Contact person", "Phone", "Phone 2", "Amount due (₹)", "Was due on", "Days late", "Not shown since"];

export function overdueCsv(rows) {
  const lines = [HEAD, ...rows.map((r, i) => [i + 1, r.name, r.contact, r.phone, r.phone2, r.fee.toFixed(2), r.due, r.daysLate, r.stopped || ""]), ["", "Total", "", "", "", totalFee(rows).toFixed(2), "", "", ""]];
  return `\uFEFF${lines.map((l) => l.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

const COLUMNS = [
  { header: HEAD[0], width: 6, type: "number" },
  { header: HEAD[1], width: 30, type: "text" },
  { header: HEAD[2], width: 20, type: "text" },
  { header: HEAD[3], width: 16, type: "text" },
  { header: HEAD[4], width: 16, type: "text" },
  { header: HEAD[5], width: 16, type: "rupees" },
  { header: HEAD[6], width: 14, type: "date" },
  { header: HEAD[7], width: 10, type: "number" },
  { header: HEAD[8], width: 16, type: "date" },
];

/** The .xlsx file (a Buffer): one row per shop, real numbers and dates, and a total at the end. */
export function overdueWorkbook(rows) {
  const body = rows.map((r, i) => [i + 1, r.name, r.contact, r.phone, r.phone2, r.fee, excelDay(`${r.due}T00:00:00+05:30`), r.daysLate, r.stopped ? excelDay(`${r.stopped}T00:00:00+05:30`) : null]);
  body.push(["", "Total", "", "", "", totalFee(rows), null, null, null]);
  return buildXlsx({ sheetName: "Overdue", columns: COLUMNS, rows: body });
}
