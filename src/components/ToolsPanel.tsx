import React, { useEffect, useRef, useState } from 'react';
import type { VaultDataset } from '../types/studio';
import {
  formatBytes,
  parseCsv,
  rowsToCsv,
  sha256Hex,
  triggerLocalDownload,
} from '../lib/localVault';
import { GALLERY_PLATES } from '../data/collections';
import { getAvailableSpeechVoices } from '../lib/voiceEngine';
import {
  canNativeShare,
  getDeviceCapabilitiesSnapshot,
  getStorageEstimate,
  getStoragePersisted,
  isDocumentFullscreen,
  isEyeDropperSupported,
  isFullscreenSupported,
  isWakeLockSupported,
  pickScreenColorHex,
  readClipboardText,
  requestPersistentStorage,
  shareContent,
  toggleDocumentFullscreen,
  triggerHapticPulse,
  type DeviceCapabilitiesSnapshot,
  type StorageEstimateInfo,
} from '../lib/webSpecialties';
import {
  Bell,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  FileCode2,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Mic,
  Minimize2,
  Pipette,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  Smartphone,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';

export type ToolTab = 'transform' | 'optics' | 'text-crypto' | 'audio' | 'web-lab';

interface ToolsPanelProps {
  onSaveOutputToVault: (params: {
    name: string;
    format: 'csv' | 'json' | 'text' | 'image';
    content: string;
    imageDataUrl?: string;
    description: string;
    tags: string[];
  }) => Promise<void>;
  datasets: VaultDataset[];
  onOpenFolderPicker: () => Promise<void>;
  requestedTab?: { tab: ToolTab; nonce: number } | null;
}

type ImageFilter = 'original' | 'edge' | 'chromatic' | 'halftone' | 'grayscale' | 'invert';

function detectClipboardFormat(raw: string): 'csv' | 'json' | 'text' {
  const trimmed = raw.trim();
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // Not valid JSON
    }
  }
  const lines = trimmed.split(/\r?\n/).filter(Boolean);
  if (lines.length >= 2 && lines[0].includes(',') && lines[1].includes(',')) {
    return 'csv';
  }
  return 'text';
}

export const ToolsPanel: React.FC<ToolsPanelProps> = ({
  onSaveOutputToVault,
  datasets,
  onOpenFolderPicker,
  requestedTab,
}) => {
  const [toolTab, setToolTab] = useState<ToolTab>(requestedTab?.tab ?? 'transform');

  useEffect(() => {
    if (requestedTab?.tab) {
      setToolTab(requestedTab.tab);
    }
  }, [requestedTab]);

  // 1. Data Transformer state
  const [transformInput, setTransformInput] = useState<string>(
    datasets.find((d) => d.format === 'csv')?.content ??
      'name,altitude,speed\nalpha,12000,82\nbeta,9400,91\nalpha,12000,82\ngamma,4100,45'
  );
  const [transformOutput, setTransformOutput] = useState<string>('');
  const [transformFormat, setTransformFormat] = useState<'csv' | 'json'>('json');
  const [transformMsg, setTransformMsg] = useState<string>('');
  const [copiedTransform, setCopiedTransform] = useState(false);

  // 2. Optical Image Lab state
  const imageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const [imageFilter, setImageFilter] = useState<ImageFilter>('grayscale');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [imageName, setImageName] = useState<string>('studio_plate.png');
  const [hasLoadedImage, setHasLoadedImage] = useState<boolean>(false);

  // 3. Text & Crypto Bench state
  const [textInput, setTextInput] = useState<string>(
    'Skynoca operates locally with zero API keys and zero local LLMs.\nAll computation stays private inside this browser workstation.\nAll computation stays private inside this browser workstation.'
  );
  const [regexPattern, setRegexPattern] = useState<string>('\\b[A-Z][a-z]+\\b');
  const [compareHash, setCompareHash] = useState<string>('');
  const [textOutput, setTextOutput] = useState<string>('');
  const [digestHex, setDigestHex] = useState<string>('');
  const [copiedFlag, setCopiedFlag] = useState(false);

  // 4. Offline Web Audio Harmonic Synth state
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscMainRef = useRef<OscillatorNode | null>(null);
  const oscSubRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const [audioActive, setAudioActive] = useState(false);
  const [waveform, setWaveform] = useState<OscillatorType>('sine');
  const [baseHz, setBaseHz] = useState(146.8);
  const [detuneOffset, setDetuneOffset] = useState(4.0);
  const [volume, setVolume] = useState(0.12);

  // 5. Web Specialties state (Clipboard-to-Vault, Storage Quota & Persist, EyeDropper, Audio Memo, Device Caps)
  const [clipText, setClipText] = useState('');
  const [clipFormat, setClipFormat] = useState<'csv' | 'json' | 'text'>('text');
  const [clipName, setClipName] = useState('clipboard_note.txt');
  const [clipStatus, setClipStatus] = useState('');
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo | null>(null);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [pickedHex, setPickedHex] = useState<string>('');
  const [eyeDropperStatus, setEyeDropperStatus] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isDocumentFullscreen());
  const [hapticStatus, setHapticStatus] = useState<string>('');
  const [deviceCaps, setDeviceCaps] = useState<DeviceCapabilitiesSnapshot>(() =>
    getDeviceCapabilitiesSnapshot()
  );
  const [voiceCount, setVoiceCount] = useState<number>(() => getAvailableSpeechVoices().length);
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [shareStatus, setShareStatus] = useState('');

  // Offline MediaRecorder Voice Memo state
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const memoTimerRef = useRef<number | null>(null);
  const [recordingMemo, setRecordingMemo] = useState(false);
  const [memoSeconds, setMemoSeconds] = useState(0);
  const [memoUrl, setMemoUrl] = useState<string>('');
  const memoUrlRef = useRef<string>('');
  memoUrlRef.current = memoUrl;
  const [memoStatus, setMemoStatus] = useState<string>('');

  const refreshStorageEstimate = async () => {
    const [est, persisted] = await Promise.all([getStorageEstimate(), getStoragePersisted()]);
    setStorageInfo(est);
    setStoragePersisted(persisted);
    setDeviceCaps(getDeviceCapabilitiesSnapshot());
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(isDocumentFullscreen());
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (toolTab !== 'web-lab') return;
    void refreshStorageEstimate();
    setVoiceCount(getAvailableSpeechVoices().length);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const onVoices = () => setVoiceCount(getAvailableSpeechVoices().length);
      window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
      };
    }
  }, [toolTab]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      if (memoTimerRef.current) {
        window.clearInterval(memoTimerRef.current);
        memoTimerRef.current = null;
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      if (memoUrlRef.current) {
        URL.revokeObjectURL(memoUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (toolTab !== 'optics' || hasLoadedImage) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImgRef.current = img;
      setHasLoadedImage(true);
      applyOpticalFilter(img, imageFilter, brightness, contrast);
    };
    img.src = GALLERY_PLATES.nocaOptics;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolTab, hasLoadedImage]);

  useEffect(() => {
    if (toolTab === 'optics' && loadedImgRef.current) {
      applyOpticalFilter(loadedImgRef.current, imageFilter, brightness, contrast);
    }
  }, [imageFilter, brightness, contrast, toolTab]);

  useEffect(() => {
    let active = true;
    void sha256Hex(textInput).then((hex) => {
      if (active) setDigestHex(hex);
    });
    return () => {
      active = false;
    };
  }, [textInput]);

  const applyOpticalFilter = (
    img: HTMLImageElement,
    filter: ImageFilter,
    brightPct: number,
    contrastPct: number
  ) => {
    const canvas = imageCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const maxW = 720;
    const scale = Math.min(1, maxW / img.width);
    const w = Math.max(120, Math.floor(img.width * scale));
    const h = Math.max(90, Math.floor(img.height * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.filter = `brightness(${brightPct}%) contrast(${contrastPct}%)`;
    ctx.drawImage(img, 0, 0, w, h);
    ctx.filter = 'none';

    if (filter === 'original') return;

    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;

    if (filter === 'grayscale') {
      for (let i = 0; i < data.length; i += 4) {
        const lum = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
        data[i] = lum;
        data[i + 1] = lum;
        data[i + 2] = lum;
      }
      ctx.putImageData(imageData, 0, 0);
      return;
    }

    if (filter === 'invert') {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
      }
      ctx.putImageData(imageData, 0, 0);
      return;
    }

    if (filter === 'chromatic') {
      const copy = new Uint8ClampedArray(data);
      const shift = Math.max(4, Math.floor(w * 0.012));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const rx = Math.min(w - 1, x + shift);
          const bx = Math.max(0, x - shift);
          data[idx] = copy[(y * w + rx) * 4];
          data[idx + 1] = Math.min(255, copy[idx + 1] * 1.08);
          data[idx + 2] = copy[(y * w + bx) * 4 + 2];
        }
      }
      ctx.putImageData(imageData, 0, 0);
      return;
    }

    if (filter === 'halftone') {
      ctx.fillStyle = '#07090c';
      ctx.fillRect(0, 0, w, h);
      const step = 8;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const idx = (y * w + x) * 4;
          const lum = (data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114) / 255;
          const radius = lum * (step * 0.48);
          if (radius > 0.5) {
            ctx.beginPath();
            ctx.arc(x + step / 2, y + step / 2, radius, 0, Math.PI * 2);
            ctx.fillStyle = lum > 0.62 ? '#76b900' : '#d1d8e0';
            ctx.fill();
          }
        }
      }
      return;
    }

    const gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      gray[i] = data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114;
    }
    const out = ctx.createImageData(w, h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const gx =
          -gray[i - w - 1] + gray[i - w + 1] -
          2 * gray[i - 1] + 2 * gray[i + 1] -
          gray[i + w - 1] + gray[i + w + 1];
        const gy =
          -gray[i - w - 1] - 2 * gray[i - w] - gray[i - w + 1] +
          gray[i + w - 1] + 2 * gray[i + w] + gray[i + w + 1];
        const mag = Math.min(255, Math.hypot(gx, gy));
        const p = i * 4;
        out.data[p] = Math.round(mag * 0.46);
        out.data[p + 1] = Math.round(mag * 0.92);
        out.data[p + 2] = Math.round(mag * 0.22);
        out.data[p + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
  };

  const handleLoadImageUrl = (src: string, name: string) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImgRef.current = img;
      setHasLoadedImage(true);
      setImageName(name);
      applyOpticalFilter(img, imageFilter, brightness, contrast);
    };
    img.src = src;
  };

  const handleLoadLocalImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => handleLoadImageUrl(String(reader.result), file.name);
    reader.readAsDataURL(file);
  };

  const handleCsvToJson = () => {
    const { headers, rows } = parseCsv(transformInput);
    const arr = rows.map((r) => {
      const obj: Record<string, string | number> = {};
      headers.forEach((h, i) => {
        const raw = r[i] ?? '';
        const num = Number(raw);
        obj[h] = raw !== '' && Number.isFinite(num) ? num : raw;
      });
      return obj;
    });
    setTransformOutput(JSON.stringify(arr, null, 2));
    setTransformFormat('json');
    setTransformMsg(`Converted ${rows.length} CSV rows to JSON locally.`);
  };

  const handleJsonToCsv = () => {
    try {
      const parsed = JSON.parse(transformInput);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const headers = Array.from(
        new Set(arr.flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : [])))
      );
      const rows = arr.map((o) => headers.map((h) => String((o as Record<string, unknown>)[h] ?? '')));
      setTransformOutput(rowsToCsv(headers, rows));
      setTransformFormat('csv');
      setTransformMsg(`Converted ${rows.length} JSON objects to CSV locally.`);
    } catch {
      setTransformMsg('Input is not valid JSON.');
    }
  };

  const handleFormatJson = (minify: boolean) => {
    try {
      const parsed = JSON.parse(transformInput);
      setTransformOutput(JSON.stringify(parsed, null, minify ? 0 : 2));
      setTransformFormat('json');
      setTransformMsg(minify ? 'Minified JSON locally.' : 'Formatted JSON locally.');
    } catch {
      setTransformMsg('Input is not valid JSON.');
    }
  };

  const handleDedupeSortCsv = () => {
    const { headers, rows } = parseCsv(transformInput);
    const seen = new Set<string>();
    const unique: string[][] = [];
    for (const r of rows) {
      const key = r.join('\u0001');
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(r);
      }
    }
    unique.sort((a, b) => (a[0] ?? '').localeCompare(b[0] ?? ''));
    setTransformOutput(rowsToCsv(headers, unique));
    setTransformFormat('csv');
    setTransformMsg(`Removed ${rows.length - unique.length} duplicates and sorted ${unique.length} rows.`);
  };

  const applyTonePreset = (hz: number, offset: number, wave: OscillatorType) => {
    setBaseHz(hz);
    setDetuneOffset(offset);
    setWaveform(wave);
    if (oscMainRef.current && audioCtxRef.current) {
      oscMainRef.current.type = wave;
      oscMainRef.current.frequency.setTargetAtTime(hz, audioCtxRef.current.currentTime, 0.08);
    }
    if (oscSubRef.current && audioCtxRef.current) {
      oscSubRef.current.type = wave === 'sine' ? 'triangle' : 'sine';
      oscSubRef.current.frequency.setTargetAtTime(hz + offset, audioCtxRef.current.currentTime, 0.08);
    }
  };

  const handleToggleAudio = () => {
    if (audioActive) {
      if (gainRef.current && audioCtxRef.current) {
        gainRef.current.gain.setTargetAtTime(0, audioCtxRef.current.currentTime, 0.08);
      }
      setTimeout(() => {
        oscMainRef.current?.stop();
        oscSubRef.current?.stop();
        void audioCtxRef.current?.close();
        audioCtxRef.current = null;
        oscMainRef.current = null;
        oscSubRef.current = null;
        gainRef.current = null;
      }, 150);
      setAudioActive(false);
      return;
    }

    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc1.type = waveform;
    osc2.type = waveform === 'sine' ? 'triangle' : 'sine';
    osc1.frequency.value = baseHz;
    osc2.frequency.value = baseHz + detuneOffset;
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    gain.gain.value = 0;
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc1.start();
    osc2.start();
    gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.25);

    audioCtxRef.current = ctx;
    oscMainRef.current = osc1;
    oscSubRef.current = osc2;
    gainRef.current = gain;
    setAudioActive(true);
  };

  const calcEntropy = (str: string): string => {
    if (!str.length) return '0.00';
    const counts = new Map<string, number>();
    for (const ch of str) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    let h = 0;
    for (const c of counts.values()) {
      const p = c / str.length;
      h -= p * Math.log2(p);
    }
    return h.toFixed(2);
  };

  const vaultTabular = datasets.filter((d) => d.format === 'csv' || d.format === 'json');
  const vaultImages = datasets.filter((d) => d.format === 'image' && d.imageDataUrl);
  const hashMatches =
    compareHash.trim().length > 0 &&
    compareHash.trim().toLowerCase() === digestHex.trim().toLowerCase();

  return (
    <div className="space-y-8 animate-panel-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--line-hairline)] pb-6">
        <div>
          <p className="text-xs font-mono text-[var(--accent-noca)]">
            On-Device Computer Tool Suite · No API Keys · No Local LLMs
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink-primary)] mt-1">
            Local Processing Instruments
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-2xl mt-2">
            Browser-native tools running completely offline on your computer: CSV/JSON conversion,
            Vault-connected image filters, Base64/URL/SHA-256 verification, and calm focus tones.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenFolderPicker}
          className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
          <span>Bridge Local Folder</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg w-fit">
        {[
          { id: 'transform' as const, label: 'Data Transformer' },
          { id: 'optics' as const, label: 'Image Filter Lab' },
          { id: 'text-crypto' as const, label: 'Text & SHA-256 Bench' },
          { id: 'audio' as const, label: 'Tone Utility' },
          { id: 'web-lab' as const, label: 'Web Specialties' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setToolTab(item.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              toolTab === item.id
                ? 'bg-[var(--accent-noca)] text-[var(--accent-noca-fg)] font-semibold'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {toolTab === 'transform' && (
        <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                CSV ↔ JSON Converter &amp; Cleaner
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                Load datasets from your Vault or paste raw data, transform offline, and save back.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {vaultTabular.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const ds = vaultTabular.find((d) => d.id === e.target.value);
                    if (ds) {
                      setTransformInput(ds.content);
                      setTransformMsg(`Loaded ${ds.name} from local Vault.`);
                    }
                    e.target.value = '';
                  }}
                  className="h-8 px-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] text-xs text-[var(--ink-primary)]"
                >
                  <option value="" disabled>
                    Load from Vault…
                  </option>
                  {vaultTabular.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleCsvToJson}
                className="h-8 px-3 rounded-md bg-[var(--surface-elevated)] border border-[var(--line-strong)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] whitespace-nowrap"
              >
                CSV → JSON
              </button>
              <button
                type="button"
                onClick={handleJsonToCsv}
                className="h-8 px-3 rounded-md bg-[var(--surface-elevated)] border border-[var(--line-strong)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] whitespace-nowrap"
              >
                JSON → CSV
              </button>
              <button
                type="button"
                onClick={() => handleFormatJson(false)}
                className="h-8 px-3 rounded-md bg-[var(--surface-elevated)] border border-[var(--line-strong)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] whitespace-nowrap"
              >
                Pretty JSON
              </button>
              <button
                type="button"
                onClick={() => handleFormatJson(true)}
                className="h-8 px-3 rounded-md bg-[var(--surface-elevated)] border border-[var(--line-strong)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] whitespace-nowrap"
              >
                Minify
              </button>
              <button
                type="button"
                onClick={handleDedupeSortCsv}
                className="h-8 px-3 rounded-md bg-[var(--surface-elevated)] border border-[var(--line-strong)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] whitespace-nowrap"
              >
                Dedupe &amp; Sort
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
                <span>Input Buffer</span>
                <span className="font-mono tabular-nums">
                  {formatBytes(new Blob([transformInput]).size)}
                </span>
              </div>
              <textarea
                value={transformInput}
                onChange={(e) => setTransformInput(e.target.value)}
                rows={12}
                className="w-full rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none p-3 text-xs font-mono text-[var(--ink-primary)]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
                <span>Output Result ({transformFormat.toUpperCase()})</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={!transformOutput}
                    onClick={() => {
                      void navigator.clipboard?.writeText(transformOutput);
                      setCopiedTransform(true);
                      setTimeout(() => setCopiedTransform(false), 1400);
                    }}
                    className="text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-40 flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" /> {copiedTransform ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    disabled={!transformOutput}
                    onClick={() =>
                      triggerLocalDownload(
                        `transformed_output.${transformFormat}`,
                        transformOutput,
                        transformFormat === 'json' ? 'application/json' : 'text/csv'
                      )
                    }
                    className="text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-40 flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> Download
                  </button>
                  <button
                    type="button"
                    disabled={!transformOutput}
                    onClick={() =>
                      void onSaveOutputToVault({
                        name: `tool_transform_${Date.now().toString().slice(-5)}.${transformFormat}`,
                        format: transformFormat,
                        content: transformOutput,
                        description: 'Generated offline by the local CSV/JSON Data Transformer tool.',
                        tags: ['tool-output', transformFormat, 'offline'],
                      })
                    }
                    className="text-xs text-[var(--accent-noca)] hover:text-[var(--accent-noca-hover)] disabled:opacity-40 flex items-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5" /> Save to Vault
                  </button>
                </div>
              </div>
              <textarea
                value={transformOutput}
                readOnly
                rows={12}
                placeholder="Click a transformation action above to process locally..."
                className="w-full rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] p-3 text-xs font-mono text-[var(--accent-noca)]"
              />
            </div>
          </div>
          {transformMsg && <p className="text-xs font-mono text-[var(--accent-noca)]">{transformMsg}</p>}
        </div>
      )}

      {toolTab === 'optics' && (
        <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                Still Image Filter Lab
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                Process local PNG/JPG images or captured Skydive screenshots offline with filters,
                brightness, and contrast controls.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {vaultImages.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const ds = vaultImages.find((d) => d.id === e.target.value);
                    if (ds && ds.imageDataUrl) {
                      handleLoadImageUrl(ds.imageDataUrl, ds.name);
                    }
                    e.target.value = '';
                  }}
                  className="h-9 px-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] text-xs text-[var(--ink-primary)]"
                >
                  <option value="" disabled>
                    Vault image…
                  </option>
                  {vaultImages.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}
              <label className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                <span>Load Local Image</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleLoadLocalImage(file);
                  }}
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['original', 'Original'],
                  ['grayscale', 'Monochrome'],
                  ['edge', 'Sobel Edge (Green)'],
                  ['chromatic', 'Chromatic Shift'],
                  ['halftone', 'Halftone'],
                  ['invert', 'Negative'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setImageFilter(key)}
                  className={`h-8 px-3 rounded-md border text-xs transition-colors whitespace-nowrap ${
                    imageFilter === key
                      ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                      : 'border-[var(--line-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setImageFilter('original');
                setBrightness(100);
                setContrast(100);
              }}
              className="text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <label className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--ink-secondary)]">Brightness</span>
                <span className="font-mono tabular-nums text-[var(--ink-primary)]">{brightness}%</span>
              </div>
              <input
                type="range"
                min="40"
                max="180"
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="noca-slider"
              />
            </label>
            <label className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--ink-secondary)]">Contrast</span>
                <span className="font-mono tabular-nums text-[var(--ink-primary)]">{contrast}%</span>
              </div>
              <input
                type="range"
                min="40"
                max="200"
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="noca-slider"
              />
            </label>
          </div>

          <div className="bg-[var(--surface-canvas)] border border-[var(--line-hairline)] rounded-lg p-4 flex items-center justify-center min-h-[300px]">
            <canvas ref={imageCanvasRef} className="max-w-full max-h-[420px] rounded" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-mono text-[var(--ink-muted)] truncate">{imageName}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const canvas = imageCanvasRef.current;
                  if (!canvas) return;
                  const url = canvas.toDataURL('image/png');
                  void onSaveOutputToVault({
                    name: `${imageFilter}_${imageName.replace(/\.[^/.]+$/, '')}.png`,
                    format: 'image',
                    content: '',
                    imageDataUrl: url,
                    description: `Filtered with local ${imageFilter} pixel pipeline (${brightness}% brightness, ${contrast}% contrast).`,
                    tags: ['image-lab', imageFilter, 'offline'],
                  });
                }}
                className="h-9 px-3.5 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Frame to Vault</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const canvas = imageCanvasRef.current;
                  if (!canvas) return;
                  const a = document.createElement('a');
                  a.href = canvas.toDataURL('image/png');
                  a.download = `${imageFilter}_${imageName}`;
                  a.click();
                }}
                className="h-9 px-3 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export PNG</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {toolTab === 'text-crypto' && (
        <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                Deterministic Text &amp; Web Crypto Bench
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                Live SHA-256 digest &amp; comparison, Shannon entropy, regex extraction, Base64/URL
                codecs, and line deduplication offline.
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-[var(--ink-secondary)]">
              {textInput.length} chars · {textInput.split(/\s+/).filter(Boolean).length} words ·{' '}
              {calcEntropy(textInput)} bits/ch
            </div>
          </div>

          <textarea
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            rows={5}
            className="w-full rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none p-3 text-xs font-mono text-[var(--ink-primary)]"
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-[var(--surface-canvas)] border border-[var(--line-hairline)] rounded-md p-3 flex items-center justify-between gap-2">
              <div className="text-xs font-mono text-[var(--accent-noca)] break-all">
                <span className="text-[var(--ink-muted)] mr-2">SHA-256</span>
                {digestHex}
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(digestHex);
                  setCopiedFlag(true);
                  setTimeout(() => setCopiedFlag(false), 1400);
                }}
                className="h-7 px-2.5 rounded border border-[var(--line-hairline)] text-[11px] text-[var(--ink-primary)] hover:border-[var(--accent-noca)] flex items-center gap-1 shrink-0"
              >
                <Copy className="w-3 h-3" />
                <span>{copiedFlag ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="bg-[var(--surface-canvas)] border border-[var(--line-hairline)] rounded-md p-2 flex items-center gap-2">
              <input
                type="text"
                value={compareHash}
                onChange={(e) => setCompareHash(e.target.value)}
                placeholder="Paste expected SHA-256 to verify match…"
                className="flex-1 bg-transparent px-2 text-xs font-mono text-[var(--ink-primary)] focus:outline-none"
              />
              {compareHash.trim().length > 0 && (
                <span
                  className={`text-[11px] font-mono shrink-0 flex items-center gap-1 px-2 ${
                    hashMatches ? 'text-[var(--accent-noca)]' : 'text-rose-500'
                  }`}
                >
                  {hashMatches ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Match
                    </>
                  ) : (
                    'Mismatch'
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={regexPattern}
              onChange={(e) => setRegexPattern(e.target.value)}
              placeholder="Regex pattern"
              className="h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] text-xs font-mono text-[var(--ink-primary)] min-w-[180px]"
            />
            <button
              type="button"
              onClick={() => {
                try {
                  const re = new RegExp(regexPattern, 'g');
                  const matches = textInput.match(re) ?? [];
                  setTextOutput(matches.join('\n') || 'No matches found.');
                } catch (err) {
                  setTextOutput(`Invalid regex: ${(err as Error).message}`);
                }
              }}
              className="h-9 px-3 rounded-md bg-[var(--surface-elevated)] border border-[var(--line-strong)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)]"
            >
              Regex
            </button>
            <button
              type="button"
              onClick={() => {
                const lines = Array.from(
                  new Set(textInput.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))
                );
                setTextOutput(lines.join('\n'));
              }}
              className="h-9 px-3 rounded-md bg-[var(--surface-elevated)] border border-[var(--line-strong)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)]"
            >
              Dedupe Lines
            </button>
            <button
              type="button"
              onClick={() => {
                setTextOutput(textInput.split(/\r?\n/).sort((a, b) => a.localeCompare(b)).join('\n'));
              }}
              className="h-9 px-3 rounded-md bg-[var(--surface-elevated)] border border-[var(--line-strong)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)]"
            >
              Sort A–Z
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  setTextOutput(btoa(unescape(encodeURIComponent(textInput))));
                } catch {
                  setTextOutput('Could not encode to Base64.');
                }
              }}
              className="h-9 px-3 rounded-md bg-[var(--surface-elevated)] border border-[var(--line-strong)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)]"
            >
              Base64 Enc
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  setTextOutput(decodeURIComponent(escape(atob(textInput.trim()))));
                } catch {
                  setTextOutput('Input is not valid Base64.');
                }
              }}
              className="h-9 px-3 rounded-md bg-[var(--surface-elevated)] border border-[var(--line-strong)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)]"
            >
              Base64 Dec
            </button>
            <button
              type="button"
              onClick={() => setTextOutput(encodeURIComponent(textInput))}
              className="h-9 px-3 rounded-md bg-[var(--surface-elevated)] border border-[var(--line-strong)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)]"
            >
              URL Enc
            </button>
            <button
              type="button"
              disabled={!textOutput}
              onClick={() =>
                void onSaveOutputToVault({
                  name: `text_extract_${Date.now().toString().slice(-5)}.txt`,
                  format: 'text',
                  content: textOutput,
                  description: 'Local text/crypto workbench result.',
                  tags: ['text-bench', 'offline'],
                })
              }
              className="h-9 px-3.5 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] disabled:opacity-40 text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Archive Result</span>
            </button>
          </div>

          {textOutput && (
            <pre className="p-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] text-xs font-mono text-[var(--ink-primary)] whitespace-pre-wrap max-h-[200px] overflow-y-auto">
              {textOutput}
            </pre>
          )}
        </div>
      )}

      {toolTab === 'audio' && (
        <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                Local Web Audio Tone Utility
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                Procedural dual-oscillator focus tone synthesized directly via Web Audio API with a
                warm low-pass filter—zero audio files downloaded.
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleAudio}
              className={`h-10 px-5 rounded-md text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                audioActive
                  ? 'bg-[var(--surface-elevated)] border border-[var(--accent-noca)] text-[var(--accent-noca)]'
                  : 'bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)]'
              }`}
            >
              {audioActive ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{audioActive ? 'Stop Tone' : 'Start Tone'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: 'Deep Focus (110 Hz)', hz: 110, offset: 4.0, wave: 'sine' as OscillatorType },
              { label: 'Warm Hum (146.8 Hz)', hz: 146.8, offset: 2.5, wave: 'triangle' as OscillatorType },
              { label: 'Subtle Drift (196 Hz)', hz: 196, offset: 6.0, wave: 'sine' as OscillatorType },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyTonePreset(p.hz, p.offset, p.wave)}
                className="h-8 px-3 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)]"
              >
                {p.label}
              </button>
            ))}

            <select
              value={waveform}
              onChange={(e) => {
                const wave = e.target.value as OscillatorType;
                applyTonePreset(baseHz, detuneOffset, wave);
              }}
              aria-label="Oscillator waveform"
              className="h-8 px-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)] text-xs text-[var(--ink-primary)]"
            >
              <option value="sine">Sine</option>
              <option value="triangle">Triangle</option>
              <option value="sawtooth">Soft Sawtooth</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
            <label className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--ink-secondary)]">Carrier frequency</span>
                <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                  {baseHz.toFixed(1)} Hz
                </span>
              </div>
              <input
                type="range"
                min="60"
                max="360"
                step="0.5"
                value={baseHz}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setBaseHz(val);
                  if (oscMainRef.current && audioCtxRef.current) {
                    oscMainRef.current.frequency.setTargetAtTime(val, audioCtxRef.current.currentTime, 0.08);
                  }
                  if (oscSubRef.current && audioCtxRef.current) {
                    oscSubRef.current.frequency.setTargetAtTime(
                      val + detuneOffset,
                      audioCtxRef.current.currentTime,
                      0.08
                    );
                  }
                }}
                className="noca-slider"
              />
            </label>

            <label className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--ink-secondary)]">Harmonic beat offset</span>
                <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                  {detuneOffset.toFixed(1)} Hz
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="16"
                step="0.5"
                value={detuneOffset}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDetuneOffset(val);
                  if (oscSubRef.current && audioCtxRef.current) {
                    oscSubRef.current.frequency.setTargetAtTime(
                      baseHz + val,
                      audioCtxRef.current.currentTime,
                      0.08
                    );
                  }
                }}
                className="noca-slider"
              />
            </label>

            <label className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--ink-secondary)]">Output gain</span>
                <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                  {Math.round(volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="0.35"
                step="0.01"
                value={volume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  if (gainRef.current && audioCtxRef.current) {
                    gainRef.current.gain.setTargetAtTime(val, audioCtxRef.current.currentTime, 0.08);
                  }
                }}
                className="noca-slider"
              />
            </label>
          </div>
        </div>
      )}

      {toolTab === 'web-lab' && (
        <div className="space-y-6">
          <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                  Clipboard-to-Vault Reader
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                  Read copied CSV tables, JSON arrays, links, or notes straight from your OS clipboard
                  and archive them offline into your Kaggle Vault.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const text = await readClipboardText();
                  if (text === null) {
                    setClipStatus('Browser blocked clipboard read permission. You can paste manually below.');
                    return;
                  }
                  if (!text.trim()) {
                    setClipStatus('OS clipboard is currently empty.');
                    return;
                  }
                  const detected = detectClipboardFormat(text);
                  const ext = detected === 'csv' ? 'csv' : detected === 'json' ? 'json' : 'txt';
                  const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
                  setClipText(text);
                  setClipFormat(detected);
                  setClipName(`clipboard_${stamp}.${ext}`);
                  setClipStatus(`Read ${text.length} characters from clipboard (detected ${detected.toUpperCase()}).`);
                }}
                className="h-9 px-3.5 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Read Clipboard</span>
              </button>
            </div>

            {clipStatus && (
              <div className="text-xs font-mono text-[var(--accent-noca)] bg-[var(--surface-elevated)] border border-[var(--line-hairline)] rounded-md px-3 py-2">
                {clipStatus}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <input
                type="text"
                value={clipName}
                onChange={(e) => setClipName(e.target.value)}
                placeholder="Dataset filename"
                className="sm:col-span-6 h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
              />
              <select
                value={clipFormat}
                onChange={(e) => setClipFormat(e.target.value as 'csv' | 'json' | 'text')}
                aria-label="Clipboard dataset format"
                className="sm:col-span-3 h-9 px-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] text-xs text-[var(--ink-primary)]"
              >
                <option value="csv">CSV Table</option>
                <option value="json">JSON</option>
                <option value="text">Plain Text / URL</option>
              </select>
              <button
                type="button"
                disabled={!clipText.trim()}
                onClick={async () => {
                  if (!clipText.trim()) return;
                  await onSaveOutputToVault({
                    name: clipName.trim() || `clipboard.${clipFormat === 'text' ? 'txt' : clipFormat}`,
                    format: clipFormat,
                    content: clipText,
                    description: 'Imported from OS clipboard via Skynoca Web Specialties.',
                    tags: ['clipboard', 'offline', clipFormat],
                  });
                  setClipStatus(`Saved ${clipName.trim() || 'clipboard item'} to Local Kaggle Vault.`);
                }}
                className="sm:col-span-3 h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] disabled:opacity-40 text-xs font-medium text-[var(--ink-primary)] flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                <span>Save to Local Vault</span>
              </button>
            </div>

            <textarea
              value={clipText}
              onChange={(e) => setClipText(e.target.value)}
              rows={6}
              placeholder="Click 'Read Clipboard' above or paste text, CSV rows, or JSON here…"
              className="w-full p-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs font-mono text-[var(--ink-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-[var(--accent-noca)]" />
                  <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                    IndexedDB Quota &amp; Persistent Storage Lock
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const granted = await requestPersistentStorage();
                      setStoragePersisted(granted);
                    }}
                    className="h-8 px-3 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5"
                  >
                    <Lock className="w-3 h-3 text-[var(--accent-noca)]" />
                    <span>
                      {storagePersisted === true
                        ? 'Storage Locked'
                        : storagePersisted === false
                        ? 'Lock Storage'
                        : 'Check Lock'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void refreshStorageEstimate()}
                    className="h-8 px-3 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>
              {storageInfo?.supported ? (
                <div className="space-y-3">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-[var(--ink-secondary)]">
                      Used: <strong className="text-[var(--ink-primary)]">{formatBytes(storageInfo.usageBytes)}</strong>
                    </span>
                    <span className="font-mono text-[var(--accent-noca)]">
                      {storageInfo.percentUsed}% of {formatBytes(storageInfo.quotaBytes)}
                    </span>
                  </div>
                  <progress
                    value={Math.max(1, Math.min(100, storageInfo.percentUsed))}
                    max={100}
                    aria-label="Storage quota used percentage"
                    className="w-full h-2.5 rounded-full overflow-hidden accent-[var(--accent-noca)]"
                  />
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Persistence:{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {storagePersisted === true
                        ? 'Persistent (Protected from browser eviction)'
                        : storagePersisted === false
                        ? 'Best-effort (Click Lock Storage to protect IndexedDB)'
                        : 'Unavailable in this context'}
                    </strong>
                    .
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[var(--ink-secondary)]">
                  StorageManager API estimate is unavailable in this browser context.
                </p>
              )}
            </div>

            <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Pipette className="w-4 h-4 text-[var(--accent-noca)]" />
                  <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                    Screen EyeDropper, Fullscreen &amp; Haptics
                  </h2>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!isEyeDropperSupported()}
                  onClick={async () => {
                    const hex = await pickScreenColorHex();
                    if (!hex) {
                      setEyeDropperStatus('Color pick cancelled or unsupported.');
                      return;
                    }
                    setPickedHex(hex);
                    void navigator.clipboard?.writeText(hex);
                    setEyeDropperStatus(`Sampled ${hex} and copied HEX to clipboard.`);
                  }}
                  className="h-9 px-3.5 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] disabled:opacity-40 text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5"
                >
                  <Pipette className="w-3.5 h-3.5" />
                  <span>Pick Screen Color</span>
                </button>

                <button
                  type="button"
                  disabled={!isFullscreenSupported()}
                  onClick={async () => {
                    const next = await toggleDocumentFullscreen();
                    setIsFullscreen(next);
                  }}
                  className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] disabled:opacity-40 text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                  )}
                  <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Mode'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const ok = triggerHapticPulse([40, 30, 40]);
                    setHapticStatus(
                      ok
                        ? 'Triggered OS haptic pulse.'
                        : 'Vibration hardware not present on this device.'
                    );
                  }}
                  className="h-9 px-3.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5"
                >
                  <Smartphone className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                  <span>Haptic Pulse</span>
                </button>
              </div>

              {pickedHex && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)]">
                  <div className="flex items-center gap-3">
                    <svg width="28" height="28" viewBox="0 0 28 28" aria-label={`Picked color ${pickedHex}`}>
                      <rect width="28" height="28" rx="5" fill={pickedHex} />
                    </svg>
                    <div className="text-xs font-mono text-[var(--ink-primary)]">{pickedHex}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(pickedHex);
                        setEyeDropperStatus(`Copied ${pickedHex}.`);
                      }}
                      className="h-7 px-2.5 rounded border border-[var(--line-hairline)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    >
                      Copy HEX
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onSaveOutputToVault({
                          name: `color_swatch_${pickedHex.replace('#', '')}.txt`,
                          format: 'text',
                          content: `Sampled Screen Color: ${pickedHex}\nRecorded: ${new Date().toISOString()}`,
                          description: 'Screen color sampled offline via EyeDropper API.',
                          tags: ['color', 'eyedropper', 'offline'],
                        })
                      }
                      className="h-7 px-2.5 rounded border border-[var(--line-strong)] text-[11px] font-medium text-[var(--accent-noca)]"
                    >
                      Save to Vault
                    </button>
                  </div>
                </div>
              )}

              {(eyeDropperStatus || hapticStatus) && (
                <p className="text-[11px] font-mono text-[var(--accent-noca)]">
                  {eyeDropperStatus || hapticStatus}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                    Offline Audio Voice Memo Recorder
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                    Record local audio notes via MediaRecorder API — stays on your computer, zero upload.
                  </p>
                </div>
                {!recordingMemo ? (
                  <button
                    type="button"
                    disabled={!deviceCaps.mediaRecorderSupported}
                    onClick={async () => {
                      try {
                        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                        mediaStreamRef.current = stream;
                        audioChunksRef.current = [];
                        const recorder = new MediaRecorder(stream);
                        recorder.ondataavailable = (ev) => {
                          if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
                        };
                        recorder.onstop = () => {
                          const blob = new Blob(audioChunksRef.current, {
                            type: recorder.mimeType || 'audio/webm',
                          });
                          if (memoUrl) URL.revokeObjectURL(memoUrl);
                          const url = URL.createObjectURL(blob);
                          setMemoUrl(url);
                          setMemoStatus(`Recorded local memo (${formatBytes(blob.size)}).`);
                          stream.getTracks().forEach((t) => t.stop());
                          mediaStreamRef.current = null;
                        };
                        mediaRecorderRef.current = recorder;
                        recorder.start();
                        setMemoSeconds(0);
                        setRecordingMemo(true);
                        setMemoStatus('Recording offline audio memo…');
                        memoTimerRef.current = window.setInterval(
                          () => setMemoSeconds((s) => s + 1),
                          1000
                        );
                      } catch {
                        setMemoStatus('Microphone access denied or unavailable for audio memo.');
                      }
                    }}
                    className="h-9 px-3.5 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] disabled:opacity-40 text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Record Memo</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (memoTimerRef.current) {
                        window.clearInterval(memoTimerRef.current);
                        memoTimerRef.current = null;
                      }
                      mediaRecorderRef.current?.stop();
                      setRecordingMemo(false);
                    }}
                    className="h-9 px-3.5 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop ({memoSeconds}s)</span>
                  </button>
                )}
              </div>

              {memoUrl && (
                <div className="space-y-2.5 p-3 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)]">
                  <audio controls src={memoUrl} className="w-full h-9" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-[var(--ink-secondary)]">
                      {memoStatus}
                    </span>
                    <a
                      href={memoUrl}
                      download={`skynoca_memo_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.webm`}
                      className="h-7 px-2.5 rounded border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] font-medium text-[var(--ink-primary)] flex items-center gap-1"
                    >
                      <Download className="w-3 h-3 text-[var(--accent-noca)]" />
                      <span>Download .webm</span>
                    </a>
                  </div>
                </div>
              )}
              {!memoUrl && memoStatus && (
                <p className="text-[11px] font-mono text-[var(--accent-noca)]">{memoStatus}</p>
              )}
            </div>

            <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-4">
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                Device &amp; Browser Specialties Snapshot
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)]">
                  <div className="text-[var(--ink-muted)]">Speech Voices</div>
                  <div className="font-semibold text-[var(--ink-primary)] mt-0.5">
                    {voiceCount} detected
                  </div>
                </div>
                <div className="p-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)]">
                  <div className="text-[var(--ink-muted)]">Screen Wake Lock</div>
                  <div className="font-semibold text-[var(--ink-primary)] mt-0.5">
                    {isWakeLockSupported() ? 'Supported' : 'Unavailable'}
                  </div>
                </div>
                <div className="p-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)]">
                  <div className="text-[var(--ink-muted)]">Multi-Tab Sync</div>
                  <div className="font-semibold text-[var(--ink-primary)] mt-0.5">
                    {typeof BroadcastChannel !== 'undefined' ? 'Broadcast Ready' : 'Unavailable'}
                  </div>
                </div>
                <div className="p-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)]">
                  <div className="text-[var(--ink-muted)]">CPU / RAM</div>
                  <div className="font-semibold text-[var(--ink-primary)] mt-0.5">
                    {deviceCaps.cpuCores ? `${deviceCaps.cpuCores} cores` : '—'}
                    {deviceCaps.memoryGb ? ` · ${deviceCaps.memoryGb}GB` : ''}
                  </div>
                </div>
                <div className="p-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)]">
                  <div className="text-[var(--ink-muted)]">Network State</div>
                  <div className="font-semibold text-[var(--ink-primary)] mt-0.5">
                    {deviceCaps.online
                      ? `Online${deviceCaps.connectionType ? ` (${deviceCaps.connectionType})` : ''}`
                      : 'Offline'}
                  </div>
                </div>
                <div className="p-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)]">
                  <div className="text-[var(--ink-muted)]">OS Web Share</div>
                  <div className="font-semibold text-[var(--ink-primary)] mt-0.5">
                    {canNativeShare() ? 'Native Sheet' : 'Clipboard'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    if (typeof Notification === 'undefined') {
                      setNotifPerm('unsupported');
                      return;
                    }
                    const res = await Notification.requestPermission();
                    setNotifPerm(res);
                  }}
                  className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5"
                >
                  <Bell className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                  <span>Notifications: {notifPerm}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await shareContent({
                      title: 'Skynoca',
                      text: 'Offline-first voice workstation with direct messaging, local Kaggle Vault & Web Specialties (0 API keys).',
                      url: window.location.href,
                    });
                    setShareStatus(
                      res === 'shared'
                        ? 'Shared via OS share sheet.'
                        : res === 'copied'
                        ? 'Copied share summary to clipboard.'
                        : 'Share cancelled.'
                    );
                  }}
                  className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                  <span>Test Web Share</span>
                </button>
                {shareStatus && (
                  <span className="text-[11px] font-mono text-[var(--accent-noca)]">{shareStatus}</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
