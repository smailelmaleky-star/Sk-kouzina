import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {LanguageProvider} from './utils/i18n';
import './index.css';

if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
  registerSW({immediate: true});
}

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <App />
  </LanguageProvider>
);
