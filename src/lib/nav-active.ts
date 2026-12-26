/**
 * Whether a nav item is the current section (#289). A prefix matches the path
 * itself or anything below it, so "/session" doesn't match "/sessions-archive".
 */
export function isNavActive(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
