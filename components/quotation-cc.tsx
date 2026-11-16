"use client";

import { useState } from "react";
import { Button, Input, cn } from "@/components/ui";
import { normalizeEmails } from "@/lib/quotation-cc";

export function QuotationCcField({
  users,
  emails,
  onChange,
  exclude = [],
}: {
  users: { id: string; name: string; email: string; isActive: boolean }[];
  emails: string[];
  onChange: (emails: string[]) => void;
  exclude?: string[];
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const excluded = new Set(exclude.map((email) => email.trim().toLowerCase()).filter(Boolean));
  const teammates = users.filter((user) => {
    const email = user.email.trim().toLowerCase();
    return user.isActive && email && !excluded.has(email);
  });
  const selected = new Set(emails.map((email) => email.toLowerCase()));

  const toggle = (email: string) => {
    const key = email.trim().toLowerCase();
    onChange(selected.has(key) ? emails.filter((item) => item.toLowerCase() !== key) : normalizeEmails([...emails, key]));
  };

  const addDraft = () => {
    const next = normalizeEmails([...emails, draft]).filter((email) => !excluded.has(email));
    if (next.length === emails.length) {
      setError("Enter a valid email that is not already listed");
      return;
    }
    onChange(next);
    setDraft("");
    setError("");
  };

  const extras = emails.filter((email) => !teammates.some((user) => user.email.trim().toLowerCase() === email));

  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-[var(--muted)]">CC</p>
      {teammates.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {teammates.map((user) => {
            const on = selected.has(user.email.trim().toLowerCase());
            return (
              <button
                key={user.id}
                type="button"
                onClick={() => toggle(user.email)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs",
                  on ? "bg-[var(--accent)] text-white" : "bg-[var(--canvas)] text-[var(--ink)]",
                )}
              >
                {user.name}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-[var(--muted)]">No teammates with an email address.</p>
      )}
      <div className="mt-2 flex gap-2">
        <Input
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            addDraft();
          }}
          placeholder="Add another email, then Enter"
          className="h-8"
        />
        <Button type="button" variant="outline" size="sm" onClick={addDraft}>
          Add
        </Button>
      </div>
      {error ? <p className="mt-1 text-xs text-[var(--danger)]">{error}</p> : null}
      {extras.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {extras.map((email) => (
            <button
              key={email}
              type="button"
              onClick={() => onChange(emails.filter((item) => item !== email))}
              className="rounded-full bg-[var(--accent)] px-2.5 py-1 text-xs text-white"
            >
              {email} ×
            </button>
          ))}
        </div>
      ) : null}
      <p className="mt-1 text-xs text-[var(--muted)]">
        The lead receives the quotation. Everyone selected here is copied on that email.
      </p>
    </div>
  );
}
