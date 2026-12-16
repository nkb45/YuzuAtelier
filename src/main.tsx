import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {AuthModal} from './components/AuthModal.tsx';
import {AuthProvider} from './contexts/AuthContext.tsx';
import './index.css';

registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(
  <AuthProvider>
    <App />
    <AuthModal />
  </AuthProvider>
);
