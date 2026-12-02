import { defaultQuotationCopy, type QuotationCaService, type QuotationCopy } from "@/lib/quotation-copy";
import { letterPlain, splitLetter } from "@/lib/quotation-letter";
import { voPlanLabel, type VoPlanKind } from "@/lib/catalog";
import { formatInrNumber, gstOf, withGst } from "@/lib/format";
import { appliedDiscount, linePayable } from "@/lib/quotation-discount";
import type { CatalogSpace } from "@/lib/types";

export function quotationPlainText({
  leadName,
  stateName,
  spaces,
  planKind,
  caIds,
  includeCa,
  discounts,
  showTotals = true,
  copy = defaultQuotationCopy(),
  caServices,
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
}) {
  const greeting = leadName ? `Dear ${leadName},` : "Dear Sir,";
  const showCa = includeCa !== false;
  const catalog = caServices?.length ? caServices : copy.caServices;
  const selected = showCa ? catalog.filter((s) => caIds.includes(s.id)) : [];
  const caSource = selected.length ? selected : showCa ? catalog : [];
  const caHasDiscount = caSource.some((s) => appliedDiscount(s.price, discounts?.[s.id]) > 0);
  const caRows = caSource.map((s) => {
    const discount = appliedDiscount(s.price, discounts?.[s.id]);
    const money = caHasDiscount
      ? `${formatInrNumber(s.price)}\t${discount ? formatInrNumber(discount) : "—"}\t${formatInrNumber(gstOf(s.price - discount))}\t${formatInrNumber(withGst(s.price - discount))}`
      : `${formatInrNumber(s.price)}\t${formatInrNumber(gstOf(s.price))}\t${formatInrNumber(withGst(s.price))}`;
    return `${s.name}\t${money}\nService Description: ${s.description}`;
  });
  const listingHasDiscount = spaces.some((space) => appliedDiscount(space.plans[0]?.price ?? 0, discounts?.[space.id]) > 0);
  const options = spaces.map((space, i) => {
    const price = space.plans[0]?.price ?? 0;
    const discount = appliedDiscount(price, discounts?.[space.id]);
    const money = listingHasDiscount
      ? `${formatInrNumber(price)}\t${discount ? formatInrNumber(discount) : "—"}\t${formatInrNumber(gstOf(price - discount))}\t${formatInrNumber(withGst(price - discount))}`
      : `${formatInrNumber(price)}\t${formatInrNumber(gstOf(price))}\t${formatInrNumber(withGst(price))}`;
    return `${i + 1}\t${space.location || space.name}\t${space.city || ""}\t${space.state || ""}\t${money}\t${space.listingUrl || ""}`;
  });
  const listingHeader = listingHasDiscount
    ? "Option\tLocation\tCity\tState\t11-month Pricing (INR)\tDiscount (INR)\tGST (INR)\tTotal Payable (with 18% GST)\tVirtual Office Link"
    : "Option\tLocation\tCity\tState\t11-month Pricing (INR)\tGST (INR)\tTotal Payable (with 18% GST)\tVirtual Office Link";
  const listingSubtotal = spaces.reduce(
    (sum, space) => sum + linePayable(space.plans[0]?.price ?? 0, discounts?.[space.id]),
    0,
  );
  const caSubtotal = caSource.reduce((sum, service) => sum + linePayable(service.price, discounts?.[service.id]), 0);
  const totals = showTotals
    ? caSource.length
      ? [
          `Listing(A)\t${formatInrNumber(listingSubtotal)}`,
          `Ca services (B)\t${formatInrNumber(caSubtotal)}`,
          `Total payable (A+B)\t${formatInrNumber(listingSubtotal + caSubtotal)}`,
        ]
      : [`Total payable\t${formatInrNumber(listingSubtotal)}`]
    : [];

  if (copy.letterHtml) {
    const letter = splitLetter(copy.letterHtml);
    return [
      greeting,
      "",
      letterPlain(letter.before),
      "",
      `Options & Pricing for Virtual Office${stateName ? ` (${stateName})` : ""}`,
      voPlanLabel(planKind),
      listingHeader,
      ...options,
      ...(caRows.length
        ? ["", "Optional Service - CA (one-time cost)", ...caRows]
        : []),
      "",
      ...totals,
      "",
      letterPlain(letter.after),
    ].join("\n");
  }

  return [
    greeting,
    "",
    copy.intro,
    "",
    "Why Choose Us?",
    ...copy.whyChooseUs.map((i) => `✅ ${i}`),
    "",
    "Our Brand Promises",
    ...copy.promises.map((i) => `${i.title}: ${i.body}`),
    "",
    `Options & Pricing for Virtual Office${stateName ? ` (${stateName})` : ""}`,
    `${voPlanLabel(planKind)} · ${copy.pricingNote}`,
    listingHeader,
    ...options,
    ...(caRows.length
      ? [
          "",
          "Optional Service - CA (one-time cost)",
          "We have our in-house specialized CA team to assist with your registration service.",
          ...caRows,
        ]
      : []),
    "",
    ...totals,
    "",
    "Virtual Office Address can be used for the following purposes:",
    ...copy.uses,
    "",
    copy.payNote,
    copy.bankNote,
    `Payment link: ${copy.bank.paymentLink}`,
    `A/c Name: ${copy.bank.name}`,
    `A/c No: ${copy.bank.account}`,
    `A/c Type: ${copy.bank.type}`,
    `IFSC: ${copy.bank.ifsc}`,
    copy.closing,
  ].join("\n");
}
