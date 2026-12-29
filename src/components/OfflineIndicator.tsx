import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-6 left-6 z-50 flex items-center gap-2 rounded-md border border-[var(--accent-noca)]/50 bg-[var(--surface-panel)] px-3.5 py-2 text-xs font-medium text-[var(--ink-primary)] shadow-lg">
      <WifiOff className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
      <span>Offline Mode — Running from local device cache</span>
    </div>
  );
};
