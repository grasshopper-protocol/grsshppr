/** One entry from GitHub's "list repository contributors" API (fields we use). */
export type GithubContributor = {
  login?: string;
  avatar_url?: string;
  html_url?: string;
  type?: string;
  contributions?: number;
};

export type Contributor = { login: string; avatarUrl: string; profileUrl: string; contributions: number };

/** Bots (Dependabot, GitHub Actions) aren't people who built Grsshppr. */
export function isBot(c: GithubContributor): boolean {
  return c.type === "Bot" || (c.login ?? "").endsWith("[bot]");
}

/**
 * The footer's contributors (#301): people only, most contributions first,
 * the top `limit` as avatars and the total count of people. Entries missing a
 * login or avatar (anonymous contributors) are left out of both.
 */
export function summarizeContributors(
  raw: unknown,
  limit = 8,
): { top: Contributor[]; total: number } {
  if (!Array.isArray(raw)) return { top: [], total: 0 };
  const people = (raw as GithubContributor[])
    .filter((c) => c && typeof c.login === "string" && typeof c.avatar_url === "string" && !isBot(c))
    .map((c) => ({
      login: c.login as string,
      avatarUrl: c.avatar_url as string,
      profileUrl: c.html_url ?? `https://github.com/${c.login}`,
      contributions: c.contributions ?? 0,
    }))
    .sort((a, b) => b.contributions - a.contributions || a.login.localeCompare(b.login));
  return { top: people.slice(0, Math.max(0, limit)), total: people.length };
}
