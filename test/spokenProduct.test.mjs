// Add a product by speaking (lari wala): what each sentence fills in, without AI. Nothing is added by itself: the owner checks the boxes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spokenProduct } from "../lib/spokenProduct.js";
import { workOutPrices } from "../lib/dealsCore.js";
import { lariOpts, NO_OPTS, OPT_KEYS, readOpts } from "../lib/nearbyOptsCore.js";
import { tr } from "../lib/ownerLang.js";

// said -> name, old price, new price, % off
const SAID = [
  ["tomato 1 kilo 30 rupees","Tomato 1 kilo","","30",""],
  ["Tomato 1 kg ₹30","Tomato 1 kg","","30",""],
  ["tomato one kilo thirty rupees","Tomato one kilo","","30",""],
  ["tomato 1 kilo 30","Tomato 1 kilo","","30",""],
  ["tomatoes 1kg 30rs","Tomatoes 1kg","","30",""],
  ["Rs. 30 tomato 1 kg.","Tomato 1 kg","","30",""],
  ["tomato 30 rupees 1 kilo","Tomato 1 kilo","","30",""],
  ["tomato 1 kg old price 40 new price 30","Tomato 1 kg","40","30",""],
  ["tomato 1 kg old price 40 rupees new price 30 rupees","Tomato 1 kg","40","30",""],
  ["tomato was 40 now 30","Tomato","40","30",""],
  ["tomato 1 kilo from 40 to 30 rupees","Tomato 1 kilo","40","30",""],
  ["tomato 40 rupees 30 rupees","Tomato","40","30",""],
  ["tomato ₹40 ₹30","Tomato","40","30",""],
  ["Parle G MRP 10 rupees","Parle G","","10",""],
  ["MRP 1,200 kurti 699","Kurti","1200","699",""],
  ["kurti 20% off","Kurti","","","20"],
  ["kurti 699 rupees 20 percent off","Kurti","","699","20"],
  ["kurti old price 1000 30 percent discount","Kurti","1000","","30"],
  ["tomato 40 rupees 10 rupees off","Tomato","40","30",""],
  ["shirt size 40 499 rupees","Shirt size 40","","499",""],
  ["pack of 3 soap 99 rupees","Pack of 3 soap","","99",""],
  ["7 up 2 litre 90 rupees","7 up 2 litre","","90",""],
  ["saree two thousand five hundred rupees","Saree","","2500",""],
  ["saree one fifty rupees","Saree","","150",""],
  ["rice 5 kg four hundred and ninety nine rupees","Rice 5 kg","","499",""],
  ["milk 1.5 litre 64.50 rupees","Milk 1.5 litre","","64.5",""],
  ["saree ₹1,25,000","Saree","","125000",""],
  ["new potatoes 2 kilo 60 rupees only","New potatoes 2 kilo","","60",""],
  ["tamatar ek kilo tees rupaye","Tamatar ek kilo","","30",""],
  ["tamatar 40 ki jagah 30 rupaye","Tamatar","40","30",""],
  ["tamatar pehle 40 ab 30","Tamatar","40","30",""],
  ["aloo 2 kilo 60 rupaye mein","Aloo 2 kilo","","60",""],
  ["टमाटर 1 किलो 30 रुपये","टमाटर 1 किलो","","30",""],
  ["टमाटर एक किलो तीस रुपये","टमाटर एक किलो","","30",""],
  ["टमाटर १ किलो ३० रुपए","टमाटर 1 किलो","","30",""],
  ["टमाटर 40 की जगह 30 रुपये","टमाटर","40","30",""],
  ["टमाटर पहले 40 रुपये अब 30 रुपये","टमाटर","40","30",""],
  ["साड़ी डेढ़ सौ रुपये","साड़ी","","150",""],
  ["साड़ी साढ़े तीन सौ रुपये","साड़ी","","350",""],
  ["आधा किलो पनीर दो सौ रुपये","आधा किलो पनीर","","200",""],
  ["टमाटर 30 रुपये किलो","टमाटर किलो","","30",""],
  ["कुर्ती 20 प्रतिशत की छूट","कुर्ती","","","20"],
  ["टमाटर एक किलो तीस","टमाटर एक किलो","","30",""],
  ["डेढ़ किलो आलू चालीस रुपये","डेढ़ किलो आलू","","40",""],
  ["कुर्ती पुरानी कीमत 1000 नई कीमत 699","कुर्ती","1000","699",""],
  ["टमाटर का भाव 30 रुपये","टमाटर","","30",""],
  ["ટામેટા 1 કિલો 30 રૂપિયા","ટામેટા 1 કિલો","","30",""],
  ["ટામેટા એક કિલો ત્રીસ રૂપિયા","ટામેટા એક કિલો","","30",""],
  ["ટામેટા પહેલા 40 હવે 30 રૂપિયા","ટામેટા","40","30",""],
  ["સાડી દોઢસો રૂપિયા","સાડી","","150",""],
  ["કુર્તી 20 ટકા છૂટ","કુર્તી","","","20"],
  ["બટાકા 2 કિલો ₹60","બટાકા 2 કિલો","","60",""],
  ["બટાકા 2 કિલો 60 રૂ.","બટાકા 2 કિલો","","60",""],
  ["સાડી બે હજાર પાંચસો રૂપિયા","સાડી","","2500",""],
  ["tomato","Tomato","","",""],
  ["30 rupees","","","30",""],
  ["30","","","30",""],
  ["thirty","","","30",""],
  ["","","","",""],
  ["   ","","","",""],
  ["tomato 0 rupees","Tomato","","",""],
  ["vada pav 2 piece 40 rupees per plate","Vada pav 2 piece per plate","","40",""],
  ["iPhone 13 cover 199 rupees","iPhone 13 cover","","199",""],
  ["500 ml milk 30 rupees","500 ml milk","","30",""],
  ["tomato 1 kilo only 30 rupees","Tomato 1 kilo","","30",""],
  ["tomato price 30 rupees","Tomato","","30",""],
  ["tomato 30/- kg","Tomato kg","","30",""],
  ["samosa 20 rupees plate","Samosa plate","","20",""],
  ["दही पूरी 40 रुपये प्लेट","दही पूरी प्लेट","","40",""],
  ["tomatoes half kilo twenty five rupees","Tomatoes half kilo","","25",""],
  ["old monk glass 200 rupees","Old monk glass","","200",""],
  ["double bedsheet mrp 999 now 499 only","Double bedsheet","999","499",""],
  ["tomato 40 30","Tomato","40","30",""],
  // two for ₹10, and two prices with one small word between them
  ["samosa 10 ka 2","Samosa 2","","10",""],
  ["नींबू 10 के 4","नींबू 4","","10",""],
  ["samosa 10 rupaye ke 2","Samosa 2","","10",""],
  ["mango 200 ka 150 mein","Mango","200","150",""],
  ["mango 200 wala 150 mein","Mango","200","150",""],
  ["mango 200 rupaye wala 150 rupaye mein","Mango","200","150",""],
  ["mango 200 ka 150 rupaye mein","Mango","200","150",""],
  ["shirt 500 to 400","Shirt","500","400",""],
  ["saree fifteen hundred to twelve hundred","Saree","1500","1200",""],
  ["10 rupees wala biscuit","Biscuit","","10",""],
  ["iphone 15 wala cover 200 rupees","Iphone 15 wala cover","","200",""],
  // the price of a kilo
  ["onion ₹20/kg","Onion per kg","","20",""],
  ["onion 20/kg","Onion per kg","","20",""],
  ["onion 20 rupees/kg","Onion per kg","","20",""],
  ["onion 20 per kilo","Onion per kilo","","20",""],
  ["બટાકા 20 ના કિલો","બટાકા કિલો","","20",""],
  // something more is said after the price
  ["tomato 1 kilo 30 rupees 20% off","Tomato 1 kilo","","30","20"],
  ["tomato 1 kilo 40 rupees 10 rupees off","Tomato 1 kilo","40","30",""],
  ["pani puri 1 plate 20 rupees 6 piece","Pani puri 1 plate 6 piece","","20",""],
  ["shirt 500 20% off","Shirt","","500","20"],
  ["milk 500 ml 30 rupees 50 paise","Milk 500 ml","","30.5",""],
  ["mango 2 kilo mrp 150 selling price 100","Mango 2 kilo","150","100",""],
  ["bike 1 lakh 20 thousand rupees","Bike","","120000",""],
  // numbers that belong to the name
  ["7 up 20 rupees","7 up","","20",""],
  ["50 50 biscuit 10 rupees","50 50 biscuit","","10",""],
  ["buy 1 get 1 free pizza 200 rupees","Buy 1 get 1 free pizza","","200",""],
];

test("what is said goes into the right boxes, in English, Hindi, Gujarati and Hinglish", () => {
  for (const [said, name, oldPrice, newPrice, percent] of SAID) assert.deepEqual(spokenProduct(said), { name: name.normalize("NFC"), oldPrice, newPrice, percent }, said);
});

test("the prices heard are prices the form accepts", () => {
  for (const [said, , oldPrice, newPrice, percent] of SAID) if (newPrice || percent) assert.equal(workOutPrices({ oldPrice, newPrice, percent }).error, undefined, said);
});

test("the name fits its box, and odd input gives empty boxes", () => {
  const long = spokenProduct(`${"very long name ".repeat(12)} 30 rupees`);
  assert.ok(long.name.length <= 60);
  assert.equal(long.newPrice, "30");
  for (const x of [null, undefined, "", "₹", "...", "%", "0 rupees"]) assert.deepEqual(spokenProduct(x), { name: "", oldPrice: "", newPrice: "", percent: "" });
});

test("its own switch: off by default, and a shop's trial switch does not turn it on", () => {
  assert.equal(NO_OPTS.lariVoice, false);
  assert.equal(lariOpts(NO_OPTS, true).voice, false);
  assert.equal(lariOpts(readOpts({ [OPT_KEYS.lariVoice]: true })).voice, true);
});

test("every message is there in each language", () => {
  for (const l of ["en", "hi", "gu"]) for (const k of ["dlSpBtn", "dlSpEx", "dlSpHear", "dlSpAsk", "dlSpHeard", "dlSpOk", "dlSpNoPrice", "dlSpNoName", "dlSp_vcNone", "dlSp_vcDenied", "dlSp_vcNo", "dlSp_vcFail"]) assert.ok(tr(l)[k] && (l === "en" || tr(l)[k] !== tr("en")[k]), `${l} ${k}`);
});
