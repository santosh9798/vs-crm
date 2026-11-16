import type { QuotationCopy } from "@/lib/quotation-copy";

const SLOT = '<div data-quote-slot="listings"></div>';
const ALLOWED = new Set(["p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li", "h2", "h3", "a"]);

function escapeText(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

export function sanitizeLetterHtml(html: string) {
  const token = "\u0000LISTINGS\u0000";
  let out = html
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[^>]*\/?\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  out = out.replace(/<div[^>]*data-quote-slot=["']listings["'][^>]*>[\s\S]*?<\/div>/gi, token);
  out = out.replace(/<div[^>]*>/gi, "<p>").replace(/<\/div>/gi, "</p>");
  out = out.replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (full, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED.has(tag)) return "";
    if (full.startsWith("</")) return `</${tag}>`;
    if (tag === "br") return "<br>";
    if (tag === "a") {
      const href = rawAttrs.match(/href\s*=\s*["']([^"']+)["']/i)?.[1] ?? "";
      if (!/^https?:\/\//i.test(href) && !/^mailto:/i.test(href)) return "";
      return `<a href="${escapeAttr(href)}">`;
    }
    return `<${tag}>`;
  });
  const hadSlot = out.includes(token);
  out = out.replaceAll(token, SLOT);
  if (!hadSlot) out += SLOT;
  let seen = false;
  out = out.replaceAll(SLOT, () => {
    if (seen) return "";
    seen = true;
    return SLOT;
  });
  return out;
}

export function splitLetter(html: string) {
  const clean = sanitizeLetterHtml(html);
  const index = clean.indexOf(SLOT);
  if (index < 0) return { before: clean, after: "" };
  return { before: clean.slice(0, index), after: clean.slice(index + SLOT.length) };
}

export function paymentLinkFromLetter(html: string, fallback: string) {
  const match = html.match(/href="(https:\/\/payments\.cashfree\.com[^"]*)"/i);
  return match?.[1] || fallback;
}

export function letterPlain(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h2|h3|li|ul|ol)>/gi, "\n")
    .replace(/<li>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function letterHtmlFromCopy(copy: QuotationCopy) {
  const paragraph = (text: string) => `<p>${escapeText(text).replace(/\n/g, "<br>")}</p>`;
  const items = (rows: string[]) => `<ul>${rows.map((row) => `<li>${escapeText(row)}</li>`).join("")}</ul>`;
  return [
    paragraph(copy.intro),
    "<h2>Why Choose Us?</h2>",
    items(copy.whyChooseUs),
    "<h2>Our Brand Promises</h2>",
    `<ul>${copy.promises.map((item) => `<li><strong>${escapeText(item.title)}:</strong> ${escapeText(item.body)}</li>`).join("")}</ul>`,
    paragraph(copy.pricingNote),
    SLOT,
    "<h2>Virtual Office Address can be used for the following purposes:</h2>",
    items(copy.uses),
    "<h2>Booking</h2>",
    paragraph(copy.payNote),
    paragraph(copy.bankNote),
    `<p><a href="${escapeAttr(copy.bank.paymentLink)}">${escapeText(copy.bank.paymentLink)}</a></p>`,
    `<p>A/c Name: ${escapeText(copy.bank.name)}<br>A/c No: ${escapeText(copy.bank.account)}<br>A/c Type: ${escapeText(copy.bank.type)}<br>IFSC: ${escapeText(copy.bank.ifsc)}</p>`,
    copy.closing ? paragraph(copy.closing) : "",
  ].join("");
}
