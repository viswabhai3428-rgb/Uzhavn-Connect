import { apiRequest } from '../lib/api';
import { auth } from '../lib/firebase';
import type { MarketPriceRecord } from '../types';
import { createMarketPriceRecord } from './firestoreService';

export interface MarketPriceFetchResponse {
  liveApiAvailable: boolean;
  liveApiMessage: string | null;
  liveRecords: MarketPriceRecord[];
  fetchedAt: string;
  source: string;
}

/**
 * Fetches official Tamil Nadu agricultural market prices via Agmarknet (data.gov.in)
 * when configured, and honestly returns liveApiAvailable: false with
 * "Live market data is currently unavailable." when DATA_GOV_IN_API_KEY is not set.
 */
export async function fetchOfficialMarketPrices(params: {
  district?: string;
  crop?: string;
  persistLiveToFirestore?: boolean;
}): Promise<MarketPriceFetchResponse> {
  const qs = new URLSearchParams();
  if (params.district) qs.set('district', params.district);
  if (params.crop) qs.set('crop', params.crop);

  const res = await apiRequest<{
    liveApiAvailable: boolean;
    liveApiMessage: string | null;
    liveRecords: MarketPriceRecord[];
    fetchedAt: string;
    source: string;
  }>(`/api/markets?${qs.toString()}`);

  const uid = auth.currentUser?.uid;
  if (uid && res.liveApiAvailable && res.liveRecords.length > 0 && params.persistLiveToFirestore) {
    // Store up to 5 latest verified live entries in Firestore for offline/historical reference
    for (const rec of res.liveRecords.slice(0, 5)) {
      void createMarketPriceRecord(uid, {
        cropName: rec.crop,
        variety: rec.variety,
        marketName: rec.market,
        district: rec.district,
        minimumPrice: rec.minPrice,
        maximumPrice: rec.maxPrice,
        modalPrice: rec.modalPrice,
        unit: rec.unit,
        date: rec.date,
        source: rec.source,
        sourceUrl: rec.sourceUrl,
        verificationStatus: 'verified_live',
        isSample: false,
      });
    }
  }

  return {
    liveApiAvailable: res.liveApiAvailable,
    liveApiMessage:
      res.liveApiMessage ||
      (res.liveApiAvailable ? null : 'Live market data is currently unavailable.'),
    liveRecords: res.liveRecords || [],
    fetchedAt: res.fetchedAt,
    source: res.source,
  };
}

export async function submitFarmerMarketPrice(input: {
  cropName: string;
  variety?: string;
  district: string;
  marketName: string;
  minimumPrice: number;
  maximumPrice: number;
  modalPrice: number;
  unit?: string;
}): Promise<MarketPriceRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sign in with Google to save market prices to Cloud Firestore.');
  }
  return createMarketPriceRecord(uid, {
    ...input,
    verificationStatus: 'farmer_submitted',
    isSample: false,
  });
}

export function filterMarketPrices(
  records: MarketPriceRecord[],
  filters: { district?: string; crop?: string; marketSearch?: string; includeSample?: boolean }
): MarketPriceRecord[] {
  return records.filter((r) => {
    if (!filters.includeSample && r.isSample) return false;
    if (filters.district && r.district.toLowerCase() !== filters.district.toLowerCase()) return false;
    if (filters.crop && r.crop.toLowerCase() !== filters.crop.toLowerCase()) return false;
    if (filters.marketSearch) {
      const q = filters.marketSearch.toLowerCase();
      const hay = `${r.market} ${r.district} ${r.crop} ${r.variety}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
