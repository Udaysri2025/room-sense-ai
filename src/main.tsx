import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthProvider } from './hooks/useAuth.tsx';
import { RoomSenseDataProvider } from './hooks/useRoomSenseData.tsx';
import './index.css';

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AuthProvider>
      <RoomSenseDataProvider>
        <App />
      </RoomSenseDataProvider>
    </AuthProvider>
  </ErrorBoundary>
);
