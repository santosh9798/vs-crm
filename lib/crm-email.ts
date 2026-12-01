/** Shared HTML shell for CRM welcome / follow-up emails (matches quotation brand). */

import { QUOTATION_LOGO } from "@/lib/quotation-copy";

const FONT = "Arial,Helvetica,sans-serif";
const NAVY = "#102833";
const GREEN = "#0f6e56";
const INK = "#1c2421";
const MUTED = "#5e6a66";
const LINE = "#e6e8ec";
const SOFT = "#f6f7f8";
const PAGE = "#eef0f3";

export function escHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => vars[key] ?? "");
}

/** Drop trailing sign-off lines; signature is rendered in the card. */
function stripSignOff(body: string) {
  const lines = body.replace(/\r\n/g, "\n").trimEnd().split("\n");
  while (lines.length) {
    const last = lines[lines.length - 1].trim();
    if (!last) {
      lines.pop();
      continue;
    }
    if (
      /^[—–\-]\s*/.test(last) ||
      /^warm regards[,.]?$/i.test(last) ||
      /^best regards[,.]?$/i.test(last) ||
      /^regards[,.]?$/i.test(last) ||
      /^thanks[,.]?$/i.test(last) ||
      /^thank you[,.]?$/i.test(last)
    ) {
      lines.pop();
      continue;
    }
    break;
  }
  return lines.join("\n").trim();
}

function bodyToParagraphs(body: string) {
  return stripSignOff(body)
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.7;color:${INK}">${escHtml(block).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
}

export function crmEmailEyebrow(templateId: string) {
  if (templateId === "et_sf_welcome" || templateId === "et_new") return "Welcome";
  if (templateId === "et_quote") return "Quotation";
  if (templateId.startsWith("et_sf_") || templateId.startsWith("et_qf_")) return "Follow-up";
  return "Message";
}

export function buildCrmEmailHtml({
  body,
  companyName,
  salespersonName,
  salespersonPhone,
  eyebrow = "Message",
  preheader,
}: {
  body: string;
  companyName: string;
  salespersonName?: string;
  salespersonPhone?: string;
  eyebrow?: string;
  preheader?: string;
}) {
  const paragraphs = bodyToParagraphs(body) ||
    `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.7;color:${INK}"> </p>`;
  const preview = preheader || stripSignOff(body).replace(/\s+/g, " ").slice(0, 120);
  const contactBits = [salespersonName?.trim(), salespersonPhone?.trim()].filter(Boolean);
  const signature = contactBits.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;border:1px solid ${LINE};border-radius:8px;background:${SOFT}">
        <tr>
          <td style="padding:14px 16px">
            <p style="margin:0;font-family:${FONT};font-size:10px;letter-spacing:0.7px;text-transform:uppercase;color:${MUTED}">Your advisor</p>
            <p style="margin:4px 0 0;font-family:${FONT};font-size:15px;font-weight:700;color:${NAVY}">${escHtml(salespersonName || "")}</p>
            ${
              salespersonPhone?.trim()
                ? `<p style="margin:4px 0 0;font-family:${FONT};font-size:13px;color:${MUTED}">${escHtml(salespersonPhone)}</p>`
                : ""
            }
          </td>
        </tr>
      </table>`
    : "";

  const card = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE}">
  <tr>
    <td align="center" style="padding:28px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid ${LINE};border-radius:12px;overflow:hidden">
        <tr>
          <td style="height:4px;background:${GREEN};font-size:0;line-height:0">&nbsp;</td>
        </tr>
        <tr>
          <td style="padding:22px 28px 18px;border-bottom:1px solid ${LINE}">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td valign="middle">
                  <img src="${QUOTATION_LOGO}" alt="${escHtml(companyName)}" width="132" style="display:block;border:0;outline:none;text-decoration:none;max-width:132px;height:auto" />
                </td>
                <td align="right" valign="middle">
                  <p style="margin:0;font-family:${FONT};font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:${MUTED}">${escHtml(eyebrow)}</p>
                  <p style="margin:4px 0 0;font-family:${FONT};font-size:15px;font-weight:700;color:${NAVY}">${escHtml(companyName)}</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:26px 28px 8px">
            ${paragraphs}
            ${signature}
          </td>
        </tr>
        <tr>
          <td style="padding:18px 28px 22px;border-top:1px solid ${LINE};background:${SOFT}">
            <p style="margin:0;font-family:${FONT};font-size:12px;color:${NAVY}">${escHtml(companyName)} · Virtual office addresses across India</p>
            <p style="margin:4px 0 0;font-family:${FONT};font-size:11px;line-height:1.5;color:${MUTED}">Reply to this email anytime — your message reaches your advisor directly.</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escHtml(companyName)}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE}">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${escHtml(preview)}</div>
  ${card}
</body>
</html>`;
}

export function renderCrmTemplateEmail({
  templateId,
  subject,
  body,
  vars,
}: {
  templateId: string;
  subject: string;
  body: string;
  vars: Record<string, string>;
}) {
  const filledBody = fill(body, vars);
  const filledSubject = fill(subject, vars);
  const html = buildCrmEmailHtml({
    body: filledBody,
    companyName: vars.company_name || "VOspaces",
    salespersonName: vars.salesperson_name,
    salespersonPhone: vars.salesperson_phone,
    eyebrow: crmEmailEyebrow(templateId),
    preheader: filledSubject,
  });
  return { subject: filledSubject, text: filledBody, html };
}
