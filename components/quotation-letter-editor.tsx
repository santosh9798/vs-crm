"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Bold,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Underline,
} from "lucide-react";
import { QuotationDocument } from "@/components/quotation-document";
import { Button } from "@/components/ui";
import type { QuotationCopy } from "@/lib/quotation-copy";
import { letterHtmlFromCopy, sanitizeLetterHtml, splitLetter } from "@/lib/quotation-letter";
import type { VoPlanKind } from "@/lib/catalog";
import type { CatalogSpace } from "@/lib/types";

const SLOT = '<div data-quote-slot="listings"></div>';

function command(name: string, value?: string) {
  document.execCommand(name, false, value);
}

function EditorRegion({ regionRef }: { regionRef: RefObject<HTMLDivElement | null> }) {
  return (
    <div
      ref={regionRef}
      contentEditable
      suppressContentEditableWarning
      className="quotation-letter min-h-16 rounded-md px-2 py-1 outline-none focus:bg-[#f4faf7]"
    />
  );
}

export function QuotationLetterEditor({
  editable,
  copy,
  onSave,
  flushRef,
  leadName,
  stateName,
  spaces,
  planKind,
  caIds,
  includeCa,
}: {
  editable: boolean;
  copy: QuotationCopy;
  onSave: (copy: QuotationCopy) => Promise<void>;
  flushRef?: RefObject<(() => Promise<void>) | null>;
  leadName?: string;
  stateName: string;
  spaces: CatalogSpace[];
  planKind: VoPlanKind;
  caIds: string[];
  includeCa?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const beforeRef = useRef<HTMLDivElement>(null);
  const afterRef = useRef<HTMLDivElement>(null);
  const seed = useRef({ before: "", after: "" });

  const collect = () => sanitizeLetterHtml(`${beforeRef.current?.innerHTML ?? ""}${SLOT}${afterRef.current?.innerHTML ?? ""}`);

  const persist = async () => {
    await onSave({ ...copy, letterHtml: collect() });
  };

  if (flushRef) {
    flushRef.current = async () => {
      if (!editing) return;
      await persist();
      setEditing(false);
    };
  }

  const start = () => {
    seed.current = splitLetter(copy.letterHtml || letterHtmlFromCopy(copy));
    setEditing(true);
  };

  useEffect(() => {
    if (!editing) return;
    if (beforeRef.current) beforeRef.current.innerHTML = seed.current.before;
    if (afterRef.current) afterRef.current.innerHTML = seed.current.after;
  }, [editing]);

  const save = async () => {
    setSaving(true);
    try {
      await persist();
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      {editable ? (
        <div className="flex flex-wrap items-center gap-1 border-b border-[var(--line)] px-3 py-2 print:hidden">
          {editing ? (
            <>
              <ToolButton label="Bold" onClick={() => command("bold")}><Bold className="h-4 w-4" /></ToolButton>
              <ToolButton label="Italic" onClick={() => command("italic")}><Italic className="h-4 w-4" /></ToolButton>
              <ToolButton label="Underline" onClick={() => command("underline")}><Underline className="h-4 w-4" /></ToolButton>
              <ToolButton label="Heading" onClick={() => command("formatBlock", "<h2>")}><Heading2 className="h-4 w-4" /></ToolButton>
              <ToolButton label="Bullet list" onClick={() => command("insertUnorderedList")}><List className="h-4 w-4" /></ToolButton>
              <ToolButton label="Numbered list" onClick={() => command("insertOrderedList")}><ListOrdered className="h-4 w-4" /></ToolButton>
              <ToolButton
                label="Link"
                onClick={() => {
                  const url = window.prompt("Link URL", "https://");
                  if (url) command("createLink", url);
                }}
              >
                <Link2 className="h-4 w-4" />
              </ToolButton>
              <span className="ml-auto flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(false)}>Cancel</Button>
                <Button size="sm" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save text"}</Button>
              </span>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={start}>Edit text</Button>
              <span className="text-xs text-[var(--muted)]">Format the letter here. Locations and Pay now stay on the table.</span>
            </>
          )}
        </div>
      ) : null}
      <QuotationDocument
        leadName={leadName}
        stateName={stateName}
        spaces={spaces}
        planKind={planKind}
        caIds={caIds}
        includeCa={includeCa}
        copy={copy}
        beforeSlot={editing ? <EditorRegion regionRef={beforeRef} /> : undefined}
        afterSlot={editing ? <EditorRegion regionRef={afterRef} /> : undefined}
      />
    </div>
  );
}

function ToolButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="rounded-md p-1.5 text-[var(--ink)] hover:bg-[var(--canvas)]"
      onMouseDown={(event) => {
        event.preventDefault();
        onClick();
      }}
    >
      {children}
    </button>
  );
}
