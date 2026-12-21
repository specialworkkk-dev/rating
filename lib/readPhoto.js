// Reading a photo the person picked on their phone, in the browser.
//
// The usual way is to give the file a temporary "blob:" address and load that into an <img>. Some older phone browsers
// (with their own download manager) treat that address as a download, fail with "connection failed", and the photo
// never arrives. So the photo is first read straight from the file (a data address, which never goes near a download
// manager) and the picture reader (<img>) decodes it exactly as before. If that doesn't work, the old way is tried.

const readAsDataUrl = (file, timeout) =>
  new Promise((resolve) => {
    if (typeof FileReader === "undefined") return resolve(null);
    const r = new FileReader();
    const timer = setTimeout(() => {
      try {
        r.abort();
      } catch {}
      resolve(null);
    }, timeout);
    r.onload = () => {
      clearTimeout(timer);
      resolve(typeof r.result === "string" && r.result.startsWith("data:") ? r.result : null);
    };
    r.onerror = r.onabort = () => {
      clearTimeout(timer);
      resolve(null);
    };
    try {
      r.readAsDataURL(file);
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });

const loadImg = (src, timeout) =>
  new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), timeout);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });

/**
 * Loads a picked photo and runs `use(img)` while it is available; returns what `use` returns.
 * Throws "That file isn’t a photo we can read" only when neither way can open the file.
 */
export async function withPhotoImage(file, use, { timeout = 15000 } = {}) {
  const data = await readAsDataUrl(file, timeout);
  if (data) {
    const img = await loadImg(data, timeout);
    if (img) return use(img);
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url, timeout);
    if (!img) throw new Error("That file isn’t a photo we can read. If it keeps happening, please open this page in Chrome.");
    return await use(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}
