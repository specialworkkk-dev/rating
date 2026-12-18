// The five celebrations the admin can play on the public coin page.
// Plain data only (no server imports), so the admin screen can use it too.
export const CELEBRATIONS = [
  { id: "treasure", emoji: "🎁", label: "Treasure box", hint: "A chest opens and the coin comes out" },
  { id: "fireworks", emoji: "🎆", label: "Fireworks", hint: "Big fireworks over the coin" },
  { id: "goldrain", emoji: "🪙", label: "Coin rain", hint: "Gold coins fall from the sky" },
  { id: "rocket", emoji: "🚀", label: "Rocket launch", hint: "A rocket lifts off with confetti" },
  { id: "burn", emoji: "🔥", label: "Burn flames", hint: "The coin burns into sparks" },
];
export const CELEBRATION_IDS = CELEBRATIONS.map((c) => c.id);
export const TITLE_MAX = 40;
export const MESSAGE_MAX = 140;

// Plain text only: drop control characters, collapse spaces, cap the length.
export function plainText(v, max) {
  if (typeof v !== "string") return "";
  return v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
