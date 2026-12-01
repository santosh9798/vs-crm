"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useDemo } from "@/lib/demo-store";
import { FieldGroup, GroupField, groupedFields, resolveGroupName } from "@/components/custom-field-input";
import { PlannedActivities, ScheduleActivityModal, type DraftActivity } from "@/components/schedule-activity";
import { Button, Card, Field, Input, Modal, Select, Textarea, cn } from "@/components/ui";
import { citiesInState, locationsInPlace, planNamesFromCatalog, useCatalog } from "@/lib/use-catalog";
import type { FieldType } from "@/lib/types";

const FIELD_TYPES: FieldType[] = ["text", "number", "email", "phone", "dropdown", "date", "datetime", "checkbox", "textarea"];

function defaultsFrom(fields: { key: string; defaultValue: string; type: FieldType }[]) {
  return Object.fromEntries(
    fields.map((f) => [f.key, f.type === "checkbox" ? f.defaultValue === "true" : f.defaultValue || null]),
  ) as Record<string, string | number | boolean | null>;
}

export default function NewLeadPage() {
  const { addLead, addActivity, addNote, checkLeadDuplicate, currentUser, state, upsertCustomField, reorderCustomFields, isAdmin, toast } = useDemo();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [stateName, setStateName] = useState("");
  const [city, setCity] = useState("");
  const { catalog, status: catalogStatus, error: catalogError } = useCatalog(
    state.settings.catalogApiUrl,
    state.settings.catalogApiKey,
  );
  const [source, setSource] = useState("Manual");
  const [assignedTo, setAssignedTo] = useState(currentUser?.id ?? "");
  const [stageId, setStageId] = useState("st_new");
  const [message, setMessage] = useState("");
  const [values, setValues] = useState<Record<string, string | number | boolean | null>>(() =>
    defaultsFrom(state.customFields),
  );
  const [queued, setQueued] = useState<DraftActivity[]>([]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [propOpen, setPropOpen] = useState(false);
  const [propLabel, setPropLabel] = useState("");
  const [propType, setPropType] = useState<FieldType>("text");
  const [propGroup, setPropGroup] = useState("Enquiry details");
  const [propNewGroup, setPropNewGroup] = useState("");
  const [propOptions, setPropOptions] = useState("");
  const [duplicate, setDuplicate] = useState<{ id: string; name: string; assignedToName: string } | null>(null);

  useEffect(() => {
    if (!assignedTo && currentUser?.id) setAssignedTo(currentUser.id);
  }, [assignedTo, currentUser?.id]);

  useEffect(() => {
    const digits = mobile.replace(/\D/g, "");
    const emailReady = email.trim().includes("@");
    if (digits.length < 10 && !emailReady) {
      setDuplicate(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      checkLeadDuplicate(mobile, email)
        .then((match) => {
          if (!cancelled) setDuplicate(match);
        })
        .catch(() => {
          if (!cancelled) setDuplicate(null);
        });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mobile, email, checkLeadDuplicate]);

  const groups = useMemo(
    () => groupedFields(state.customFields, state.inactiveFieldGroups),
    [state.customFields, state.inactiveFieldGroups],
  );
  const canAddField = isAdmin;
  const catalogStates = useMemo(
    () => [...catalog.states].sort((a, b) => a.name.localeCompare(b.name)),
    [catalog.states],
  );
  const catalogCities = useMemo(() => citiesInState(catalog, stateName), [catalog, stateName]);
  const planOptions = useMemo(() => {
    const names = planNamesFromCatalog(catalog);
    return names.length ? names : ["GST Registration", "Business Registration", "Mailing Address"];
  }, [catalog]);
  const locationOptions = useMemo(
    () => locationsInPlace(catalog, stateName, city),
    [catalog, stateName, city],
  );
  const optionOverrides = useMemo(
    () => ({
      plan_type: planOptions,
      required_state: catalogStates.map((s) => s.name),
      required_city: catalogCities.map((c) => c.name),
      preferred_location: locationOptions,
    }),
    [planOptions, catalogStates, catalogCities, locationOptions],
  );

  const pickState = (next: string) => {
    setStateName(next);
    setCity("");
    setValues((v) => ({
      ...v,
      required_state: next || null,
      required_city: null,
      preferred_location: null,
    }));
  };

  const pickCity = (next: string) => {
    setCity(next);
    setValues((v) => ({
      ...v,
      required_city: next || null,
      preferred_location: null,
    }));
  };

  const setValue = (key: string, value: string | number | boolean | null) => {
    setValues((v) => ({ ...v, [key]: value }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      toast("Sign in again, then create the lead", "err");
      return;
    }
    setSaving(true);
    try {
      const created = await addLead({
        name,
        mobile,
        email,
        state: stateName,
        city,
        source,
        stageId,
        assignedTo: assignedTo || currentUser.id,
        createdBy: currentUser.id,
        createdByType: "user",
        followupsDisabled: false,
        unsubscribed: false,
        emailRepliedAt: null,
        message,
        original: { raw: { name, mobile, email, message, entered_by: "CRM form" } },
        customValues: {
          ...values,
          whatsapp_number: values.whatsapp_number || mobile,
          required_city: values.required_city || city,
          required_state: values.required_state || stateName,
        },
      });
      if (created.lead) {
        for (const a of queued) {
          await addActivity({
            leadId: created.lead.id,
            type: a.type,
            description: a.description,
            dueAt: a.dueAt,
            assignedTo: a.assignedTo,
            status: a.status,
            silent: true,
          });
          if (a.note) await addNote(created.lead.id, a.note);
        }
        router.push(`/leads/${created.lead.id}`);
      } else {
        router.push("/leads");
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not create lead", "err");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Add lead</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {catalogStatus === "live"
              ? "State, city and plan type come from live VOspaces listings."
              : catalogStatus === "loading"
                ? "Loading listing states and plans…"
                : catalogStatus === "error"
                  ? `Catalog API failed — sample lists. ${catalogError}`
                  : "Connect the catalog API in Settings for live states, cities and plans."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={saving}>{saving ? "Creating…" : "Create lead"}</Button>
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Discard
          </Button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {state.stages.filter((s) => s.isActive).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStageId(s.id)}
            className={cn(
              "rounded-full px-3 py-1 text-sm",
              stageId === s.id ? "text-white" : "bg-white text-[var(--ink)]",
            )}
            style={stageId === s.id ? { background: s.color } : undefined}
          >
            {s.name}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-5">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">Contact</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name">
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Mobile">
              <Input
                required
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value);
                  if (!values.whatsapp_number) setValue("whatsapp_number", e.target.value);
                }}
                placeholder="+91"
              />
            </Field>
            <Field label="Email">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Assign to">
              <Select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                {state.users.filter((u) => u.isActive).map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="State">
              <Select
                required
                disabled={catalogStatus === "loading"}
                value={stateName}
                onChange={(e) => pickState(e.target.value)}
              >
                <option value="">{catalogStatus === "loading" ? "Loading states…" : "Select state"}</option>
                {catalogStates.map((s) => (
                  <option key={s.id} value={s.name}>{s.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="City">
              <Select
                required
                disabled={!stateName || catalogStatus === "loading"}
                value={city}
                onChange={(e) => pickCity(e.target.value)}
              >
                <option value="">
                  {!stateName ? "Select state first" : catalogCities.length ? "Select city" : "No cities in this state"}
                </option>
                {catalogCities.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Source">
              <Select value={source} onChange={(e) => setSource(e.target.value)}>
                {state.sources.map((item) => (
                  <option key={item.id} value={item.name}>{item.name}</option>
                ))}
              </Select>
            </Field>
          </div>
          {duplicate ? (
            <div className="mt-3 rounded-xl border border-[#e7c98a] bg-[#fff8eb] px-3 py-2 text-sm text-[#6b5428]">
              <p className="font-medium text-[#8a5a12]">This is a duplicate lead</p>
              <p className="mt-1">
                {duplicate.name} is already in the CRM and assigned to {duplicate.assignedToName}. This lead will still be added and linked as a duplicate, assigned to {duplicate.assignedToName}.
              </p>
            </div>
          ) : null}

          <div className="mt-6 grid gap-8 lg:grid-cols-2">
            {groups.map((g) => (
              <FieldGroup
                key={g.name}
                title={g.name}
                fields={g.fields}
                values={values}
                onChange={setValue}
                optionOverrides={optionOverrides}
                skipKeys={["required_state", "required_city"]}
                onReorder={isAdmin ? (visibleIds) => {
                  const visible = new Set(visibleIds);
                  const queue = [...visibleIds];
                  const ids = g.fields.map((field) => (visible.has(field.id) ? queue.shift()! : field.id));
                  reorderCustomFields(ids).catch((err) => {
                    toast(err instanceof Error ? err.message : "Could not reorder properties", "err");
                  });
                } : undefined}
              />
            ))}
          </div>

          {canAddField ? (
            <button
              type="button"
              className="mt-4 inline-flex items-center gap-1 text-sm text-[var(--accent)]"
              onClick={() => setPropOpen(true)}
            >
              <Plus size={14} /> Add property
            </button>
          ) : null}

          <div className="mt-6">
            <Field label="Message">
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Add a description…" />
            </Field>
          </div>
        </Card>

        <PlannedActivities
          items={queued}
          users={state.users}
          onSchedule={() => setScheduleOpen(true)}
        />
      </div>

      <ScheduleActivityModal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        users={state.users}
        defaultAssignee={assignedTo || currentUser?.id || ""}
        onSave={(draft) => {
          setQueued((q) => [...q, { ...draft, id: `draft_${q.length + 1}` }]);
        }}
      />

      <Modal open={propOpen} title="Add property" onClose={() => setPropOpen(false)}>
        <div className="grid gap-3">
          <Field label="Label">
            <Input value={propLabel} onChange={(e) => setPropLabel(e.target.value)} placeholder="e.g. WhatsApp number" />
          </Field>
          <Field label="Field type">
            <Select value={propType} onChange={(e) => setPropType(e.target.value as FieldType)}>
              {FIELD_TYPES.map((t) => <option key={t}>{t}</option>)}
            </Select>
          </Field>
          {propType === "dropdown" ? (
            <Field label="Options (comma separated)">
              <Input value={propOptions} onChange={(e) => setPropOptions(e.target.value)} />
            </Field>
          ) : null}
          <GroupField
            fields={state.customFields}
            inactiveGroups={state.inactiveFieldGroups}
            value={propGroup}
            newName={propNewGroup}
            onValue={setPropGroup}
            onNewName={setPropNewGroup}
          />
          <Button
            type="button"
            disabled={!propLabel.trim() || !resolveGroupName(state.customFields, propGroup, propNewGroup)}
            onClick={() => {
              const group = resolveGroupName(state.customFields, propGroup, propNewGroup);
              upsertCustomField({
                label: propLabel,
                type: propType,
                options: propType === "dropdown" ? propOptions.split(",").map((s) => s.trim()).filter(Boolean) : [],
                group,
              });
              setPropLabel("");
              setPropOptions("");
              setPropNewGroup("");
              setPropGroup(group);
              setPropOpen(false);
            }}
          >
            Add to form
          </Button>
        </div>
      </Modal>
    </form>
  );
}
