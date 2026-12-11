"use client";

import { useActionState } from "react";
import { joinAction, type JoinState } from "./actions";

export function JoinForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinAction.bind(null, code), {});
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <label className="label" htmlFor="number">
        Nomor pesanan di struk kamu
      </label>
      <input
        id="number"
        name="number"
        className="field num"
        style={{ fontSize: 40, minHeight: 72, textAlign: "center", letterSpacing: 2 }}
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        enterKeyHint="go"
        maxLength={12}
        placeholder="123"
        defaultValue={state.number}
        aria-describedby={state.error ? "number-error" : undefined}
        aria-invalid={Boolean(state.error)}
        required
        autoFocus
      />
      {state.error && (
        <p id="number-error" className="err" role="alert">
          {state.error}
        </p>
      )}
      <button className="btn" disabled={pending}>
        {pending ? "Sebentar…" : "Lanjut"}
      </button>
    </form>
  );
}
