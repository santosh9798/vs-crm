"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminGate } from "@/components/admin-gate";
import { Badge, Button, Card, Field, Input, PageHeader, Textarea } from "@/components/ui";
import { useDemo } from "@/lib/demo-store";
import { renderCrmTemplateEmail } from "@/lib/crm-email";
import {
  FOLLOWUP_TEMPLATE_PREFIX,
  WELCOME_TEMPLATE_ID,
  type StageFollowupConfig,
  type StageFollowupRule,
} from "@/lib/quotation-followups-shared";

const SAMPLE = {
  lead_name: "Asha Verma",
  company_name: "VS Virtual Office",
  stage: "Active",
  salesperson_name: "Priya Sharma",
  salesperson_phone: "+91 98100 11001",
};

const STAGE_HINTS: Record<string, string> = {
  st_active: "First email next day after move to Active, then every N days until the stage changes.",
  st_active_rnr: "Fixed number of emails at the chosen interval.",
  st_interested: "Fixed number of emails at the chosen interval.",
  st_booking: "One email every N days until the stage changes.",
};

function fill(body: string) {
  return body.replace(/\{\{(\w+)\}\}/g, (_, k) => SAMPLE[k as keyof typeof SAMPLE] ?? `{{${k}}}`);
}

function templateLabel(
  t: { id: string; kind: string; stageId: string | null },
  stages: { id: string; name: string }[],
) {
  if (t.id === WELCOME_TEMPLATE_ID || t.id === "et_sf_welcome") return "Welcome (New lead)";
  if (t.id.startsWith(FOLLOWUP_TEMPLATE_PREFIX)) {
    const stage = stages.find((s) => t.id.includes(s.id.replace("st_", "")) || t.id.endsWith(s.id.replace("st_", "")));
    const byMap: Record<string, string> = {
      et_sf_active: "Active follow-up",
      et_sf_active_rnr: "Active/RNR follow-up",
      et_sf_interested: "Interested follow-up",
      et_sf_booking: "Booking follow-up",
    };
    return byMap[t.id] ?? stage?.name ?? "Stage follow-up";
  }
  if (t.kind === "quotation") return "Quotation";
  return stages.find((s) => s.id === t.stageId)?.name ?? t.id;
}

export default function EmailTemplatesPage() {
  const { state, upsertTemplate, updateFollowupConfig, sendFollowupTest, currentUser, toast } = useDemo();
  const followups = state.quotationFollowups;
  const stages = state.stages;

  const templates = useMemo(() => {
    const orderedIds = [
      followups.welcomeTemplateId,
      ...followups.stages.map((row) => row.templateId),
      "et_quote",
    ];
    return orderedIds.map((id) => {
      const found = state.emailTemplates.find((t) => t.id === id);
      if (found) return found;
      return {
        id,
        kind: "quotation" as const,
        stageId: null,
        subject: id === "et_quote" ? "Your virtual office quotation" : "Follow-up",
        body: "Hi {{lead_name}},\n\n{{salesperson_name}}",
        delayDays: id === "et_quote" ? 0 : 1,
        isActive: true,
      };
    });
  }, [state.emailTemplates, followups]);

  const [id, setId] = useState(templates[0]?.id ?? "");
  const tpl = templates.find((t) => t.id === id) ?? templates[0];
  const [subject, setSubject] = useState(tpl?.subject ?? "");
  const [body, setBody] = useState(tpl?.body ?? "");
  const [delay, setDelay] = useState(tpl?.delayDays ?? 2);
  const [active, setActive] = useState(tpl?.isActive ?? true);
  const [draft, setDraft] = useState<StageFollowupConfig>(followups);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setDraft(followups);
  }, [followups]);

  useEffect(() => {
    if (!templates.some((t) => t.id === id) && templates[0]) setId(templates[0].id);
  }, [templates, id]);

  const pick = (nextId: string) => {
    const next = templates.find((t) => t.id === nextId);
    setId(nextId);
    setSubject(next?.subject ?? "");
    setBody(next?.body ?? "");
    setDelay(next?.delayDays ?? 0);
    setActive(next?.isActive ?? true);
  };

  const isFollowupTpl = Boolean(
    tpl?.id.startsWith(FOLLOWUP_TEMPLATE_PREFIX) || tpl?.id === WELCOME_TEMPLATE_ID,
  );

  const updateRule = (stageId: string, patch: Partial<StageFollowupRule>) => {
    setDraft((current) => ({
      ...current,
      stages: current.stages.map((row) => (row.stageId === stageId ? { ...row, ...patch } : row)),
    }));
  };

  const saveSchedule = async () => {
    setSavingSchedule(true);
    try {
      await updateFollowupConfig(draft);
    } finally {
      setSavingSchedule(false);
    }
  };

  const sendTest = async () => {
    if (!tpl) return;
    setTesting(true);
    try {
      await sendFollowupTest(tpl.id, currentUser?.email);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Test send failed");
    } finally {
      setTesting(false);
    }
  };

  const stageName = (stageId: string) => stages.find((s) => s.id === stageId)?.name ?? stageId;

  return (
    <AdminGate>
      <PageHeader
        title="Email templates"
        subtitle="Welcome sends once when a new lead is created (not for existing leads). Stage follow-ups start when anyone moves a lead’s stage. Global on/off is in Settings. Variables: {{lead_name}}, {{company_name}}, {{stage}}, {{salesperson_name}}, {{salesperson_phone}}."
      />

      <Card className="mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">Stage follow-up schedule</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Pipeline: New → Active → Active/RNR → Interested → Booking → Converted → Lost → Irrelevant. Follow-ups
              run through Booking only.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft((c) => ({ ...c, enabled: e.target.checked }))}
            />
            Enabled
          </label>
        </div>

        <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--canvas)] p-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={draft.welcomeEnabled}
              onChange={(e) => setDraft((c) => ({ ...c, welcomeEnabled: e.target.checked }))}
            />
            Welcome email on lead create (1 mail)
          </label>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => pick(draft.welcomeTemplateId)}>
            Edit welcome text
          </Button>
        </div>

        <div className="mt-4 space-y-3">
          {draft.stages.map((rule) => (
            <div key={rule.stageId} className="rounded-xl border border-[var(--line)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{stageName(rule.stageId)}</p>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) => updateRule(rule.stageId, { enabled: e.target.checked })}
                  />
                  On
                </label>
              </div>
              <p className="mt-1 text-xs text-[var(--muted)]">{STAGE_HINTS[rule.stageId]}</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-[7rem_7rem_auto]">
                {rule.untilChange ? null : (
                  <Field label="Emails">
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      value={rule.count}
                      onChange={(e) => updateRule(rule.stageId, { count: Number(e.target.value) })}
                    />
                  </Field>
                )}
                <Field label={rule.stageId === "st_active" ? "Every (days) after first" : "Every (days)"}>
                  <Input
                    type="number"
                    min={1}
                    max={90}
                    value={rule.intervalDays}
                    onChange={(e) => updateRule(rule.stageId, { intervalDays: Number(e.target.value) })}
                  />
                </Field>
                {rule.stageId === "st_active" ? (
                  <Field label="First after (days)">
                    <Input
                      type="number"
                      min={0}
                      max={90}
                      value={rule.firstDelayDays}
                      onChange={(e) => updateRule(rule.stageId, { firstDelayDays: Number(e.target.value) })}
                    />
                  </Field>
                ) : rule.untilChange ? (
                  <Field label="First after (days)">
                    <Input
                      type="number"
                      min={0}
                      max={90}
                      value={rule.firstDelayDays}
                      onChange={(e) => updateRule(rule.stageId, { firstDelayDays: Number(e.target.value) })}
                    />
                  </Field>
                ) : (
                  <Field label="First after (days)">
                    <Input
                      type="number"
                      min={0}
                      max={90}
                      value={rule.firstDelayDays}
                      onChange={(e) => updateRule(rule.stageId, { firstDelayDays: Number(e.target.value) })}
                    />
                  </Field>
                )}
              </div>
              <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => pick(rule.templateId)}>
                Edit text
              </Button>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" disabled={savingSchedule} onClick={() => void saveSchedule()}>
            {savingSchedule ? "Saving…" : "Save schedule"}
          </Button>
        </div>
        <p className="mt-3 text-xs text-[var(--muted)]">
          Same mail thread: quotation thread if a quote was emailed, otherwise the welcome thread. Stops on replied,
          follow-ups off, unsubscribe, Converted, Lost, or Irrelevant.
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[240px_1fr_1fr]">
        <Card className="space-y-1 p-3">
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => pick(t.id)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm ${t.id === id ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--canvas)]"}`}
            >
              <span>{templateLabel(t, stages)}</span>
              <Badge color={t.isActive ? "#16A34A" : "#6B7280"}>{t.isActive ? "On" : "Off"}</Badge>
            </button>
          ))}
        </Card>
        {tpl ? (
          <Card>
            <Field label="Subject">
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
            </Field>
            {isFollowupTpl && tpl.id !== WELCOME_TEMPLATE_ID ? (
              <p className="mt-2 text-xs text-[var(--muted)]">
                Outbound subject stays <code>Re: …</code> so the thread matches the quotation or welcome mail.
              </p>
            ) : null}
            <div className="mt-3">
              <Field label="Body">
                <Textarea className="min-h-[200px]" value={body} onChange={(e) => setBody(e.target.value)} />
              </Field>
            </div>
            <div className="mt-3 flex items-center gap-4">
              {isFollowupTpl ? null : (
                <Field label="Delay (days)">
                  <Input
                    type="number"
                    min={0}
                    value={delay}
                    onChange={(e) => setDelay(Number(e.target.value))}
                    className="w-28"
                  />
                </Field>
              )}
              <label className={`flex items-center gap-2 text-sm ${isFollowupTpl ? "mt-0" : "mt-5"}`}>
                <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
                Active
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                onClick={() => upsertTemplate({ ...tpl, subject, body, delayDays: delay, isActive: active })}
              >
                Save template
              </Button>
              <Button type="button" variant="outline" disabled={testing} onClick={() => void sendTest()}>
                {testing ? "Sending…" : `Send test to ${currentUser?.email || "me"}`}
              </Button>
            </div>
          </Card>
        ) : null}
        <Card>
          <h2 className="mb-2 font-semibold">Preview</h2>
          <p className="mb-3 text-sm font-medium">{fill(subject)}</p>
          <iframe
            title="Email preview"
            className="h-[520px] w-full rounded-xl border border-[var(--line)] bg-[#eef0f3]"
            sandbox=""
            srcDoc={renderCrmTemplateEmail({
              templateId: tpl?.id ?? "et_sf_welcome",
              subject,
              body,
              vars: SAMPLE,
            }).html}
          />
        </Card>
      </div>
    </AdminGate>
  );
}
