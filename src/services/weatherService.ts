import { getDistrictByName } from '../data/tamilNadu';
import { apiRequest } from '../lib/api';
import { auth } from '../lib/firebase';
import type { WeatherPayload } from '../types';
import {
  saveWeatherAlertsToFirestore,
  saveWeatherSnapshotToFirestore,
} from './firestoreService';

export interface FetchLiveWeatherOptions {
  lat?: number;
  lng?: number;
  district: string;
  locationLabel?: string;
  farmId?: string;
  persistToFirestore?: boolean;
}

/**
 * Fetches live hyperlocal Open-Meteo weather data for a Tamil Nadu farm or district,
 * evaluates rainfall/heat/wind alerts, and persists both weather_records and deduplicated
 * weather_alerts directly to Cloud Firestore when the user is signed in.
 */
export async function fetchAndSyncLiveWeather(
  options: FetchLiveWeatherOptions
): Promise<WeatherPayload> {
  const distInfo = getDistrictByName(options.district);
  const targetLat = typeof options.lat === 'number' ? options.lat : distInfo.lat;
  const targetLng = typeof options.lng === 'number' ? options.lng : distInfo.lng;
  const label = options.locationLabel || `${distInfo.name}, Tamil Nadu`;

  const qs = new URLSearchParams({
    lat: String(targetLat),
    lng: String(targetLng),
    district: distInfo.name,
    location: label,
  });

  const payload = await apiRequest<WeatherPayload>(`/api/weather?${qs.toString()}`);

  const uid = auth.currentUser?.uid;
  if (uid && options.persistToFirestore !== false) {
    const targetFarmId = options.farmId || `district_${distInfo.name.toLowerCase().replace(/\s+/g, '_')}`;
    // Non-blocking Firestore persistence so weather UI renders immediately
    void saveWeatherSnapshotToFirestore(uid, targetFarmId, payload);
    if (payload.alerts.length > 0) {
      void saveWeatherAlertsToFirestore(uid, targetFarmId, payload.alerts);
    }
  }

  return payload;
}
