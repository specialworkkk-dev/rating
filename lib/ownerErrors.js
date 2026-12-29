// What the product APIs answer when they refuse something is written in English. The owner's screens show it in the
// owner's language: each message is matched here and swapped for its word in lib/ownerLang.js. Safe in the browser.

const RULES = [
  [/^Write the product name/, "dlErrName"],
  [/^Choose a category from the list/, "dlErrCat"],
  [/^Choose the last day/, "dlErrDate"],
  [/^The last day can't be in the past/, "dlErrPast"],
  [/^A product can stay listed for at most (\d+)/, "dlErrMaxDays"],
  [/^Prices must be numbers/, "dlE_num"],
  [/^The discount must be between/, "dlE_pct"],
  [/^A price must be more than/, "dlE_zero"],
  [/^Add the new price/, "dlE_none"],
  [/^The new price must be lower/, "dlE_order"],
  [/^That is less than 1% off/, "dlE_tiny"],
  [/^Please upload the photo again|^Not one of your photos/, "dlErrAgain"],
  [/^You can show (\d+) products? at a time/, "dlErrLimit"],
  [/^Too many products/, "dlErrCap"],
  [/^Products on discount aren.t switched on|^Not available|^Forbidden/, "dlErrOff"],
  [/^Your shop is paused/, "dlErrPaused"],
  [/^Set your shop location first/, "dlLocFirst"],
  [/^Your (\d+) photo slots are full/, "dlSlotsFull"],
  [/^Add a photo of your shop first/, "dlFrontNeed"],
  [/^Product not found/, "dlErrGone"],
  [/^Shop not found/, "dlErrShop"],
  [/^The location doesn.t look like/, "dlErrIndia"],
  [/^Write your area and city/, "dlErrArea"],
  [/^Use only digits/, "dlErrPhoneChars"],
  [/^Enter a 10-digit mobile|^Enter a phone number/, "dlErrPhone"],
  [/^Choose both the opening/, "dlHoursBoth"],
  [/^The opening and closing time can.t be the same/, "dlErrSameTime"],
  [/^Choose a day of the week|^Nothing to change/, "dlErrAgainTry"],
  [/^Write a short line|^Keep it to \d+ characters/, "dlErrLine"],
  [/^Photo uploads aren.t set up/, "dlNoPhotos"],
  [/^Choose a photo/, "dlErrPick"],
  [/^Use a JPG|^That file isn.t a real/, "dlPhotoRead"],
  [/^That photo is too big/, "dlErrBig"],
  [/^Couldn.t upload the photo/, "dlPhotoFail"],
  [/^Too many requests|^Too many tries/, "dlTooMany"],
];

/** The message in the owner's words `w`, or null when it isn't one we know. */
export function ownerError(message, w) {
  for (const [re, key] of RULES) {
    const m = re.exec(String(message || ""));
    if (m) return w[key] ? w[key].replaceAll("{n}", m[1] ?? "") : null;
  }
  return null;
}

/** Every word the rules can ask for (the tests check each language has them all). */
export const OWNER_ERROR_KEYS = [...new Set(RULES.map(([, key]) => key))];
