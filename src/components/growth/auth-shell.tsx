import type { ReactNode } from "react";
import { GrowthRings } from "@/components/growth/growth-rings";

/**
 * Sign in / sign up layout (#289): the form on the left, resting growth rings
 * on the right from lg up. The rings don't animate here: this is a doorway,
 * not the story. Below lg only the form shows.
 */
export function AuthShell({ caption, children }: { caption: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] lg:grid-cols-2">
      <div className="flex items-center justify-center px-4 py-12">{children}</div>
      <div className="hidden flex-col items-center justify-center border-l border-border bg-card px-16 lg:flex">
        <div className="w-full max-w-[440px]">
          <GrowthRings animated={false} />
        </div>
        <p className="mt-6 max-w-sm text-center text-lg text-muted-foreground">{caption}</p>
      </div>
    </div>
  );
}
