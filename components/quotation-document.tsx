"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { useDemo } from "@/lib/demo-store";
import { quotationEmailCardHtml } from "@/lib/quotation-email";
import type { QuotationCaService, QuotationCopy } from "@/lib/quotation-copy";
import type { VoPlanKind } from "@/lib/catalog";
import type { CatalogSpace } from "@/lib/types";

export { quotationPlainText } from "@/lib/quotation-text";

function fillOpening(template: string, values: Record<string, string>) {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => values[key] ?? "");
}

export function QuotationDocument({
  leadName,
  stateName,
  spaces,
  planKind,
  caIds,
  includeCa,
  discounts,
  showTotals = true,
  copy,
  caServices,
  editing = false,
  beforeRef,
  afterRef,
}: {
  leadName?: string;
  stateName: string;
  spaces: CatalogSpace[];
  planKind: VoPlanKind;
  caIds: string[];
  includeCa?: boolean;
  discounts?: Record<string, number>;
  showTotals?: boolean;
  copy?: QuotationCopy;
  caServices?: QuotationCaService[];
  editing?: boolean;
  beforeRef?: RefObject<HTMLDivElement | null>;
  afterRef?: RefObject<HTMLDivElement | null>;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const { state, currentUser } = useDemo();
  const template = state.emailTemplates.find((item) => item.id === "et_quote");
  const opening = fillOpening(template?.body ?? "", {
    lead_name: leadName ?? "",
    salesperson_name: currentUser?.name ?? "",
    salesperson_phone: currentUser?.phone ?? "",
    company_name: state.settings.companyName ?? "VOspaces",
  });
  const html = quotationEmailCardHtml({
    leadName: leadName ?? "",
    stateName,
    spaces,
    planKind,
    caIds,
    includeCa,
    discounts,
    showTotals,
    copy,
    caServices,
    opening,
    signatureName: currentUser?.name ?? "",
    signaturePhone: currentUser?.phone ?? "",
    companyName: state.settings.companyName || "VOspaces",
    forceLetter: editing,
  });

  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const keptBefore = editing && beforeRef?.current?.isConnected ? beforeRef.current.innerHTML : null;
    const keptAfter = editing && afterRef?.current?.isConnected ? afterRef.current.innerHTML : null;
    node.innerHTML = html;
    const before = node.querySelector<HTMLDivElement>("[data-quote-region='before']");
    const after = node.querySelector<HTMLDivElement>("[data-quote-region='after']");
    if (before && keptBefore != null) before.innerHTML = keptBefore;
    if (after && keptAfter != null) after.innerHTML = keptAfter;
    if (editing) {
      for (const region of [before, after]) {
        if (!region) continue;
        region.contentEditable = "true";
        region.classList.add("quotation-letter", "min-h-16", "rounded-md", "px-1", "outline-none");
      }
    }
    if (beforeRef) beforeRef.current = before;
    if (afterRef) afterRef.current = after;
  }, [html, editing, beforeRef, afterRef]);

  return <div ref={rootRef} className="quotation-email bg-[#eef0f3]" />;
}
