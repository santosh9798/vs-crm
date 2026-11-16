"use client";

import type { ReactNode } from "react";
import { QUOTATION_LOGO, defaultQuotationCopy, type QuotationCopy } from "@/lib/quotation-copy";
import { splitLetter } from "@/lib/quotation-letter";
import { formatInrNumber, withGst } from "@/lib/format";
import { voPlanLabel, type VoPlanKind } from "@/lib/catalog";
import type { CatalogSpace } from "@/lib/types";

export { quotationPlainText } from "@/lib/quotation-text";

const letterClass =
  "quotation-letter [&_h2]:mt-8 [&_h2]:text-base [&_h2]:font-semibold [&_p]:mt-4 [&_p]:whitespace-pre-wrap [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_a]:text-[var(--accent)] [&_a]:underline";

export function QuotationDocument({
  leadName,
  stateName,
  spaces,
  planKind,
  caIds,
  includeCa,
  copy = defaultQuotationCopy(),
  beforeSlot,
  afterSlot,
}: {
  leadName?: string;
  stateName: string;
  spaces: CatalogSpace[];
  planKind: VoPlanKind;
  caIds: string[];
  includeCa?: boolean;
  copy?: QuotationCopy;
  beforeSlot?: ReactNode;
  afterSlot?: ReactNode;
}) {
  const greeting = leadName ? `Dear ${leadName},` : "Dear Sir,";
  const showCa = includeCa !== false;
  const cas = showCa ? copy.caServices.filter((s) => caIds.includes(s.id)) : [];
  const caRows = cas.length ? cas : showCa ? copy.caServices : [];
  const letter = !beforeSlot && !afterSlot && copy.letterHtml ? splitLetter(copy.letterHtml) : null;
  const rich = Boolean(beforeSlot || afterSlot || letter);

  const listings = spaces.length === 0 ? (
    <p className="mt-3 text-sm text-[var(--muted)]">Select one or more locations to fill this table.</p>
  ) : (
    <div className="mt-3 overflow-auto">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <thead>
          <tr className="bg-[#14323f] text-left text-white">
            <th className="px-2 py-2 font-medium">Option</th>
            <th className="px-2 py-2 font-medium">Location</th>
            <th className="px-2 py-2 font-medium">City</th>
            <th className="px-2 py-2 font-medium">State</th>
            <th className="px-2 py-2 font-medium">11-month Pricing (INR)</th>
            <th className="px-2 py-2 font-medium">Total Payable (with 18% GST)</th>
            <th className="px-2 py-2 font-medium">Virtual Office Link</th>
          </tr>
        </thead>
        <tbody>
          {spaces.map((space, i) => {
            const price = space.plans[0]?.price ?? 0;
            return (
              <tr key={space.id} className="border-b border-[var(--line)]">
                <td className="px-2 py-2">{i + 1}</td>
                <td className="px-2 py-2">{space.location || space.name}</td>
                <td className="px-2 py-2">{space.city || "—"}</td>
                <td className="px-2 py-2">{space.state || "—"}</td>
                <td className="px-2 py-2">{formatInrNumber(price)}</td>
                <td className="px-2 py-2 font-medium">{formatInrNumber(withGst(price))}</td>
                <td className="px-2 py-2">
                  {space.listingUrl ? (
                    <a className="break-all text-[var(--accent)] underline" href={space.listingUrl} target="_blank" rel="noreferrer">
                      {space.listingUrl}
                    </a>
                  ) : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const caTable = caRows.length > 0 ? (
    <>
      <h2 className="mt-8 text-base font-semibold">Optional Service - CA (one-time cost)</h2>
      <p className="mt-1">We have our in-house specialized CA team to assist with your registration service.</p>
      <div className="mt-3 overflow-auto">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <thead>
            <tr className="bg-[#14323f] text-left text-white">
              <th className="px-2 py-2 font-medium">Service (one-time)</th>
              <th className="px-2 py-2 font-medium">CA one-time cost</th>
              <th className="px-2 py-2 font-medium">Total Payable (with 18% GST)</th>
            </tr>
          </thead>
          <tbody>
            {caRows.map((s) => (
              <tr key={s.id} className="border-b border-[var(--line)] align-top">
                <td className="px-2 py-2">
                  <div className="font-medium">{s.name}</div>
                  <div className="text-xs text-[var(--muted)]">Service Description: {s.description}</div>
                </td>
                <td className="px-2 py-2">{formatInrNumber(s.price)}</td>
                <td className="px-2 py-2 font-medium">{formatInrNumber(withGst(s.price))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  ) : null;

  return (
    <article className="quotation-doc mx-auto max-w-4xl bg-white px-6 py-8 text-[15px] leading-relaxed text-[#1a1f1c] sm:px-10">
      <img src={QUOTATION_LOGO} alt="VOspaces" width={160} height={35} className="h-[35px] w-40" />
      <p className="mt-6">{greeting}</p>
      {rich ? (
        <>
          {beforeSlot ?? <div className={letterClass} dangerouslySetInnerHTML={{ __html: letter?.before ?? "" }} />}
          <h2 className="mt-8 text-base font-semibold">
            Options &amp; Pricing for Virtual Office{stateName ? ` (${stateName})` : ""}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{voPlanLabel(planKind)}</p>
          {listings}
          {caTable}
          {afterSlot ?? <div className={letterClass} dangerouslySetInnerHTML={{ __html: letter?.after ?? "" }} />}
        </>
      ) : (
        <>
          {copy.intro.split(/\n{2,}/).filter(Boolean).map((paragraph) => (
            <p key={paragraph} className="mt-4 whitespace-pre-wrap">{paragraph}</p>
          ))}
          <h2 className="mt-8 text-base font-semibold">Why Choose Us?</h2>
          <ul className="mt-2 space-y-1">
            {copy.whyChooseUs.map((item) => (
              <li key={item}>✅ {item}</li>
            ))}
          </ul>
          <h2 className="mt-8 text-base font-semibold">Our Brand Promises</h2>
          <ul className="mt-2 space-y-2">
            {copy.promises.map((item) => (
              <li key={`${item.title}-${item.body}`}>
                <strong>{item.title}:</strong> {item.body}
              </li>
            ))}
          </ul>
          <h2 className="mt-8 text-base font-semibold">
            Options &amp; Pricing for Virtual Office{stateName ? ` (${stateName})` : ""}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {voPlanLabel(planKind)} · {copy.pricingNote}
          </p>
          {listings}
          {caTable}
          <h2 className="mt-8 text-base font-semibold">Virtual Office Address can be used for the following purposes:</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {copy.uses.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <h2 className="mt-8 text-base font-semibold">Booking</h2>
          <p className="mt-2 whitespace-pre-wrap">{copy.payNote}</p>
          <p className="mt-2 whitespace-pre-wrap">{copy.bankNote}</p>
          <p className="mt-2">
            Payment link —{" "}
            <a className="text-[var(--accent)] underline" href={copy.bank.paymentLink} target="_blank" rel="noreferrer">{copy.bank.paymentLink}</a>
          </p>
          <div className="mt-2 text-sm">
            <p>A/c Name: {copy.bank.name}</p>
            <p>A/c No: {copy.bank.account}</p>
            <p>A/c Type: {copy.bank.type}</p>
            <p>IFSC: {copy.bank.ifsc}</p>
          </div>
          {copy.closing ? <p className="mt-6 whitespace-pre-wrap">{copy.closing}</p> : null}
        </>
      )}
    </article>
  );
}
