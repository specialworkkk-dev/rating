import assert from "node:assert/strict";
import { test } from "node:test";
import { areaRows } from "../lib/areaCore.js";

const shop = (area, more = {}) => ({ area, listed: true, opens: 0, directions: 0, calls: 0, cats: {}, ...more });
const labels = (rows) => rows.map((r) => `${r.label}:${r.shops}`).sort();

test("the same place typed in different ways is one row", () => {
  const rows = areaRows(["Satellite, Ahmedabad", "satellite ,ahmedabad", "SATELLITE Ahmedabad", "Satellite", "Satellite, Ahmedabad, Gujarat 380015", "Near the lake, Satellite, Ahmedabad", "Satellite - Ahmedabad"].map((a) => shop(a)));
  assert.deepEqual(labels(rows), ["Satellite, Ahmedabad:7"]);
  assert.deepEqual(labels(areaRows([shop("Mani Nagar, Ahmedabad"), shop("Maninagar, Ahmedabad"), shop("S.G. Highway, Ahmedabad"), shop("SG Highway, Ahmedabad")])).length, 2);
});

test("different places stay apart", () => {
  const rows = areaRows([shop("Station Road, Surat"), shop("Station Road, Anand"), shop("Station Road"), shop("Satellite, Ahmedabad"), shop("Satellite Road, Ahmedabad")]);
  assert.equal(rows.length, 5); // with two cities to choose from, a place without one is left as written
});

test("Gujarati and Hindi names keep their vowel marks", () => {
  const rows = areaRows([shop("મણિનગર, અમદાવાદ"), shop("મણિનગર અમદાવાદ"), shop("मणिनगर, अहमदाबाद")]);
  assert.deepEqual(labels(rows), ["मणिनगर, अहमदाबाद:1", "મણિનગર, અમદાવાદ:2"].sort());
});

test("numbers are added up, the busiest area first, and the most opened kind is named", () => {
  const rows = areaRows([
    shop("Bopal, Ahmedabad", { opens: 9, cats: { grocery: 9 } }),
    shop("Satellite, Ahmedabad", { opens: 2, directions: 3, cats: { fashion: 2 } }),
    shop("Satellite, Ahmedabad", { opens: 5, calls: 1, cats: { food: 1, fashion: 1 } }),
    shop("Vasna, Ahmedabad"),
  ]);
  assert.deepEqual(rows.map((r) => [r.label, r.shops, r.opens, r.directions, r.calls, r.top]), [
    ["Satellite, Ahmedabad", 2, 7, 3, 1, "fashion"],
    ["Bopal, Ahmedabad", 1, 9, 0, 0, "grocery"],
    ["Vasna, Ahmedabad", 1, 0, 0, 0, null],
  ]);
});

test("a shop no longer in the app keeps its numbers but is not counted as a shop; one with nothing is left out", () => {
  const rows = areaRows([shop("Gota, Ahmedabad", { listed: false, directions: 2 }), shop("Naroda, Ahmedabad", { listed: false }), shop("")]);
  assert.deepEqual(rows.map((r) => [r.label, r.shops, r.directions]), [["Gota, Ahmedabad", 0, 2], ["No area written", 1, 0]]);
});

const oneRow = (areas) => areaRows(areas.map((a) => shop(a))).map((r) => `${r.label}:${r.shops}`);

test("PIN codes, states, zones and districts at the end are left out", () => {
  for (const extra of ["Pin 380015", "Pincode: 380015", "PIN-380015", "380 015", "Gujarat", "Dist. Ahmedabad"]) assert.deepEqual(oneRow(["Satellite, Ahmedabad", `Satellite, Ahmedabad, ${extra}`]), ["Satellite, Ahmedabad:2"], extra);
  for (const city of ["Ahmedabad PIN-380015", "Ahmedabad.380015", "Ahmedabad-15", "Ahmedabad Gujarat", "Ahmedabad (Gujarat)"]) assert.deepEqual(oneRow(["Satellite, Ahmedabad", `Satellite, ${city}`]), ["Satellite, Ahmedabad:2"], city);
  assert.deepEqual(oneRow(["મણિનગર, અમદાવાદ", "મણિનગર, અમદાવાદ, ગુજરાત ૩૮૦૦૦૮"]), ["મણિનગર, અમદાવાદ:2"]);
  assert.deepEqual(oneRow(["सैटेलाइट, अहमदाबाद", "सैटेलाइट, अहमदाबाद ३८००१५"]), ["सैटेलाइट, अहमदाबाद:2"]);
});

test("a district or taluka does not hide the locality", () => {
  assert.deepEqual(oneRow(["Vallabh Vidyanagar, Anand", "Vallabh Vidyanagar, Anand, Dist. Anand"]), ["Vallabh Vidyanagar, Anand:2"]);
  assert.deepEqual(oneRow(["Mota Bazar, Ta. Bardoli, Dist. Surat", "Station Road, Ta. Bardoli, Dist. Surat"]).sort(), ["Mota Bazar, Bardoli:1", "Station Road, Bardoli:1"]);
  assert.deepEqual(oneRow(["Mota Bazar, Dist. Surat"]), ["Mota Bazar, Surat:1"]);
  assert.deepEqual(oneRow(["Anand, Dist. Anand"]), ["Anand:1"]);
  assert.deepEqual(oneRow(["Tal Chowk, Surat"]), ["Tal Chowk, Surat:1"]);
  assert.deepEqual(oneRow(["District Court Road"]), ["District Court Road:1"]);
});

test("a landmark or a shop number is not an area", () => {
  assert.deepEqual(oneRow(["Satellite, Ahmedabad", "Near HDFC Bank, Satellite", "Shop No. 14, Satellite", "Opp. School, Satellite, Ahmedabad", "B/h Temple, Satellite", "બેંક પાસે, Satellite"]), ["Satellite, Ahmedabad:6"]);
  assert.deepEqual(oneRow(["Near Law Garden"]), ["Near Law Garden:1"]); // nothing else to go by
  assert.deepEqual(oneRow(["Nearwala Chowk, Surat", "Sector-21, Gandhinagar", "Shop Market, Rajkot"]).length, 3);
});

test("one name is not cut in two because part of it is written as a city elsewhere", () => {
  assert.deepEqual(oneRow(["CG Road, Navrangpura", "New Navrangpura", "Chandlodia, Ranip", "New Ranip"]).sort(), ["CG Road, Navrangpura:1", "Chandlodia, Ranip:1", "New Navrangpura:1", "New Ranip:1"]);
});

test("odd input does not break the table", () => {
  assert.equal(areaRows([null, undefined, 42, ",,,", "380015", "  ", "Gujarat"].map((a) => shop(a))).reduce((n, r) => n + r.shops, 0), 7);
});

test("a number or a label after a spaced dash stays with what it belongs to", () => {
  for (const city of ["Ahmedabad - 15", "Ahmedabad – 15", "Ahmedabad -8", "Ahmedabad Pin - 380015"]) assert.deepEqual(oneRow(["Satellite, Ahmedabad", `Satellite, ${city}`]), ["Satellite, Ahmedabad:2"], city);
  for (const extra of ["Pincode - 380015", "Pin - 380015", "Pin no. 380015", "Gujarat India", "Guj.", "Gujarat State"]) assert.deepEqual(oneRow(["Satellite, Ahmedabad", `Satellite, Ahmedabad, ${extra}`]), ["Satellite, Ahmedabad:2"], extra);
  assert.deepEqual(oneRow(["Vastrapur, Ahmedabad", "Vastrapur, Ahmedabad Gujarat India"]), ["Vastrapur, Ahmedabad:2"]);
  assert.deepEqual(oneRow(["Sarsa, Anand", "Sarsa, Dist - Anand", "Sarsa, Ta - Anand"]), ["Sarsa, Anand:3"]);
  for (const sector of ["Sector-21", "Sector - 21", "Sector -21", "Sector 21"]) assert.equal(areaRows([shop("Sector 21, Gandhinagar"), shop(`${sector}, Gandhinagar`)]).length, 1, sector);
  assert.deepEqual(oneRow(["Gandhinagar, Sector -21"])[0].includes("21"), true);
  assert.deepEqual(oneRow(["Satellite - Ahmedabad"]), ["Satellite, Ahmedabad:1"]);
});

test("sector and part numbers are part of the name", () => {
  for (const [a, b] of [["Sec-21", "Sec-22"], ["Shivam Society Part-1", "Shivam Society Part-2"], ["સે-૨૧", "સે-૨૨"]]) assert.equal(areaRows([shop(`${a}, Gandhinagar`), shop(`${b}, Gandhinagar`)]).length, 2, a);
  assert.equal(areaRows([shop("Sec-21")])[0].label, "Sec-21");
});

test("more ways owners write the same place", () => {
  const same = (plain, others) => {
    for (const other of others) assert.deepEqual(oneRow([plain, other]), [`${plain}:2`], other);
  };
  same("Satellite, Ahmedabad", ["Satellite, Ahmedabad - 15.", "Satellite, Ahmedabad-15)", "Satellite-Ahmedabad", "Satellite.Ahmedabad", "Satellite/Ahmedabad", "Satellite (Ahmedabad)", "Satellite, Ahmedabad City", "Satellite, Ahmedabad, Gujarat - 15", "Area - Satellite, City - Ahmedabad", "Satellite, Ahmedabad, GJ-01", "Satellite, Ahmedabad, Mo. 9876543210", "Satellite, Ahmedabad, Ahmedabad Dist.", "Satellite, Ahmedabad, South Gujarat"]);
  same("Kadod, Bardoli", ["At & Po. Kadod, Ta. Bardoli", "At Kadod, Ta Bardoli", "Kadod, Bardoli Taluka", "Kadod, Bardoli, Surat District"]);
  same("કડોદ, બારડોલી", ["મુ.પો. કડોદ, તા. બારડોલી"]);
  same("પાલડી, અમદાવાદ", ["પાલડી, અમદાવાદ, ગુજ.", "પાલડી, અમદાવાદ, ઇન્ડિયા"]);
  same("Kadod, Surat", ["Kadod, Surat Dist."]);
});

test("shop numbers, floors and more landmark words are not areas", () => {
  for (const extra of ["Shop no. A-4", "Shop A/4", "First floor", "FF-3", "Dukan No. 5", "દુકાન નં. 5", "शॉप नं. 4", "Nearby bus stand", "Bus stand pase", "બસ સ્ટેન્ડની બાજુમાં"]) assert.deepEqual(oneRow(["Bopal, Ahmedabad", `${extra}, Bopal`]), ["Bopal, Ahmedabad:2"], extra);
});

test("the new rules leave ordinary names alone", () => {
  for (const name of ["Atladra", "Maninagar East", "Wadhwan City", "South Bopal", "Tal Chowk", "Area 51 Market", "मुंबई नाका", "Satellite-Ahmedabad"]) assert.equal(areaRows([shop(name)])[0].label, name, name);
  assert.deepEqual(oneRow(["Maninagar - East, Ahmedabad", "Naroda - East, Ahmedabad"]).sort(), ["Maninagar East, Ahmedabad:1", "Naroda East, Ahmedabad:1"]);
});
