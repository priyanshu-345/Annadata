import React from 'react';
import ReactDOM from 'react-dom/client';
import { API_BASE_URL } from './config/apiBase';
import App from './App';
import './index.css';

// Transparently rewrite legacy localhost:8010 API calls to VITE_API_BASE_URL / LAN IP in production & APK
if (typeof window !== 'undefined' && API_BASE_URL !== 'http://localhost:8010') {
  const origFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('http://localhost:8010')) {
      return origFetch(input.replace('http://localhost:8010', API_BASE_URL), init);
    }
    return origFetch(input, init);
  };
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
