// A password the admin can read out or send to a lari wala: six digits, easy to type on any phone, with none of the patterns
// the sign-in rule refuses (all the same digit, 123456, 654321) and no runs that look like those. Pure: `randomInt(n)` gives a whole
// number from 0 to n-1 (the browser passes one built on crypto.getRandomValues).

const LENGTH = 6;

/** True for digit strings people try first: one digit repeated, a run up or down, or an AB-AB-AB pattern. */
export function looksGuessable(s) {
  if (/^(\d)\1+$/.test(s)) return true;
  if (/^(\d\d)\1+$/.test(s) || /^(\d\d\d)\1$/.test(s)) return true;
  if (/^(\d)\1(\d)\2(\d)\3$/.test(s)) return true; // AABBCC, like 112233
  let up = 1;
  let down = 1;
  for (let i = 1; i < s.length; i++) {
    const d = (Number(s[i]) - Number(s[i - 1]) + 10) % 10; // a run may wrap past 9 and 0 (789012, 210987): the sign-in rule refuses those too
    up = d === 1 ? up + 1 : 1;
    down = d === 9 ? down + 1 : 1;
    if (up >= 4 || down >= 4) return true;
  }
  return /(\d)\1{2,}/.test(s); // 3 of the same digit in a row
}

/** Six random digits that are not guessable. */
export function generatePassword(randomInt) {
  for (let tries = 0; tries < 200; tries++) {
    let s = "";
    for (let i = 0; i < LENGTH; i++) s += String(randomInt(10));
    if (!looksGuessable(s)) return s;
  }
  return "407186"; // unreachable with a fair random source; a fixed fallback that passes the same checks
}

/** A random-int function for the browser or Node (crypto), avoiding the small bias of a plain modulo. */
export function cryptoRandomInt(c = globalThis.crypto) {
  return (n) => {
    const limit = Math.floor(0x100000000 / n) * n;
    const a = new Uint32Array(1);
    do c.getRandomValues(a);
    while (a[0] >= limit);
    return a[0] % n;
  };
}
