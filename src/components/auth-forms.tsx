"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, signup, type AuthState } from "@/lib/actions/auth";

const inputClass =
  "w-full rounded-xl border border-line bg-white px-4 py-2.5 text-ink placeholder:text-ink-400/60 focus:border-grape focus:outline-none";
const labelClass = "mb-1 block text-sm text-ink-700";

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="mt-1 text-xs text-magenta">{messages[0]}</p>;
}

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(login, undefined);
  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-ink">Welcome back</h1>
      <p className="mt-1 text-sm text-ink-400">Sign in to comment, save articles, and more.</p>

      <form action={action} className="mt-6 space-y-4">
        <input type="hidden" name="next" value={next} />
        <div>
          <label htmlFor="email" className={labelClass}>Email</label>
          <input id="email" name="email" type="email" required className={inputClass} />
          <FieldError messages={state?.fieldErrors?.email} />
        </div>
        <div>
          <label htmlFor="password" className={labelClass}>Password</label>
          <input id="password" name="password" type="password" required className={inputClass} />
          <FieldError messages={state?.fieldErrors?.password} />
        </div>
        {state?.error && <p className="text-sm text-magenta">{state.error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="btn-neon w-full py-2.5 font-semibold disabled:opacity-60"
        >
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-400">
        New here?{" "}
        <Link href="/signup" className="text-grape hover:text-grape">Create an account</Link>
      </p>
    </div>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(signup, undefined);
  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-ink">Join the conversation</h1>
      <p className="mt-1 text-sm text-ink-400">Create an account to join the discussion.</p>

      <form action={action} className="mt-6 space-y-4">
        <div>
          <label htmlFor="displayName" className={labelClass}>Display name</label>
          <input id="displayName" name="displayName" required className={inputClass} />
          <FieldError messages={state?.fieldErrors?.displayName} />
        </div>
        <div>
          <label htmlFor="username" className={labelClass}>Username</label>
          <input id="username" name="username" required placeholder="movie_buff" className={inputClass} />
          <FieldError messages={state?.fieldErrors?.username} />
        </div>
        <div>
          <label htmlFor="email" className={labelClass}>Email</label>
          <input id="email" name="email" type="email" required className={inputClass} />
          <FieldError messages={state?.fieldErrors?.email} />
        </div>
        <div>
          <label htmlFor="password" className={labelClass}>Password</label>
          <input id="password" name="password" type="password" required className={inputClass} />
          <FieldError messages={state?.fieldErrors?.password} />
        </div>
        {state?.error && <p className="text-sm text-magenta">{state.error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="btn-neon w-full py-2.5 font-semibold disabled:opacity-60"
        >
          {pending ? "Creating…" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-400">
        Already a member?{" "}
        <Link href="/login" className="text-grape hover:text-grape">Sign in</Link>
      </p>
    </div>
  );
}
