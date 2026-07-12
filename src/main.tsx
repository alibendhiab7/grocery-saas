import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Register PWA Service Worker for offline installs (disabled in Capacitor native environment)
if ('serviceWorker' in navigator && !(window as any).Capacitor) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(reg => {
        console.log('Service Worker registered successfully:', reg.scope);
        // Force check for updates immediately
        reg.update().catch(err => {
          console.warn('Service Worker update check failed:', err);
        });
      })
      .catch(err => console.error('Service Worker registration failed:', err));
  });
}
