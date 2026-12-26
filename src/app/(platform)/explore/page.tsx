import Link from "next/link";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getMentors } from "@/core/profiles/queries";
import { getPublicHeldSessionCounts } from "@/core/booking/queries";
import { RingGlyph } from "@/components/growth/ring-glyph";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/growth/empty-state";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ExploreFilters } from "./filters";

type SearchParams = Promise<{
  search?: string;
  expertise?: string;
  available?: string;
}>;

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const session = await auth.api.getSession({ headers: await headers() });
  const mentors = await getMentors(
    {
      search: params.search?.slice(0, 200),
      expertise: params.expertise?.slice(0, 100),
      available: params.available === "true",
    },
    session?.user.id
  );
  const heldCounts = await getPublicHeldSessionCounts(mentors.map((m) => m.user.id));

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Explore mentors
          </h1>
          <p className="mt-1 text-muted-foreground">
            {mentors.length} mentor{mentors.length !== 1 ? "s" : ""} found.
            {mentors.length > 1 && " Active mentors first; the order changes daily."}
          </p>
        </div>
        <ExploreFilters />
      </div>

      {mentors.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            title="No mentors match your filters"
            body="Try broadening your search."
            action={{ href: "/explore", label: "Clear filters" }}
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {mentors.map(({ profile, user }) => {
            const held = heldCounts.get(user.id) ?? 0;
            const initials = user.name
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();

            return (
              <Link
                key={profile.id}
                href={`/mentor/${profile.slug}`}
                className="group rounded-lg border border-border bg-card p-4 transition-colors hover:border-foreground/20"
              >
                <div className="flex gap-3">
                  <Avatar className={cn("h-14 w-14", profile.available && "ring-2 ring-growth-ring-new ring-offset-2 ring-offset-card")}>
                    <AvatarImage
                      src={user.image ?? undefined}
                      alt={user.name}
                    />
                    <AvatarFallback className="text-sm">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground group-hover:underline">
                      {user.name}
                    </p>
                    {profile.headline ? (
                      <p className="text-sm text-muted-foreground">
                        {profile.headline}
                      </p>
                    ) : profile.experienceYears != null ? (
                      <p className="text-sm text-muted-foreground">
                        {profile.experienceYears} yr
                        {profile.experienceYears !== 1 ? "s" : ""} experience
                      </p>
                    ) : null}
                  </div>
                </div>
                {profile.bio && (
                  <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                    {profile.bio}
                  </p>
                )}
                {profile.expertise && profile.expertise.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {profile.expertise.slice(0, 5).map((tag) => (
                      <Badge key={tag} variant="secondary" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                    {profile.expertise.length > 5 && (
                      <Badge variant="secondary" className="text-xs">
                        +{profile.expertise.length - 5}
                      </Badge>
                    )}
                  </div>
                )}
                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-2">
                    <RingGlyph count={held} size={22} />
                    {held > 0 ? `${held} session${held !== 1 ? "s" : ""} held` : "New mentor"}
                  </span>
                  {profile.available && <span className="font-medium text-success-text">Available</span>}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
