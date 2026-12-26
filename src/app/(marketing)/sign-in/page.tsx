"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/growth/auth-shell";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { safeCallbackPath } from "@/lib/safe-redirect";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { GithubLogo, GoogleLogo, Fingerprint, CircleNotch } from "@phosphor-icons/react";

// Where to go after signing in: the page that sent the user here (set by the
// proxy, e.g. a session link from an email), if it's safe — else the dashboard.
function destination() {
  return safeCallbackPath(new URLSearchParams(window.location.search).get("callbackUrl"));
}

export default function SignInPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [githubLoading, setGithubLoading] = useState(false);

  async function handlePasskey() {
    setError(null);
    setLoading(true);
    const { error } = await authClient.signIn.passkey();
    if (error) {
      setError(error.message ?? "Passkey sign-in failed");
    } else {
      router.push(destination());
    }
    setLoading(false);
  }

  async function handleGoogle() {
    setGoogleLoading(true);
    try {
      await authClient.signIn.social({ provider: "google", callbackURL: destination() });
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleGithub() {
    setGithubLoading(true);
    try {
      await authClient.signIn.social({ provider: "github", callbackURL: destination() });
    } finally {
      setGithubLoading(false);
    }
  }

  return (
    <AuthShell
      caption={
        <>
          Every session adds a ring. <span className="text-foreground">Yours keep growing here.</span>
        </>
      }
    >
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Welcome back</CardTitle>
          <CardDescription>Sign in to Grsshppr</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            className="w-full"
            onClick={handlePasskey}
            disabled={loading}
          >
            {loading ? (
              <CircleNotch className="animate-spin" size={18} />
            ) : (
              <Fingerprint size={18} weight="bold" />
            )}
            {loading ? "Waiting for passkey…" : "Sign in with passkey"}
          </Button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">or continue with</span>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={handleGoogle}
              disabled={googleLoading}
            >
              {googleLoading ? (
                <CircleNotch className="animate-spin" size={16} />
              ) : (
                <GoogleLogo size={16} />
              )}
              {googleLoading ? "Loading..." : "Google"}
            </Button>
            <Button
              variant="outline"
              className="flex-1"
              onClick={handleGithub}
              disabled={githubLoading}
            >
              {githubLoading ? (
                <CircleNotch className="animate-spin" size={16} />
              ) : (
                <GithubLogo size={16} />
              )}
              {githubLoading ? "Loading..." : "GitHub"}
            </Button>
          </div>

          {error && (
            <p className="text-sm text-destructive text-center">{error}</p>
          )}
        </CardContent>
        <CardFooter className="flex-col gap-3 text-center">
          <p className="text-xs text-muted-foreground">
            By continuing, you agree to our{" "}
            <Link href="/terms-of-service" className="text-foreground underline-offset-4 hover:underline">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy-policy" className="text-foreground underline-offset-4 hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
          <p className="text-sm text-muted-foreground">
            Don&apos;t have an account?{" "}
            <Link href="/sign-up" className="text-foreground underline-offset-4 hover:underline">
              Sign up
            </Link>
          </p>
        </CardFooter>
      </Card>
    </AuthShell>
  );
}
