"use client";

import { useEffect, useState } from "react";
import { Button, Field, Modal, Textarea } from "@/components/ui";

export function RecordNoteDialog({
  open,
  title,
  hint,
  placeholder,
  confirmLabel,
  extraLabel,
  busy,
  onClose,
  onConfirm,
  onExtra,
}: {
  open: boolean;
  title: string;
  hint?: string;
  placeholder: string;
  confirmLabel: string;
  extraLabel?: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
  onExtra?: (note: string) => void;
}) {
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) setNote("");
  }, [open]);

  return (
    <Modal open={open} title={title} onClose={busy ? () => {} : onClose}>
      {hint ? <p className="mb-3 text-sm text-[var(--muted)]">{hint}</p> : null}
      <Field label="Note">
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={placeholder}
          autoFocus
        />
      </Field>
      <div className="mt-4 flex flex-wrap gap-2">
        {extraLabel && onExtra ? (
          <Button type="button" variant="secondary" disabled={busy} onClick={() => onExtra(note.trim())}>
            {extraLabel}
          </Button>
        ) : null}
        <Button type="button" disabled={busy} onClick={() => onConfirm(note.trim())}>
          {busy ? "Saving…" : confirmLabel}
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
          Discard
        </Button>
      </div>
    </Modal>
  );
}
