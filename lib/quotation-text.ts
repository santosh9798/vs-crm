import { defaultQuotationCopy, type QuotationCopy } from "@/lib/quotation-copy";
import { letterPlain, splitLetter } from "@/lib/quotation-letter";
import { voPlanLabel, type VoPlanKind } from "@/lib/catalog";
import { formatInrNumber, withGst } from "@/lib/format";
import type { CatalogSpace } from "@/lib/types";

export function quotationPlainText({
  leadName,
  stateName,
  spaces,
  planKind,
  caIds,
  includeCa,
  copy = defaultQuotationCopy(),
}: {
  leadName?: string;
  stateName: string;
  spaces: CatalogSpace[];
  planKind: VoPlanKind;
  caIds: string[];
  includeCa?: boolean;
  copy?: QuotationCopy;
}) {
  const greeting = leadName ? `Dear ${leadName},` : "Dear Sir,";
  const showCa = includeCa !== false;
  const selected = showCa ? copy.caServices.filter((s) => caIds.includes(s.id)) : [];
  const caRows = (selected.length ? selected : showCa ? copy.caServices : []).map(
    (s) => `${s.name}\t${formatInrNumber(s.price)}\t${formatInrNumber(withGst(s.price))}\nService Description: ${s.description}`,
  );
  const options = spaces.map((space, i) => {
    const price = space.plans[0]?.price ?? 0;
    return `${i + 1}\t${space.location || space.name}\t${space.city || ""}\t${space.state || ""}\t${formatInrNumber(price)}\t${formatInrNumber(withGst(price))}\t${space.listingUrl || ""}`;
  });

  if (copy.letterHtml) {
    const letter = splitLetter(copy.letterHtml);
    return [
      greeting,
      "",
      letterPlain(letter.before),
      "",
      `Options & Pricing for Virtual Office${stateName ? ` (${stateName})` : ""}`,
      voPlanLabel(planKind),
      "Option\tLocation\tCity\tState\t11-month Pricing (INR)\tTotal Payable (with 18% GST)\tVirtual Office Link",
      ...options,
      ...(caRows.length
        ? ["", "Optional Service - CA (one-time cost)", ...caRows]
        : []),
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
    "Option\tLocation\tCity\tState\t11-month Pricing (INR)\tTotal Payable (with 18% GST)\tVirtual Office Link",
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
