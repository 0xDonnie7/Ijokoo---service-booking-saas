"use client";

import { createContext, useActionState, useContext, useId } from "react";
import { useFormStatus } from "react-dom";

export type FormState = { error?: string; ok?: string; values?: Record<string, string> };
export type FormAction = (state: FormState, form: FormData) => Promise<FormState>;

const Values = createContext<Record<string, string> | undefined>(undefined);

/** Shows the action's message and keeps what was typed when something is wrong. */
export function ActionForm({ action, children, className = "space-y-4" }: {
  action: FormAction; children: React.ReactNode; className?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <Values value={state.values}>
      <form action={formAction} className={className}>
        {children}
        {state.error && (
          <p role="alert" className="rounded-lg bg-rose-tint px-3 py-2 text-rose">{state.error}</p>
        )}
        {state.ok && (
          <p role="status" className="rounded-lg bg-leaf-tint px-3 py-2 text-leaf">{state.ok}</p>
        )}
      </form>
    </Values>
  );
}

export function Field({ label, hint, name, defaultValue, ...input }: {
  label: string; hint?: string; name: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const kept = useContext(Values)?.[name];
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-medium">{label}</label>
      <input id={id} name={name} className="input" required defaultValue={kept ?? defaultValue}
        aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <p id={`${id}-hint`} className="text-sm text-soft">{hint}</p>}
    </div>
  );
}

export function SelectField({ label, name, options, defaultValue }: {
  label: string; name: string; defaultValue?: string;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  const value = useContext(Values)?.[name] ?? defaultValue;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-medium">{label}</label>
      <select key={value} id={id} name={name} className="input" defaultValue={value}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

export function SubmitButton({ children, className = "btn", confirm: question, ...rest }: {
  children: React.ReactNode; className?: string; confirm?: string; name?: string; value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending} {...rest}
      onClick={(event) => {
        if (question && !window.confirm(question)) event.preventDefault();
      }}>
      {pending ? "Please wait…" : children}
    </button>
  );
}
