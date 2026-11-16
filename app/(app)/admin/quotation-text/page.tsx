"use client";

import { useState } from "react";
import { AdminGate } from "@/components/admin-gate";
import { Button, Card, Field, Input, PageHeader, Textarea } from "@/components/ui";
import { useDemo } from "@/lib/demo-store";
import { normalizeQuotationCopy, type QuotationCopy } from "@/lib/quotation-copy";

export default function QuotationTextPage() {
  const { state, updateQuotationCopy } = useDemo();
  const [copy, setCopy] = useState<QuotationCopy>(state.quotationCopy);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await updateQuotationCopy(normalizeQuotationCopy(copy));
    } finally {
      setSaving(false);
    }
  };

  const setBank = (key: keyof QuotationCopy["bank"], value: string) => {
    setCopy((current) => ({ ...current, bank: { ...current.bank, [key]: value } }));
  };

  return (
    <AdminGate>
      <PageHeader
        title="Quotation text"
        subtitle="This wording is used on the quotation preview, the copied text, and the email. The VOspaces logo stays at the top of the email."
        actions={<Button disabled={saving} onClick={save}>{saving ? "Saving…" : "Save quotation text"}</Button>}
      />
      <div className="grid gap-4">
        <Card>
          <Field label="Introduction">
            <Textarea className="min-h-[120px]" value={copy.intro} onChange={(e) => setCopy({ ...copy, intro: e.target.value })} />
          </Field>
          <div className="mt-3">
            <Field label="Why choose us — one point per line">
              <Textarea
                className="min-h-[140px]"
                value={copy.whyChooseUs.join("\n")}
                onChange={(e) => setCopy({ ...copy, whyChooseUs: e.target.value.split("\n") })}
              />
            </Field>
          </div>
          <div className="mt-3">
            <Field label="Pricing note">
              <Textarea value={copy.pricingNote} onChange={(e) => setCopy({ ...copy, pricingNote: e.target.value })} />
            </Field>
          </div>
          <div className="mt-3">
            <Field label="Pay now note">
              <Textarea value={copy.payNote} onChange={(e) => setCopy({ ...copy, payNote: e.target.value })} />
            </Field>
          </div>
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Brand promises</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCopy({ ...copy, promises: [...copy.promises, { title: "", body: "" }] })}
            >
              Add promise
            </Button>
          </div>
          <div className="space-y-3">
            {copy.promises.map((promise, index) => (
              <div key={index} className="grid gap-2 rounded-xl bg-[var(--canvas)] p-3">
                <Input
                  value={promise.title}
                  placeholder="Title"
                  onChange={(e) => {
                    const promises = copy.promises.map((item, i) => i === index ? { ...item, title: e.target.value } : item);
                    setCopy({ ...copy, promises });
                  }}
                />
                <Textarea
                  value={promise.body}
                  placeholder="Details"
                  onChange={(e) => {
                    const promises = copy.promises.map((item, i) => i === index ? { ...item, body: e.target.value } : item);
                    setCopy({ ...copy, promises });
                  }}
                />
                <button
                  type="button"
                  className="self-start text-xs text-[var(--muted)]"
                  onClick={() => setCopy({ ...copy, promises: copy.promises.filter((_, i) => i !== index) })}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <Field label="Address uses — one use per line">
            <Textarea
              className="min-h-[160px]"
              value={copy.uses.join("\n")}
              onChange={(e) => setCopy({ ...copy, uses: e.target.value.split("\n") })}
            />
          </Field>
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold">Payment details</h2>
          <Field label="Bank transfer note">
            <Textarea value={copy.bankNote} onChange={(e) => setCopy({ ...copy, bankNote: e.target.value })} />
          </Field>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Account name"><Input value={copy.bank.name} onChange={(e) => setBank("name", e.target.value)} /></Field>
            <Field label="Account number"><Input value={copy.bank.account} onChange={(e) => setBank("account", e.target.value)} /></Field>
            <Field label="Account type"><Input value={copy.bank.type} onChange={(e) => setBank("type", e.target.value)} /></Field>
            <Field label="IFSC"><Input value={copy.bank.ifsc} onChange={(e) => setBank("ifsc", e.target.value)} /></Field>
          </div>
          <div className="mt-3">
            <Field label="Cashfree payment link">
              <Input value={copy.bank.paymentLink} onChange={(e) => setBank("paymentLink", e.target.value)} />
            </Field>
          </div>
          <div className="mt-3">
            <Field label="Closing line">
              <Textarea value={copy.closing} onChange={(e) => setCopy({ ...copy, closing: e.target.value })} />
            </Field>
          </div>
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">CA services</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCopy({
                ...copy,
                caServices: [...copy.caServices, { id: `ca_${Date.now()}`, name: "", price: 0, description: "" }],
              })}
            >
              Add service
            </Button>
          </div>
          <div className="space-y-3">
            {copy.caServices.map((service, index) => (
              <div key={service.id} className="grid gap-2 rounded-xl bg-[var(--canvas)] p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_140px]">
                  <Input
                    value={service.name}
                    placeholder="Service name"
                    onChange={(e) => {
                      const caServices = copy.caServices.map((item, i) => i === index ? { ...item, name: e.target.value } : item);
                      setCopy({ ...copy, caServices });
                    }}
                  />
                  <Input
                    type="number"
                    min={0}
                    value={service.price}
                    onChange={(e) => {
                      const caServices = copy.caServices.map((item, i) => i === index ? { ...item, price: Number(e.target.value) } : item);
                      setCopy({ ...copy, caServices });
                    }}
                  />
                </div>
                <Textarea
                  value={service.description}
                  placeholder="Description"
                  onChange={(e) => {
                    const caServices = copy.caServices.map((item, i) => i === index ? { ...item, description: e.target.value } : item);
                    setCopy({ ...copy, caServices });
                  }}
                />
                <button
                  type="button"
                  className="self-start text-xs text-[var(--muted)]"
                  onClick={() => setCopy({ ...copy, caServices: copy.caServices.filter((_, i) => i !== index) })}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </AdminGate>
  );
}
