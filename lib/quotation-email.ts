import { caServicesFromItems } from "@/lib/quotation-ca";
import { QUOTATION_LOGO, defaultQuotationCopy, type QuotationCaService, type QuotationCopy } from "@/lib/quotation-copy";
import { voPlanLabel, type VoPlanKind } from "@/lib/catalog";
import { formatInrNumber, gstOf } from "@/lib/format";
import { appliedDiscount, linePayable } from "@/lib/quotation-discount";
import { paymentLinkFromLetter, splitLetter } from "@/lib/quotation-letter";
import { quotationPlainText } from "@/lib/quotation-text";
import { spacesFromItems, type QuoteOptions } from "@/lib/quotation-view";
import type { QuotationItem } from "@/lib/types";

const FONT = "Arial,Helvetica,sans-serif";
const NAVY = "#102833";
const GREEN = "#0f6e56";
const INK = "#1c2421";
const MUTED = "#5e6a66";
const LINE = "#e6e8ec";
const SOFT = "#f6f7f8";
const PAGE = "#eef0f3";
const LOGO = QUOTATION_LOGO;

function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => vars[key] ?? "");
}

function introHtml(body: string) {
  return body
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 12px;font-family:${FONT};font-size:14px;line-height:1.6;color:${INK}">${esc(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function heading(text: string) {
  return `<h2 style="margin:32px 0 12px;font-family:${FONT};font-size:18px;line-height:1.3;color:${NAVY};font-weight:700">${esc(text)}</h2>`;
}

function para(text: string) {
  return `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.7;color:${INK}">${text}</p>`;
}

function emailLetter(fragment: string) {
  return fragment
    .replace(/<h2>/g, `<h2 style="margin:28px 0 10px;font-family:${FONT};font-size:16px;line-height:1.3;color:${NAVY};font-weight:700">`)
    .replace(/<h3>/g, `<h3 style="margin:22px 0 8px;font-family:${FONT};font-size:15px;line-height:1.3;color:${NAVY};font-weight:700">`)
    .replace(/<p>/g, `<p style="margin:0 0 12px;font-family:${FONT};font-size:14px;line-height:1.6;color:${INK}">`)
    .replace(/<ul>/g, `<ul style="margin:0 0 14px;padding-left:18px">`)
    .replace(/<ol>/g, `<ol style="margin:0 0 14px;padding-left:18px">`)
    .replace(/<li>/g, `<li style="margin:0 0 6px;font-family:${FONT};font-size:14px;line-height:1.5;color:${INK}">`)
    .replace(/<a /g, `<a style="color:${GREEN}" `);
}

function payButton(href: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="right">
    <tr>
      <td bgcolor="${GREEN}" style="border-radius:4px;background:${GREEN}">
        <a href="${esc(href)}" style="display:inline-block;padding:8px 12px;font-family:${FONT};font-size:12px;font-weight:700;line-height:14px;color:#ffffff;text-decoration:none">Pay now</a>
      </td>
    </tr>
  </table>`;
}

type QuoteSpace = { id?: string; location?: string; name: string; city?: string; state?: string; listingUrl?: string; plans: { price: number }[] };

function headCell(label: string, align: "left" | "right" = "left", width?: string) {
  return `<td bgcolor="${NAVY}" align="${align}"${width ? ` width="${width}"` : ""} style="padding:9px 10px;font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;color:#d7e3df;background:${NAVY}">${label}</td>`;
}

function pricingTable(spaces: QuoteSpace[], paymentLink: string, discounts?: Record<string, number>, showTotals = true, subtotalLabel = "Subtotal") {
  const rows = spaces.map((space, index) => {
    const price = space.plans[0]?.price ?? 0;
    const discount = appliedDiscount(price, space.id ? discounts?.[space.id] : 0);
    const payable = linePayable(price, space.id ? discounts?.[space.id] : 0);
    const gst = gstOf(price - discount);
    const place = [space.city, space.state].filter(Boolean).join(", ") || "—";
    const bg = index % 2 === 0 ? "#ffffff" : "#f7f8fa";
    const listing = space.listingUrl
      ? `<a href="${esc(space.listingUrl)}" style="font-family:${FONT};font-size:11px;color:${GREEN};text-decoration:none">View listing</a>`
      : "";
    return { payable, gst, html: `<tr>
      <td bgcolor="${bg}" valign="top" style="padding:11px 10px;border-bottom:1px solid ${LINE};font-family:${FONT};font-size:12px;color:${MUTED}">${index + 1}</td>
      <td bgcolor="${bg}" valign="top" style="padding:11px 10px;border-bottom:1px solid ${LINE}">
        <p style="margin:0;font-family:${FONT};font-size:13px;font-weight:700;line-height:1.35;color:${NAVY}">${esc(space.location || space.name)}</p>
        <p style="margin:2px 0 0;font-family:${FONT};font-size:12px;line-height:1.35;color:${MUTED}">${esc(place)}</p>
        ${listing}
      </td>
      <td bgcolor="${bg}" valign="middle" align="right" style="padding:11px 10px;border-bottom:1px solid ${LINE};font-family:${FONT};font-size:13px;color:${INK};white-space:nowrap">₹${formatInrNumber(price)}${discount ? `<br><span style="font-size:11px;color:#8a5a12">Discount ₹${formatInrNumber(discount)}</span>` : ""}</td>
      <td bgcolor="${bg}" valign="middle" align="right" style="padding:11px 10px;border-bottom:1px solid ${LINE};font-family:${FONT};font-size:13px;color:${INK};white-space:nowrap">₹${formatInrNumber(gst)}</td>
      <td bgcolor="${bg}" valign="middle" align="right" style="padding:11px 10px;border-bottom:1px solid ${LINE};font-family:${FONT};font-size:13px;font-weight:700;color:${NAVY};white-space:nowrap">₹${formatInrNumber(payable)}</td>
      <td bgcolor="${bg}" valign="middle" align="right" style="padding:8px 10px;border-bottom:1px solid ${LINE};white-space:nowrap">${payButton(paymentLink)}</td>
    </tr>` };
  });
  const subtotal = rows.reduce((sum, row) => sum + row.payable, 0);
  const gstTotal = rows.reduce((sum, row) => sum + row.gst, 0);
  const body = rows.map((row) => row.html).join("");

  return {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-collapse:collapse">
    <tr>
      ${headCell("#", "left", "28")}
      ${headCell("Location")}
      ${headCell("11 months", "right", "88")}
      ${headCell("GST", "right", "72")}
      ${headCell("Payable", "right", "96")}
      ${headCell("Pay", "right", "96")}
    </tr>
    ${body}
    ${showTotals ? `<tr>
      <td colspan="3" bgcolor="${SOFT}" align="right" style="padding:10px;border-top:1px solid ${LINE};font-family:${FONT};font-size:12px;font-weight:700;color:${NAVY}">${esc(subtotalLabel)}</td>
      <td bgcolor="${SOFT}" align="right" style="padding:10px;border-top:1px solid ${LINE};font-family:${FONT};font-size:13px;font-weight:700;color:${NAVY};white-space:nowrap">₹${formatInrNumber(gstTotal)}</td>
      <td bgcolor="${SOFT}" align="right" style="padding:10px;border-top:1px solid ${LINE};font-family:${FONT};font-size:13px;font-weight:700;color:${NAVY};white-space:nowrap">₹${formatInrNumber(subtotal)}</td>
      <td bgcolor="${SOFT}" style="border-top:1px solid ${LINE}"></td>
    </tr>` : ""}
  </table>`,
    subtotal,
  };
}

function caTable(rows: { id: string; name: string; description: string; price: number; discount: number }[], showTotals = true) {
  const priced = rows.map((service) => {
    const payable = linePayable(service.price, service.discount);
    return { ...service, payable, gst: gstOf(service.price - service.discount) };
  });
  const subtotal = priced.reduce((sum, service) => sum + service.payable, 0);
  const gstTotal = priced.reduce((sum, service) => sum + service.gst, 0);
  const body = priced.map((service, index) => {
    const bg = index % 2 === 0 ? "#ffffff" : "#f7f8fa";
    return `<tr>
      <td bgcolor="${bg}" valign="top" style="padding:10px;border-bottom:1px solid ${LINE}">
        <p style="margin:0;font-family:${FONT};font-size:13px;font-weight:700;color:${NAVY}">${esc(service.name)}</p>
        <p style="margin:3px 0 0;font-family:${FONT};font-size:12px;line-height:1.45;color:${MUTED}">${esc(service.description)}</p>
      </td>
      <td bgcolor="${bg}" valign="middle" align="right" style="padding:10px;border-bottom:1px solid ${LINE};font-family:${FONT};font-size:13px;color:${INK};white-space:nowrap">₹${formatInrNumber(service.price)}${service.discount ? `<br><span style="font-size:11px;color:#8a5a12">Discount ₹${formatInrNumber(service.discount)}</span>` : ""}</td>
      <td bgcolor="${bg}" valign="middle" align="right" style="padding:10px;border-bottom:1px solid ${LINE};font-family:${FONT};font-size:13px;color:${INK};white-space:nowrap">₹${formatInrNumber(service.gst)}</td>
      <td bgcolor="${bg}" valign="middle" align="right" style="padding:10px;border-bottom:1px solid ${LINE};font-family:${FONT};font-size:13px;font-weight:700;color:${NAVY};white-space:nowrap">₹${formatInrNumber(service.payable)}</td>
    </tr>`;
  }).join("");
  return {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-collapse:collapse">
    <tr>
      ${headCell("Service")}
      ${headCell("Fee", "right", "88")}
      ${headCell("GST", "right", "72")}
      ${headCell("Payable", "right", "96")}
    </tr>
    ${body}
    ${showTotals ? `<tr>
      <td colspan="2" bgcolor="${SOFT}" align="right" style="padding:10px;border-top:1px solid ${LINE};font-family:${FONT};font-size:12px;font-weight:700;color:${NAVY}">Subtotal (B)</td>
      <td bgcolor="${SOFT}" align="right" style="padding:10px;border-top:1px solid ${LINE};font-family:${FONT};font-size:13px;font-weight:700;color:${NAVY};white-space:nowrap">₹${formatInrNumber(gstTotal)}</td>
      <td bgcolor="${SOFT}" align="right" style="padding:10px;border-top:1px solid ${LINE};font-family:${FONT};font-size:13px;font-weight:700;color:${NAVY};white-space:nowrap">₹${formatInrNumber(subtotal)}</td>
    </tr>` : ""}
  </table>`,
    subtotal,
  };
}

function billSummary(listingSubtotal: number, caSubtotal: number, split: boolean) {
  const rows = split
    ? `<tr>
      <td style="padding:4px 12px 4px 0;font-family:${FONT};font-size:13px;color:${MUTED}">Listing(A)</td>
      <td align="right" style="padding:4px 0;font-family:${FONT};font-size:13px;color:${INK}">₹${formatInrNumber(listingSubtotal)}</td>
    </tr>
    <tr>
      <td style="padding:4px 12px 4px 0;font-family:${FONT};font-size:13px;color:${MUTED}">Ca services (B)</td>
      <td align="right" style="padding:4px 0;font-family:${FONT};font-size:13px;color:${INK}">₹${formatInrNumber(caSubtotal)}</td>
    </tr>
    <tr>
      <td style="padding:8px 12px 0 0;border-top:2px solid ${NAVY};font-family:${FONT};font-size:14px;font-weight:700;color:${NAVY}">Total payable (A+B)</td>
      <td align="right" style="padding:8px 0 0;border-top:2px solid ${NAVY};font-family:${FONT};font-size:16px;font-weight:700;color:${NAVY}">₹${formatInrNumber(listingSubtotal + caSubtotal)}</td>
    </tr>`
    : `<tr>
      <td style="padding:8px 12px 0 0;font-family:${FONT};font-size:14px;font-weight:700;color:${NAVY}">Total payable</td>
      <td align="right" style="padding:8px 0 0;font-family:${FONT};font-size:16px;font-weight:700;color:${NAVY}">₹${formatInrNumber(listingSubtotal)}</td>
    </tr>`;
  return `<table role="presentation" align="right" cellpadding="0" cellspacing="0" style="margin-top:14px">${rows}</table>`;
}

export function quotationEmailCardHtml({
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
  opening = "",
  signatureName = "",
  signaturePhone = "",
  companyName = "VOspaces",
  forceLetter = false,
}: {
  leadName: string;
  stateName: string;
  spaces: QuoteSpace[];
  planKind: VoPlanKind;
  caIds: string[];
  includeCa?: boolean;
  discounts?: Record<string, number>;
  showTotals?: boolean;
  copy?: QuotationCopy;
  caServices?: QuotationCaService[];
  opening?: string;
  signatureName?: string;
  signaturePhone?: string;
  companyName?: string;
  forceLetter?: boolean;
}) {
  const showCa = includeCa !== false;
  const catalog = caServices?.length ? caServices : copy.caServices;
  const cas = showCa ? catalog.filter((service) => caIds.includes(service.id)) : [];
  const caRows = cas.length ? cas : showCa ? catalog : [];
  const useLetter = forceLetter || Boolean(copy.letterHtml);
  const letter = useLetter ? splitLetter(copy.letterHtml || "") : null;
  const payLink = letter ? paymentLinkFromLetter(copy.letterHtml ?? "", copy.bank.paymentLink) : copy.bank.paymentLink;
  const listingTable = spaces.length ? pricingTable(spaces, payLink, discounts, showTotals, caRows.length ? "Subtotal (A)" : "Subtotal") : null;
  const listings = listingTable?.html ?? para("Location options will appear here once they are added to this quotation.");
  const caBuilt = caRows.length
    ? caTable(caRows.map((service) => ({
        id: service.id,
        name: service.name,
        description: service.description,
        price: service.price,
        discount: appliedDiscount(service.price, discounts?.[service.id]),
      })), showTotals)
    : null;
  const caBlock = caBuilt
    ? `${heading("Optional CA services")}
      ${para(`<span style="color:${MUTED};font-size:13px">One-time fees, separate from the virtual office. Payable amount includes 18% GST.</span>`)}
      ${caBuilt.html}`
    : "";
  const bill = showTotals
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="right">${billSummary(listingTable?.subtotal ?? 0, caBuilt?.subtotal ?? 0, Boolean(caBuilt))}</td></tr></table>`
    : "";
  const coverage = stateName ? esc(stateName) : "India";
  const plan = esc(voPlanLabel(planKind));
  const greeting = leadName ? `Dear ${leadName},` : "Dear Sir or Madam,";
  const openingHtml = opening.trim() ? introHtml(opening.trim()) : para(greeting);
  const beforeRegion = `<div data-quote-region="before">${letter ? emailLetter(letter.before) : ""}</div>`;
  const afterRegion = `<div data-quote-region="after">${letter ? emailLetter(letter.after) : ""}</div>`;

  const useCells = copy.uses.map(
    (item) => `<td width="50%" valign="top" style="padding:0 12px 8px 0;font-family:${FONT};font-size:12px;line-height:1.45;color:${INK}">${esc(item)}</td>`,
  );
  const useRows: string[] = [];
  for (let i = 0; i < useCells.length; i += 2) {
    useRows.push(`<tr>${useCells[i]}${useCells[i + 1] ?? "<td></td>"}</tr>`);
  }
  const assurances = copy.whyChooseUs.map((item) => {
    const idx = item.indexOf(": ");
    const title = idx === -1 ? item : item.slice(0, idx);
    const body = idx === -1 ? "" : item.slice(idx + 2);
    return `<tr>
      <td valign="top" width="8" style="padding:0 0 8px;font-family:${FONT};font-size:12px;color:${GREEN}">•</td>
      <td style="padding:0 0 8px 8px;font-family:${FONT};font-size:12px;line-height:1.45;color:${INK}"><strong>${esc(title)}</strong>${body ? ` <span style="color:${MUTED}">${esc(body)}</span>` : ""}</td>
    </tr>`;
  }).join("");
  const signature = signatureName && !opening.includes(signatureName)
    ? `<p style="margin:18px 0 0;font-family:${FONT};font-size:13px;line-height:1.5;color:${NAVY}"><strong>${esc(signatureName)}</strong>${signaturePhone ? `<br>${esc(signaturePhone)}` : ""}<br><span style="color:${MUTED}">${esc(companyName || "VOspaces")}</span></p>`
    : "";
  const body = letter
    ? `${openingHtml}
      ${beforeRegion}
      ${heading("Location options")}
      ${listings}
      ${caBlock}
      ${bill}
      ${afterRegion}
      ${signature}`
    : `${openingHtml}
      ${copy.intro ? introHtml(copy.intro) : ""}
      ${copy.payNote ? introHtml(copy.payNote) : ""}
      ${heading("Location options")}
      ${listings}
      ${copy.pricingNote ? `<p style="margin:8px 0 0;font-family:${FONT};font-size:12px;line-height:1.5;color:${MUTED}">${esc(copy.pricingNote)}</p>` : ""}
      ${caBlock}
      ${bill}
      ${heading("The address can be used for")}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${useRows.join("")}</table>
      ${heading("Other ways to pay")}
      ${copy.bankNote ? introHtml(copy.bankNote) : ""}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE}">
        <tr>
          <td width="50%" style="padding:10px 12px;border-bottom:1px solid ${LINE};border-right:1px solid ${LINE};font-family:${FONT};font-size:12px;color:${MUTED}">Account name<br><strong style="color:${INK}">${esc(copy.bank.name)}</strong></td>
          <td width="50%" style="padding:10px 12px;border-bottom:1px solid ${LINE};font-family:${FONT};font-size:12px;color:${MUTED}">Account number<br><strong style="color:${INK}">${esc(copy.bank.account)}</strong></td>
        </tr>
        <tr>
          <td style="padding:10px 12px;border-right:1px solid ${LINE};font-family:${FONT};font-size:12px;color:${MUTED}">Account type<br><strong style="color:${INK}">${esc(copy.bank.type)}</strong></td>
          <td style="padding:10px 12px;font-family:${FONT};font-size:12px;color:${MUTED}">IFSC<br><strong style="color:${INK}">${esc(copy.bank.ifsc)}</strong></td>
        </tr>
      </table>
      ${heading("Why companies choose VOspaces")}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${assurances}</table>
      <p style="margin:16px 0 0;font-family:${FONT};font-size:13px;line-height:1.6;color:${INK}">${copy.promises.map((item) => `<strong>${esc(item.title)}.</strong> ${esc(item.body)}`).join(" ")}</p>
      ${signature}`;

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE}">
    <tr>
      <td align="center" style="padding:24px 12px">
        <table role="presentation" width="680" cellpadding="0" cellspacing="0" style="width:100%;max-width:680px;background:#ffffff;border:1px solid ${LINE};border-radius:8px;overflow:hidden">
          <tr>
            <td style="height:4px;background:${GREEN};font-size:0;line-height:4px">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:22px 28px 8px">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td valign="middle"><img src="${LOGO}" alt="VOspaces" width="160" height="35" style="display:block;border:0;outline:none;text-decoration:none;width:160px;height:35px"></td>
                  <td align="right" valign="middle">
                    <p style="margin:0;font-family:${FONT};font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:${MUTED}">Quotation</p>
                    <p style="margin:4px 0 0;font-family:${FONT};font-size:16px;font-weight:700;color:${NAVY}">Virtual office</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 0;background:${SOFT}">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="34%" valign="top" style="padding:12px 8px 14px 0">
                    <p style="margin:0;font-family:${FONT};font-size:10px;letter-spacing:0.6px;text-transform:uppercase;color:${MUTED}">Prepared for</p>
                    <p style="margin:3px 0 0;font-family:${FONT};font-size:14px;font-weight:700;color:${NAVY}">${esc(leadName || "Client")}</p>
                  </td>
                  <td width="33%" valign="top" style="padding:12px 8px 14px">
                    <p style="margin:0;font-family:${FONT};font-size:10px;letter-spacing:0.6px;text-transform:uppercase;color:${MUTED}">Plan</p>
                    <p style="margin:3px 0 0;font-family:${FONT};font-size:14px;font-weight:700;color:${NAVY}">${plan}</p>
                  </td>
                  <td width="33%" valign="top" style="padding:12px 0 14px 8px">
                    <p style="margin:0;font-family:${FONT};font-size:10px;letter-spacing:0.6px;text-transform:uppercase;color:${MUTED}">Coverage</p>
                    <p style="margin:3px 0 0;font-family:${FONT};font-size:14px;font-weight:700;color:${NAVY}">${coverage}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px 32px">
              ${body}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;border-top:1px solid ${LINE};background:${SOFT}">
              <p style="margin:0;font-family:${FONT};font-size:12px;color:${NAVY}">VOspaces · Virtual office addresses across India</p>
              ${!letter && copy.closing ? `<p style="margin:4px 0 0;font-family:${FONT};font-size:12px;color:${MUTED}">${esc(copy.closing)}</p>` : ""}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>`;
}

export function buildQuotationEmail({
  templateSubject,
  templateBody,
  vars,
  leadName,
  items,
  options,
  copy = defaultQuotationCopy(),
}: {
  templateSubject: string;
  templateBody: string;
  vars: Record<string, string>;
  leadName: string;
  items: QuotationItem[];
  options: QuoteOptions;
  copy?: QuotationCopy;
}) {
  const spaces = spacesFromItems(items);
  const caIds = items.filter((item) => item.kind === "ca").map((item) => item.spaceId || item.id);
  const storedCa = caServicesFromItems(items);
  const filledBody = fill(templateBody, vars).trim();
  const card = quotationEmailCardHtml({
    leadName,
    stateName: options.stateName,
    spaces,
    planKind: options.planKind,
    caIds,
    includeCa: options.includeCa,
    discounts: options.discounts,
    showTotals: options.showTotals,
    copy,
    caServices: storedCa,
    opening: filledBody,
    signatureName: vars.salesperson_name,
    signaturePhone: vars.salesperson_phone,
    companyName: vars.company_name,
  });
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(fill(templateSubject, vars))}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE}">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">Your VOspaces quotation is ready. Each location includes a Pay now button for Cashfree.</div>
  ${card}
</body>
</html>`;

  const text = `${fill(templateBody, vars)}\n\n${quotationPlainText({
    leadName,
    stateName: options.stateName,
    spaces,
    planKind: options.planKind,
    caIds,
    includeCa: options.includeCa,
    discounts: options.discounts,
    showTotals: options.showTotals,
    copy,
    caServices: storedCa,
  })}`;

  return {
    subject: fill(templateSubject, vars),
    html,
    text,
  };
}
