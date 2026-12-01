import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Edit3,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Plus,
  Search,
  ShoppingBasket,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { TAMIL_NADU_DISTRICTS } from '../data/tamilNadu';
import { formatTimestamp } from '../lib/api';
import { deleteAgriProduct, saveAgriProduct } from '../lib/firestoreStore';
import type {
  AgriProductCategory,
  AgriProductRecord,
  FarmerUser,
  Language,
  MarketplaceEnquiryRecord,
} from '../types';
import {
  MarketplaceEnquiriesInbox,
  MarketplaceEnquiryModal,
  type EnquiryTarget,
} from './MarketplaceEnquiryPanel';

interface AgriProductsViewProps {
  language: Language;
  selectedDistrict: string;
  products: AgriProductRecord[];
  sentEnquiries: MarketplaceEnquiryRecord[];
  receivedEnquiries: MarketplaceEnquiryRecord[];
  user: FarmerUser | null;
  currentUid: string | null;
  isSignedIn: boolean;
  onSignIn: () => void;
}

const PRODUCT_CATEGORIES: Array<{ value: AgriProductCategory; en: string; ta: string }> = [
  { value: 'vegetables', en: 'Vegetables', ta: 'காய்கறிகள்' },
  { value: 'fruits', en: 'Fruits', ta: 'பழங்கள்' },
  { value: 'paddy', en: 'Paddy & Rice', ta: 'நெல் / அரிசி' },
  { value: 'coconut', en: 'Coconut & Copra', ta: 'தேங்காய் / கொப்பரை' },
  { value: 'groundnut', en: 'Groundnut', ta: 'நிலக்கடலை' },
  { value: 'pulses_grains', en: 'Pulses & Grains', ta: 'பயறு & தானியங்கள்' },
  { value: 'spices_turmeric', en: 'Turmeric & Spices', ta: 'மஞ்சள் & மசாலா' },
  { value: 'sugarcane_jaggery', en: 'Sugarcane & Jaggery', ta: 'கரும்பு & வெல்லம்' },
  { value: 'other', en: 'Other Farm Produce', ta: 'பிற வேளாண் பொருட்கள்' },
];

const PRICE_UNITS: Array<{ value: AgriProductRecord['priceUnit']; label: string }> = [
  { value: 'per_kg', label: 'per kg' },
  { value: 'per_quintal', label: 'per quintal' },
  { value: 'per_tonne', label: 'per tonne' },
  { value: 'per_piece', label: 'per piece' },
  { value: 'per_bunch', label: 'per bunch' },
  { value: 'per_bag', label: 'per bag' },
];

const QUALITY_LABELS: Record<AgriProductRecord['qualityGrade'], string> = {
  farm_fresh: 'Farm Fresh',
  organic: 'Organic / Natural',
  grade_a: 'Grade A Export',
  standard: 'Standard Mandi Grade',
};

export const AgriProductsView: React.FC<AgriProductsViewProps> = ({
  language,
  selectedDistrict,
  products,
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
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState<AgriProductCategory>('vegetables');
  const [price, setPrice] = useState('');
  const [priceUnit, setPriceUnit] = useState<AgriProductRecord['priceUnit']>('per_kg');
  const [availableQuantity, setAvailableQuantity] = useState('');
  const [quantityUnit, setQuantityUnit] = useState('kg');
  const [qualityGrade, setQualityGrade] =
    useState<AgriProductRecord['qualityGrade']>('farm_fresh');
  const [harvestDate, setHarvestDate] = useState(new Date().toISOString().slice(0, 10));
  const [availabilityStatus, setAvailabilityStatus] =
    useState<AgriProductRecord['availabilityStatus']>('available');
  const [district, setDistrict] = useState(user?.district || selectedDistrict);
  const [taluk, setTaluk] = useState(user?.taluk || '');
  const [village, setVillage] = useState(user?.village || '');
  const [sellerName, setSellerName] = useState(user?.name || '');
  const [contactInfo, setContactInfo] = useState('');
  const [description, setDescription] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [enquiryTarget, setEnquiryTarget] = useState<EnquiryTarget | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setProductName('');
    setCategory('vegetables');
    setPrice('');
    setPriceUnit('per_kg');
    setAvailableQuantity('');
    setQuantityUnit('kg');
    setQualityGrade('farm_fresh');
    setHarvestDate(new Date().toISOString().slice(0, 10));
    setAvailabilityStatus('available');
    setDistrict(user?.district || selectedDistrict);
    setTaluk(user?.taluk || '');
    setVillage(user?.village || '');
    setSellerName(user?.name || '');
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

  const handleStartEdit = (item: AgriProductRecord) => {
    setEditingId(item.id);
    setProductName(item.productName);
    setCategory(item.category);
    setPrice(String(item.price));
    setPriceUnit(item.priceUnit);
    setAvailableQuantity(String(item.availableQuantity));
    setQuantityUnit(item.quantityUnit || 'kg');
    setQualityGrade(item.qualityGrade);
    setHarvestDate(item.harvestDate || '');
    setAvailabilityStatus(item.availabilityStatus);
    setDistrict(item.district);
    setTaluk(item.taluk || '');
    setVillage(item.village || '');
    setSellerName(item.sellerName);
    setContactInfo(item.contactInfo);
    setDescription(item.description || '');
    setImageDataUrl(item.imageDataUrl || '');
    setNotice(null);
    setActiveTab('publish');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setNotice('Please sign in with Google to publish farm products to Firebase Firestore.');
      return;
    }
    if (
      productName.trim().length < 2 ||
      !price ||
      !availableQuantity ||
      contactInfo.trim().length < 3
    ) {
      setNotice('Please enter product name, price, available quantity, and seller contact.');
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      await saveAgriProduct(
        {
          productName: productName.trim(),
          category,
          price: Number(price),
          priceUnit,
          availableQuantity: Number(availableQuantity),
          quantityUnit: quantityUnit.trim() || 'kg',
          qualityGrade,
          harvestDate: harvestDate.trim(),
          availabilityStatus,
          district,
          taluk: taluk.trim(),
          village: village.trim(),
          sellerName: sellerName.trim() || user?.name || 'Farmer Seller',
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
          ? 'Product listing updated in Firebase Firestore.'
          : 'Agricultural product published to Firebase Firestore.'
      );
      setActiveTab('browse');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save product listing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAgriProduct(id);
      setConfirmDeleteId(null);
      setNotice('Product listing deleted.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to delete product listing.');
    }
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((item) => {
      if (onlyMine && item.userId !== currentUid) return false;
      if (filterDistrict && item.district !== filterDistrict) return false;
      if (filterCategory && item.category !== filterCategory) return false;
      if (filterAvailability && item.availabilityStatus !== filterAvailability) return false;
      if (!q) return true;
      return (
        item.productName.toLowerCase().includes(q) ||
        (item.village || '').toLowerCase().includes(q) ||
        item.district.toLowerCase().includes(q) ||
        item.sellerName.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
      );
    });
  }, [
    products,
    searchQuery,
    filterDistrict,
    filterCategory,
    filterAvailability,
    onlyMine,
    currentUid,
  ]);

  const enquiryCount =
    sentEnquiries.filter((e) => e.enquiryType === 'product_enquiry').length +
    receivedEnquiries.filter((e) => e.enquiryType === 'product_enquiry').length;

  const formatUnit = (u: AgriProductRecord['priceUnit']) =>
    PRICE_UNITS.find((x) => x.value === u)?.label || u;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18221C]">
            {language === 'ta' ? 'வேளாண் பொருட்கள் சந்தை' : 'Agricultural Products Marketplace'}
          </h1>
          <p className="text-sm text-[#5E6E63] mt-1">
            {language === 'ta'
              ? 'காய்கறிகள், பழங்கள், நெல், தேங்காய், நிலக்கடலை, மஞ்சள் உள்ளிட்ட விவசாய விளைபொருட்களை இடைத்தரகர் இன்றி நேரடியாக விற்பனை மற்றும் கொள்முதல் செய்யுங்கள்.'
              : 'Direct farm-to-buyer marketplace for vegetables, fruits, paddy, coconut, groundnut, turmeric, and Tamil Nadu farm produce.'}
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
            {language === 'ta'
              ? `பொருட்கள் (${products.length})`
              : `Browse Produce (${products.length})`}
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
                ? 'பட்டியலைத் திருத்து'
                : 'Edit Product'
              : language === 'ta'
              ? 'விளைபொருள் பதிவிடு'
              : 'Sell Farm Produce'}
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
            {language === 'ta'
              ? `கொள்முதல் விசாரணைகள் (${enquiryCount})`
              : `Buyer Enquiries (${enquiryCount})`}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Products Listed</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#18221C]">{products.length}</p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Available Now</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#15803D]">
            {products.filter((p) => p.availabilityStatus === 'available').length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Districts Represented</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#18221C]">
            {new Set(products.map((p) => p.district)).size}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Buyer Enquiries</p>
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
              ? 'நேரடி வேளாண் பொருட்களைப் பார்க்கவும், உங்கள் விளைபொருட்களை விற்கவும் மற்றும் விவசாயிகளைத் தொடர்புகொள்ளவும் Google கணக்கில் உள்நுழையவும்.'
              : 'Sign in with Google to view live farm produce listings, sell your harvest directly, or contact farmer sellers.'}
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

      {/* TAB 1: BROWSE PRODUCTS */}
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
                    ? 'தேங்காய், நெல், நிலக்கடலை, காய்கறி, கிராமம் தேடு...'
                    : 'Search coconut, paddy, groundnut, vegetables, village...'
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
              <option value="">All Produce Categories</option>
              {PRODUCT_CATEGORIES.map((c) => (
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
                <option value="">All Statuses</option>
                <option value="available">Available</option>
                <option value="limited">Limited Stock</option>
                <option value="sold_out">Sold Out</option>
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

          {filteredProducts.length === 0 ? (
            <div className="rounded-xl border border-[#E4E7DF] bg-white p-8 text-center space-y-2">
              <ShoppingBasket className="h-8 w-8 text-[#76857B] mx-auto" />
              <p className="text-sm font-semibold text-[#18221C]">
                {language === 'ta'
                  ? 'தேர்ந்தெடுத்த வடிகட்டியில் வேளாண் பொருட்கள் இல்லை.'
                  : 'No agricultural product listings match your current filters.'}
              </p>
              <p className="text-xs text-[#5E6E63]">
                {language === 'ta'
                  ? 'உங்கள் விளைபொருட்களை பதிவிட "விளைபொருள் பதிவிடு" பொத்தானை அழுத்தவும்.'
                  : 'Click "Sell Farm Produce" to publish vegetables, fruits, paddy, coconut, or groundnut.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredProducts.map((item) => {
                const isMine = currentUid !== null && item.userId === currentUid;
                const catLabel =
                  PRODUCT_CATEGORIES.find((c) => c.value === item.category)?.[language] ||
                  item.category;

                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-[#E4E7DF] bg-white overflow-hidden flex flex-col"
                  >
                    {item.imageDataUrl ? (
                      <img
                        src={item.imageDataUrl}
                        alt={item.productName}
                        className="h-44 w-full object-cover border-b border-[#E4E7DF]"
                      />
                    ) : (
                      <div className="h-36 w-full bg-[#F2F5F0] border-b border-[#E4E7DF] flex flex-col items-center justify-center text-[#5E6E63] gap-1.5">
                        <ShoppingBasket className="h-8 w-8 text-[#1B5E3A]/70" />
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
                              {item.productName}
                            </h3>
                          </div>
                          <span
                            className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border shrink-0 ${
                              item.availabilityStatus === 'available'
                                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                                : item.availabilityStatus === 'limited'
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
                            <span className="text-xs text-[#5E6E63]">
                              {formatUnit(item.priceUnit)}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#4E5D53] font-mono-num">
                            <Package className="h-3.5 w-3.5 text-[#1B5E3A]" />
                            {item.availableQuantity} {item.quantityUnit}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4E5D53]">
                          <span className="inline-flex items-center gap-1 font-medium text-[#154B2E]">
                            <Sparkles className="h-3.5 w-3.5" />
                            {QUALITY_LABELS[item.qualityGrade]}
                          </span>
                          {item.harvestDate && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-[#76857B]" />
                              Harvest: {item.harvestDate}
                            </span>
                          )}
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
                            <span className="truncate">{item.sellerName}</span>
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
                                enquiryType: 'product_enquiry',
                                listingId: item.id,
                                listingTitle: item.productName,
                                sellerId: item.userId,
                                sellerName: item.sellerName,
                                sellerContact: item.contactInfo,
                                locationLabel: [item.village, item.district]
                                  .filter(Boolean)
                                  .join(', '),
                                priceLabel: `₹${item.price.toLocaleString('en-IN')} ${formatUnit(item.priceUnit)}`,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            {language === 'ta' ? 'விற்பனையாளரைத் தொடர்புகொள்' : 'Contact Seller'}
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

      {/* TAB 2: PUBLISH / EDIT PRODUCT */}
      {activeTab === 'publish' && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#E4E7DF] bg-white p-6 space-y-4 text-sm max-w-3xl"
        >
          <div className="flex items-center justify-between border-b border-[#ECEFE8] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#18221C]">
                {editingId
                  ? 'Update Farm Product Listing'
                  : language === 'ta'
                  ? 'புதிய வேளாண் விளைபொருள் பதிவிடு'
                  : 'Sell Agricultural Products Directly to Buyers'}
              </h2>
              <p className="text-xs text-[#5E6E63] mt-0.5">
                Stored live in Firebase Firestore (`agri_products`). Farmers control prices, quantities, and availability.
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
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g., Pollachi Green Coconuts / Samba Paddy / Small Onion"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Produce Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AgriProductCategory)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.en} ({c.ta})
                  </option>
                ))}
              </select>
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
                placeholder="e.g., 35"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Price Unit *</label>
              <select
                value={priceUnit}
                onChange={(e) => setPriceUnit(e.target.value as AgriProductRecord['priceUnit'])}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {PRICE_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Available Quantity *
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  required
                  value={availableQuantity}
                  onChange={(e) => setAvailableQuantity(e.target.value)}
                  placeholder="500"
                  className="w-2/3 rounded-lg border border-[#D4DAD0] px-2.5 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={quantityUnit}
                  onChange={(e) => setQuantityUnit(e.target.value)}
                  placeholder="kg"
                  className="w-1/3 rounded-lg border border-[#D4DAD0] px-2 py-2"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Availability *
              </label>
              <select
                value={availabilityStatus}
                onChange={(e) =>
                  setAvailabilityStatus(
                    e.target.value as AgriProductRecord['availabilityStatus']
                  )
                }
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                <option value="available">Available</option>
                <option value="limited">Limited Quantity</option>
                <option value="sold_out">Sold Out</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Quality Grade *
              </label>
              <select
                value={qualityGrade}
                onChange={(e) =>
                  setQualityGrade(e.target.value as AgriProductRecord['qualityGrade'])
                }
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                <option value="farm_fresh">Farm Fresh</option>
                <option value="organic">Organic / Natural</option>
                <option value="grade_a">Grade A Export</option>
                <option value="standard">Standard Mandi Grade</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Harvest Date (Optional)
              </label>
              <input
                type="date"
                value={harvestDate}
                onChange={(e) => setHarvestDate(e.target.value)}
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Farmer / Producer Group Name *
              </label>
              <input
                type="text"
                required
                value={sellerName}
                onChange={(e) => setSellerName(e.target.value)}
                placeholder="e.g., Selvam Natural Farms"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Public Seller Contact (Phone / WhatsApp) *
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
              Product Description & Pickup / Delivery Terms
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe moisture/ripeness, minimum wholesale or retail quantity, farm-gate pickup, or nearby mandi transport availability..."
              className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">
              Product Photograph (Optional, auto-compressed for Firestore)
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
                  alt="Product preview"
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
              {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Product'}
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

      {/* TAB 3: BUYER ENQUIRIES */}
      {activeTab === 'enquiries' && (
        <MarketplaceEnquiriesInbox
          enquiryType="product_enquiry"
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
