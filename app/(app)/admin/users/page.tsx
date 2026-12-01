"use client";

import { useState } from "react";
import { AdminGate } from "@/components/admin-gate";
import { Avatar, Badge, Button, Card, Field, Input, Modal, PageHeader } from "@/components/ui";
import { useDemo } from "@/lib/demo-store";
import type { Permissions, User } from "@/lib/types";

const TOGGLES: { key: keyof Permissions; label: string }[] = [
  { key: "view_all_leads", label: "View all leads" },
  { key: "reassign_leads", label: "Reassign leads" },
  { key: "send_quotations", label: "Send quotations" },
];

const emptyForm = { name: "", email: "", phone: "", password: "" };

export default function UsersPage() {
  const { state, upsertUser, toast } = useDemo();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setForm({ name: u.name, email: u.email, phone: u.phone, password: "" });
    setOpen(true);
  };

  const closeModal = () => {
    setOpen(false);
    setEditing(null);
    setForm(emptyForm);
  };

  const deactivate = (u: User) => {
    void upsertUser({ ...u, isActive: !u.isActive, inRotation: u.isActive ? false : u.inRotation });
    if (u.isActive) toast("Open leads return to Admin for reassignment");
  };

  const save = async () => {
    const name = form.name.trim();
    const email = form.email.trim();
    const phone = form.phone.trim();
    if (!name || !email) return;
    setSaving(true);
    try {
      if (editing) {
        await upsertUser({
          ...editing,
          name,
          email,
          phone,
          ...(form.password.trim() ? { password: form.password.trim() } : {}),
        });
      } else {
        await upsertUser({
          name,
          email,
          phone,
          password: form.password.trim() || "ChangeMe123!",
        });
      }
      closeModal();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save user");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminGate>
      <PageHeader
        title="Users"
        subtitle="Two roles: Admin and Salesperson. Export is admin only. New salespeople start with every toggle off. Deactivating a user returns open leads to Admin."
        actions={<Button onClick={openCreate}>Add salesperson</Button>}
      />
      <div className="space-y-3">
        {state.users.map((u) => (
          <Card key={u.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar initials={u.initials} />
                <div>
                  <p className="font-semibold">{u.name}</p>
                  <p className="text-sm text-[var(--muted)]">
                    {u.email}
                    {u.phone ? ` · ${u.phone}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge>{u.role}</Badge>
                <Badge color={u.isActive ? "#16A34A" : "#c45c5c"}>{u.isActive ? "Active" : "Inactive"}</Badge>
                <Button size="sm" variant="outline" onClick={() => openEdit(u)}>
                  Edit
                </Button>
                {u.role !== "admin" ? (
                  <Button size="sm" variant="outline" onClick={() => deactivate(u)}>
                    {u.isActive ? "Deactivate" : "Reactivate"}
                  </Button>
                ) : null}
              </div>
            </div>
            {u.role === "salesperson" ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {TOGGLES.map((t) => (
                  <label key={t.key} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={u.permissions[t.key]}
                      onChange={(e) =>
                        void upsertUser({
                          ...u,
                          permissions: { ...u.permissions, [t.key]: e.target.checked },
                        })
                      }
                    />
                    {t.label}
                  </label>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-[var(--muted)]">Admin always has every permission.</p>
            )}
          </Card>
        ))}
      </div>
      <Modal open={open} title={editing ? "Edit user" : "Add salesperson"} onClose={closeModal}>
        <div className="grid gap-3">
          <Field label="Name">
            <Input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              autoComplete="name"
            />
          </Field>
          <Field label="Email">
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              autoComplete="email"
            />
          </Field>
          <Field label="Mobile">
            <Input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              autoComplete="tel"
              placeholder="+91 …"
            />
          </Field>
          <Field label={editing ? "New password (optional)" : "Temporary password"}>
            <Input
              type="password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder={editing ? "Leave blank to keep current" : "Min 8 characters"}
              autoComplete="new-password"
            />
          </Field>
          <Button onClick={() => void save()} disabled={!form.name.trim() || !form.email.trim() || saving}>
            {saving ? "Saving…" : editing ? "Save changes" : "Create"}
          </Button>
        </div>
      </Modal>
    </AdminGate>
  );
}
