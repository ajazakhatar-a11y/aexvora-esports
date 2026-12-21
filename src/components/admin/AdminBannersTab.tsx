import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  deleteHomeBanner,
  isValidBannerImageSource,
  isValidBannerLinkUrl,
  isYouTubeUrl,
  listHomeBanners,
  normalizeBannerLinkUrl,
  reorderHomeBanners,
  saveHomeBanner,
  toggleHomeBannerActive,
  uploadBannerImage,
} from '../../services/bannerService';
import { HomeBanner } from '../../types';
import { getErrorMessage } from '../../utils/format';

export const AdminBannersTab: React.FC = () => {
  const { profile } = useAuth();
  const { showToast, confirm } = useToast();

  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [active, setActive] = useState(true);

  const loadBanners = async () => {
    setLoading(true);
    try {
      const items = await listHomeBanners(false);
      setBanners(items);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load home banners.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBanners();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setImageUrl('');
    setTitle('');
    setDescription('');
    setLinkUrl('');
    setActive(true);
  };

  const handleEdit = (banner: HomeBanner) => {
    setEditingId(banner.id);
    setImageUrl(banner.imageUrl);
    setTitle(banner.title || '');
    setDescription(banner.description || '');
    setLinkUrl(banner.linkUrl || '');
    setActive(Boolean(banner.active));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    try {
      const url = await uploadBannerImage(editingId || `new_${Date.now()}`, file);
      setImageUrl(url);
      showToast('Banner image ready to save.', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to process banner image.'), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    if (!isValidBannerImageSource(imageUrl)) {
      showToast('Please upload a banner image or provide a valid https:// image URL.', 'error');
      return;
    }
    const normalizedLink = normalizeBannerLinkUrl(linkUrl);
    if (!isValidBannerLinkUrl(normalizedLink)) {
      showToast('Enter a valid YouTube/https:// link or internal route like /tournaments.', 'error');
      return;
    }

    setSaving(true);
    try {
      const existing = banners.find((b) => b.id === editingId);
      await saveHomeBanner({
        id: editingId || undefined,
        imageUrl,
        title,
        description,
        linkUrl: normalizedLink,
        order: existing ? existing.order : banners.length,
        active,
        actorUid: profile.uid,
      });
      showToast(
        editingId
          ? 'Home banner updated.'
          : 'Banner slide added! You can add more slides anytime.',
        'success'
      );
      resetForm();
      await loadBanners();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save banner.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (banner: HomeBanner) => {
    try {
      await toggleHomeBannerActive(banner.id, !banner.active);
      showToast(banner.active ? 'Banner hidden from Home.' : 'Banner activated on Home.', 'info');
      await loadBanners();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update banner status.'), 'error');
    }
  };

  const handleDelete = async (banner: HomeBanner) => {
    const ok = await confirm({
      title: 'Delete Home Banner?',
      message: banner.title
        ? `Remove "${banner.title}" permanently from the Home carousel?`
        : 'Remove this banner permanently from the Home carousel?',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;

    try {
      await deleteHomeBanner(banner.id);
      if (editingId === banner.id) resetForm();
      showToast('Banner deleted.', 'success');
      await loadBanners();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to delete banner.'), 'error');
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= banners.length) return;
    const next = [...banners];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setBanners(next);
    try {
      await reorderHomeBanners(next);
      showToast('Banner order updated.', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to reorder banners.'), 'error');
      await loadBanners();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSave}
        className="lg:col-span-5 cz-glass relative overflow-hidden rounded-2xl p-5 space-y-4 h-fit"
      >
        <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-xl font-bold text-[#102A43] flex items-center gap-2">
              <ImagePlus className="w-5 h-5 text-[#4F46E5]" />
              {editingId ? 'Edit Promo / Video Banner' : 'Add Promo / Video Banner'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#5A7184] hover:text-[#102A43] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>
          <p className="text-[11px] text-[#475569] leading-relaxed">
            Upload multiple rotating Home banners (e.g. <strong>How to Use CLUTCHZONE</strong>) linked to your YouTube video. Tournament match banners are uploaded separately inside the <strong>Tournaments</strong> tab.
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[#5A7184]">
            Banner Image (16:9 or wide thumbnail, PNG/JPEG/WebP)
          </label>
          {imageUrl && isValidBannerImageSource(imageUrl) ? (
            <div className="relative aspect-[16/7] rounded-xl overflow-hidden border border-[#DCE9F8] bg-[#E0F2FE]">
              <img
                src={imageUrl}
                alt="Banner preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setImageUrl('')}
                className="absolute top-2 right-2 p-1.5 rounded-full bg-white/90 text-[#102A43] border border-[#DCE9F8] hover:bg-white cursor-pointer"
                aria-label="Remove banner image"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="aspect-[16/7] rounded-xl border border-dashed border-[#B6D4F3] bg-[#F4F9FF] flex items-center justify-center text-xs text-[#5A7184]">
              Upload an image or paste an https:// URL below
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#E0F2FE] border border-[#B6D4F3] text-xs font-semibold text-[#102A43] hover:bg-[#CEE9FD] cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#168BFF]" />
              <span>{uploading ? 'Processing...' : 'Upload Image'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={handleFileChange}
              />
            </label>
          </div>

          <input
            type="text"
            value={imageUrl.startsWith('data:image/') ? '' : imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder={
              imageUrl.startsWith('data:image/')
                ? 'Uploaded image ready (or paste https:// URL to replace)'
                : 'https://example.com/banner.jpg'
            }
            className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-xs text-[#102A43] focus:outline-none focus:border-[#4F46E5]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A7184] mb-1">
            Title (Optional)
          </label>
          <input
            type="text"
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. How to Use CLUTCHZONE"
            className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-sm text-[#102A43] focus:outline-none focus:border-[#4F46E5]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A7184] mb-1">
            Description (Optional)
          </label>
          <textarea
            rows={2}
            maxLength={200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Tap to watch our step-by-step YouTube guide"
            className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-sm text-[#102A43] focus:outline-none focus:border-[#4F46E5]"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[#5A7184]">
            YouTube Video / Destination Link (Optional)
          </label>
          <input
            type="text"
            maxLength={300}
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://youtu.be/... or https://youtube.com/watch?v=..."
            className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-xs font-mono text-[#102A43] focus:outline-none focus:border-[#4F46E5]"
          />
          {isYouTubeUrl(linkUrl) && (
            <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 pt-0.5">
              <Play className="w-3 h-3 fill-current" />
              YouTube video detected — tapping this banner opens your video.
            </p>
          )}
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-[#102A43] cursor-pointer">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="accent-[#168BFF]"
          />
          Show on Home screen carousel
        </label>

        <button
          type="submit"
          disabled={saving || uploading}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl cz-grad-brand text-white font-extrabold text-sm hover:opacity-95 shadow-sm disabled:opacity-50 cursor-pointer"
        >
          {editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {saving ? 'Saving...' : editingId ? 'Update Banner Slide' : 'Add Banner Slide'}
        </button>
      </form>

      <section className="lg:col-span-7 cz-glass relative overflow-hidden rounded-2xl p-5 space-y-4">
        <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl font-bold text-[#102A43]">
              Home Carousel Slides ({banners.length})
            </h3>
            <p className="text-xs text-[#5A7184]">
              Add as many banners as you want — all active slides auto-rotate on Home. Use arrows to reorder.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-24 rounded-xl bg-[#E0F2FE]/50 border border-[#DCE9F8] animate-pulse"
              />
            ))}
          </div>
        ) : banners.length === 0 ? (
          <div className="bg-[#F4F9FF] border border-dashed border-[#B6D4F3] rounded-xl p-8 text-center">
            <p className="text-sm font-semibold text-[#102A43]">No Banners Uploaded</p>
            <p className="text-xs text-[#5A7184] mt-1">
              Add your first banner using the form to show a rotating carousel on the Home screen.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {banners.map((banner, idx) => (
              <div
                key={banner.id}
                className="bg-[#F4F9FF] border border-[#DCE9F8] rounded-xl p-3 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
              >
                <div className="w-full sm:w-40 aspect-[16/8] rounded-lg overflow-hidden bg-[#E0F2FE] border border-[#CFE2F7] shrink-0">
                  <img
                    src={banner.imageUrl}
                    alt={banner.title || `Banner ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-bold text-[#168BFF]">
                      #{idx + 1}
                    </span>
                    <p className="text-sm font-bold text-[#102A43] truncate">
                      {banner.title || 'Untitled Banner'}
                    </p>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wide ${
                        banner.active ? 'text-emerald-700' : 'text-[#5A7184]'
                      }`}
                    >
                      {banner.active ? 'Active' : 'Hidden'}
                    </span>
                    {isYouTubeUrl(banner.linkUrl) && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#4F46E5] bg-[#EEF2FF] px-1.5 py-0.5 rounded">
                        <Play className="w-2.5 h-2.5 fill-current" />
                        YouTube Video
                      </span>
                    )}
                  </div>
                  {banner.description && (
                    <p className="text-xs text-[#5A7184] line-clamp-1">{banner.description}</p>
                  )}
                  {banner.linkUrl && (
                    <p className="text-[11px] font-mono text-[#2563EB] truncate">
                      → {banner.linkUrl}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    aria-label="Move banner up"
                    className="p-2 rounded-lg bg-white border border-[#CFE2F7] text-[#102A43] hover:bg-[#E0F2FE] disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === banners.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    aria-label="Move banner down"
                    className="p-2 rounded-lg bg-white border border-[#CFE2F7] text-[#102A43] hover:bg-[#E0F2FE] disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(banner)}
                    aria-label={banner.active ? 'Hide banner' : 'Show banner'}
                    className="p-2 rounded-lg bg-white border border-[#CFE2F7] text-[#102A43] hover:bg-[#E0F2FE] cursor-pointer"
                  >
                    {banner.active ? (
                      <Eye className="w-3.5 h-3.5 text-[#168BFF]" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-[#5A7184]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEdit(banner)}
                    aria-label="Edit banner"
                    className="p-2 rounded-lg bg-white border border-[#CFE2F7] text-[#102A43] hover:bg-[#E0F2FE] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#168BFF]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(banner)}
                    aria-label="Delete banner"
                    className="p-2 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
