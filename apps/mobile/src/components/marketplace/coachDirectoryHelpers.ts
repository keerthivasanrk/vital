import type { CoachSummary, MarketplaceOffer } from "@/src/lib/api";

export function groupOffersByCoach(
  offers: readonly MarketplaceOffer[]
): Map<string, MarketplaceOffer[]> {
  const map = new Map<string, MarketplaceOffer[]>();
  for (const offer of offers) {
    const list = map.get(offer.coach_id) ?? [];
    list.push(offer);
    map.set(offer.coach_id, list);
  }
  return map;
}

export function filterDisplayedCoaches(params: {
  readonly coaches: readonly CoachSummary[];
  readonly offers: readonly MarketplaceOffer[];
  readonly offerType: string;
  readonly maxPriceInr: number | null;
}): readonly CoachSummary[] {
  const { coaches, offers, offerType, maxPriceInr } = params;
  const hasOfferFilter = offerType !== "all" || maxPriceInr !== null;
  if (!hasOfferFilter) return coaches;

  const matchedIds = new Set(offers.map((o) => o.coach_id));
  const fromCoaches = coaches.filter((c) => matchedIds.has(c.id));
  if (fromCoaches.length > 0) return fromCoaches;

  const dedup = new Map<string, CoachSummary>();
  for (const offer of offers) {
    if (!dedup.has(offer.coach_id)) dedup.set(offer.coach_id, offer.coach);
  }
  return Array.from(dedup.values());
}
