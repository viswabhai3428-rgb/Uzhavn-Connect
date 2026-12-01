import L from 'leaflet';
import React, { useEffect, useRef, useState } from 'react';
import {
  CloudRain,
  Crosshair,
  Layers,
  MapPin,
  Pentagon,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import {
  getDistrictByName,
  TAMIL_NADU_DISTRICTS,
  TN_AGRI_MARKETS,
} from '../data/tamilNadu';
import { apiRequest, formatTimestamp } from '../lib/api';
import { deleteFarmLocation, saveFarmLocation } from '../lib/firestoreStore';
import { calculatePolygonArea, formatCoords } from '../lib/geo';
import type { FarmLocationRecord, Language, LatLngPoint, WeatherPayload } from '../types';

interface FarmMapViewProps {
  language: Language;
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  farmLocations: FarmLocationRecord[];
  activeFarm: FarmLocationRecord | null;
  onSelectActiveFarm: (farm: FarmLocationRecord | null) => void;
  isSignedIn: boolean;
  onSignIn: () => void;
  onFetchLocationWeather: (lat: number, lng: number, district: string, label: string) => void;
  weather: WeatherPayload | null;
}

export const FarmMapView: React.FC<FarmMapViewProps> = ({
  language,
  selectedDistrict,
  onSelectDistrict,
  farmLocations,
  activeFarm,
  onSelectActiveFarm,
  isSignedIn,
  onSignIn,
  onFetchLocationWeather,
  weather,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const radarLayerRef = useRef<L.TileLayer | null>(null);
  const farmMarkerRef = useRef<L.CircleMarker | null>(null);
  const boundaryLayerRef = useRef<L.LayerGroup | null>(null);
  const marketsLayerRef = useRef<L.LayerGroup | null>(null);

  const distInfo = getDistrictByName(selectedDistrict);

  const [baseStyle, setBaseStyle] = useState<'osm' | 'satellite'>('osm');
  const [showRadar, setShowRadar] = useState(false);
  const [radarNote, setRadarNote] = useState<string | null>(null);
  const [showMarkets, setShowMarkets] = useState(true);
  const [drawMode, setDrawMode] = useState(false);
  const drawModeRef = useRef(false);

  const [pinCoords, setPinCoords] = useState<LatLngPoint>({
    lat: activeFarm?.lat ?? distInfo.lat,
    lng: activeFarm?.lng ?? distInfo.lng,
  });
  const [boundaryPoints, setBoundaryPoints] = useState<LatLngPoint[]>(activeFarm?.boundary || []);

  const [farmName, setFarmName] = useState(activeFarm?.name || '');
  const [taluk, setTaluk] = useState(activeFarm?.taluk || distInfo.majorTaluks[0] || '');
  const [village, setVillage] = useState(activeFarm?.village || '');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ displayName: string; lat: number; lng: number; type: string }>
  >([]);
  const [searching, setSearching] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    drawModeRef.current = drawMode;
  }, [drawMode]);

  const areaStats = calculatePolygonArea(boundaryPoints);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [pinCoords.lat, pinCoords.lng],
      zoom: 11,
      zoomControl: true,
    });

    const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    baseLayerRef.current = osmLayer;

    boundaryLayerRef.current = L.layerGroup().addTo(map);
    marketsLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const pt = { lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)) };
      if (drawModeRef.current) {
        setBoundaryPoints((prev) => [...prev, pt]);
      } else {
        setPinCoords(pt);
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch Base Layer (OSM vs Esri World Imagery Satellite)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
    }
    const url =
      baseStyle === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      baseStyle === 'satellite'
        ? 'Tiles &copy; Esri World Imagery'
        : '&copy; OpenStreetMap contributors';

    baseLayerRef.current = L.tileLayer(url, { attribution, maxZoom: 19 }).addTo(map);
    baseLayerRef.current.bringToBack();
  }, [baseStyle]);

  // Live RainViewer Radar Layer Toggle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (radarLayerRef.current) {
      map.removeLayer(radarLayerRef.current);
      radarLayerRef.current = null;
    }
    if (!showRadar) {
      setRadarNote(null);
      return;
    }

    let cancelled = false;
    apiRequest<{ host: string; latestRadarPath: string | null; timestamp: string }>('/api/radar')
      .then((res) => {
        if (cancelled || !mapRef.current || !res.latestRadarPath) return;
        const tileUrl = `${res.host}${res.latestRadarPath}/256/{z}/{x}/{y}/2/1_1.png`;
        radarLayerRef.current = L.tileLayer(tileUrl, {
          opacity: 0.55,
          attribution: 'Precipitation Radar &copy; RainViewer',
        }).addTo(mapRef.current);
        setRadarNote(`RainViewer live radar frame: ${formatTimestamp(res.timestamp)}`);
      })
      .catch(() => {
        if (!cancelled) setRadarNote('RainViewer radar layer currently unavailable.');
      });
    return () => {
      cancelled = true;
    };
  }, [showRadar]);

  // Render Farm Pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (farmMarkerRef.current) {
      map.removeLayer(farmMarkerRef.current);
    }
    const marker = L.circleMarker([pinCoords.lat, pinCoords.lng], {
      radius: 9,
      fillColor: '#1B5E3A',
      color: '#FFFFFF',
      weight: 3,
      fillOpacity: 1,
    }).addTo(map);
    marker.bindPopup(
      `<strong>${farmName || 'Selected Farm Pin'}</strong><br/>${formatCoords(pinCoords.lat, pinCoords.lng)}`
    );
    farmMarkerRef.current = marker;
  }, [pinCoords, farmName]);

  // Render Polygon Boundary & Vertices
  useEffect(() => {
    const group = boundaryLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (boundaryPoints.length === 0) return;

    const latlngs = boundaryPoints.map((p) => [p.lat, p.lng] as [number, number]);
    boundaryPoints.forEach((pt, idx) => {
      L.circleMarker([pt.lat, pt.lng], {
        radius: 5,
        fillColor: '#D97706',
        color: '#FFFFFF',
        weight: 2,
        fillOpacity: 1,
      })
        .bindTooltip(`Corner ${idx + 1}`, { direction: 'top' })
        .addTo(group);
    });

    if (boundaryPoints.length >= 3) {
      L.polygon(latlngs, {
        color: '#1B5E3A',
        weight: 2,
        fillColor: '#16A34A',
        fillOpacity: 0.22,
      }).addTo(group);
    } else if (boundaryPoints.length === 2) {
      L.polyline(latlngs, { color: '#1B5E3A', weight: 2, dashArray: '5,5' }).addTo(group);
    }
  }, [boundaryPoints]);

  // Render Agricultural Markets & Research Facilities
  useEffect(() => {
    const group = marketsLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showMarkets) return;

    TN_AGRI_MARKETS.forEach((m) => {
      const color =
        m.type === 'Uzhavar Sandhai'
          ? '#0F766E'
          : m.type === 'Agri Research Station'
          ? '#7C3AED'
          : '#B45309';
      L.circleMarker([m.lat, m.lng], {
        radius: 6,
        fillColor: color,
        color: '#FFFFFF',
        weight: 2,
        fillOpacity: 0.9,
      })
        .bindPopup(`<strong>${m.name}</strong><br/>${m.type} · ${m.district} District`)
        .addTo(group);
    });
  }, [showMarkets]);

  const handleDistrictChange = (newDistrict: string) => {
    onSelectDistrict(newDistrict);
    const info = getDistrictByName(newDistrict);
    setTaluk(info.majorTaluks[0] || '');
    setPinCoords({ lat: info.lat, lng: info.lng });
    mapRef.current?.flyTo([info.lat, info.lng], 11, { duration: 0.8 });
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setStatusMessage(null);
    try {
      const res = await apiRequest<{
        results: Array<{ displayName: string; lat: number; lng: number; type: string }>;
      }>(`/api/geocode?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchResults(res.results);
      if (res.results.length === 0) {
        setStatusMessage('No matching village or location found in Tamil Nadu.');
      }
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      setStatusMessage('Geolocation is not supported by your browser.');
      return;
    }
    setStatusMessage('Requesting device GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setPinCoords(pt);
        mapRef.current?.flyTo([pt.lat, pt.lng], 15, { duration: 0.8 });
        setStatusMessage(`GPS locked at ${formatCoords(pt.lat, pt.lng)}.`);
        onFetchLocationWeather(pt.lat, pt.lng, selectedDistrict, farmName || 'GPS Farm Location');
      },
      (err) => {
        setStatusMessage(`GPS unavailable: ${err.message}. Click directly on the map to pin your farm.`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setStatusMessage('Please sign in with Google to save farm plots privately to Firebase Firestore.');
      return;
    }
    setSaving(true);
    setStatusMessage(null);
    try {
      const label = farmName.trim() || `${village || selectedDistrict} Farm Plot`;
      const saved = await saveFarmLocation({
        name: label,
        district: selectedDistrict,
        taluk,
        village,
        lat: pinCoords.lat,
        lng: pinCoords.lng,
        boundary: boundaryPoints,
        areaSqMeters: areaStats.sqMeters,
        areaAcres: areaStats.acres,
        areaHectares: areaStats.hectares,
      });
      onSelectActiveFarm(saved);
      onFetchLocationWeather(saved.lat, saved.lng, saved.district, saved.name);
      setStatusMessage(`Saved "${saved.name}" to Firestore and refreshed location-specific weather.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to save farm location.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLocation = async (id: string) => {
    await deleteFarmLocation(id);
    if (activeFarm?.id === id) onSelectActiveFarm(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18221C]">
            {language === 'ta' ? 'தமிழ்நாடு வேளாண் & பண்ணை வரைபடம்' : 'Tamil Nadu Interactive Farm Map'}
          </h1>
          <p className="text-sm text-[#5E6E63] mt-1">
            {language === 'ta'
              ? 'மாவட்டம்/கிராமம் தேடுங்கள், பண்ணை இடத்தைக் குறியுங்கள், எல்லை வரைந்து தோராய பரப்பளவை கணக்கிடுங்கள்.'
              : 'Search Tamil Nadu villages, mark your farm pin, toggle satellite & live rain radar, and trace approximate plot boundaries.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => setBaseStyle((s) => (s === 'osm' ? 'satellite' : 'osm'))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-xs font-semibold text-[#18221C] hover:bg-[#F2F4EE] whitespace-nowrap cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5" />
            {baseStyle === 'osm' ? 'Satellite Layer' : 'Street Map (OSM)'}
          </button>
          <button
            onClick={() => setShowRadar((r) => !r)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              showRadar
                ? 'border-[#1B5E3A] bg-[#1B5E3A] text-white'
                : 'border-[#D4DAD0] bg-white text-[#18221C] hover:bg-[#F2F4EE]'
            }`}
          >
            <CloudRain className="h-3.5 w-3.5" />
            {showRadar ? 'Rain Radar On' : 'Rainfall Radar'}
          </button>
          <button
            onClick={handleUseGPS}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-xs font-semibold text-[#18221C] hover:bg-[#F2F4EE] whitespace-nowrap cursor-pointer"
          >
            <Crosshair className="h-3.5 w-3.5" />
            Use GPS
          </button>
        </div>
      </div>

      {/* Map + Controls Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Interactive Map Canvas (8 cols) */}
        <div className="xl:col-span-8 rounded-xl border border-[#E4E7DF] bg-white overflow-hidden flex flex-col">
          {/* Map Toolbar */}
          <div className="p-3.5 border-b border-[#E4E7DF] flex flex-wrap items-center justify-between gap-3 bg-[#FAFBFA]">
            <form onSubmit={handleSearch} className="flex items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#5E6E63] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    language === 'ta'
                      ? 'கிராமம், தாலுகா அல்லது நகரம் தேடுங்கள்...'
                      : 'Search village, taluk, or town in Tamil Nadu...'
                  }
                  className="w-full rounded-lg border border-[#D4DAD0] bg-white pl-9 pr-3 py-2 text-xs text-[#18221C] focus:outline-none focus:border-[#1B5E3A]"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="rounded-lg bg-[#1B5E3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {searching ? 'Searching...' : 'Search'}
              </button>
            </form>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawMode((d) => !d)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  drawMode
                    ? 'border-[#B45309] bg-[#FEF3C7] text-[#92400E]'
                    : 'border-[#D4DAD0] bg-white text-[#18221C] hover:bg-[#F2F4EE]'
                }`}
              >
                <Pentagon className="h-3.5 w-3.5" />
                {drawMode ? 'Drawing Boundary (Click Map)' : 'Draw Farm Boundary'}
              </button>
              {boundaryPoints.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBoundaryPoints([])}
                  className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] whitespace-nowrap cursor-pointer"
                >
                  Clear ({boundaryPoints.length})
                </button>
              )}
            </div>
          </div>

          {/* Search Results Dropdown Strip */}
          {searchResults.length > 0 && (
            <div className="border-b border-[#E4E7DF] bg-[#F7F8F5] px-4 py-2.5 space-y-1">
              <div className="flex items-center justify-between text-xs text-[#5E6E63]">
                <span>OpenStreetMap Nominatim Matches</span>
                <button
                  onClick={() => setSearchResults([])}
                  className="underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {searchResults.map((res, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setPinCoords({ lat: res.lat, lng: res.lng });
                      mapRef.current?.flyTo([res.lat, res.lng], 14, { duration: 0.8 });
                      setVillage(res.displayName.split(',')[0]);
                      setSearchResults([]);
                      onFetchLocationWeather(res.lat, res.lng, selectedDistrict, res.displayName.split(',')[0]);
                    }}
                    className="text-left rounded-md border border-[#E4E7DF] bg-white px-2.5 py-1.5 text-xs text-[#18221C] hover:border-[#1B5E3A] truncate cursor-pointer"
                  >
                    {res.displayName}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Leaflet Map Container */}
          <div ref={mapContainerRef} className="h-[480px] w-full" />

          {/* Map Footer Bar: Legend, Boundary Area & Disclaimer */}
          <div className="p-4 border-t border-[#E4E7DF] bg-[#FAFBFA] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E5D53]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  <strong className="text-[#1B5E3A]">Pin:</strong>{' '}
                  <span className="font-mono-num">{formatCoords(pinCoords.lat, pinCoords.lng)}</span>
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showMarkets}
                    onChange={(e) => setShowMarkets(e.target.checked)}
                    className="accent-[#1B5E3A]"
                  />
                  <span>Show TN Regulated Markets & Research Stations</span>
                </label>
              </div>
              {radarNote && <span className="font-mono-num text-[#1B5E3A]">{radarNote}</span>}
            </div>

            {boundaryPoints.length >= 3 && (
              <div className="pt-2.5 border-t border-[#E4E7DF] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                  <span>
                    Approx. Area:{' '}
                    <strong className="font-mono-num text-[#18221C]">{areaStats.acres} Acres</strong>
                  </span>
                  <span className="font-mono-num text-[#4E5D53]">{areaStats.hectares} Hectares</span>
                  <span className="font-mono-num text-[#4E5D53]">
                    {areaStats.sqMeters.toLocaleString('en-IN')} sq. m
                  </span>
                </div>
                <p className="text-[11px] text-[#92400E]">
                  Notice: Map-derived boundary area is approximate and does not represent an official Tamil Nadu FMB revenue survey.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Farm Pin Details & Saved Farms (4 cols) */}
        <div className="xl:col-span-4 space-y-6">
          <form onSubmit={handleSaveLocation} className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#18221C]">
                {language === 'ta' ? 'பண்ணை இடத்தைச் சேமி' : 'Save Farm Location'}
              </h2>
              <p className="text-xs text-[#5E6E63] mt-0.5">
                Click anywhere on the map to place your pin, or switch to Draw Farm Boundary to trace corners.
              </p>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-[#4E5D53] mb-1">District (All 38 TN Districts)</label>
                <select
                  value={selectedDistrict}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2 text-sm text-[#18221C] focus:outline-none focus:border-[#1B5E3A]"
                >
                  {TAMIL_NADU_DISTRICTS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({d.tamilName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4E5D53] mb-1">Taluk</label>
                  <select
                    value={taluk}
                    onChange={(e) => setTaluk(e.target.value)}
                    className="w-full rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-2 text-sm text-[#18221C] focus:outline-none focus:border-[#1B5E3A]"
                  >
                    {distInfo.majorTaluks.map((tk) => (
                      <option key={tk} value={tk}>
                        {tk}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4E5D53] mb-1">Village</label>
                  <input
                    type="text"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder="e.g., Mundiyampakkam"
                    className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 text-sm text-[#18221C] focus:outline-none focus:border-[#1B5E3A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4E5D53] mb-1">Farm / Plot Name</label>
                <input
                  type="text"
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                  placeholder="e.g., North Canal Paddy Plot"
                  className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 text-sm text-[#18221C] focus:outline-none focus:border-[#1B5E3A]"
                />
              </div>

              <div className="rounded-lg border border-[#E4E7DF] bg-[#F7F8F5] p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#5E6E63]">Coordinates</span>
                  <span className="font-mono-num text-[#18221C]">{formatCoords(pinCoords.lat, pinCoords.lng)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5E6E63]">Approx. Boundary Area</span>
                  <span className="font-mono-num text-[#18221C]">
                    {areaStats.acres > 0 ? `${areaStats.acres} ac (${areaStats.hectares} ha)` : 'Not drawn'}
                  </span>
                </div>
                {weather && (
                  <div className="flex justify-between pt-1 border-t border-[#E4E7DF]">
                    <span className="text-[#5E6E63]">Location Weather</span>
                    <span className="font-mono-num text-[#1B5E3A]">
                      {weather.current.temperatureC.toFixed(1)}°C · {weather.current.humidityPct}% RH
                    </span>
                  </div>
                )}
              </div>
            </div>

            {statusMessage && (
              <p className="text-xs text-[#1B5E3A] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2">
                {statusMessage}
              </p>
            )}

            {!isSignedIn && (
              <div className="rounded-lg border border-[#E4E7DF] bg-[#FAFBFA] p-3 text-xs text-[#4E5D53] flex items-center justify-between gap-2">
                <span>Sign in with Google to save plots to Firestore.</span>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="font-semibold text-[#1B5E3A] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#154B2E] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Location'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onFetchLocationWeather(
                    pinCoords.lat,
                    pinCoords.lng,
                    selectedDistrict,
                    farmName || `${village || selectedDistrict} Pin`
                  )
                }
                className="rounded-lg border border-[#D4DAD0] bg-white px-3 py-2.5 text-xs font-semibold text-[#18221C] hover:bg-[#F2F4EE] whitespace-nowrap cursor-pointer"
              >
                Check Weather
              </button>
            </div>
          </form>

          {/* Saved Locations List */}
          <div className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#18221C]">
              Saved Farm Locations ({farmLocations.length})
            </h3>
            {farmLocations.length === 0 ? (
              <p className="text-xs text-[#5E6E63]">
                No saved farm locations yet. Click the map and press Save Location.
              </p>
            ) : (
              <div className="divide-y divide-[#ECEFE8]">
                {farmLocations.map((loc) => (
                  <div key={loc.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectActiveFarm(loc);
                        onSelectDistrict(loc.district);
                        setPinCoords({ lat: loc.lat, lng: loc.lng });
                        setBoundaryPoints(loc.boundary || []);
                        setFarmName(loc.name);
                        setTaluk(loc.taluk);
                        setVillage(loc.village);
                        mapRef.current?.flyTo([loc.lat, loc.lng], 14, { duration: 0.8 });
                        onFetchLocationWeather(loc.lat, loc.lng, loc.district, loc.name);
                      }}
                      className="text-left flex-1 min-w-0 cursor-pointer group"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#18221C] group-hover:text-[#1B5E3A]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1B5E3A]" />
                        <span className="truncate">{loc.name}</span>
                      </div>
                      <p className="text-[11px] text-[#5E6E63] mt-0.5">
                        {loc.district}
                        {loc.village ? `, ${loc.village}` : ''}
                        {loc.areaAcres > 0 ? ` · ~${loc.areaAcres} ac` : ''}
                        {loc.isSample ? ' · Sample Demo' : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteLocation(loc.id)}
                      aria-label="Delete saved location"
                      className="p-1.5 text-[#76857B] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
