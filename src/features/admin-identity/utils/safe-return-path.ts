// Turns an untrusted `?next=` value into an internal path that is safe to
// navigate to after sign-in. Anything that could leave the shop's origin
// (absolute URLs, `//host`, `\host`, `javascript:` and similar) falls back
// to `fallback`. Pure: safe to call on the server and in the browser.
const internalOrigin = "http://shop.internal";
const maxLength = 2048;

export function safeReturnPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string") return fallback;
  if (value.length === 0 || value.length > maxLength) return fallback;
  // Must be root-relative. Rejects scheme URLs and relative paths.
  if (!value.startsWith("/")) return fallback;
  // Browsers treat `\` like `/`, so `/\host` would become `//host`.
  if (value.includes("\\")) return fallback;
  // Control characters and whitespace are stripped or rewritten by URL
  // parsers (e.g. `/\t/host`); reject them instead of guessing.
  if (/[\u0000- \u007f]/.test(value)) return fallback;

  let url: URL;
  try {
    url = new URL(value, internalOrigin);
  } catch {
    return fallback;
  }
  if (url.origin !== internalOrigin) return fallback;

  const path = `${url.pathname}${url.search}${url.hash}`;
  // Dot segments can normalise to `//host` (e.g. `/.//host`).
  if (path.startsWith("//")) return fallback;
  return path;
}
