import { Timestamp, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  OperationType,
  SUPER_ADMIN_BOOTSTRAP_EMAIL,
  db,
  handleFirestoreError,
} from '../firebase/config';
import { ContactSettings } from '../types';

export const DEFAULT_CONTACT_EMAIL = SUPER_ADMIN_BOOTSTRAP_EMAIL;

export const DEFAULT_MISSION_TEXT =
  'CLUTCHZONE brings fair, transparent, and competitive Free Fire esports tournaments to players across India — with verified match results, timely kill rewards, and responsive community support.';

const CONTACT_DOC_PATH = 'contactSettings';
const CONTACT_DOC_ID = 'public';

export function buildDefaultContactSettings(): ContactSettings {
  return {
    id: CONTACT_DOC_ID,
    missionText: DEFAULT_MISSION_TEXT,
    email: DEFAULT_CONTACT_EMAIL,
    phone: '',
    telegramUrl: '',
    whatsappUrl: '',
    instagramUrl: '',
    youtubeUrl: '',
    address: 'INDIA',
    updatedBy: 'system',
    updatedAt: Timestamp.now(),
  };
}

export function normalizeSocialUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (
    /^(www\.|m\.)?(t\.me|telegram\.me|wa\.me|whatsapp\.com|chat\.whatsapp\.com|instagram\.com|youtube\.com|youtu\.be)\//i.test(
      trimmed
    )
  ) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function isValidOptionalHttpsUrl(raw: string): boolean {
  const trimmed = normalizeSocialUrl(raw);
  if (!trimmed) return true;
  if (trimmed.length > 300) return false;
  return trimmed.startsWith('https://');
}

export async function getContactSettings(): Promise<ContactSettings> {
  const defaults = buildDefaultContactSettings();
  try {
    const snap = await getDoc(doc(db, CONTACT_DOC_PATH, CONTACT_DOC_ID));
    if (!snap.exists()) {
      return defaults;
    }
    const data = snap.data() as Partial<ContactSettings>;
    return {
      ...defaults,
      ...data,
      id: CONTACT_DOC_ID,
      missionText: (data.missionText || '').trim() || DEFAULT_MISSION_TEXT,
      email: (data.email || '').trim() || DEFAULT_CONTACT_EMAIL,
      phone: (data.phone || '').trim(),
      telegramUrl: normalizeSocialUrl(data.telegramUrl),
      whatsappUrl: normalizeSocialUrl(data.whatsappUrl),
      instagramUrl: normalizeSocialUrl(data.instagramUrl),
      youtubeUrl: normalizeSocialUrl(data.youtubeUrl),
      address: (data.address || '').trim() || 'INDIA',
    };
  } catch (err) {
    console.warn('Could not load contact settings, falling back to verified defaults:', err);
    return defaults;
  }
}

export async function saveContactSettings(
  actorUid: string,
  input: {
    missionText: string;
    email: string;
    phone: string;
    telegramUrl: string;
    whatsappUrl: string;
    instagramUrl: string;
    youtubeUrl: string;
    address: string;
  }
): Promise<void> {
  const telegramUrl = normalizeSocialUrl(input.telegramUrl);
  const whatsappUrl = normalizeSocialUrl(input.whatsappUrl);
  const instagramUrl = normalizeSocialUrl(input.instagramUrl);
  const youtubeUrl = normalizeSocialUrl(input.youtubeUrl);

  const socialFields: Array<[string, string]> = [
    ['Telegram URL', telegramUrl],
    ['WhatsApp URL', whatsappUrl],
    ['Instagram URL', instagramUrl],
    ['YouTube URL', youtubeUrl],
  ];

  for (const [label, val] of socialFields) {
    if (!isValidOptionalHttpsUrl(val)) {
      throw new Error(`${label} must start with https:// or be left empty.`);
    }
  }

  try {
    await setDoc(doc(db, CONTACT_DOC_PATH, CONTACT_DOC_ID), {
      id: CONTACT_DOC_ID,
      missionText: input.missionText.trim().slice(0, 1000) || DEFAULT_MISSION_TEXT,
      email: input.email.trim().slice(0, 254),
      phone: input.phone.trim().slice(0, 40),
      telegramUrl: telegramUrl.slice(0, 300),
      whatsappUrl: whatsappUrl.slice(0, 300),
      instagramUrl: instagramUrl.slice(0, 300),
      youtubeUrl: youtubeUrl.slice(0, 300),
      address: input.address.trim().slice(0, 200) || 'INDIA',
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${CONTACT_DOC_PATH}/${CONTACT_DOC_ID}`);
  }
}
