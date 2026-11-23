"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { loadCatalog, MOCK_CATALOG, voPlanLabel, voPrice, type ResolvedCatalog, type VoPlanKind } from "@/lib/catalog";
import { QuotationCcField } from "@/components/quotation-cc";
import { quotationPlainText } from "@/components/quotation-document";
import { QuotationLetterEditor } from "@/components/quotation-letter-editor";
import { useDemo } from "@/lib/demo-store";
import { formatInrNumber, withGst } from "@/lib/format";
import { appliedDiscount, linePayable } from "@/lib/quotation-discount";
import { Button, Card, Field, Input, PageHeader, Select, cn } from "@/components/ui";
import type { CatalogSpace, QuotationItem } from "@/lib/types";

const PLAN_KINDS: { id: VoPlanKind; label: string }[] = [
  { id: "gst", label: "GST Registration (11-month)" },
  { id: "br", label: "Business Registration" },
  { id: "ma", label: "Mailing Address" },
];

function pricedSpace(space: CatalogSpace, kind: VoPlanKind): CatalogSpace {
  const price = voPrice(space, kind);
  return {
    ...space,
    plans: [{ id: kind, name: voPlanLabel(kind), duration: "11 months", price }],
  };
}

function Wizard() {
  const params = useSearchParams();
  const router = useRouter();
  const { visibleLeads, currentUser, addQuotation, toast, state, isAdmin, updateQuotationCopy } = useDemo();
  const flushLetter = useRef<(() => Promise<void>) | null>(null);
  const [leadId, setLeadId] = useState(params.get("leadId") ?? visibleLeads[0]?.id ?? "");
  const [stateIds, setStateIds] = useState<string[]>([]);
  const [stateQuery, setStateQuery] = useState("");
  const [cityIds, setCityIds] = useState<string[]>([]);
  const [ccEmails, setCcEmails] = useState<string[]>([]);
  const [spaceIds, setSpaceIds] = useState<string[]>([]);
  const [planKind, setPlanKind] = useState<VoPlanKind>("gst");
  const [includeCa, setIncludeCa] = useState(true);
  const [caIds, setCaIds] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [catalog, setCatalog] = useState<ResolvedCatalog>(MOCK_CATALOG);
  const [catalogStatus, setCatalogStatus] = useState<"mock" | "live" | "loading" | "error">(
    state.settings.catalogApiUrl.trim() ? "loading" : "mock",
  );
  const [catalogError, setCatalogError] = useState("");
  const [saving, setSaving] = useState<"draft" | "sent" | null>(null);
  const [emailQuery, setEmailQuery] = useState("");
  const [emailOpen, setEmailOpen] = useState(false);
  const [discountInputs, setDiscountInputs] = useState<Record<string, string>>({});
  const [showTotals, setShowTotals] = useState(true);

  useEffect(() => {
    const url = state.settings.catalogApiUrl.trim();
    if (!url) {
      setCatalog(MOCK_CATALOG);
      setCatalogStatus("mock");
      return;
    }
    let cancelled = false;
    setCatalogStatus("loading");
    loadCatalog(url, state.settings.catalogApiKey)
      .then((c) => {
        if (cancelled) return;
        setCatalog(c);
        setCatalogStatus("live");
        setCatalogError("");
        setStateIds((current) => current.filter((id) => c.states.some((s) => s.id === id)));
        setCityIds([]);
        setSpaceIds([]);
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setCatalog(MOCK_CATALOG);
        setCatalogStatus("error");
        setCatalogError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [state.settings.catalogApiUrl, state.settings.catalogApiKey]);

  const lead = visibleLeads.find((l) => l.id === leadId) ?? state.leads.find((l) => l.id === leadId);
  const emailMatches = useMemo(() => {
    const query = emailQuery.trim().toLowerCase();
    return visibleLeads
      .filter((item) => item.email.trim())
      .filter((item) => {
        if (!query || query === (lead?.email ?? "").trim().toLowerCase()) return true;
        return item.email.toLowerCase().includes(query) || item.name.toLowerCase().includes(query);
      })
      .sort((a, b) => a.email.localeCompare(b.email));
  }, [visibleLeads, emailQuery, lead?.email]);

  useEffect(() => {
    if (catalogStatus === "loading" || catalog.states.length === 0) return;
    setStateIds((ids) => {
      const kept = ids.filter((id) => catalog.states.some((s) => s.id === id));
      const match = catalog.states.find((s) => s.name.toLowerCase() === (lead?.state ?? "").toLowerCase());
      if (kept.length === ids.length && (kept.length > 0 || !match)) return ids;
      if (kept.length > 0) return kept;
      return match ? [match.id] : ids;
    });
  }, [catalog.states, catalogStatus, lead]);

  const stateSet = new Set(stateIds);
  const cities = catalog.cities.filter((c) => stateSet.has(c.stateId));
  const inState = catalog.spaces.filter((s) => stateSet.has(s.state || s.cityId.split("|")[0]));
  const pickedCitiesByState = new Map<string, Set<string>>();
  for (const city of cities) {
    if (!cityIds.includes(city.id)) continue;
    const picked = pickedCitiesByState.get(city.stateId) ?? new Set<string>();
    picked.add(city.id);
    pickedCitiesByState.set(city.stateId, picked);
  }
  const cityFiltered = inState.filter((s) => {
    const key = s.state || s.cityId.split("|")[0];
    const picked = pickedCitiesByState.get(key);
    if (!picked || picked.size === 0) return true;
    return picked.has(s.cityId);
  });
  const query = q.trim().toLowerCase();
  const visibleSpaces = cityFiltered
    .map((s) => pricedSpace(s, planKind))
    .filter((s) => s.plans[0].price > 0)
    .filter((s) =>
      !query ||
      (s.location || s.name).toLowerCase().includes(query) ||
      (s.city || "").toLowerCase().includes(query) ||
      (s.state || "").toLowerCase().includes(query),
    )
    .sort((a, b) => a.plans[0].price - b.plans[0].price);

  const selectedSpaces = inState
    .filter((s) => spaceIds.includes(s.id))
    .map((s) => pricedSpace(s, planKind))
    .filter((s) => s.plans[0].price > 0)
    .sort(
      (a, b) =>
        (a.state || "").localeCompare(b.state || "") ||
        (a.city || "").localeCompare(b.city || "") ||
        a.plans[0].price - b.plans[0].price,
    );

  const toggleState = (id: string) => {
    const removing = stateIds.includes(id);
    setStateIds((ids) => (removing ? ids.filter((x) => x !== id) : [...ids, id]));
    if (!removing) return;
    const cityDrop = new Set(catalog.cities.filter((c) => c.stateId === id).map((c) => c.id));
    const spaceDrop = new Set(
      catalog.spaces.filter((s) => (s.state || s.cityId.split("|")[0]) === id).map((s) => s.id),
    );
    setCityIds((ids) => ids.filter((cityId) => !cityDrop.has(cityId)));
    setSpaceIds((ids) => ids.filter((spaceId) => !spaceDrop.has(spaceId)));
  };

  const toggleCity = (id: string) => {
    const removing = cityIds.includes(id);
    setCityIds((ids) => (removing ? ids.filter((x) => x !== id) : [...ids, id]));
    if (!removing) return;
    const spaceDrop = new Set(catalog.spaces.filter((space) => space.cityId === id).map((space) => space.id));
    setSpaceIds((ids) => ids.filter((spaceId) => !spaceDrop.has(spaceId)));
  };

  const toggleSpace = (id: string) => {
    setSpaceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  };

  const selectVisible = () => setSpaceIds((ids) => [...new Set([...ids, ...visibleSpaces.map((s) => s.id)])]);
  const clearSpaces = () => setSpaceIds([]);

  const offeredCa = includeCa
    ? caIds.length
      ? state.quotationCopy.caServices.filter((service) => caIds.includes(service.id))
      : state.quotationCopy.caServices
    : [];
  const discounts = useMemo(() => {
    const amounts: Record<string, number> = {};
    for (const space of selectedSpaces) {
      const amount = appliedDiscount(space.plans[0].price, Number(discountInputs[space.id] || 0));
      if (amount > 0) amounts[space.id] = amount;
    }
    for (const service of offeredCa) {
      const amount = appliedDiscount(service.price, Number(discountInputs[service.id] || 0));
      if (amount > 0) amounts[service.id] = amount;
    }
    return amounts;
  }, [selectedSpaces, offeredCa, discountInputs]);

  const quoteItems: QuotationItem[] = useMemo(() => {
    const spaces: QuotationItem[] = selectedSpaces.map((s) => ({
      id: `qi_${s.id}`,
      spaceId: s.id,
      name: s.location || s.name,
      details: s.city || s.address,
      planName: voPlanLabel(planKind),
      duration: "11 months",
      quantity: 1,
      unitPrice: s.plans[0].price,
      lineTotal: withGst(s.plans[0].price - (discounts[s.id] ?? 0)),
      city: s.city,
      state: s.state,
      location: s.location || s.name,
      listingUrl: s.listingUrl,
      kind: "space",
    }));
    const cas: QuotationItem[] = offeredCa.map((c) => ({
      id: c.id,
      spaceId: c.id,
      name: c.name,
      details: c.description,
      planName: "CA (one-time)",
      duration: "one-time",
      quantity: 1,
      unitPrice: c.price,
      lineTotal: withGst(c.price - (discounts[c.id] ?? 0)),
      kind: "ca",
    }));
    return [...spaces, ...cas];
  }, [selectedSpaces, planKind, offeredCa, discounts]);

  const stateName =
    [...new Set(selectedSpaces.map((s) => s.state).filter((name): name is string => Boolean(name)))].join(", ") ||
    stateIds.map((id) => catalog.states.find((s) => s.id === id)?.name ?? id).join(", ");
  const quoteTotal =
    selectedSpaces.reduce((sum, space) => sum + linePayable(space.plans[0].price, discounts[space.id]), 0) +
    offeredCa.reduce((sum, service) => sum + linePayable(service.price, discounts[service.id]), 0);
  const visibleStates = catalog.states.filter(
    (s) => !stateQuery.trim() || s.name.toLowerCase().includes(stateQuery.trim().toLowerCase()),
  );

  const send = async (as: "draft" | "sent") => {
    if (!lead || !currentUser || selectedSpaces.length === 0 || saving) return;
    if (as === "sent" && !lead.email.trim()) {
      toast("This lead has no email address — save a draft or add an email on the lead first", "err");
      return;
    }
    setSaving(as);
    try {
      await flushLetter.current?.();
      const created = await addQuotation({
        leadId: lead.id,
        createdBy: currentUser.id,
        recipient: lead.email,
        totalAmount: quoteTotal,
        status: as,
        sentAt: as === "sent" ? new Date().toISOString() : null,
        items: quoteItems,
        options: { stateName, planKind, includeCa, ccEmails, discounts, showTotals },
      });
      if (created.mailError) {
        toast(`Quotation saved, but email failed: ${created.mailError}`, "err");
      } else {
        toast(
          as === "sent"
            ? `Quotation emailed to ${lead.email}${ccEmails.length ? ` (cc ${ccEmails.join(", ")})` : ""}`
            : "Draft saved",
        );
      }
      router.push(`/quotations/${created.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save quotation", "err");
    } finally {
      setSaving(null);
    }
  };

  const copyQuote = async () => {
    const text = quotationPlainText({
      leadName: lead?.name,
      stateName,
      spaces: selectedSpaces,
      planKind,
      caIds,
      includeCa,
      discounts,
      showTotals,
      copy: state.quotationCopy,
    });
    await navigator.clipboard.writeText(text);
    toast("Quotation copied — paste into email or WhatsApp");
  };

  const subtitle =
    catalogStatus === "live"
      ? "Live VOspaces listings. Pick states, cities, and locations — no quantity."
      : catalogStatus === "loading"
        ? "Loading listing prices…"
        : catalogStatus === "error"
          ? `Catalog API failed — sample prices. ${catalogError}`
          : "Sample prices until the catalog API is connected.";

  return (
    <div>
      <PageHeader
        title="Generate quotation"
        subtitle={subtitle}
        actions={
          <>
            <Button variant="outline" size="sm" disabled={selectedSpaces.length === 0 || Boolean(saving)} onClick={copyQuote}>Copy text</Button>
            <Button variant="outline" size="sm" disabled={selectedSpaces.length === 0} onClick={() => window.print()}>Print</Button>
            <Button variant="secondary" size="sm" disabled={selectedSpaces.length === 0 || Boolean(saving)} onClick={() => send("draft")}>
              {saving === "draft" ? "Saving…" : "Save draft"}
            </Button>
            <Button size="sm" disabled={selectedSpaces.length === 0 || Boolean(saving)} onClick={() => send("sent")}>
              {saving === "sent" ? "Sending…" : "Send to lead"}
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Card className="print:hidden">
          <Field label="Email">
            <div className="relative">
              <Input
                value={emailOpen ? emailQuery : lead?.email ?? ""}
                onChange={(e) => {
                  setEmailQuery(e.target.value);
                  setEmailOpen(true);
                }}
                onFocus={() => {
                  setEmailQuery(lead?.email ?? "");
                  setEmailOpen(true);
                }}
                onBlur={() => window.setTimeout(() => setEmailOpen(false), 120)}
                placeholder="Search email"
                autoComplete="off"
              />
              {emailOpen ? (
                <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-[var(--line)] bg-white shadow-lg">
                  {emailMatches.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onMouseDown={(event) => {
                        event.preventDefault();
                        setLeadId(item.id);
                        setEmailQuery(item.email);
                        setEmailOpen(false);
                      }}
                      className={cn(
                        "block w-full px-3 py-2 text-left hover:bg-[var(--canvas)]",
                        item.id === leadId && "bg-[var(--accent-soft)]",
                      )}
                    >
                      <span className="block text-sm">{item.email}</span>
                      <span className="block text-xs text-[var(--muted)]">{item.name}</span>
                    </button>
                  ))}
                  {emailMatches.length === 0 ? (
                    <p className="px-3 py-2 text-sm text-[var(--muted)]">No matching email.</p>
                  ) : null}
                </div>
              ) : null}
            </div>
            {lead && !emailOpen ? <p className="mt-1 text-xs text-[var(--muted)]">{lead.name}</p> : null}
          </Field>
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-medium text-[var(--muted)]">
              States · {stateIds.length} selected
            </p>
            <Input
              value={stateQuery}
              onChange={(e) => setStateQuery(e.target.value)}
              placeholder="Search states"
              disabled={catalogStatus === "loading"}
              className="mb-2 h-8"
            />
            <div className="flex max-h-28 flex-wrap gap-1.5 overflow-auto">
              {visibleStates.map((s) => {
                const on = stateIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={catalogStatus === "loading"}
                    onClick={() => toggleState(s.id)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-xs",
                      on ? "bg-[var(--accent)] text-white" : "bg-[var(--canvas)] text-[var(--ink)]",
                    )}
                  >
                    {s.name}
                  </button>
                );
              })}
              {visibleStates.length === 0 ? <p className="text-xs text-[var(--muted)]">No matching states.</p> : null}
            </div>
          </div>
          <div className="mt-3">
            <Field label="Plan">
              <Select value={planKind} onChange={(e) => setPlanKind(e.target.value as VoPlanKind)}>
                {PLAN_KINDS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </Select>
            </Field>
          </div>

          {stateIds.length > 0 ? (
            <div className="mt-4 space-y-3">
              <p className="text-xs font-medium text-[var(--muted)]">Cities (optional filter)</p>
              {stateIds.map((id) => {
                const stateCities = cities.filter((c) => c.stateId === id);
                if (stateCities.length === 0) return null;
                const stateLabel = catalog.states.find((s) => s.id === id)?.name ?? id;
                return (
                  <div key={id}>
                    {stateIds.length > 1 ? (
                      <p className="mb-1 text-[11px] font-medium text-[var(--muted)]">{stateLabel}</p>
                    ) : null}
                    <div className="flex flex-wrap gap-1.5">
                      {stateCities.map((c) => {
                        const on = cityIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => toggleCity(c.id)}
                            className={cn(
                              "rounded-full px-2.5 py-1 text-xs",
                              on ? "bg-[var(--accent)] text-white" : "bg-[var(--canvas)] text-[var(--ink)]",
                            )}
                          >
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {stateIds.length > 0 ? (
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--muted)]">
                  Locations · {spaceIds.length} selected
                </p>
                <div className="flex gap-2 text-xs">
                  <button type="button" className="text-[var(--accent)]" onClick={selectVisible}>Select all shown</button>
                  <button type="button" className="text-[var(--muted)]" onClick={clearSpaces}>Clear</button>
                </div>
              </div>
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search location" className="mb-2 h-8" />
              <div className="max-h-[360px] space-y-1 overflow-auto pr-1">
                {visibleSpaces.map((s) => {
                  const on = spaceIds.includes(s.id);
                  return (
                    <label key={s.id} className={cn("flex cursor-pointer items-start gap-2 rounded-xl px-2 py-1.5 text-sm hover:bg-[var(--canvas)]", on && "bg-[var(--accent-soft)]")}>
                      <input type="checkbox" className="mt-1" checked={on} onChange={() => toggleSpace(s.id)} />
                      <span className="flex-1">
                        <span className="block font-medium">{s.location || s.name}</span>
                        <span className="text-xs text-[var(--muted)]">
                          {[s.city, stateIds.length > 1 ? s.state : ""].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="text-right text-xs">
                        <span className="block">{formatInrNumber(s.plans[0].price)}</span>
                        <span className="text-[var(--muted)]">{formatInrNumber(withGst(s.plans[0].price))} incl. GST</span>
                      </span>
                    </label>
                  );
                })}
                {visibleSpaces.length === 0 ? <p className="px-2 py-6 text-center text-sm text-[var(--muted)]">No locations in this filter.</p> : null}
              </div>
            </div>
          ) : null}

          <div className="mt-4">
            <QuotationCcField
              users={state.users}
              emails={ccEmails}
              onChange={setCcEmails}
              exclude={[lead?.email ?? ""]}
            />
          </div>

          <div className="mt-4">
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={includeCa}
                onChange={() => setIncludeCa((on) => !on)}
              />
              <span>
                Include Optional CA services
                <span className="block text-xs text-[var(--muted)]">Untick to hide this block from the quotation.</span>
              </span>
            </label>
            {includeCa ? (
              <div className="mt-2 ml-6">
                {state.quotationCopy.caServices.map((s) => (
                  <label key={s.id} className="mb-1 flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={caIds.includes(s.id)}
                      onChange={() => setCaIds((ids) => ids.includes(s.id) ? ids.filter((x) => x !== s.id) : [...ids, s.id])}
                    />
                    <span>
                      {s.name}
                      <span className="block text-xs text-[var(--muted)]">{formatInrNumber(s.price)} · {formatInrNumber(withGst(s.price))} incl. GST</span>
                    </span>
                  </label>
                ))}
                <p className="mt-1 text-xs text-[var(--muted)]">Leave them unticked to show every CA option, or tick only the ones this quote should offer.</p>
              </div>
            ) : null}
          </div>

          <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={showTotals}
              onChange={() => setShowTotals((on) => !on)}
            />
            <span>
              Show subtotal
              <span className="block text-xs text-[var(--muted)]">Untick to hide the subtotals and the total payable. Tick again to show them.</span>
            </span>
          </label>

          {selectedSpaces.length > 0 || offeredCa.length > 0 ? (
            <div className="mt-4">
              <p className="text-xs font-medium text-[var(--muted)]">Discount</p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                A fixed amount off one listing or one CA fee, for the plan selected above. GST is added after the discount.
              </p>
              <div className="mt-2 space-y-2">
                {selectedSpaces.map((space) => {
                  const price = space.plans[0].price;
                  const typed = Number(discountInputs[space.id] || 0);
                  const discount = appliedDiscount(price, typed);
                  return (
                    <label key={space.id} className="grid grid-cols-[1fr_7rem] items-center gap-2">
                      <span>
                        <span className="block text-sm font-medium">{space.location || space.name}</span>
                        <span className="block text-xs text-[var(--muted)]">
                          {[space.city, space.state].filter(Boolean).join(" · ")} · {voPlanLabel(planKind)} · {formatInrNumber(price)} · payable {formatInrNumber(withGst(price - discount))}
                        </span>
                        {typed > price ? <span className="block text-xs text-[#8a5a12]">Discount is limited to the price.</span> : null}
                      </span>
                      <Input
                        inputMode="numeric"
                        placeholder="0"
                        aria-label={`Discount for ${space.location || space.name}`}
                        className="h-8"
                        value={discountInputs[space.id] ?? ""}
                        onChange={(event) => {
                          const next = event.target.value.replace(/[^\d]/g, "");
                          setDiscountInputs((current) => ({ ...current, [space.id]: next }));
                        }}
                      />
                    </label>
                  );
                })}
                {offeredCa.map((service) => {
                  const typed = Number(discountInputs[service.id] || 0);
                  const discount = appliedDiscount(service.price, typed);
                  return (
                    <label key={service.id} className="grid grid-cols-[1fr_7rem] items-center gap-2">
                      <span>
                        <span className="block text-sm font-medium">{service.name}</span>
                        <span className="block text-xs text-[var(--muted)]">
                          CA · {formatInrNumber(service.price)} · payable {formatInrNumber(withGst(service.price - discount))}
                        </span>
                        {typed > service.price ? <span className="block text-xs text-[#8a5a12]">Discount is limited to the price.</span> : null}
                      </span>
                      <Input
                        inputMode="numeric"
                        placeholder="0"
                        aria-label={`Discount for ${service.name}`}
                        className="h-8"
                        value={discountInputs[service.id] ?? ""}
                        onChange={(event) => {
                          const next = event.target.value.replace(/[^\d]/g, "");
                          setDiscountInputs((current) => ({ ...current, [service.id]: next }));
                        }}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}
        </Card>

        <Card className="overflow-auto p-0 print:border-0 print:shadow-none">
          <QuotationLetterEditor
            editable={isAdmin}
            copy={state.quotationCopy}
            onSave={updateQuotationCopy}
            flushRef={flushLetter}
            leadName={lead?.name}
            stateName={stateName}
            spaces={selectedSpaces}
            planKind={planKind}
            caIds={caIds}
            includeCa={includeCa}
            discounts={discounts}
            showTotals={showTotals}
          />
        </Card>
      </div>
    </div>
  );
}

export default function NewQuotationPage() {
  return (
    <Suspense>
      <Wizard />
    </Suspense>
  );
}
