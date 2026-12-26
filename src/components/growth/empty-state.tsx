import Link from "next/link";
import { Seedline } from "@/components/growth/seedline";

/**
 * Empty state (#289, rule 4): a seed about to sprout, what's missing, and one
 * next step. Nothing yet is the start of growth, not a dead end.
 */
export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: React.ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center">
      <Seedline className="mx-auto w-20" />
      <p className="mt-3 text-sm font-medium text-foreground">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>}
      {action && (
        <Link
          href={action.href}
          className="mt-3 inline-block text-sm font-medium text-foreground underline-offset-4 hover:underline"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}
