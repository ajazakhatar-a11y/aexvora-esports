import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { OperationType, db, handleFirestoreError, storage } from '../firebase/config';
import { HomeBanner } from '../types';

const BANNERS_COLLECTION = 'homeBanners';
const MAX_DATA_URL_LENGTH = 220_000;

export function isValidBannerImageSource(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.length < 10 || trimmed.length > 250_000) return false;
  return (
    trimmed.startsWith('https://') ||
    /^\/assets\/[a-zA-Z0-9_./-]+$/.test(trimmed) ||
    /^\/src\/assets\/[a-zA-Z0-9_./-]+$/.test(trimmed) ||
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  );
}

export function normalizeBannerLinkUrl(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (/^(www\.)?(youtube\.com|youtu\.be|m\.youtube\.com)\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function isYouTubeUrl(url?: string): boolean {
  const normalized = normalizeBannerLinkUrl(url);
  if (!normalized.startsWith('https://')) return false;
  try {
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'youtu.be' ||
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com'
    );
  } catch {
    return false;
  }
}

export function isValidBannerLinkUrl(url?: string): boolean {
  const trimmed = normalizeBannerLinkUrl(url);
  if (!trimmed) return true;
  if (trimmed.length > 300) return false;
  return (
    trimmed.startsWith('https://') ||
    /^\/[a-zA-Z0-9_/?=&\-#]*$/.test(trimmed)
  );
}

function sortBanners(items: HomeBanner[]): HomeBanner[] {
  return [...items].sort((a, b) => {
    const orderDiff = (a.order ?? 0) - (b.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    const aMs = a.createdAt?.toMillis?.() ?? 0;
    const bMs = b.createdAt?.toMillis?.() ?? 0;
    return bMs - aMs;
  });
}

export async function listHomeBanners(activeOnly = false): Promise<HomeBanner[]> {
  try {
    const q = activeOnly
      ? query(collection(db, BANNERS_COLLECTION), where('active', '==', true))
      : query(collection(db, BANNERS_COLLECTION));
    const snap = await getDocs(q);
    return sortBanners(snap.docs.map((d) => d.data() as HomeBanner));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, BANNERS_COLLECTION);
  }
}

export function subscribeHomeBanners(
  activeOnly: boolean,
  onChange: (banners: HomeBanner[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = activeOnly
    ? query(collection(db, BANNERS_COLLECTION), where('active', '==', true))
    : query(collection(db, BANNERS_COLLECTION));
  return onSnapshot(
    q,
    (snap) => {
      onChange(sortBanners(snap.docs.map((d) => d.data() as HomeBanner)));
    },
    (err) => {
      console.warn('Home banners subscription error:', err);
      onError?.(err);
    }
  );
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl);
        const maxWidths = [1280, 1024, 800, 640];
        const qualities = [0.82, 0.72, 0.6, 0.5];

        for (const maxWidth of maxWidths) {
          const scale = Math.min(1, maxWidth / Math.max(1, img.width));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Could not initialize image compressor.'));
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          for (const q of qualities) {
            const webp = canvas.toDataURL('image/webp', q);
            if (webp.length <= MAX_DATA_URL_LENGTH && webp.startsWith('data:image/webp;base64,')) {
              resolve(webp);
              return;
            }
            const jpeg = canvas.toDataURL('image/jpeg', q);
            if (jpeg.length <= MAX_DATA_URL_LENGTH && jpeg.startsWith('data:image/jpeg;base64,')) {
              resolve(jpeg);
              return;
            }
          }
        }
        reject(
          new Error('Image is too large even after compression. Please choose a smaller banner image.')
        );
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = objectUrl;
  });
}

async function uploadImageToFolder(
  folder: 'homeBanners' | 'tournamentBanners',
  entityId: string,
  file: File,
  label: string
): Promise<string> {
  const isImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp)$/i.test(file.name || '');
  if (!isImage) {
    throw new Error(`${label} must be PNG, JPEG, or WebP.`);
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error(`${label} image must be 4MB or smaller.`);
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const safeId = entityId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'image';
  const storageRef = ref(storage, `${folder}/${safeId}/${Date.now()}.${ext}`);

  try {
    await Promise.race([
      uploadBytes(storageRef, file, { contentType: file.type || 'image/jpeg' }),
      new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error('Storage upload timed out')), 6000)
      ),
    ]);
    return await getDownloadURL(storageRef);
  } catch (storageErr) {
    console.warn(`Storage ${label} upload fell back to compressed image:`, storageErr);
    return compressImageToDataUrl(file);
  }
}

export async function uploadBannerImage(bannerId: string, file: File): Promise<string> {
  return uploadImageToFolder('homeBanners', bannerId, file, 'Banner');
}

export async function uploadTournamentBannerImage(
  tournamentId: string,
  file: File
): Promise<string> {
  return uploadImageToFolder('tournamentBanners', tournamentId, file, 'Tournament banner');
}

export async function saveHomeBanner(params: {
  id?: string;
  imageUrl: string;
  title?: string;
  description?: string;
  linkUrl?: string;
  order: number;
  active: boolean;
  actorUid: string;
}): Promise<string> {
  const cleanImage = params.imageUrl.trim();
  if (!isValidBannerImageSource(cleanImage)) {
    throw new Error('Please upload a valid banner image or enter an https:// image URL.');
  }

  const cleanTitle = (params.title || '').trim().slice(0, 80);
  const cleanDescription = (params.description || '').trim().slice(0, 200);
  const cleanLink = normalizeBannerLinkUrl(params.linkUrl);
  if (!isValidBannerLinkUrl(cleanLink)) {
    throw new Error('Link must be a valid YouTube/https:// URL or an internal route (e.g. /tournaments).');
  }

  const safeOrder = Math.max(0, Math.min(1000, Math.round(Number(params.order) || 0)));

  if (params.id) {
    const docRef = doc(db, BANNERS_COLLECTION, params.id);
    const payload: Record<string, unknown> = {
      imageUrl: cleanImage,
      title: cleanTitle,
      description: cleanDescription,
      linkUrl: cleanLink,
      order: safeOrder,
      active: Boolean(params.active),
      updatedAt: serverTimestamp(),
    };
    try {
      await updateDoc(docRef, payload);
      return params.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${BANNERS_COLLECTION}/${params.id}`);
    }
  }

  const bannerId = `banner_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const docRef = doc(db, BANNERS_COLLECTION, bannerId);
  try {
    await setDoc(docRef, {
      id: bannerId,
      imageUrl: cleanImage,
      title: cleanTitle,
      description: cleanDescription,
      linkUrl: cleanLink,
      order: safeOrder,
      active: Boolean(params.active),
      createdBy: params.actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return bannerId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${BANNERS_COLLECTION}/${bannerId}`);
  }
}

export async function toggleHomeBannerActive(bannerId: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, BANNERS_COLLECTION, bannerId), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${BANNERS_COLLECTION}/${bannerId}`);
  }
}

export async function deleteHomeBanner(bannerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, BANNERS_COLLECTION, bannerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${BANNERS_COLLECTION}/${bannerId}`);
  }
}

export async function reorderHomeBanners(orderedBanners: HomeBanner[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    orderedBanners.forEach((banner, idx) => {
      batch.update(doc(db, BANNERS_COLLECTION, banner.id), {
        order: idx,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, BANNERS_COLLECTION);
  }
}
