import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './mobile.css';
import App from './App.tsx';
import { useGameStore } from './store/game';
import { useDatabaseStore } from './store/database';
import { registrarApp } from './lib/pwa';

// Apenas em DEV: expõe os stores no console para depuração/benchmark.
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__stores = { game: useGameStore, db: useDatabaseStore };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registrarApp();
