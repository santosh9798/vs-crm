"use client";

import { useState } from "react";
import { GripVertical } from "lucide-react";
import { Field, Input, Select, Textarea, cn } from "@/components/ui";
import { orderedGroupNames } from "@/lib/field-groups";
import type { CustomField, FieldType } from "@/lib/types";

export function CustomFieldInput({
  type,
  options,
  value,
  onChange,
  compact,
}: {
  type: FieldType;
  options: string[];
  value: string | number | boolean | null | undefined;
  onChange: (v: string | number | boolean | null) => void;
  compact?: boolean;
}) {
  const inputClass = compact ? "h-8 rounded-lg border-transparent bg-transparent px-1 shadow-none focus:border-[var(--line)] focus:bg-white" : undefined;

  if (type === "checkbox") {
    return (
      <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
    );
  }
  if (type === "dropdown") {
    return (
      <Select className={inputClass} value={String(value ?? "")} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">Select</option>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </Select>
    );
  }
  if (type === "textarea") {
    return (
      <Textarea
        className={cn(compact && "min-h-[64px] rounded-lg")}
        value={String(value ?? "")}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  const inputType =
    type === "number" ? "number" : type === "date" ? "date" : type === "datetime" ? "datetime-local" : type === "email" ? "email" : type === "phone" ? "tel" : "text";
  return (
    <Input
      className={inputClass}
      type={inputType}
      value={value === null || value === undefined ? "" : String(value)}
      onChange={(e) => onChange(type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)}
    />
  );
}

export function PropertyRow({
  label,
  required,
  children,
  handle,
  className,
  onDragOver,
  onDrop,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  handle?: React.ReactNode;
  className?: string;
  onDragOver?: (event: React.DragEvent<HTMLDivElement>) => void;
  onDrop?: (event: React.DragEvent<HTMLDivElement>) => void;
}) {
  return (
    <div
      className={cn(
        "grid items-center gap-3 border-b border-[var(--line)] py-2 last:border-b-0",
        handle ? "grid-cols-[28px_148px_1fr]" : "grid-cols-[148px_1fr]",
        className,
      )}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      {handle}
      <span className="text-[13px] text-[var(--muted)]">
        {label}
        {required ? <span className="text-[var(--danger)]"> *</span> : null}
      </span>
      <div>{children}</div>
    </div>
  );
}

export function FieldGroup({
  title,
  fields,
  values,
  onChange,
  optionOverrides,
  skipKeys,
  onReorder,
}: {
  title: string;
  fields: CustomField[];
  values: Record<string, string | number | boolean | null>;
  onChange: (key: string, value: string | number | boolean | null) => void;
  optionOverrides?: Record<string, string[]>;
  skipKeys?: string[];
  onReorder?: (ids: string[]) => void;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const hidden = new Set(skipKeys ?? []);
  const visible = fields.filter((f) => !hidden.has(f.key));
  if (visible.length === 0) return null;

  const move = (fromId: string, toId: string) => {
    if (!onReorder || !fromId || fromId === toId) return;
    const ids = visible.map((field) => field.id);
    const from = ids.indexOf(fromId);
    const to = ids.indexOf(toId);
    if (from < 0 || to < 0) return;
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    onReorder(ids);
  };

  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{title}</p>
      {visible.map((f) => (
        <PropertyRow
          key={f.id}
          label={f.label}
          required={f.required}
          className={dragId === f.id ? "bg-[#f4faf7]" : undefined}
          handle={onReorder ? (
            <button
              type="button"
              draggable
              aria-label={`Move ${f.label}`}
              title="Drag to reorder"
              className="cursor-grab text-[var(--muted)] active:cursor-grabbing"
              onDragStart={(event) => {
                event.dataTransfer.setData("text/plain", f.id);
                event.dataTransfer.effectAllowed = "move";
                setDragId(f.id);
              }}
              onDragEnd={() => setDragId(null)}
            >
              <GripVertical size={16} />
            </button>
          ) : undefined}
          onDragOver={onReorder ? (event) => event.preventDefault() : undefined}
          onDrop={onReorder ? (event) => {
            event.preventDefault();
            move(event.dataTransfer.getData("text/plain"), f.id);
            setDragId(null);
          } : undefined}
        >
          <CustomFieldInput
            compact
            type={f.type}
            options={optionOverrides?.[f.key] ?? f.options}
            value={values[f.key]}
            onChange={(v) => onChange(f.key, v)}
          />
        </PropertyRow>
      ))}
    </div>
  );
}

export const NEW_GROUP = "__new_group__";

export function groupedFields(fields: CustomField[], inactiveGroups: string[] = []) {
  const names = orderedGroupNames(fields, { activeOnly: true, inactive: inactiveGroups });
  const hidden = new Set(inactiveGroups);
  const active = fields.filter((field) => field.isActive && !hidden.has(field.group || "Details"));
  return names.map((name) => ({
    name,
    fields: active
      .filter((field) => (field.group || "Details") === name)
      .sort((a, b) => a.position - b.position || a.label.localeCompare(b.label)),
  }));
}

export function resolveGroupName(fields: CustomField[], selected: string, typed: string) {
  const raw = (selected === NEW_GROUP ? typed : selected).trim().replace(/\s+/g, " ").slice(0, 60);
  if (!raw) return "";
  const match = fields.find((field) => field.group.localeCompare(raw, undefined, { sensitivity: "accent" }) === 0);
  return match?.group ?? raw;
}

export function GroupField({
  fields,
  inactiveGroups = [],
  includeInactive = false,
  value,
  newName,
  onValue,
  onNewName,
}: {
  fields: CustomField[];
  inactiveGroups?: string[];
  includeInactive?: boolean;
  value: string;
  newName: string;
  onValue: (value: string) => void;
  onNewName: (name: string) => void;
}) {
  const names = orderedGroupNames(fields, {
    activeOnly: true,
    inactive: includeInactive ? [] : inactiveGroups,
  });
  if (value && value !== NEW_GROUP && !names.includes(value)) names.push(value);
  return (
    <>
      <Field label="Group">
        <Select value={value} onChange={(e) => onValue(e.target.value)}>
          {names.map((name) => <option key={name}>{name}</option>)}
          <option value={NEW_GROUP}>New group</option>
        </Select>
      </Field>
      {value === NEW_GROUP ? (
        <Field label="New group name">
          <Input
            value={newName}
            maxLength={60}
            placeholder="e.g. Billing"
            onChange={(e) => onNewName(e.target.value)}
          />
        </Field>
      ) : null}
    </>
  );
}
