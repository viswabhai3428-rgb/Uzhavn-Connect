import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  Edit3,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Plus,
  Search,
  Trash2,
  User,
  Wheat,
} from 'lucide-react';
import { TAMIL_NADU_DISTRICTS } from '../data/tamilNadu';
import { formatTimestamp } from '../lib/api';
import { deleteSeedListing, saveSeedListing } from '../lib/firestoreStore';
import type {
  FarmerUser,
  Language,
  MarketplaceEnquiryRecord,
  SeedCategory,
  SeedListingRecord,
} from '../types';
import {
  MarketplaceEnquiriesInbox,
  MarketplaceEnquiryModal,
  type EnquiryTarget,
} from './MarketplaceEnquiryPanel';

interface SeedsMarketplaceViewProps {
  language: Language;
  selectedDistrict: string;
  seeds: SeedListingRecord[];
  sentEnquiries: MarketplaceEnquiryRecord[];
  receivedEnquiries: MarketplaceEnquiryRecord[];
  user: FarmerUser | null;
  currentUid: string | null;
  isSignedIn: boolean;
  onSignIn: () => void;
}

const SEED_CATEGORIES: Array<{ value: SeedCategory; en: string; ta: string }> = [
  { value: 'paddy', en: 'Paddy Seeds', ta: 'நெல் விதைகள்' },
  { value: 'millets', en: 'Millets', ta: 'சிறுதானியங்கள்' },
  { value: 'pulses', en: 'Pulses & Grams', ta: 'பயறு வகைகள்' },
  { value: 'oilseeds', en: 'Oilseeds (Groundnut / Gingelly)', ta: 'எண்ணெய் வித்துக்கள்' },
  { value: 'vegetables', en: 'Vegetable Seeds', ta: 'காய்கறி விதைகள்' },
  { value: 'fruits', en: 'Fruit Seeds / Saplings', ta: 'பழ விதைகள் / கன்றுகள்' },
  { value: 'cotton_sugarcane', en: 'Cotton / Sugarcane', ta: 'பருத்தி / கரும்பு' },
  { value: 'fodder', en: 'Fodder Seeds', ta: 'தீவன விதைகள்' },
  { value: 'other', en: 'Other Seeds', ta: 'பிற விதைகள்' },
];

const SEED_UNITS: Array<{ value: SeedListingRecord['unit']; label: string }> = [
  { value: 'per_kg', label: 'per kg' },
  { value: 'per_packet', label: 'per packet' },
  { value: 'per_5kg_bag', label: 'per 5 kg bag' },
  { value: 'per_25kg_bag', label: 'per 25 kg bag' },
];

const CERTIFIED_LABELS: Record<SeedListingRecord['certifiedType'], string> = {
  certified: 'Certified Seed',
  truthfully_labelled: 'Truthfully Labelled (TL)',
  traditional_heirloom: 'Traditional / Heirloom',
  farmer_saved: 'Farmer-Saved Seed',
};

const SELLER_TYPE_LABELS: Record<SeedListingRecord['sellerType'], string> = {
  farmer: 'Farmer',
  fpo_cooperative: 'FPO / Co-op',
  agro_dealer: 'Agro Dealer',
  nursery: 'Seed Nursery',
};

export const SeedsMarketplaceView: React.FC<SeedsMarketplaceViewProps> = ({
  language,
  selectedDistrict,
  seeds,
  sentEnquiries,
  receivedEnquiries,
  user,
  currentUid,
  isSignedIn,
  onSignIn,
}) => {
  const [activeTab, setActiveTab] = useState<'browse' | 'publish' | 'enquiries'>('browse');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDistrict, setFilterDistrict] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterAvailability, setFilterAvailability] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);

  // Publish / Edit Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [seedName, setSeedName] = useState('');
  const [variety, setVariety] = useState('');
  const [category, setCategory] = useState<SeedCategory>('paddy');
  const [price, setPrice] = useState('');
  const [unit, setUnit] = useState<SeedListingRecord['unit']>('per_kg');
  const [stockQuantity, setStockQuantity] = useState('');
  const [stockUnit, setStockUnit] = useState('kg');
  const [germinationRate, setGerminationRate] = useState('');
  const [certifiedType, setCertifiedType] =
    useState<SeedListingRecord['certifiedType']>('certified');
  const [availabilityStatus, setAvailabilityStatus] =
    useState<SeedListingRecord['availabilityStatus']>('in_stock');
  const [district, setDistrict] = useState(user?.district || selectedDistrict);
  const [taluk, setTaluk] = useState(user?.taluk || '');
  const [village, setVillage] = useState(user?.village || '');
  const [sellerName, setSellerName] = useState(user?.name || '');
  const [sellerType, setSellerType] = useState<SeedListingRecord['sellerType']>('farmer');
  const [contactInfo, setContactInfo] = useState('');
  const [description, setDescription] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [enquiryTarget, setEnquiryTarget] = useState<EnquiryTarget | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setSeedName('');
    setVariety('');
    setCategory('paddy');
    setPrice('');
    setUnit('per_kg');
    setStockQuantity('');
    setStockUnit('kg');
    setGerminationRate('');
    setCertifiedType('certified');
    setAvailabilityStatus('in_stock');
    setDistrict(user?.district || selectedDistrict);
    setTaluk(user?.taluk || '');
    setVillage(user?.village || '');
    setSellerName(user?.name || '');
    setSellerType('farmer');
    setContactInfo('');
    setDescription('');
    setImageDataUrl('');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || file.size > 5 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onloadend = () => setImageDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleStartEdit = (item: SeedListingRecord) => {
    setEditingId(item.id);
    setSeedName(item.seedName);
    setVariety(item.variety || '');
    setCategory(item.category);
    setPrice(String(item.price));
    setUnit(item.unit);
    setStockQuantity(String(item.stockQuantity));
    setStockUnit(item.stockUnit || 'kg');
    setGerminationRate(item.germinationRate || '');
    setCertifiedType(item.certifiedType);
    setAvailabilityStatus(item.availabilityStatus);
    setDistrict(item.district);
    setTaluk(item.taluk || '');
    setVillage(item.village || '');
    setSellerName(item.sellerName);
    setSellerType(item.sellerType);
    setContactInfo(item.contactInfo);
    setDescription(item.description || '');
    setImageDataUrl(item.imageDataUrl || '');
    setNotice(null);
    setActiveTab('publish');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setNotice('Please sign in with Google to publish seed listings to Firebase Firestore.');
      return;
    }
    if (
      seedName.trim().length < 2 ||
      !price ||
      !stockQuantity ||
      contactInfo.trim().length < 3
    ) {
      setNotice('Please enter seed name, price, stock quantity, and seller contact details.');
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      await saveSeedListing(
        {
          seedName: seedName.trim(),
          variety: variety.trim(),
          category,
          price: Number(price),
          unit,
          stockQuantity: Number(stockQuantity),
          stockUnit: stockUnit.trim() || 'kg',
          germinationRate: germinationRate.trim(),
          certifiedType,
          availabilityStatus,
          district,
          taluk: taluk.trim(),
          village: village.trim(),
          sellerName: sellerName.trim() || user?.name || 'Seed Seller',
          sellerType,
          contactInfo: contactInfo.trim(),
          description: description.trim(),
          imageDataUrl: imageDataUrl || '',
        },
        editingId
      );
      const wasEditing = Boolean(editingId);
      resetForm();
      setNotice(
        wasEditing
          ? 'Seed listing updated in Firebase Firestore.'
          : 'Seed listing published to Firebase Firestore.'
      );
      setActiveTab('browse');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save seed listing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteSeedListing(id);
      setConfirmDeleteId(null);
      setNotice('Seed listing deleted.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to delete seed listing.');
    }
  };

  const filteredSeeds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return seeds.filter((item) => {
      if (onlyMine && item.userId !== currentUid) return false;
      if (filterDistrict && item.district !== filterDistrict) return false;
      if (filterCategory && item.category !== filterCategory) return false;
      if (filterAvailability && item.availabilityStatus !== filterAvailability) return false;
      if (!q) return true;
      return (
        item.seedName.toLowerCase().includes(q) ||
        (item.variety || '').toLowerCase().includes(q) ||
        (item.village || '').toLowerCase().includes(q) ||
        item.district.toLowerCase().includes(q) ||
        item.sellerName.toLowerCase().includes(q)
      );
    });
  }, [seeds, searchQuery, filterDistrict, filterCategory, filterAvailability, onlyMine, currentUid]);

  const enquiryCount =
    sentEnquiries.filter((e) => e.enquiryType === 'seed_enquiry').length +
    receivedEnquiries.filter((e) => e.enquiryType === 'seed_enquiry').length;

  const formatUnit = (u: SeedListingRecord['unit']) =>
    SEED_UNITS.find((x) => x.value === u)?.label || u;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18221C]">
            {language === 'ta' ? 'விதைகள் சந்தை' : 'Seeds Marketplace'}
          </h1>
          <p className="text-sm text-[#5E6E63] mt-1">
            {language === 'ta'
              ? 'சான்றளிக்கப்பட்ட மற்றும் பாரம்பரிய நெல், சிறுதானிய, பயறு, காய்கறி விதைகளைத் தேடுங்கள் அல்லது நேரடியாக விற்பனை செய்யுங்கள்.'
              : 'Buy and sell certified, truthfully labelled, and traditional agricultural seeds directly from Tamil Nadu farmers, FPOs, and dealers.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('browse')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              activeTab === 'browse'
                ? 'bg-[#1B5E3A] text-white'
                : 'border border-[#D4DAD0] bg-white text-[#18221C] hover:bg-[#F7F8F5]'
            }`}
          >
            {language === 'ta' ? `விதைகள் (${seeds.length})` : `Browse Seeds (${seeds.length})`}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!editingId && user?.name && !sellerName) setSellerName(user.name);
              setActiveTab('publish');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              activeTab === 'publish'
                ? 'bg-[#1B5E3A] text-white'
                : 'border border-[#D4DAD0] bg-white text-[#18221C] hover:bg-[#F7F8F5]'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            {editingId
              ? language === 'ta'
                ? 'விதை பட்டியலைத் திருத்து'
                : 'Edit Seed Listing'
              : language === 'ta'
              ? 'விதை பதிவிடு'
              : 'Publish Seeds'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('enquiries')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              activeTab === 'enquiries'
                ? 'bg-[#1B5E3A] text-white'
                : 'border border-[#D4DAD0] bg-white text-[#18221C] hover:bg-[#F7F8F5]'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            {language === 'ta' ? `விசாரணைகள் (${enquiryCount})` : `Seed Enquiries (${enquiryCount})`}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Seed Listings</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#18221C]">{seeds.length}</p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">In Stock</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#15803D]">
            {seeds.filter((s) => s.availabilityStatus === 'in_stock').length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Certified / Heirloom</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#18221C]">
            {
              seeds.filter(
                (s) =>
                  s.certifiedType === 'certified' || s.certifiedType === 'traditional_heirloom'
              ).length
            }
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Seed Enquiries</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#18221C]">{enquiryCount}</p>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs text-[#14532D] flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {!isSignedIn && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#78350F] flex flex-wrap items-center justify-between gap-3">
          <span>
            {language === 'ta'
              ? 'நேரடி விதைப் பட்டியல்களைப் பார்க்கவும், விதைகளைப் பதிவிடவும் மற்றும் விற்பனையாளர்களைத் தொடர்புகொள்ளவும் Google கணக்கில் உள்நுழையவும்.'
              : 'Sign in with Google to view live Firebase seed listings, publish your seed stock, or send seed enquiries.'}
          </span>
          <button
            type="button"
            onClick={onSignIn}
            className="rounded-lg bg-[#1B5E3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer whitespace-nowrap"
          >
            Sign in with Google
          </button>
        </div>
      )}

      {/* TAB 1: BROWSE SEEDS */}
      {activeTab === 'browse' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-[#E4E7DF] bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-[#76857B] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  language === 'ta'
                    ? 'விதை பெயர், ரகம், மாவட்டம் அல்லது விற்பனையாளர் தேடு...'
                    : 'Search seed name, variety (e.g., ADT-37), village, or seller...'
                }
                className="w-full rounded-lg border border-[#D4DAD0] pl-9 pr-3 py-2 text-xs"
              />
            </div>

            <select
              value={filterDistrict}
              onChange={(e) => setFilterDistrict(e.target.value)}
              className="rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-2 text-xs"
            >
              <option value="">All Tamil Nadu Districts</option>
              {TAMIL_NADU_DISTRICTS.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-2 text-xs"
            >
              <option value="">All Seed Categories</option>
              {SEED_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {language === 'ta' ? `${c.ta} (${c.en})` : c.en}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <select
                value={filterAvailability}
                onChange={(e) => setFilterAvailability(e.target.value)}
                className="flex-1 rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-2 text-xs"
              >
                <option value="">All Stock Status</option>
                <option value="in_stock">In Stock</option>
                <option value="low_stock">Low Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
              {isSignedIn && (
                <label className="inline-flex items-center gap-1 text-xs text-[#4E5D53] whitespace-nowrap cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyMine}
                    onChange={(e) => setOnlyMine(e.target.checked)}
                    className="rounded border-[#D4DAD0]"
                  />
                  Mine
                </label>
              )}
            </div>
          </section>

          {filteredSeeds.length === 0 ? (
            <div className="rounded-xl border border-[#E4E7DF] bg-white p-8 text-center space-y-2">
              <Wheat className="h-8 w-8 text-[#76857B] mx-auto" />
              <p className="text-sm font-semibold text-[#18221C]">
                {language === 'ta'
                  ? 'தேர்ந்தெடுத்த வடிகட்டியில் விதைப் பட்டியல்கள் இல்லை.'
                  : 'No seed listings match your current filters.'}
              </p>
              <p className="text-xs text-[#5E6E63]">
                {language === 'ta'
                  ? 'புதிய விதைகளை விற்பனைக்கு பதிவிட "விதை பதிவிடு" பொத்தானை அழுத்தவும்.'
                  : 'Click "Publish Seeds" to list paddy, millet, pulse, or vegetable seeds for farmers.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredSeeds.map((item) => {
                const isMine = currentUid !== null && item.userId === currentUid;
                const catLabel =
                  SEED_CATEGORIES.find((c) => c.value === item.category)?.[language] ||
                  item.category;

                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-[#E4E7DF] bg-white overflow-hidden flex flex-col"
                  >
                    {item.imageDataUrl ? (
                      <img
                        src={item.imageDataUrl}
                        alt={item.seedName}
                        className="h-44 w-full object-cover border-b border-[#E4E7DF]"
                      />
                    ) : (
                      <div className="h-36 w-full bg-[#F2F5F0] border-b border-[#E4E7DF] flex flex-col items-center justify-center text-[#5E6E63] gap-1.5">
                        <Wheat className="h-8 w-8 text-[#1B5E3A]/70" />
                        <span className="text-xs font-medium">{catLabel}</span>
                      </div>
                    )}

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-medium text-[#5E6E63]">
                              {catLabel}
                              {item.isSample ? ' · Sample Demo' : ''}
                            </p>
                            <h3 className="text-base font-bold text-[#18221C] leading-snug mt-0.5">
                              {item.seedName}
                            </h3>
                          </div>
                          <span
                            className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border shrink-0 ${
                              item.availabilityStatus === 'in_stock'
                                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                                : item.availabilityStatus === 'low_stock'
                                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                            }`}
                          >
                            {item.availabilityStatus.replace('_', ' ')}
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-xl font-bold font-mono-num text-[#154B2E]">
                              ₹{item.price.toLocaleString('en-IN')}
                            </span>
                            <span className="text-xs text-[#5E6E63]">{formatUnit(item.unit)}</span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#4E5D53] font-mono-num">
                            <Package className="h-3.5 w-3.5 text-[#1B5E3A]" />
                            {item.stockQuantity} {item.stockUnit}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4E5D53]">
                          <span className="inline-flex items-center gap-1 font-medium text-[#154B2E]">
                            <BadgeCheck className="h-3.5 w-3.5" />
                            {CERTIFIED_LABELS[item.certifiedType]}
                          </span>
                          {item.variety && <span>Variety: {item.variety}</span>}
                          {item.germinationRate && <span>Germination: {item.germinationRate}</span>}
                        </div>

                        {item.description && (
                          <p className="text-xs text-[#5E6E63] leading-relaxed line-clamp-3">
                            {item.description}
                          </p>
                        )}

                        <div className="pt-2 border-t border-[#ECEFE8] space-y-1 text-xs text-[#4E5D53]">
                          <p className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-[#1B5E3A] shrink-0" />
                            <span className="truncate">
                              {[item.village, item.taluk, item.district].filter(Boolean).join(', ')}
                            </span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5 text-[#1B5E3A] shrink-0" />
                            <span className="truncate">
                              {item.sellerName} ({SELLER_TYPE_LABELS[item.sellerType]})
                            </span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-[#1B5E3A] shrink-0" />
                            <span className="font-mono-num truncate">{item.contactInfo}</span>
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#ECEFE8] flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[#76857B]">
                          {formatTimestamp(item.timestamp)}
                        </span>

                        {isMine ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#18221C] hover:bg-[#F7F8F5] cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            {confirmDeleteId === item.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(item.id)}
                                  className="rounded-lg bg-[#B91C1C] px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-xs text-[#5E6E63] px-1 cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-xs font-semibold text-[#991B1B] cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                Delete
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setEnquiryTarget({
                                enquiryType: 'seed_enquiry',
                                listingId: item.id,
                                listingTitle: item.seedName,
                                sellerId: item.userId,
                                sellerName: item.sellerName,
                                sellerContact: item.contactInfo,
                                locationLabel: [item.village, item.district]
                                  .filter(Boolean)
                                  .join(', '),
                                priceLabel: `₹${item.price.toLocaleString('en-IN')} ${formatUnit(item.unit)}`,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            {language === 'ta' ? 'விதை விசாரணை' : 'Enquire Seeds'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PUBLISH / EDIT SEEDS */}
      {activeTab === 'publish' && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#E4E7DF] bg-white p-6 space-y-4 text-sm max-w-3xl"
        >
          <div className="flex items-center justify-between border-b border-[#ECEFE8] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#18221C]">
                {editingId
                  ? 'Update Seed Listing'
                  : language === 'ta'
                  ? 'புதிய விதை விற்பனைப் பட்டியல் பதிவிடு'
                  : 'Publish Agricultural Seeds for Sale'}
              </h2>
              <p className="text-xs text-[#5E6E63] mt-0.5">
                Stored live in Firebase Firestore (`seed_listings`). Sellers can update stock or delete listings anytime.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-[#5E6E63] underline cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Seed Name *</label>
              <input
                type="text"
                required
                value={seedName}
                onChange={(e) => setSeedName(e.target.value)}
                placeholder="e.g., ADT-37 Kuruvai Paddy Seeds"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Seed Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SeedCategory)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {SEED_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.en} ({c.ta})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Variety / Duration (Optional)
              </label>
              <input
                type="text"
                value={variety}
                onChange={(e) => setVariety(e.target.value)}
                placeholder="e.g., CO-51 / 105 days"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Certification Type *
              </label>
              <select
                value={certifiedType}
                onChange={(e) =>
                  setCertifiedType(e.target.value as SeedListingRecord['certifiedType'])
                }
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                <option value="certified">Certified Seed</option>
                <option value="truthfully_labelled">Truthfully Labelled (TL)</option>
                <option value="traditional_heirloom">Traditional / Heirloom</option>
                <option value="farmer_saved">Farmer-Saved Seed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Germination Rate (Optional)
              </label>
              <input
                type="text"
                value={germinationRate}
                onChange={(e) => setGerminationRate(e.target.value)}
                placeholder="e.g., 85%+"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Price (₹) *</label>
              <input
                type="number"
                min="0"
                max="1000000"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="e.g., 55"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Price Unit *</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as SeedListingRecord['unit'])}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {SEED_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Available Stock *
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  required
                  value={stockQuantity}
                  onChange={(e) => setStockQuantity(e.target.value)}
                  placeholder="200"
                  className="w-2/3 rounded-lg border border-[#D4DAD0] px-2.5 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={stockUnit}
                  onChange={(e) => setStockUnit(e.target.value)}
                  placeholder="kg"
                  className="w-1/3 rounded-lg border border-[#D4DAD0] px-2 py-2"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Stock Status *
              </label>
              <select
                value={availabilityStatus}
                onChange={(e) =>
                  setAvailabilityStatus(e.target.value as SeedListingRecord['availabilityStatus'])
                }
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                <option value="in_stock">In Stock</option>
                <option value="low_stock">Low Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">District *</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {TAMIL_NADU_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Taluk</label>
              <input
                type="text"
                value={taluk}
                onChange={(e) => setTaluk(e.target.value)}
                placeholder="Taluk name"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Village</label>
              <input
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="Village / Town"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Seller / FPO / Shop Name *
              </label>
              <input
                type="text"
                required
                value={sellerName}
                onChange={(e) => setSellerName(e.target.value)}
                placeholder="e.g., Delta Farmers FPO"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Seller Type *</label>
              <select
                value={sellerType}
                onChange={(e) => setSellerType(e.target.value as SeedListingRecord['sellerType'])}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                <option value="farmer">Farmer</option>
                <option value="fpo_cooperative">FPO / Co-op Society</option>
                <option value="agro_dealer">Licensed Agro Dealer</option>
                <option value="nursery">Seed Nursery</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Public Contact (Phone / WhatsApp) *
              </label>
              <input
                type="text"
                required
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="e.g., +91 98XXX XXXXX"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">
              Seed Details, Suitable Soil & Packing Notes
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mention sowing season (Kuruvai / Samba / Navarai), seed treatment, minimum order, or pickup/delivery details..."
              className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">
              Seed / Packet Photograph (Optional, auto-compressed for Firestore)
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="text-xs text-[#4E5D53]"
            />
            {imageDataUrl && (
              <div className="mt-2 flex items-center gap-3">
                <img
                  src={imageDataUrl}
                  alt="Seed preview"
                  className="h-20 w-28 rounded-lg object-cover border border-[#E4E7DF]"
                />
                <button
                  type="button"
                  onClick={() => setImageDataUrl('')}
                  className="text-xs text-[#B91C1C] underline cursor-pointer"
                >
                  Remove photo
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Seed Listing'}
            </button>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setActiveTab('browse');
              }}
              className="rounded-lg border border-[#D4DAD0] bg-white px-4 py-2.5 text-xs font-semibold text-[#4E5D53] hover:bg-[#F7F8F5] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: SEED ENQUIRIES */}
      {activeTab === 'enquiries' && (
        <MarketplaceEnquiriesInbox
          enquiryType="seed_enquiry"
          language={language}
          sentEnquiries={sentEnquiries}
          receivedEnquiries={receivedEnquiries}
          isSignedIn={isSignedIn}
          onSignIn={onSignIn}
        />
      )}

      {/* Enquiry Modal */}
      {enquiryTarget && (
        <MarketplaceEnquiryModal
          target={enquiryTarget}
          language={language}
          selectedDistrict={selectedDistrict}
          user={user}
          isSignedIn={isSignedIn}
          onSignIn={onSignIn}
          onClose={() => setEnquiryTarget(null)}
        />
      )}
    </div>
  );
};
