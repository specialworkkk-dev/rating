import assert from "node:assert/strict";
import test from "node:test";
import { cleanHours, fmtClock, fmtWeekday, hoursStatus, istClock } from "../lib/dealsHours.js";

// A moment in India time: day-of-week 0=Sunday. 2026-11-15 is a Sunday.
const at = (iso) => new Date(`${iso}+05:30`);
const SUN = "2026-11-15", MON = "2026-11-16", TUE = "2026-11-17";

test("hours are tidied and checked", () => {
  assert.deepEqual(cleanHours({ open: "09:00", close: "21:00", closedDay: "0" }).data, { open: "09:00", close: "21:00", closedDay: 0 });
  assert.deepEqual(cleanHours({ open: " 09:30 ", close: "21:00", closedDay: "" }).data, { open: "09:30", close: "21:00", closedDay: null });
  assert.equal(cleanHours({ open: "", close: "", closedDay: "" }).data, null, "all empty clears the hours");
  assert.equal(cleanHours(null).data, null);
  for (const bad of [{ open: "9:00", close: "21:00" }, { open: "09:00" }, { open: "25:00", close: "21:00" }, { open: "09:00", close: "09:00" }, { open: "09:00", close: "21:00", closedDay: 7 }, { open: "09:00", close: "21:00", closedDay: "x" }, { open: "09:00", close: "21:00", closedDay: 1.5 }, { close: "21:00" }]) assert.ok(cleanHours(bad).error, JSON.stringify(bad));
});

test("India time is used whatever the phone's clock zone is", () => {
  assert.deepEqual(istClock(new Date("2026-11-15T18:29:00Z")), { day: 0, t: 23 * 60 + 59 }); // 23:59 Sunday in India
  assert.deepEqual(istClock(new Date("2026-11-15T18:30:00Z")), { day: 1, t: 0 }); // midnight, Monday
});

test("open and closed through a normal day", () => {
  const h = { open: "09:00", close: "21:00", closedDay: null };
  assert.deepEqual(hoursStatus(h, at(`${MON}T12:00:00`)), { open: true, closes: "21:00", soon: false });
  assert.equal(hoursStatus(h, at(`${MON}T20:30:00`)).soon, true, "closing soon in the last hour");
  assert.equal(hoursStatus(h, at(`${MON}T09:00:00`)).open, true, "open at the opening minute");
  assert.equal(hoursStatus(h, at(`${MON}T21:00:00`)).open, false, "closed at the closing minute");
  const early = hoursStatus(h, at(`${MON}T07:00:00`));
  assert.deepEqual([early.open, early.opens, early.opensIn], [false, "09:00", 0], "before opening: opens later today");
  const late = hoursStatus(h, at(`${MON}T22:00:00`));
  assert.deepEqual([late.open, late.opensIn, late.opensDay], [false, 1, 2], "after closing: opens tomorrow");
});

test("a weekly closed day", () => {
  const h = { open: "09:00", close: "21:00", closedDay: 0 }; // closed Sundays
  const sun = hoursStatus(h, at(`${SUN}T12:00:00`));
  assert.deepEqual([sun.open, sun.closedToday, sun.opensIn, sun.opensDay], [false, true, 1, 1], "Sunday noon: closed today, opens Monday");
  assert.equal(hoursStatus(h, at(`${MON}T12:00:00`)).open, true);
  const sat = hoursStatus(h, at("2026-11-14T22:00:00")); // Saturday night
  assert.deepEqual([sat.open, sat.opensIn, sat.opensDay], [false, 2, 1], "Saturday night: next opening is Monday, two days on");
  const mondayClosed = hoursStatus({ open: "09:00", close: "21:00", closedDay: 1 }, at(`${SUN}T22:00:00`));
  assert.deepEqual([mondayClosed.opensIn, mondayClosed.opensDay], [2, 2], "closed Mondays: Sunday night opens Tuesday");
});

test("a shop that stays open past midnight", () => {
  const h = { open: "18:00", close: "02:00", closedDay: null };
  assert.equal(hoursStatus(h, at(`${MON}T23:30:00`)).open, true);
  const after = hoursStatus(h, at(`${TUE}T01:00:00`));
  assert.deepEqual([after.open, after.closes], [true, "02:00"], "still open at 1 am");
  assert.equal(after.soon, true);
  assert.equal(hoursStatus(h, at(`${TUE}T02:00:00`)).open, false);
  assert.equal(hoursStatus(h, at(`${TUE}T12:00:00`)).open, false);
  assert.deepEqual(hoursStatus(h, at(`${TUE}T12:00:00`)).opens, "18:00");
  // closed Sundays: Saturday's late session still runs into Sunday's small hours, Sunday evening is closed
  const c = { open: "18:00", close: "02:00", closedDay: 0 };
  assert.equal(hoursStatus(c, at(`${SUN}T01:00:00`)).open, true, "Saturday's session ends at 2 am Sunday");
  assert.equal(hoursStatus(c, at(`${SUN}T20:00:00`)).open, false, "Sunday evening is closed");
  assert.equal(hoursStatus(c, at(`${MON}T01:00:00`)).open, false, "no Sunday session to end on Monday");
});

test("the short form the app receives works the same, and junk gives nothing", () => {
  assert.equal(hoursStatus({ o: "09:00", c: "21:00", x: null }, at(`${MON}T12:00:00`)).open, true);
  for (const bad of [null, undefined, {}, { open: "9", close: "10" }, { open: "09:00", close: "09:00" }, { o: 5, c: 6 }]) assert.equal(hoursStatus(bad, new Date()), null);
});

test("times and weekdays read well in each language", () => {
  assert.match(fmtClock("21:00", "en"), /^9\s?pm$/i);
  assert.match(fmtClock("09:30", "en"), /^9:30\s?am$/i);
  assert.ok(fmtClock("21:00", "hi").length > 0 && fmtClock("21:00", "gu").length > 0);
  assert.equal(fmtWeekday(0, "en"), "Sun");
  assert.equal(fmtWeekday(1, "en", true), "Monday");
  assert.notEqual(fmtWeekday(1, "hi"), fmtWeekday(1, "en"));
});
