export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  const ua = window.navigator?.userAgent || '';
  const isAndroidWebView = /; wv\)/i.test(ua);
  const isCapacitorOrigin =
    window.location.hostname === 'localhost' && window.location.protocol === 'https:';
  return isAndroidWebView || isCapacitorOrigin;
}
