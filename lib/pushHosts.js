// A real browser's push address always points at its maker's push service. Anything else is someone
// trying to make our server call a website of their choice (or fill a shop's follower list with fakes).
const HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge, Brave, Opera, Samsung (Android and desktop)
  /^android\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /^[a-z0-9-]+\.push\.services\.mozilla\.com$/,
  /^[a-z0-9.-]+\.notify\.windows\.com$/, // Edge on Windows
  /^web\.push\.apple\.com$/, // Safari / iPhone
  /^[a-z0-9-]+\.push\.apple\.com$/,
];

/** True for an https address on a known browser push service (no login part, no odd port). */
export function isPushServiceUrl(value) {
  let u;
  try {
    u = new URL(value);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return false;
  return HOSTS.some((re) => re.test(u.hostname.toLowerCase()));
}
