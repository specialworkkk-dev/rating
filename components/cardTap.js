// A customer taps anywhere on a card and expects it to open, not only the photo. Put this on the card's onClick and mark the
// card's main button or link with data-card-main: a tap on the card's empty parts is passed on to it. The card's own buttons
// and links are left alone (they do what they say).
export function cardTap(e) {
  if (e.defaultPrevented || e.target.closest("a, button, input, label, select, textarea, summary")) return;
  if (window.getSelection?.()?.toString()) return; // they were selecting text
  e.currentTarget.querySelector("[data-card-main]")?.click();
}
