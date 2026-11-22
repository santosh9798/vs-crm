"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useDemo } from "@/lib/demo-store";
import { formatDate, formatInr } from "@/lib/format";
import { Badge, Button, Card, Field, Input, PageHeader } from "@/components/ui";

export default function QuotationsPage() {
  const { state, visibleLeads, can, isAdmin } = useDemo();
  const router = useRouter();
  const [q, setQ] = useState("");
  const canSend = isAdmin || can("send_quotations");

  const rows = useMemo(() => {
    const leadIds = new Set(visibleLeads.map((l) => l.id));
    const visible = state.quotations.filter(
      (quote) => isAdmin || can("view_all_leads") || leadIds.has(quote.leadId),
    );
    const query = q.trim().toLowerCase();
    if (!query) return visible;
    const compact = query.replace(/\s/g, "");
    return visible.filter((quote) => {
      const lead = state.leads.find((l) => l.id === quote.leadId);
      const name = lead?.name.toLowerCase() ?? "";
      const email = lead?.email.toLowerCase() ?? "";
      const mobile = (lead?.mobile ?? "").replace(/\s/g, "");
      const recipient = quote.recipient.toLowerCase();
      return (
        name.includes(query) ||
        email.includes(query) ||
        recipient.includes(query) ||
        (compact.length > 0 && mobile.includes(compact))
      );
    });
  }, [state.quotations, state.leads, visibleLeads, q, isAdmin, can]);

  return (
    <div>
      <PageHeader
        title="Quotations"
        subtitle="Client quotation with 11-month location options, 18% GST, and CA add-ons."
        actions={
          canSend ? (
            <Button onClick={() => router.push("/quotations/new")}>Generate quotation</Button>
          ) : null
        }
      />
      <Card className="mb-4 max-w-md">
        <Field label="Search">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name, mobile, email"
          />
        </Field>
      </Card>
      <Card className="overflow-auto p-0">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-[#f7f9f7] text-left text-[var(--muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">Lead</th>
              <th className="px-4 py-3 font-medium">Recipient</th>
              <th className="px-4 py-3 font-medium">Items</th>
              <th className="px-4 py-3 font-medium">Total</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((quote) => {
              const lead = state.leads.find((l) => l.id === quote.leadId);
              return (
                <tr key={quote.id} className="border-t border-[var(--line)]">
                  <td className="px-4 py-3">
                    {lead ? <Link className="text-[var(--accent)]" href={`/leads/${lead.id}`}>{lead.name}</Link> : quote.leadId}
                  </td>
                  <td className="px-4 py-3">{quote.recipient || "—"}</td>
                  <td className="px-4 py-3">
                    <Link className="text-[var(--accent)]" href={`/quotations/${quote.id}`}>
                      {quote.items.filter((i) => i.kind !== "ca").map((i) => i.name).join(", ") || "View quotation"}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-medium">
                    <Link href={`/quotations/${quote.id}`}>{formatInr(quote.totalAmount)}</Link>
                  </td>
                  <td className="px-4 py-3">
                    <Badge color={quote.status === "sent" ? "#16A34A" : quote.status === "failed" ? "#c45c5c" : "#F5A524"}>
                      {quote.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">{formatDate(quote.sentAt ?? quote.createdAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-[var(--muted)]">
            {q.trim() ? "No quotations match that search." : "No quotations yet."}
          </p>
        ) : null}
      </Card>
    </div>
  );
}
