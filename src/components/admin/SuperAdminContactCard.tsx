import React, { useEffect, useState } from 'react';
import { Mail, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  DEFAULT_CONTACT_EMAIL,
  DEFAULT_MISSION_TEXT,
  getContactSettings,
  saveContactSettings,
} from '../../services/contactService';
import { getErrorMessage } from '../../utils/format';

export const SuperAdminContactCard: React.FC = () => {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [missionText, setMissionText] = useState(DEFAULT_MISSION_TEXT);
  const [email, setEmail] = useState(DEFAULT_CONTACT_EMAIL);
  const [phone, setPhone] = useState('');
  const [telegramUrl, setTelegramUrl] = useState('');
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [address, setAddress] = useState('INDIA');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const data = await getContactSettings();
      if (!active) return;
      setMissionText(data.missionText);
      setEmail(data.email);
      setPhone(data.phone);
      setTelegramUrl(data.telegramUrl);
      setWhatsappUrl(data.whatsappUrl);
      setInstagramUrl(data.instagramUrl);
      setYoutubeUrl(data.youtubeUrl);
      setAddress(data.address || 'INDIA');
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      await saveContactSettings(profile.uid, {
        missionText,
        email,
        phone,
        telegramUrl,
        whatsappUrl,
        instagramUrl,
        youtubeUrl,
        address,
      });
      showToast('Contact Us details updated.', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save Contact Us details.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white border border-[#DCE9F8] rounded-xl p-5 space-y-4"
    >
      <div>
        <h3 className="font-display text-xl font-bold text-[#102A43] flex items-center gap-2">
          <Mail className="w-5 h-5 text-[#168BFF]" />
          Contact Us Details
        </h3>
        <p className="text-xs text-[#5A7184]">
          Configure real support email, phone/ID, and official social links shown on the Contact Us screen. Leave any field empty if not used.
        </p>
      </div>

      <div className="space-y-3">
        <div>
          <label className="block text-xs text-[#5A7184] mb-1">Our Mission</label>
          <textarea
            rows={2}
            maxLength={1000}
            value={missionText}
            onChange={(e) => setMissionText(e.target.value)}
            className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-xs text-[#102A43]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-[#5A7184] mb-1">Support Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={DEFAULT_CONTACT_EMAIL}
              className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-xs text-[#102A43]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#5A7184] mb-1">Phone / Support ID (Optional)</label>
            <input
              type="text"
              maxLength={40}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +91 XXXXX XXXXX"
              className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-xs text-[#102A43]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-[#5A7184] mb-1">Telegram URL (https://)</label>
            <input
              type="url"
              value={telegramUrl}
              onChange={(e) => setTelegramUrl(e.target.value)}
              placeholder="https://t.me/..."
              className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-xs font-mono text-[#102A43]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#5A7184] mb-1">WhatsApp URL (https://)</label>
            <input
              type="url"
              value={whatsappUrl}
              onChange={(e) => setWhatsappUrl(e.target.value)}
              placeholder="https://whatsapp.com/channel/..."
              className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-xs font-mono text-[#102A43]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#5A7184] mb-1">Instagram URL (https://)</label>
            <input
              type="url"
              value={instagramUrl}
              onChange={(e) => setInstagramUrl(e.target.value)}
              placeholder="https://instagram.com/..."
              className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-xs font-mono text-[#102A43]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#5A7184] mb-1">YouTube Channel URL (https://)</label>
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://youtube.com/@..."
              className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-xs font-mono text-[#102A43]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-[#5A7184] mb-1">Address</label>
          <input
            type="text"
            maxLength={200}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="INDIA"
            className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-xs text-[#102A43]"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl cz-grad-brand text-white font-bold text-sm hover:opacity-95 disabled:opacity-50 cursor-pointer shadow-sm"
      >
        <Save className="w-4 h-4" />
        {saving ? 'Saving...' : 'Save Contact Details'}
      </button>
    </form>
  );
};
