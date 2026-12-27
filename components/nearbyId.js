// The phone's anonymous random id (kept on the phone only). Shared by the counting code; null when the browser keeps nothing.
export function who() {
  try {
    let d = localStorage.getItem("nb_d");
    if (!d) {
      d = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem("nb_d", d);
    }
    return d;
  } catch {
    return null;
  }
}
