import { sanitizeLetterHtml } from "@/lib/quotation-letter";

export type QuotationPromise = { title: string; body: string };

export type QuotationCaService = {
  id: string;
  name: string;
  price: number;
  description: string;
};

export type QuotationBank = {
  name: string;
  account: string;
  type: string;
  ifsc: string;
  paymentLink: string;
};

export type QuotationCopy = {
  intro: string;
  whyChooseUs: string[];
  promises: QuotationPromise[];
  uses: string[];
  pricingNote: string;
  payNote: string;
  bankNote: string;
  closing: string;
  bank: QuotationBank;
  caServices: QuotationCaService[];
  letterHtml?: string;
};

export const DEFAULT_QUOTATION_COPY: QuotationCopy = {
  intro:
    "We are delighted to introduce VOspaces, your trusted partner for Virtual Office Solutions across India. We take pride in helping businesses establish a professional presence while optimizing costs.",
  whyChooseUs: [
    "Nationwide Presence: Offices in 100+ cities, covering 25 states and 8 union territories.",
    "Hassle-Free GST Registration: Seamless documentation and approvals at premium locations.",
    "Cost-Effective & Transparent: No hidden charges, only clear and affordable pricing.",
    "Dedicated Support: Personal account manager to assist you at every step.",
    "Flexible Refund Policy: 100% refund (except documentation charges) guarantee if registration is rejected.",
  ],
  promises: [
    { title: "Fully Vetted Documents", body: "We ensure compliance for GST, MCA, ROC, or any other regulatory requirements." },
    { title: "Quick Turnaround", body: "Get your documents ready in 3 working days." },
    { title: "Professional Support", body: "Expert assistance for GST verification and registration." },
    { title: "End-to-End Process", body: "From KYC to registration, we’ve got you covered!" },
  ],
  uses: [
    "For Registering a new business entity",
    "Shift Address of current business",
    "Use the address for opening a bank account",
    "Utilize address for GST registration",
    "On-site GST/Departmental Verification",
    "Client's company name board will be placed for GST and bank verification purpose",
    "Courier Receiving and Forwarding Services",
    "Use Professional Address for communication purpose on your website, visiting card and so on",
    "Meeting Room Access (At Additional cost)",
  ],
  pricingNote: "11-month pricing. Total payable includes 18% GST. Each row is an option — the client picks one location.",
  payNote: "Select Pay now on the location you want to book. On Cashfree, enter the payable amount shown in that row.",
  bankNote: "Bank transfer is available if you prefer not to pay online. Please share the payment reference with your account manager.",
  closing: "Reply to this email if you would like a revised quotation.",
  bank: {
    name: "VOspaces",
    account: "10213932198",
    type: "Current Account",
    ifsc: "IDFB0021413",
    paymentLink: "https://payments.cashfree.com/forms/VOspaces",
  },
  caServices: [
    {
      id: "ca_gst",
      name: "Only GST Registration",
      price: 2500,
      description: "Complete GST Registration support including replying to GST queries as well and reapplication (if needed)",
    },
    {
      id: "ca_incorp",
      name: "Company Incorporation (LLP/ PVT LTD /OPC)",
      price: 15000,
      description: "Company Name Approval Letter, COI letter, Pan, Tan, EPF ESIC, MOA, AOA, GST Registration, DIN, DSC (2 Directors)",
    },
  ],
};

export const CA_SERVICES = DEFAULT_QUOTATION_COPY.caServices;
export const WHY_CHOOSE_US = DEFAULT_QUOTATION_COPY.whyChooseUs;
export const BRAND_PROMISES = DEFAULT_QUOTATION_COPY.promises;
export const VO_USES = DEFAULT_QUOTATION_COPY.uses;
export const BANK = DEFAULT_QUOTATION_COPY.bank;

const LOGO_URL = "https://vospaces.com/images/logo.png";
export const QUOTATION_LOGO = LOGO_URL;

function lines(value: unknown, fallback: string[]) {
  if (!Array.isArray(value)) return [...fallback];
  return value.map((item) => String(item).trim()).filter(Boolean);
}

export function defaultQuotationCopy(): QuotationCopy {
  return normalizeQuotationCopy(DEFAULT_QUOTATION_COPY);
}

export function normalizeQuotationCopy(raw: unknown): QuotationCopy {
  const value = raw && typeof raw === "object" ? (raw as Partial<QuotationCopy>) : {};
  const bank = value.bank && typeof value.bank === "object" ? value.bank : undefined;
  const promises = Array.isArray(value.promises)
    ? value.promises
        .map((item) => {
          if (!item || typeof item !== "object") return null;
          const row = item as Partial<QuotationPromise>;
          const title = String(row.title ?? "").trim();
          const body = String(row.body ?? "").trim();
          if (!title && !body) return null;
          return { title, body };
        })
        .filter((item): item is QuotationPromise => Boolean(item))
    : DEFAULT_QUOTATION_COPY.promises.map((item) => ({ ...item }));
  const caServices = Array.isArray(value.caServices)
    ? value.caServices
        .map((item, index) => {
          if (!item || typeof item !== "object") return null;
          const row = item as Partial<QuotationCaService>;
          const name = String(row.name ?? "").trim();
          if (!name) return null;
          const price = Number(row.price);
          return {
            id: String(row.id ?? `ca_${index + 1}`).trim() || `ca_${index + 1}`,
            name,
            price: Number.isFinite(price) ? Math.max(0, Math.round(price)) : 0,
            description: String(row.description ?? "").trim(),
          };
        })
        .filter((item): item is QuotationCaService => Boolean(item))
    : DEFAULT_QUOTATION_COPY.caServices.map((item) => ({ ...item }));

  return {
    intro: typeof value.intro === "string" ? value.intro.trim() : DEFAULT_QUOTATION_COPY.intro,
    whyChooseUs: lines(value.whyChooseUs, DEFAULT_QUOTATION_COPY.whyChooseUs),
    promises,
    uses: lines(value.uses, DEFAULT_QUOTATION_COPY.uses),
    pricingNote: typeof value.pricingNote === "string" ? value.pricingNote.trim() : DEFAULT_QUOTATION_COPY.pricingNote,
    payNote: typeof value.payNote === "string" ? value.payNote.trim() : DEFAULT_QUOTATION_COPY.payNote,
    bankNote: typeof value.bankNote === "string" ? value.bankNote.trim() : DEFAULT_QUOTATION_COPY.bankNote,
    closing: typeof value.closing === "string" ? value.closing.trim() : DEFAULT_QUOTATION_COPY.closing,
    bank: {
      name: String(bank?.name ?? DEFAULT_QUOTATION_COPY.bank.name).trim() || DEFAULT_QUOTATION_COPY.bank.name,
      account: String(bank?.account ?? DEFAULT_QUOTATION_COPY.bank.account).trim() || DEFAULT_QUOTATION_COPY.bank.account,
      type: String(bank?.type ?? DEFAULT_QUOTATION_COPY.bank.type).trim() || DEFAULT_QUOTATION_COPY.bank.type,
      ifsc: String(bank?.ifsc ?? DEFAULT_QUOTATION_COPY.bank.ifsc).trim() || DEFAULT_QUOTATION_COPY.bank.ifsc,
      paymentLink: String(bank?.paymentLink ?? DEFAULT_QUOTATION_COPY.bank.paymentLink).trim() || DEFAULT_QUOTATION_COPY.bank.paymentLink,
    },
    caServices,
    letterHtml: typeof value.letterHtml === "string" && value.letterHtml.trim()
      ? sanitizeLetterHtml(value.letterHtml)
      : undefined,
  };
}
