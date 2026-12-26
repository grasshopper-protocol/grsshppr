import Image from "next/image";
import { summarizeContributors } from "@/lib/contributors";

const REPO = "grasshopper-protocol/grsshppr";
const MAX_AVATARS = 8;

/**
 * Fetched on the server and cached for a day, so visitors never call GitHub
 * and the unauthenticated rate limit is never near (#301). Any failure hides
 * the row rather than breaking the footer.
 */
async function getContributors() {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/contributors?per_page=100`, {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 86_400 },
    });
    if (!res.ok) return null;
    return summarizeContributors(await res.json(), MAX_AVATARS);
  } catch {
    return null;
  }
}

/** Footer: the people with the most contributions as stacked avatars, plus the total. */
export async function Contributors() {
  const data = await getContributors();
  if (!data || data.total === 0) return null;
  const more = data.total - data.top.length;

  return (
    <div className="flex items-center gap-3">
      <ul className="flex -space-x-2" aria-label="Top contributors">
        {data.top.map((c) => (
          <li key={c.login}>
            <a
              href={c.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={c.login}
              className="block rounded-full ring-2 ring-background transition-transform hover:z-10 hover:-translate-y-0.5 focus-visible:z-10"
            >
              <Image
                src={c.avatarUrl}
                alt={c.login}
                width={28}
                height={28}
                className="size-7 rounded-full bg-muted"
              />
            </a>
          </li>
        ))}
        {more > 0 && (
          <li
            aria-hidden="true"
            className="flex size-7 items-center justify-center rounded-full bg-muted text-[10px] font-medium text-foreground ring-2 ring-background"
          >
            +{more}
          </li>
        )}
      </ul>
      <a
        href={`https://github.com/${REPO}/graphs/contributors`}
        target="_blank"
        rel="noopener noreferrer"
        className="transition-colors hover:text-foreground"
      >
        {data.total} contributor{data.total !== 1 ? "s" : ""}
      </a>
    </div>
  );
}
