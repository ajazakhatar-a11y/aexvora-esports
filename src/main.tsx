import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { isNativeAndroidApp } from './utils/platform';
import './index.css';

if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  !import.meta.env.DEV &&
  !isNativeAndroidApp()
) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(<App />);
