import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {AuthModal} from './components/AuthModal.tsx';
import {AuthProvider} from './contexts/AuthContext.tsx';
import {markPwaOfflineReady, setPwaUpdateNeedsRefresh} from './hooks/usePWAInstall.ts';
import './index.css';

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    setPwaUpdateNeedsRefresh(updateSW);
  },
  onOfflineReady() {
    markPwaOfflineReady();
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    window.setInterval(() => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      void registration.update().catch(() => {});
    }, 30 * 60 * 1000);
  },
});

createRoot(document.getElementById('root')!).render(
  <AuthProvider>
    <App />
    <AuthModal />
  </AuthProvider>
);
