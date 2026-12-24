import { getAuthSecret } from "@/lib/auth-secret";

/**
 * Runs once when a server instance starts, before it handles any request.
 * Refuse to start without a proper BETTER_AUTH_SECRET (#190), with an error
 * that says how to fix it, rather than run with forgeable cookies and links.
 */
export function register() {
  getAuthSecret();
}
