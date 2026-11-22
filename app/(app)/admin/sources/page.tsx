"use client";

import { useState } from "react";
import { AdminGate } from "@/components/admin-gate";
import { Badge, Button, Card, Field, Input, PageHeader } from "@/components/ui";
import { useDemo } from "@/lib/demo-store";

export default function SourcesPage() {
  const { state, addSource, deleteSource, toast } = useDemo();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const ordered = [...state.sources].sort((a, b) => a.position - b.position);

  return (
    <AdminGate>
      <PageHeader
        title="Sources"
        subtitle="Website, Meta Ads, Google Ads and Manual stay in the list. Add any other source your team uses."
      />
      <Card className="mb-4">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setSaving(true);
            try {
              await addSource(name);
              setName("");
            } catch (err) {
              toast(err instanceof Error ? err.message : "Could not add source", "err");
            } finally {
              setSaving(false);
            }
          }}
        >
          <div className="min-w-64 flex-1">
            <Field label="New source">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Referral, Walk-in, Justdial"
              />
            </Field>
          </div>
          <Button type="submit" disabled={saving || name.trim().length < 2}>
            Add source
          </Button>
        </form>
      </Card>
      <Card className="space-y-2">
        {ordered.map((source) => (
          <div key={source.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--line)] px-3 py-3">
            <p className="min-w-40 flex-1 font-medium">{source.name}</p>
            {source.builtIn ? <Badge color="#16A34A">Built in</Badge> : <Badge>Custom</Badge>}
            {source.builtIn ? (
              <span className="text-xs text-[var(--muted)]">Cannot be deleted</span>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  try {
                    await deleteSource(source.id);
                  } catch (err) {
                    toast(err instanceof Error ? err.message : "Could not delete source", "err");
                  }
                }}
              >
                Delete
              </Button>
            )}
          </div>
        ))}
      </Card>
    </AdminGate>
  );
}
