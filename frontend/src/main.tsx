import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { DiscoveryProvider } from './context/DiscoveryContext';
import { SimulationProvider } from './context/SimulationContext';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <ToastProvider>
        <DiscoveryProvider>
          <SimulationProvider>
            <App />
          </SimulationProvider>
        </DiscoveryProvider>
      </ToastProvider>
    </AuthProvider>
  </React.StrictMode>,
);

