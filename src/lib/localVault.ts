import type {
  AutonomousLogEntry,
  ColumnStat,
  DatasetFormat,
  KaggleMetadata,
  VaultDataset,
} from '../types/studio';
import { SEED_DATASETS } from '../data/collections';

const DB_NAME = 'skydive_noca_kaggle_vault_v1';
const DB_VERSION = 1;
const STORE_DATASETS = 'datasets';
const STORE_LOGS = 'autonomous_logs';
const LS_FALLBACK_KEY = 'skydive_noca_vault_fallback_v1';
const LS_LOGS_KEY = 'skydive_noca_logs_fallback_v1';

// Pure JS fallback SHA-256-like digest if SubtleCrypto is unavailable on insecure origins
function deterministicHashFallback(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (h1 >>> 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `${part(h1)}${part(h2)}${part(h1 ^ h2)}${part(h1 + h2)}${part(h1 * 31)}${part(h2 * 17)}${part(h1 ^ (h2 >>> 5))}${part(input.length * 2654435761)}`;
}

export async function sha256Hex(text: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(text);
      const buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below
  }
  return deterministicHashFallback(text);
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'local-dataset';
}

export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseCsv(content: string): { headers: string[]; rows: string[][] } {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = parseCsvLine(lines[0]);
  const rows = lines.slice(1).map((l) => {
    const cells = parseCsvLine(l);
    while (cells.length < headers.length) cells.push('');
    return cells.slice(0, headers.length);
  });
  return { headers, rows };
}

export function rowsToCsv(headers: string[], rows: string[][]): string {
  const escape = (val: string) =>
    val.includes(',') || val.includes('"') || val.includes('\n')
      ? `"${val.replace(/"/g, '""')}"`
      : val;
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}

export function computeStatsFromTable(headers: string[], rows: string[][]): ColumnStat[] {
  return headers.map((name, colIdx) => {
    const values = rows.map((r) => (r[colIdx] ?? '').trim());
    const nonEmpty = values.filter((v) => v !== '');
    const nullCount = values.length - nonEmpty.length;
    const uniqueCount = new Set(nonEmpty).size;
    const numericVals = nonEmpty
      .map((v) => Number(v))
      .filter((n) => Number.isFinite(n));

    if (nonEmpty.length > 0 && numericVals.length === nonEmpty.length) {
      const min = Math.min(...numericVals);
      const max = Math.max(...numericVals);
      const mean = numericVals.reduce((acc, v) => acc + v, 0) / numericVals.length;
      const variance =
        numericVals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / numericVals.length;
      return {
        name,
        type: 'numeric',
        nullCount,
        uniqueCount,
        min,
        max,
        mean,
        stdDev: Math.sqrt(variance),
      };
    }

    return {
      name,
      type: 'string',
      nullCount,
      uniqueCount,
    };
  });
}

export function analyzeDatasetContent(
  format: DatasetFormat,
  content: string
): { rowCount: number; columnCount: number; stats: ColumnStat[] } {
  if (format === 'csv') {
    const { headers, rows } = parseCsv(content);
    return {
      rowCount: rows.length,
      columnCount: headers.length,
      stats: computeStatsFromTable(headers, rows),
    };
  }
  if (format === 'json') {
    try {
      const parsed = JSON.parse(content);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      if (arr.length > 0 && typeof arr[0] === 'object' && arr[0] !== null) {
        const keySet = new Set<string>();
        arr.forEach((item) => {
          if (item && typeof item === 'object') {
            Object.keys(item as Record<string, unknown>).forEach((k) => keySet.add(k));
          }
        });
        const headers = Array.from(keySet);
        const rows = arr.map((item) =>
          headers.map((k) => {
            const val = (item as Record<string, unknown>)?.[k];
            return val === undefined || val === null ? '' : String(val);
          })
        );
        return {
          rowCount: rows.length,
          columnCount: headers.length,
          stats: computeStatsFromTable(headers, rows),
        };
      }
      return { rowCount: arr.length, columnCount: 1, stats: [] };
    } catch {
      return { rowCount: 0, columnCount: 0, stats: [] };
    }
  }
  if (format === 'image') {
    return { rowCount: 1, columnCount: 1, stats: [] };
  }
  const lines = content.split(/\r?\n/).filter(Boolean);
  return { rowCount: lines.length, columnCount: 1, stats: [] };
}

export function buildKaggleMetadata(
  name: string,
  slug: string,
  description: string,
  tags: string[],
  checksumSha256: string,
  createdAt: string
): KaggleMetadata {
  return {
    title: name,
    id: slug,
    licenses: [{ name: 'CC0-1.0' }],
    keywords: tags,
    description,
    storageMode: 'local-indexeddb',
    createdAt,
    checksumSha256,
  };
}

export async function createVaultDataset(params: {
  id?: string;
  name: string;
  format: DatasetFormat;
  source: VaultDataset['source'];
  content: string;
  imageDataUrl?: string;
  description?: string;
  tags?: string[];
  slug?: string;
}): Promise<VaultDataset> {
  const now = new Date().toISOString();
  const payloadForHash = params.imageDataUrl ?? params.content;
  const checksumSha256 = await sha256Hex(payloadForHash);
  const slug = params.slug ?? `noca-local/${slugify(params.name)}`;
  const tags = params.tags ?? ['offline', 'local-vault'];
  const { rowCount, columnCount, stats } = analyzeDatasetContent(params.format, params.content);
  const description =
    params.description ?? `Stored locally in IndexedDB with zero cloud transmission.`;
  const sizeBytes = new Blob([payloadForHash]).size;

  return {
    id: params.id ?? `ds-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: params.name,
    slug,
    format: params.format,
    source: params.source,
    sizeBytes,
    rowCount,
    columnCount,
    checksumSha256,
    createdAt: now,
    updatedAt: now,
    content: params.content,
    imageDataUrl: params.imageDataUrl,
    tags,
    stats,
    verified: true,
    metadata: buildKaggleMetadata(params.name, slug, description, tags, checksumSha256, now),
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DATASETS)) {
        db.createObjectStore(STORE_DATASETS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_LOGS)) {
        db.createObjectStore(STORE_LOGS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadVaultDatasets(): Promise<VaultDataset[]> {
  try {
    const db = await openDatabase();
    const items = await new Promise<VaultDataset[]>((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, 'readonly');
      const store = tx.objectStore(STORE_DATASETS);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result as VaultDataset[]);
      req.onerror = () => reject(req.error);
    });
    if (items.length > 0) {
      return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as VaultDataset[];
        if (parsed.length > 0) return parsed;
      }
    } catch {
      // Seed below
    }
  }

  const seeded = await Promise.all(
    SEED_DATASETS.map((seed) =>
      createVaultDataset({
        id: seed.id,
        name: seed.name,
        slug: seed.slug,
        format: seed.format,
        source: 'seed-collection',
        content: seed.content,
        description: seed.description,
        tags: seed.tags,
      })
    )
  );
  await saveAllVaultDatasets(seeded);
  return seeded;
}

export async function saveVaultDataset(dataset: VaultDataset): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, 'readwrite');
      tx.objectStore(STORE_DATASETS).put(dataset);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) ?? '[]') as VaultDataset[];
      const next = [dataset, ...existing.filter((d) => d.id !== dataset.id)];
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(next.slice(0, 40)));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export async function saveAllVaultDatasets(datasets: VaultDataset[]): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, 'readwrite');
      const store = tx.objectStore(STORE_DATASETS);
      datasets.forEach((ds) => store.put(ds));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(datasets.slice(0, 40)));
    } catch {
      // Ignore
    }
  }
}

export async function deleteVaultDataset(id: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, 'readwrite');
      tx.objectStore(STORE_DATASETS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) ?? '[]') as VaultDataset[];
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(existing.filter((d) => d.id !== id)));
    } catch {
      // Ignore
    }
  }
}

export async function loadAutonomousLogs(): Promise<AutonomousLogEntry[]> {
  try {
    const db = await openDatabase();
    const logs = await new Promise<AutonomousLogEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_LOGS, 'readonly');
      const req = tx.objectStore(STORE_LOGS).getAll();
      req.onsuccess = () => resolve(req.result as AutonomousLogEntry[]);
      req.onerror = () => reject(req.error);
    });
    return logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 120);
  } catch {
    try {
      return JSON.parse(localStorage.getItem(LS_LOGS_KEY) ?? '[]') as AutonomousLogEntry[];
    } catch {
      return [];
    }
  }
}

export async function appendAutonomousLog(entry: AutonomousLogEntry): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_LOGS, 'readwrite');
      tx.objectStore(STORE_LOGS).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = JSON.parse(localStorage.getItem(LS_LOGS_KEY) ?? '[]') as AutonomousLogEntry[];
      localStorage.setItem(LS_LOGS_KEY, JSON.stringify([entry, ...existing].slice(0, 100)));
    } catch {
      // Ignore
    }
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function triggerLocalDownload(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerDataUrlDownload(filename: string, dataUrl: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
