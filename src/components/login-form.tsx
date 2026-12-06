"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signInAction, type ActionState } from "@/app/actions";
import { AlertIcon, ArrowRightIcon, CheckIcon } from "./icons";
import { SubmitButton } from "./submit-button";

const INITIAL: ActionState = {};

export function LoginForm() {
  const [state, formAction] = useActionState(signInAction, INITIAL);

  if (state.ok && state.message) {
    return (
      <div className="rounded-2xl border border-forest/20 bg-mint p-5 text-sm text-forest">
        <p className="inline-flex items-center gap-2 font-semibold">
          <CheckIcon className="size-5" />
          Check your inbox
        </p>
        <p className="mt-2 leading-relaxed">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {state.error ? (
        <div role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-800">
          <AlertIcon className="mt-0.5 size-4 shrink-0" />
          {state.error}
        </div>
      ) : null}

      <div>
        <label htmlFor="email" className="label">Email address</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="input"
          placeholder="you@example.co.za"
        />
      </div>

      <SubmitButton className="btn-primary w-full" pendingLabel="Sending link…">
        Email me a sign-in link
        <ArrowRightIcon className="size-4" />
      </SubmitButton>

      <p className="text-[11px] leading-relaxed text-ink/45">
        No password to remember. We email a one-time link. By continuing you agree
        to our{" "}
        <Link href="/privacy" className="font-semibold text-forest link-underline">
          privacy notice
        </Link>
        .
      </p>
    </form>
  );
}
