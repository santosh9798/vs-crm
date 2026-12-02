import { formatInr } from "@/lib/format";
import type { QuotationCaService } from "@/lib/quotation-copy";
import type { QuotationItem } from "@/lib/types";

export function isCompanyIncorporation(service: { id: string; name: string }) {
  return service.id === "ca_incorp" || /company incorporation/i.test(service.name);
}

export function isGstRegistration(service: { id: string; name: string }) {
  if (isCompanyIncorporation(service)) return false;
  return service.id === "ca_gst" || /gst registration/i.test(service.name);
}

export function priceCaServices(
  services: QuotationCaService[],
  listingCount: number,
  incorporationAmount?: number,
): QuotationCaService[] {
  const count = Math.max(0, Math.round(Number(listingCount) || 0));
  return services.map((service) => {
    if (isCompanyIncorporation(service)) {
      const price =
        incorporationAmount == null || !Number.isFinite(incorporationAmount)
          ? service.price
          : Math.max(0, Math.round(incorporationAmount));
      return { ...service, price };
    }
    if (isGstRegistration(service) && count > 1) {
      const note = `${formatInr(service.price)} × ${count} listings`;
      return {
        ...service,
        name: `${service.name} × ${count}`,
        price: service.price * count,
        description: service.description.includes(note) ? service.description : `${service.description} (${note})`,
      };
    }
    return { ...service };
  });
}

export function caServicesFromItems(items: QuotationItem[]): QuotationCaService[] {
  return items
    .filter((item) => item.kind === "ca")
    .map((item) => {
      const quantity = item.quantity > 0 ? item.quantity : 1;
      return {
        id: item.spaceId || item.id,
        name: item.name,
        price: Math.max(0, Math.round(item.unitPrice * quantity)),
        description: item.details,
      };
    });
}
