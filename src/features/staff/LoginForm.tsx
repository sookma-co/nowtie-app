"use client";

import { useActionState } from "react";
import { signIn, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <label className="label">
        Email
        <input className="field" name="email" type="email" autoComplete="username" defaultValue={state.email} required />
      </label>
      <label className="label">
        Kata sandi
        <input className="field" name="password" type="password" autoComplete="current-password" required minLength={8} />
      </label>
      {state.error && (
        <p className="err" role="alert">
          {state.error}
        </p>
      )}
      <button className="btn" disabled={pending}>
        {pending ? "Sebentar…" : "Masuk"}
      </button>
    </form>
  );
}
