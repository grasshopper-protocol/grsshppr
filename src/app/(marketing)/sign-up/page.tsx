"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/growth/auth-shell";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { GithubLogo, GoogleLogo, CircleNotch } from "@phosphor-icons/react";

export default function SignUpPage() {
  // ponytail: callbackURL goes to /welcome where we prompt passkey setup
  const [googleLoading, setGoogleLoading] = useState(false);
  const [githubLoading, setGithubLoading] = useState(false);

  async function handleGoogle() {
    setGoogleLoading(true);
    try {
      await authClient.signIn.social({ provider: "google", callbackURL: "/welcome" });
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleGithub() {
    setGithubLoading(true);
    try {
      await authClient.signIn.social({ provider: "github", callbackURL: "/welcome" });
    } finally {
      setGithubLoading(false);
    }
  }

  return (
    <AuthShell
      caption={
        <>
          Every session adds a ring. <span className="text-foreground">Your first is one session away.</span>
        </>
      }
    >
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Create your account</CardTitle>
          <CardDescription>
            Choose how you&apos;d like to sign up
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button
            className="w-full"
            onClick={handleGoogle}
            disabled={googleLoading}
          >
            {googleLoading ? (
              <CircleNotch className="animate-spin" size={18} />
            ) : (
              <GoogleLogo size={18} />
            )}
            {googleLoading ? "Loading..." : "Continue with Google"}
          </Button>
          <Button
            variant="outline"
            className="w-full"
            onClick={handleGithub}
            disabled={githubLoading}
          >
            {githubLoading ? (
              <CircleNotch className="animate-spin" size={18} />
            ) : (
              <GithubLogo size={18} />
            )}
            {githubLoading ? "Loading..." : "Continue with GitHub"}
          </Button>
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
            , and confirm you are 18 or older.
          </p>
          <p className="text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link href="/sign-in" className="text-foreground underline-offset-4 hover:underline">
              Sign in
            </Link>
          </p>
        </CardFooter>
      </Card>
    </AuthShell>
  );
}
