import React, { useState } from 'react';
import { CheckCircle2, Mail, MessageSquare, Send, Trash2, X } from 'lucide-react';
import { TAMIL_NADU_DISTRICTS } from '../data/tamilNadu';
import { formatTimestamp } from '../lib/api';
import {
  closeMarketplaceEnquiry,
  createMarketplaceEnquiry,
  deleteMarketplaceEnquiry,
  respondToMarketplaceEnquiry,
} from '../lib/firestoreStore';
import type { FarmerUser, Language, MarketplaceEnquiryRecord } from '../types';

export interface EnquiryTarget {
  enquiryType: MarketplaceEnquiryRecord['enquiryType'];
  listingId: string;
  listingTitle: string;
  sellerId: string;
  sellerName: string;
  sellerContact: string;
  locationLabel: string;
  priceLabel: string;
}

interface EnquiryModalProps {
  target: EnquiryTarget;
  language: Language;
  selectedDistrict: string;
  user: FarmerUser | null;
  isSignedIn: boolean;
  onSignIn: () => void;
  onClose: () => void;
}

export const MarketplaceEnquiryModal: React.FC<EnquiryModalProps> = ({
  target,
  language,
  selectedDistrict,
  user,
  isSignedIn,
  onSignIn,
  onClose,
}) => {
  const [buyerName, setBuyerName] = useState(user?.name || '');
  const [buyerContact, setBuyerContact] = useState(user?.phone || '');
  const [buyerDistrict, setBuyerDistrict] = useState(user?.district || selectedDistrict);
  const [requestedQty, setRequestedQty] = useState(
    target.enquiryType === 'equipment_rental' ? '1 day / 3 hours' : '50 kg'
  );
  const [preferredDate, setPreferredDate] = useState(new Date().toISOString().slice(0, 10));
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setError(
        language === 'ta'
          ? 'விசாரணை அனுப்ப Google கணக்கில் உள்நுழையவும்.'
          : 'Please sign in with Google to send an enquiry.'
      );
      return;
    }
    if (!buyerName.trim() || buyerContact.trim().length < 3 || message.trim().length < 3) {
      setError(
        language === 'ta'
          ? 'பெயர், தொடர்பு எண் மற்றும் செய்தியை முழுமையாக உள்ளிடவும்.'
          : 'Please fill in your name, contact details, and a short message.'
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await createMarketplaceEnquiry({
        enquiryType: target.enquiryType,
        listingId: target.listingId,
        listingTitle: target.listingTitle,
        sellerId: target.sellerId,
        sellerName: target.sellerName,
        buyerName: buyerName.trim(),
        buyerContact: buyerContact.trim(),
        buyerDistrict,
        requestedQuantityOrDuration: requestedQty.trim() || 'Standard request',
        preferredDate,
        message: message.trim(),
      });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#E4E7DF] bg-white shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7DF] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#18221C] truncate">
              {target.enquiryType === 'equipment_rental'
                ? language === 'ta'
                  ? 'வாடகை விசாரணை அனுப்பு'
                  : 'Send Equipment Rental Enquiry'
                : language === 'ta'
                ? 'விற்பனையாளரைத் தொடர்புகொள்'
                : 'Send Buyer Enquiry'}
            </h3>
            <p className="text-xs text-[#5E6E63] mt-0.5 truncate">
              {target.listingTitle} · {target.priceLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#5E6E63] hover:text-[#18221C] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          <div className="mb-4 rounded-lg border border-[#E4E7DF] bg-[#F7F8F5] p-3 text-xs text-[#4E5D53] space-y-1">
            <p>
              <strong className="text-[#18221C]">
                {target.enquiryType === 'equipment_rental' ? 'Owner:' : 'Seller:'}
              </strong>{' '}
              {target.sellerName} ({target.locationLabel})
            </p>
            <p>
              <strong className="text-[#18221C]">Listed Contact:</strong> {target.sellerContact}
            </p>
          </div>

          {sent ? (
            <div className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-3 text-sm text-[#14532D]">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                <span>
                  {language === 'ta'
                    ? 'உங்கள் விசாரணை வெற்றிகரமாக அனுப்பப்பட்டது!'
                    : 'Your enquiry has been saved and shared privately with the listing owner.'}
                </span>
              </div>
              <p className="text-xs text-[#166534]">
                {language === 'ta'
                  ? 'அனுப்பிய விசாரணைகள் தாவலில் அதன் நிலையைப் பார்க்கலாம்.'
                  : 'You can track replies anytime in the Enquiries tab.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer"
              >
                {language === 'ta' ? 'மூடு' : 'Done'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                    {language === 'ta' ? 'உங்கள் பெயர் *' : 'Your Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Farmer / Buyer name"
                    className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                    {language === 'ta' ? 'தொடர்பு எண் / WhatsApp *' : 'Phone / Callback Contact *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerContact}
                    onChange={(e) => setBuyerContact(e.target.value)}
                    placeholder="e.g., +91 98XXX XXXXX"
                    className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                    {language === 'ta' ? 'உங்கள் மாவட்டம்' : 'Your District'}
                  </label>
                  <select
                    value={buyerDistrict}
                    onChange={(e) => setBuyerDistrict(e.target.value)}
                    className="w-full rounded-lg border border-[#D4DAD0] bg-white px-2.5 py-2 text-sm"
                  >
                    {TAMIL_NADU_DISTRICTS.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                    {target.enquiryType === 'equipment_rental'
                      ? language === 'ta'
                        ? 'தேவையான காலம் / ஏக்கர் *'
                        : 'Needed Duration / Acres *'
                      : language === 'ta'
                      ? 'தேவையான அளவு *'
                      : 'Requested Quantity *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={requestedQty}
                    onChange={(e) => setRequestedQty(e.target.value)}
                    placeholder={target.enquiryType === 'equipment_rental' ? 'e.g., 4 hours / 3 acres' : 'e.g., 100 kg'}
                    className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                  {language === 'ta' ? 'விருப்பமான தேதி' : 'Preferred Date'}
                </label>
                <input
                  type="date"
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4E5D53] mb-1">
                  {language === 'ta' ? 'செய்தி / விவரம் *' : 'Message / Requirement Details *'}
                </label>
                <textarea
                  rows={3}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={
                    target.enquiryType === 'equipment_rental'
                      ? 'Mention village location, field condition, and preferred time slot...'
                      : 'Ask about availability, pickup/delivery options, or bulk pricing...'
                  }
                  className="w-full rounded-lg border border-[#D4DAD0] px-3 py-2 text-sm"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B] flex items-center justify-between gap-2">
                  <span>{error}</span>
                  {!isSignedIn && (
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="font-semibold underline whitespace-nowrap cursor-pointer"
                    >
                      Sign In
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-[#D4DAD0] bg-white px-4 py-2 text-xs font-semibold text-[#4E5D53] hover:bg-[#F7F8F5] cursor-pointer"
                >
                  {language === 'ta' ? 'ரத்து செய்' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submitting
                    ? language === 'ta'
                      ? 'அனுப்புகிறது...'
                      : 'Sending...'
                    : language === 'ta'
                    ? 'விசாரணை அனுப்பு'
                    : 'Send Enquiry'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

interface EnquiriesInboxProps {
  enquiryType: MarketplaceEnquiryRecord['enquiryType'];
  language: Language;
  sentEnquiries: MarketplaceEnquiryRecord[];
  receivedEnquiries: MarketplaceEnquiryRecord[];
  isSignedIn: boolean;
  onSignIn: () => void;
}

export const MarketplaceEnquiriesInbox: React.FC<EnquiriesInboxProps> = ({
  enquiryType,
  language,
  sentEnquiries,
  receivedEnquiries,
  isSignedIn,
  onSignIn,
}) => {
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const mySent = sentEnquiries.filter((e) => e.enquiryType === enquiryType);
  const myReceived = receivedEnquiries.filter((e) => e.enquiryType === enquiryType);

  const handleSellerReply = async (id: string, status: 'responded' | 'closed') => {
    const replyText = (replyDrafts[id] || '').trim();
    if (!replyText && status === 'responded') return;
    setBusyId(id);
    setActionError(null);
    try {
      await respondToMarketplaceEnquiry(
        id,
        replyText || 'Marked closed by listing owner.',
        status
      );
      setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update enquiry.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBuyerClose = async (id: string) => {
    setBusyId(id);
    setActionError(null);
    try {
      await closeMarketplaceEnquiry(id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to close enquiry.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setActionError(null);
    try {
      await deleteMarketplaceEnquiry(id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete enquiry.');
    } finally {
      setBusyId(null);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="rounded-xl border border-[#E4E7DF] bg-white p-6 text-center space-y-3">
        <p className="text-sm font-medium text-[#18221C]">
          {language === 'ta'
            ? 'உங்கள் விசாரணைகளைப் பார்க்க Google கணக்கில் உள்நுழையவும்.'
            : 'Sign in with Google to view your sent and received enquiries.'}
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {actionError && (
        <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Received Enquiries (For Sellers / Equipment Owners) */}
        <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#ECEFE8] pb-3">
            <h3 className="text-sm font-semibold text-[#18221C] flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#1B5E3A]" />
              {language === 'ta'
                ? `பெறப்பட்ட விசாரணைகள் (${myReceived.length})`
                : `Received Enquiries on My Listings (${myReceived.length})`}
            </h3>
          </div>

          {myReceived.length === 0 ? (
            <p className="text-xs text-[#5E6E63] py-3">
              {language === 'ta'
                ? 'உங்கள் பட்டியல்களுக்கு இதுவரை விசாரணைகள் வரவில்லை.'
                : 'No incoming enquiries received on your listings yet.'}
            </p>
          ) : (
            <div className="divide-y divide-[#ECEFE8]">
              {myReceived.map((enq) => (
                <div key={enq.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-[#18221C]">{enq.listingTitle}</p>
                    <span
                      className={`font-semibold uppercase text-[10px] px-2 py-0.5 rounded border ${
                        enq.status === 'pending'
                          ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                          : enq.status === 'responded'
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                          : 'bg-[#F3F4F6] border-[#E5E7EB] text-[#4B5563]'
                      }`}
                    >
                      {enq.status}
                    </span>
                  </div>
                  <p className="text-[#4E5D53]">
                    <strong>From:</strong> {enq.buyerName} ({enq.buyerDistrict}) ·{' '}
                    <strong>Contact:</strong> <span className="font-mono-num">{enq.buyerContact}</span>
                  </p>
                  <p className="text-[#4E5D53]">
                    <strong>Request:</strong> {enq.requestedQuantityOrDuration}
                    {enq.preferredDate ? ` · Date: ${enq.preferredDate}` : ''}
                  </p>
                  <p className="rounded-lg bg-[#F7F8F5] border border-[#ECEFE8] p-2.5 text-[#18221C]">
                    {enq.message}
                  </p>
                  {enq.sellerReply && (
                    <p className="rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] p-2.5 text-[#14532D]">
                      <strong>Your Reply:</strong> {enq.sellerReply}
                    </p>
                  )}
                  <p className="text-[11px] text-[#76857B]">
                    Updated: {formatTimestamp(enq.timestamp)}
                  </p>
                  {enq.status !== 'closed' && (
                    <div className="pt-1 space-y-2">
                      <input
                        type="text"
                        value={replyDrafts[enq.id] || ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [enq.id]: e.target.value }))
                        }
                        placeholder="Type reply (availability, final rate, pickup time)..."
                        className="w-full rounded-lg border border-[#D4DAD0] px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === enq.id || !(replyDrafts[enq.id] || '').trim()}
                          onClick={() => handleSellerReply(enq.id, 'responded')}
                          className="rounded-lg bg-[#1B5E3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer disabled:opacity-50"
                        >
                          Send Reply
                        </button>
                        <button
                          type="button"
                          disabled={busyId === enq.id}
                          onClick={() => handleSellerReply(enq.id, 'closed')}
                          className="rounded-lg border border-[#D4DAD0] bg-white px-3 py-1.5 text-xs font-medium text-[#4E5D53] hover:bg-[#F7F8F5] cursor-pointer disabled:opacity-50"
                        >
                          Mark Closed
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Sent Enquiries (For Buyers / Renters) */}
        <section className="rounded-xl border border-[#E4E7DF] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#ECEFE8] pb-3">
            <h3 className="text-sm font-semibold text-[#18221C] flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#1B5E3A]" />
              {language === 'ta'
                ? `நான் அனுப்பிய விசாரணைகள் (${mySent.length})`
                : `My Sent Enquiries (${mySent.length})`}
            </h3>
          </div>

          {mySent.length === 0 ? (
            <p className="text-xs text-[#5E6E63] py-3">
              {language === 'ta'
                ? 'நீங்கள் இதுவரை எந்த விசாரணையும் அனுப்பவில்லை.'
                : 'You have not sent any enquiries in this section yet.'}
            </p>
          ) : (
            <div className="divide-y divide-[#ECEFE8]">
              {mySent.map((enq) => (
                <div key={enq.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-[#18221C]">{enq.listingTitle}</p>
                    <span
                      className={`font-semibold uppercase text-[10px] px-2 py-0.5 rounded border ${
                        enq.status === 'pending'
                          ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                          : enq.status === 'responded'
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                          : 'bg-[#F3F4F6] border-[#E5E7EB] text-[#4B5563]'
                      }`}
                    >
                      {enq.status}
                    </span>
                  </div>
                  <p className="text-[#4E5D53]">
                    <strong>To:</strong> {enq.sellerName} · <strong>Requested:</strong>{' '}
                    {enq.requestedQuantityOrDuration}
                    {enq.preferredDate ? ` · ${enq.preferredDate}` : ''}
                  </p>
                  <p className="rounded-lg bg-[#F7F8F5] border border-[#ECEFE8] p-2.5 text-[#18221C]">
                    {enq.message}
                  </p>
                  {enq.sellerReply && (
                    <p className="rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] p-2.5 text-[#14532D]">
                      <strong>Owner/Seller Reply:</strong> {enq.sellerReply}
                    </p>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-[#76857B]">
                      {formatTimestamp(enq.timestamp)}
                    </span>
                    <div className="flex items-center gap-2">
                      {enq.status !== 'closed' && (
                        <button
                          type="button"
                          disabled={busyId === enq.id}
                          onClick={() => handleBuyerClose(enq.id)}
                          className="text-xs font-medium text-[#4E5D53] hover:text-[#18221C] underline cursor-pointer"
                        >
                          Close
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === enq.id}
                        onClick={() => handleDelete(enq.id)}
                        className="inline-flex items-center gap-1 text-xs text-[#B91C1C] hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
