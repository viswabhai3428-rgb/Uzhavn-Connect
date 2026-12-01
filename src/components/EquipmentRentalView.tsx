import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Tractor,
  Trash2,
  User,
} from 'lucide-react';
import { TAMIL_NADU_DISTRICTS } from '../data/tamilNadu';
import { formatTimestamp } from '../lib/api';
import { deleteEquipmentRental, saveEquipmentRental } from '../lib/firestoreStore';
import type {
  EquipmentCategory,
  EquipmentRentalRecord,
  FarmerUser,
  Language,
  MarketplaceEnquiryRecord,
} from '../types';
import {
  MarketplaceEnquiriesInbox,
  MarketplaceEnquiryModal,
  type EnquiryTarget,
} from './MarketplaceEnquiryPanel';

interface EquipmentRentalViewProps {
  language: Language;
  selectedDistrict: string;
  rentals: EquipmentRentalRecord[];
  sentEnquiries: MarketplaceEnquiryRecord[];
  receivedEnquiries: MarketplaceEnquiryRecord[];
  user: FarmerUser | null;
  currentUid: string | null;
  isSignedIn: boolean;
  onSignIn: () => void;
}

const EQUIPMENT_CATEGORIES: Array<{ value: EquipmentCategory; en: string; ta: string }> = [
  { value: 'tractor', en: 'Tractor', ta: 'டிராக்டர்' },
  { value: 'rotavator', en: 'Rotavator', ta: 'ரோட்டாவேட்டர்' },
  { value: 'harvester', en: 'Combine Harvester', ta: 'அறுவடை இயந்திரம்' },
  { value: 'power_tiller', en: 'Power Tiller', ta: 'பவர் டில்லர்' },
  { value: 'sprayer', en: 'Power / Boom Sprayer', ta: 'தெளிப்பான்' },
  { value: 'seed_drill', en: 'Seed Drill / Planter', ta: 'விதைப்புக் கருவி' },
  { value: 'cultivator', en: 'Cultivator / Plough', ta: 'கலப்பை / உழவு கருவி' },
  { value: 'thresher', en: 'Thresher', ta: 'கதிரடிக்கும் இயந்திரம்' },
  { value: 'water_pump', en: 'Water Pump / Motor', ta: 'நீர் பம்ப்' },
  { value: 'other', en: 'Other Equipment', ta: 'பிற கருவிகள்' },
];

const PRICE_UNITS: Array<{ value: EquipmentRentalRecord['priceUnit']; label: string }> = [
  { value: 'per_hour', label: 'per hour' },
  { value: 'per_day', label: 'per day' },
  { value: 'per_acre', label: 'per acre' },
];

export const EquipmentRentalView: React.FC<EquipmentRentalViewProps> = ({
  language,
  selectedDistrict,
  rentals,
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
  const [equipmentName, setEquipmentName] = useState('');
  const [category, setCategory] = useState<EquipmentCategory>('tractor');
  const [brandModel, setBrandModel] = useState('');
  const [horsepowerOrSpec, setHorsepowerOrSpec] = useState('');
  const [rentalPrice, setRentalPrice] = useState('');
  const [priceUnit, setPriceUnit] = useState<EquipmentRentalRecord['priceUnit']>('per_hour');
  const [availabilityStatus, setAvailabilityStatus] =
    useState<EquipmentRentalRecord['availabilityStatus']>('available');
  const [district, setDistrict] = useState(user?.district || selectedDistrict);
  const [taluk, setTaluk] = useState(user?.taluk || '');
  const [village, setVillage] = useState(user?.village || '');
  const [ownerName, setOwnerName] = useState(user?.name || '');
  const [contactInfo, setContactInfo] = useState('');
  const [description, setDescription] = useState('');
  const [operatorIncluded, setOperatorIncluded] = useState(true);
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [enquiryTarget, setEnquiryTarget] = useState<EnquiryTarget | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setEquipmentName('');
    setCategory('tractor');
    setBrandModel('');
    setHorsepowerOrSpec('');
    setRentalPrice('');
    setPriceUnit('per_hour');
    setAvailabilityStatus('available');
    setDistrict(user?.district || selectedDistrict);
    setTaluk(user?.taluk || '');
    setVillage(user?.village || '');
    setOwnerName(user?.name || '');
    setContactInfo('');
    setDescription('');
    setOperatorIncluded(true);
    setImageDataUrl('');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || file.size > 5 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onloadend = () => setImageDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleStartEdit = (item: EquipmentRentalRecord) => {
    setEditingId(item.id);
    setEquipmentName(item.equipmentName);
    setCategory(item.category);
    setBrandModel(item.brandModel || '');
    setHorsepowerOrSpec(item.horsepowerOrSpec || '');
    setRentalPrice(String(item.rentalPrice));
    setPriceUnit(item.priceUnit);
    setAvailabilityStatus(item.availabilityStatus);
    setDistrict(item.district);
    setTaluk(item.taluk || '');
    setVillage(item.village || '');
    setOwnerName(item.ownerName);
    setContactInfo(item.contactInfo);
    setDescription(item.description || '');
    setOperatorIncluded(item.operatorIncluded);
    setImageDataUrl(item.imageDataUrl || '');
    setNotice(null);
    setActiveTab('publish');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setNotice('Please sign in with Google to publish equipment rentals to Firebase Firestore.');
      return;
    }
    if (equipmentName.trim().length < 2 || !rentalPrice || contactInfo.trim().length < 3) {
      setNotice('Please enter equipment name, valid rental price, and owner contact details.');
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      await saveEquipmentRental(
        {
          equipmentName: equipmentName.trim(),
          category,
          brandModel: brandModel.trim(),
          horsepowerOrSpec: horsepowerOrSpec.trim(),
          rentalPrice: Number(rentalPrice),
          priceUnit,
          availabilityStatus,
          district,
          taluk: taluk.trim(),
          village: village.trim(),
          ownerName: ownerName.trim() || user?.name || 'Equipment Owner',
          contactInfo: contactInfo.trim(),
          description: description.trim(),
          imageDataUrl: imageDataUrl || '',
          operatorIncluded,
        },
        editingId
      );
      const wasEditing = Boolean(editingId);
      resetForm();
      setNotice(
        wasEditing
          ? 'Equipment listing updated in Firebase Firestore.'
          : 'Equipment listing published to Firebase Firestore.'
      );
      setActiveTab('browse');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save equipment listing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteEquipmentRental(id);
      setConfirmDeleteId(null);
      setNotice('Equipment listing deleted.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to delete listing.');
    }
  };

  const filteredRentals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rentals.filter((item) => {
      if (onlyMine && item.userId !== currentUid) return false;
      if (filterDistrict && item.district !== filterDistrict) return false;
      if (filterCategory && item.category !== filterCategory) return false;
      if (filterAvailability && item.availabilityStatus !== filterAvailability) return false;
      if (!q) return true;
      return (
        item.equipmentName.toLowerCase().includes(q) ||
        (item.brandModel || '').toLowerCase().includes(q) ||
        (item.village || '').toLowerCase().includes(q) ||
        item.district.toLowerCase().includes(q) ||
        item.ownerName.toLowerCase().includes(q)
      );
    });
  }, [rentals, searchQuery, filterDistrict, filterCategory, filterAvailability, onlyMine, currentUid]);

  const enquiryCount =
    sentEnquiries.filter((e) => e.enquiryType === 'equipment_rental').length +
    receivedEnquiries.filter((e) => e.enquiryType === 'equipment_rental').length;

  const formatUnit = (unit: EquipmentRentalRecord['priceUnit']) =>
    PRICE_UNITS.find((u) => u.value === unit)?.label || unit;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18221C]">
            {language === 'ta'
              ? 'டிராக்டர் & வேளாண் கருவி வாடகை'
              : 'Tractor & Agricultural Equipment Rental'}
          </h1>
          <p className="text-sm text-[#5E6E63] mt-1">
            {language === 'ta'
              ? 'தமிழ்நாடு முழுவதும் டிராக்டர், ரோட்டாவேட்டர், அறுவடை இயந்திரங்களை வாடகைக்கு கண்டறியவும் அல்லது உங்கள் கருவிகளைப் பதிவிடவும்.'
              : 'Find tractors, rotavators, harvesters, and farm machinery for rent across Tamil Nadu or list your own equipment.'}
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
            {language === 'ta' ? `கருவிகள் (${rentals.length})` : `Browse Equipment (${rentals.length})`}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!editingId && user?.name && !ownerName) setOwnerName(user.name);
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
                : 'Edit Listing'
              : language === 'ta'
              ? 'கருவியைப் பதிவிடு'
              : 'Publish Equipment'}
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
            {language === 'ta' ? `விசாரணைகள் (${enquiryCount})` : `Rental Enquiries (${enquiryCount})`}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Total Equipment Listed</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#18221C]">{rentals.length}</p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Available Now</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#15803D]">
            {rentals.filter((r) => r.availabilityStatus === 'available').length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Districts Covered</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-[#18221C]">
            {new Set(rentals.map((r) => r.district)).size}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7DF] bg-white p-4">
          <p className="text-xs text-[#5E6E63]">Active Rental Enquiries</p>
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
              ? 'நேரடி வாடகைப் பட்டியல்களைப் பார்க்கவும், கருவிகளைப் பதிவிடவும் மற்றும் உரிமையாளர்களைத் தொடர்புகொள்ளவும் Google கணக்கில் உள்நுழையவும்.'
              : 'Sign in with Google to browse live Firebase equipment listings, publish your machinery, or send rental enquiries.'}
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

      {/* TAB 1: BROWSE EQUIPMENT */}
      {activeTab === 'browse' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <section className="rounded-xl border border-[#E4E7DF] bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-[#76857B] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  language === 'ta'
                    ? 'டிராக்டர், மாடல், கிராமம் அல்லது உரிமையாளர் தேடு...'
                    : 'Search tractor, model, village, or owner...'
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
              <option value="">All Equipment Types</option>
              {EQUIPMENT_CATEGORIES.map((c) => (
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
                <option value="booked">Booked</option>
                <option value="unavailable">Unavailable</option>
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

          {/* Listings Grid */}
          {filteredRentals.length === 0 ? (
            <div className="rounded-xl border border-[#E4E7DF] bg-white p-8 text-center space-y-2">
              <Tractor className="h-8 w-8 text-[#76857B] mx-auto" />
              <p className="text-sm font-semibold text-[#18221C]">
                {language === 'ta'
                  ? 'தேர்ந்தெடுத்த வடிகட்டியில் வாடகைக் கருவிகள் இல்லை.'
                  : 'No equipment rental listings match your current filters.'}
              </p>
              <p className="text-xs text-[#5E6E63]">
                {language === 'ta'
                  ? 'முதல் வாடகைக் கருவியைப் பதிவிட "கருவியைப் பதிவிடு" பொத்தானை அழுத்தவும்.'
                  : 'Click "Publish Equipment" to list a tractor or agricultural implement, or clear your filters.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredRentals.map((item) => {
                const isMine = currentUid !== null && item.userId === currentUid;
                const catLabel =
                  EQUIPMENT_CATEGORIES.find((c) => c.value === item.category)?.[language] ||
                  item.category;

                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-[#E4E7DF] bg-white overflow-hidden flex flex-col"
                  >
                    {item.imageDataUrl ? (
                      <img
                        src={item.imageDataUrl}
                        alt={item.equipmentName}
                        className="h-44 w-full object-cover border-b border-[#E4E7DF]"
                      />
                    ) : (
                      <div className="h-36 w-full bg-[#F2F5F0] border-b border-[#E4E7DF] flex flex-col items-center justify-center text-[#5E6E63] gap-1.5">
                        <Tractor className="h-8 w-8 text-[#1B5E3A]/70" />
                        <span className="text-xs font-medium">{catLabel}</span>
                      </div>
                    )}

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-medium text-[#5E6E63]">
                              {catLabel}
                              {item.operatorIncluded ? ' · Operator Included' : ''}
                              {item.isSample ? ' · Sample Demo' : ''}
                            </p>
                            <h3 className="text-base font-bold text-[#18221C] leading-snug mt-0.5">
                              {item.equipmentName}
                            </h3>
                          </div>
                          <span
                            className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border shrink-0 ${
                              item.availabilityStatus === 'available'
                                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                                : item.availabilityStatus === 'booked'
                                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                            }`}
                          >
                            {item.availabilityStatus}
                          </span>
                        </div>

                        <div className="flex items-baseline gap-1.5">
                          <span className="text-xl font-bold font-mono-num text-[#154B2E]">
                            ₹{item.rentalPrice.toLocaleString('en-IN')}
                          </span>
                          <span className="text-xs text-[#5E6E63]">{formatUnit(item.priceUnit)}</span>
                        </div>

                        {(item.brandModel || item.horsepowerOrSpec) && (
                          <p className="text-xs text-[#4E5D53]">
                            {[item.brandModel, item.horsepowerOrSpec].filter(Boolean).join(' · ')}
                          </p>
                        )}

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
                            <span className="truncate">{item.ownerName}</span>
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
                                enquiryType: 'equipment_rental',
                                listingId: item.id,
                                listingTitle: item.equipmentName,
                                sellerId: item.userId,
                                sellerName: item.ownerName,
                                sellerContact: item.contactInfo,
                                locationLabel: [item.village, item.district].filter(Boolean).join(', '),
                                priceLabel: `₹${item.rentalPrice.toLocaleString('en-IN')} ${formatUnit(item.priceUnit)}`,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            {language === 'ta' ? 'வாடகை விசாரணை' : 'Contact Owner'}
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

      {/* TAB 2: PUBLISH / EDIT EQUIPMENT */}
      {activeTab === 'publish' && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#E4E7DF] bg-white p-6 space-y-4 text-sm max-w-3xl"
        >
          <div className="flex items-center justify-between border-b border-[#ECEFE8] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#18221C]">
                {editingId
                  ? 'Update Equipment Rental Listing'
                  : language === 'ta'
                  ? 'புதிய டிராக்டர் / கருவி வாடகை பதிவிடு'
                  : 'Publish Tractor or Agricultural Equipment for Rent'}
              </h2>
              <p className="text-xs text-[#5E6E63] mt-0.5">
                Stored live in Firebase Firestore (`equipment_rentals`). You can edit or delete your listing anytime.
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
                Equipment Name *
              </label>
              <input
                type="text"
                required
                value={equipmentName}
                onChange={(e) => setEquipmentName(e.target.value)}
                placeholder="e.g., Mahindra 575 DI Tractor + Rotavator"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Equipment Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EquipmentCategory)}
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                {EQUIPMENT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.en} ({c.ta})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Brand & Model (Optional)
              </label>
              <input
                type="text"
                value={brandModel}
                onChange={(e) => setBrandModel(e.target.value)}
                placeholder="e.g., John Deere 5050D / Kubota DC-68G"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Horsepower / Attachments (Optional)
              </label>
              <input
                type="text"
                value={horsepowerOrSpec}
                onChange={(e) => setHorsepowerOrSpec(e.target.value)}
                placeholder="e.g., 50 HP, 4WD, 6-ft rotavator"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Rental Price (₹) *
              </label>
              <input
                type="number"
                min="0"
                max="1000000"
                required
                value={rentalPrice}
                onChange={(e) => setRentalPrice(e.target.value)}
                placeholder="e.g., 900"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">Rate Unit *</label>
              <select
                value={priceUnit}
                onChange={(e) => setPriceUnit(e.target.value as EquipmentRentalRecord['priceUnit'])}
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
                Availability *
              </label>
              <select
                value={availabilityStatus}
                onChange={(e) =>
                  setAvailabilityStatus(
                    e.target.value as EquipmentRentalRecord['availabilityStatus']
                  )
                }
                className="w-full rounded-lg border border-[#D4DAD0] bg-white px-3 py-2"
              >
                <option value="available">Available</option>
                <option value="booked">Currently Booked</option>
                <option value="unavailable">Unavailable</option>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Owner / Custom Hiring Center Name *
              </label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g., Murugan Agro Machinery"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                Public Rental Contact (Phone / WhatsApp) *
              </label>
              <input
                type="text"
                required
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="e.g., +91 98XXX XXXXX (6 AM - 8 PM)"
                className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#18221C] cursor-pointer">
            <input
              type="checkbox"
              checked={operatorIncluded}
              onChange={(e) => setOperatorIncluded(e.target.checked)}
              className="rounded border-[#D4DAD0]"
            />
            Driver / Operator included in rental price
          </label>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">
              Description & Rental Terms
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include fuel policy, service radius in km, attachments available, and minimum booking hours..."
              className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D53] mb-1">
              Equipment Photograph (Optional, auto-compressed for Firestore)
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
                  alt="Preview"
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
              {submitting
                ? 'Saving...'
                : editingId
                ? 'Save Changes'
                : 'Publish Equipment Listing'}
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

      {/* TAB 3: RENTAL ENQUIRIES */}
      {activeTab === 'enquiries' && (
        <MarketplaceEnquiriesInbox
          enquiryType="equipment_rental"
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
