export interface StorageEstimateInfo {
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
  supported: boolean;
}

export function isWakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}

export async function requestScreenWakeLock(): Promise<WakeLockSentinel | null> {
  if (!isWakeLockSupported()) return null;
  try {
    return await navigator.wakeLock.request('screen');
  } catch {
    return null;
  }
}

export async function releaseScreenWakeLock(sentinel: WakeLockSentinel | null): Promise<void> {
  if (!sentinel) return;
  try {
    await sentinel.release();
  } catch {
    // Ignore if already released
  }
}

export function updateAppBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      void Promise.resolve(nav.setAppBadge(count)).catch(() => {});
    } else if (typeof nav.clearAppBadge === 'function') {
      void Promise.resolve(nav.clearAppBadge()).catch(() => {});
    }
  } catch {
    // Ignore unsupported platforms
  }
}

export function canNativeShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function shareContent(payload: {
  title?: string;
  text?: string;
  url?: string;
}): Promise<'shared' | 'copied' | 'cancelled'> {
  if (canNativeShare()) {
    try {
      await navigator.share(payload);
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }
  const fallback = [payload.title, payload.text, payload.url].filter(Boolean).join('\n');
  if (fallback && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(fallback);
      return 'copied';
    } catch {
      // Ignore
    }
  }
  return 'cancelled';
}

export async function readClipboardText(): Promise<string | null> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) return null;
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

export async function getStorageEstimate(): Promise<StorageEstimateInfo> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return { usageBytes: 0, quotaBytes: 0, percentUsed: 0, supported: false };
  }
  try {
    const est = await navigator.storage.estimate();
    const usageBytes = est.usage ?? 0;
    const quotaBytes = est.quota ?? 0;
    const percentUsed =
      quotaBytes > 0 ? Math.min(100, Math.round((usageBytes / quotaBytes) * 1000) / 10) : 0;
    return { usageBytes, quotaBytes, percentUsed, supported: true };
  } catch {
    return { usageBytes: 0, quotaBytes: 0, percentUsed: 0, supported: false };
  }
}

export type TabSyncMessage =
  | { type: 'theme'; sender: string; value: 'dark' | 'light' }
  | { type: 'reminders'; sender: string; value: string }
  | { type: 'customMacros'; sender: string; value: string }
  | { type: 'favoriteSiteIds'; sender: string; value: string };

export const TAB_SYNC_CHANNEL_NAME = 'skynoca_tab_sync_v1';

export async function getStoragePersisted(): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persisted) return null;
  try {
    return await navigator.storage.persisted();
  } catch {
    return null;
  }
}

export async function requestPersistentStorage(): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return null;
  try {
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

interface EyeDropperResult {
  sRGBHex: string;
}

interface EyeDropperCtor {
  new (): { open: () => Promise<EyeDropperResult> };
}

export function isEyeDropperSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'EyeDropper' in window;
}

export async function pickScreenColorHex(): Promise<string | null> {
  if (!isEyeDropperSupported()) return null;
  const ctor = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;
  if (!ctor) return null;
  try {
    const picker = new ctor();
    const res = await picker.open();
    return res?.sRGBHex ?? null;
  } catch {
    return null;
  }
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.fullscreenEnabled);
}

export function isDocumentFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.fullscreenElement);
}

export async function toggleDocumentFullscreen(forceState?: boolean): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  try {
    const currentlyFull = Boolean(document.fullscreenElement);
    const wantFull = forceState !== undefined ? forceState : !currentlyFull;
    if (wantFull && !currentlyFull && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
      return true;
    }
    if (!wantFull && currentlyFull && document.exitFullscreen) {
      await document.exitFullscreen();
      return false;
    }
    return Boolean(document.fullscreenElement);
  } catch {
    return Boolean(document.fullscreenElement);
  }
}

export function triggerHapticPulse(pattern: number | number[] = [35, 30, 35]): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

export interface DeviceCapabilitiesSnapshot {
  online: boolean;
  cpuCores: number | null;
  memoryGb: number | null;
  connectionType: string | null;
  downlinkMbps: number | null;
  reducedMotion: boolean;
  mediaRecorderSupported: boolean;
  eyeDropperSupported: boolean;
  fullscreenSupported: boolean;
  vibrationSupported: boolean;
  wakeLockSupported: boolean;
}

export function getDeviceCapabilitiesSnapshot(): DeviceCapabilitiesSnapshot {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      online: true,
      cpuCores: null,
      memoryGb: null,
      connectionType: null,
      downlinkMbps: null,
      reducedMotion: false,
      mediaRecorderSupported: false,
      eyeDropperSupported: false,
      fullscreenSupported: false,
      vibrationSupported: false,
      wakeLockSupported: false,
    };
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { effectiveType?: string; downlink?: number };
  };
  return {
    online: navigator.onLine,
    cpuCores: typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null,
    memoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    connectionType: nav.connection?.effectiveType ?? null,
    downlinkMbps: typeof nav.connection?.downlink === 'number' ? nav.connection.downlink : null,
    reducedMotion: Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches),
    mediaRecorderSupported: typeof MediaRecorder !== 'undefined',
    eyeDropperSupported: isEyeDropperSupported(),
    fullscreenSupported: isFullscreenSupported(),
    vibrationSupported: typeof navigator.vibrate === 'function',
    wakeLockSupported: isWakeLockSupported(),
  };
}

