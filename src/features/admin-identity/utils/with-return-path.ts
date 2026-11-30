// Builds a link to /login or /signup that keeps an already validated return
// path. The home page is the default, so it is left out of the URL.
export function withReturnPath(href: "/login" | "/signup", returnPath: string) {
  if (returnPath === "/") return href;
  return `${href}?${new URLSearchParams({ next: returnPath })}`;
}
