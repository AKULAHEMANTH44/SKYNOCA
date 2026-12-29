import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { DatasetFormat, VaultDataset } from '../types/studio';
import {
  formatBytes,
  parseCsv,
  rowsToCsv,
  triggerDataUrlDownload,
  triggerLocalDownload,
} from '../lib/localVault';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  FilePlus2,
  FolderOpen,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DatasetCharts } from './DatasetCharts';
import { shareContent } from '../lib/webSpecialties';

interface VaultPanelProps {
  datasets: VaultDataset[];
  onImportFiles: (files: FileList | File[]) => Promise<void>;
  onCreateDataset: (params: {
    name: string;
    format: 'csv' | 'json' | 'text';
    content: string;
    description: string;
    tags: string[];
  }) => Promise<void>;
  onUpdateDatasetContent: (id: string, nextContent: string) => Promise<void>;
  onDuplicateDataset: (id: string) => Promise<void>;
  onDeleteDataset: (id: string) => Promise<void>;
  onCleanCsvDataset: (id: string) => Promise<void>;
  onOpenFolderPicker: () => Promise<void>;
  allowLocalFileBridge?: boolean;
  externalSelectedId?: string | null;
}

type SortKey = 'newest' | 'name' | 'size' | 'rows';

export const VaultPanel: React.FC<VaultPanelProps> = ({
  datasets,
  onImportFiles,
  onCreateDataset,
  onUpdateDatasetContent,
  onDuplicateDataset,
  onDeleteDataset,
  onCleanCsvDataset,
  onOpenFolderPicker,
  allowLocalFileBridge = true,
  externalSelectedId,
}) => {
  const [selectedId, setSelectedId] = useState<string>(externalSelectedId || datasets[0]?.id || '');

  useEffect(() => {
    if (externalSelectedId && datasets.some((d) => d.id === externalSelectedId)) {
      setSelectedId(externalSelectedId);
    }
  }, [datasets, externalSelectedId]);
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | DatasetFormat>('all');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [activeTab, setActiveTab] = useState<'preview' | 'charts' | 'edit' | 'stats' | 'manifest'>('preview');
  const [dragActive, setDragActive] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [editDraft, setEditDraft] = useState('');

  // Interactive CSV table state
  const [tableFilter, setTableFilter] = useState('');
  const [tableFilterCol, setTableFilterCol] = useState<string>('__all__');
  const [tableSort, setTableSort] = useState<{ colIdx: number; dir: 'asc' | 'desc' } | null>(null);
  const [csvDraftRows, setCsvDraftRows] = useState<string[][] | null>(null);
  const [csvHeadersState, setCsvHeadersState] = useState<string[]>([]);
  const [editingCell, setEditingCell] = useState<{ rowIdx: number; colIdx: number } | null>(null);
  const [editingCellValue, setEditingCellValue] = useState('');
  const [csvDirty, setCsvDirty] = useState(false);
  const [csvSaving, setCsvSaving] = useState(false);

  // Inline create dataset modal
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newFormat, setNewFormat] = useState<'csv' | 'json' | 'text'>('csv');
  const [newTags, setNewTags] = useState('local, offline');
  const [newContent, setNewContent] = useState('item,value\nsample,42');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = datasets.filter((d) => {
      if (formatFilter !== 'all' && d.format !== formatFilter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.slug.toLowerCase().includes(q) ||
        d.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
      if (sortBy === 'rows') return b.rowCount - a.rowCount;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [datasets, searchQuery, formatFilter, sortBy]);

  const selected = useMemo(() => {
    return (
      filtered.find((d) => d.id === selectedId) ??
      datasets.find((d) => d.id === selectedId) ??
      filtered[0] ??
      null
    );
  }, [filtered, datasets, selectedId]);

  const totalBytes = datasets.reduce((acc, d) => acc + d.sizeBytes, 0);

  useEffect(() => {
    setTableFilter('');
    setTableFilterCol('__all__');
    setTableSort(null);
    setEditingCell(null);
    setCsvDirty(false);
    if (selected && selected.format === 'csv') {
      const parsed = parseCsv(selected.content);
      setCsvHeadersState(parsed.headers);
      setCsvDraftRows(parsed.rows);
    } else {
      setCsvHeadersState([]);
      setCsvDraftRows(null);
    }
  }, [selected?.id, selected?.content, selected?.format]);

  const csvPreview = useMemo(() => {
    if (!selected || selected.format !== 'csv') return null;
    const headers = csvHeadersState;
    const sourceRows = csvDraftRows ?? [];
    const q = tableFilter.trim().toLowerCase();
    const colFilterIdx =
      tableFilterCol !== '__all__' ? headers.indexOf(tableFilterCol) : -1;

    let indexed = sourceRows.map((row, origIdx) => ({ row, origIdx }));
    if (q) {
      indexed = indexed.filter(({ row }) => {
        if (colFilterIdx >= 0) {
          return (row[colFilterIdx] ?? '').toLowerCase().includes(q);
        }
        return row.some((cell) => cell.toLowerCase().includes(q));
      });
    }

    if (tableSort !== null) {
      const { colIdx, dir } = tableSort;
      const mult = dir === 'asc' ? 1 : -1;
      indexed = [...indexed].sort((a, b) => {
        const av = (a.row[colIdx] ?? '').trim();
        const bv = (b.row[colIdx] ?? '').trim();
        const an = Number(av);
        const bn = Number(bv);
        if (av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn)) {
          return (an - bn) * mult;
        }
        return av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' }) * mult;
      });
    }

    return {
      headers,
      rows: indexed.slice(0, 50),
      matchedCount: indexed.length,
      totalRows: sourceRows.length,
    };
  }, [selected, csvHeadersState, csvDraftRows, tableFilter, tableFilterCol, tableSort]);

  const handleToggleSortCol = (colIdx: number) => {
    setTableSort((prev) => {
      if (!prev || prev.colIdx !== colIdx) return { colIdx, dir: 'asc' };
      if (prev.dir === 'asc') return { colIdx, dir: 'desc' };
      return null;
    });
  };

  const handleCommitCell = (origRowIdx: number, colIdx: number, nextValue: string) => {
    setCsvDraftRows((prev) => {
      if (!prev) return prev;
      const existing = prev[origRowIdx];
      if (!existing || existing[colIdx] === nextValue) return prev;
      const updated = prev.map((r, rIdx) => {
        if (rIdx !== origRowIdx) return r;
        const copy = [...r];
        while (copy.length <= colIdx) copy.push('');
        copy[colIdx] = nextValue;
        return copy;
      });
      setCsvDirty(true);
      return updated;
    });
    setEditingCell(null);
  };

  const handleAddCsvRow = () => {
    if (csvHeadersState.length === 0) return;
    const blankRow = csvHeadersState.map(() => '');
    setCsvDraftRows((prev) => {
      const next = [...(prev ?? []), blankRow];
      setEditingCell({ rowIdx: next.length - 1, colIdx: 0 });
      setEditingCellValue('');
      return next;
    });
    setCsvDirty(true);
  };

  const handleDeleteCsvRow = (origRowIdx: number) => {
    setCsvDraftRows((prev) => {
      if (!prev) return prev;
      return prev.filter((_, idx) => idx !== origRowIdx);
    });
    setEditingCell(null);
    setCsvDirty(true);
  };

  const handleSaveCsvTable = async () => {
    if (!selected || selected.format !== 'csv' || !csvDraftRows) return;
    setCsvSaving(true);
    try {
      const nextCsv = rowsToCsv(csvHeadersState, csvDraftRows);
      await onUpdateDatasetContent(selected.id, nextCsv);
      setCsvDirty(false);
    } finally {
      setCsvSaving(false);
    }
  };

  const handleDiscardCsvTable = () => {
    if (!selected || selected.format !== 'csv') return;
    const parsed = parseCsv(selected.content);
    setCsvHeadersState(parsed.headers);
    setCsvDraftRows(parsed.rows);
    setEditingCell(null);
    setCsvDirty(false);
  };

  const jsonPreview = useMemo(() => {
    if (!selected || selected.format !== 'json') return null;
    try {
      const parsed = JSON.parse(selected.content);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      if (arr.length > 0 && typeof arr[0] === 'object' && arr[0] !== null) {
        const keys = Array.from(
          new Set(arr.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row) : [])))
        );
        return { keys, rows: arr.slice(0, 20) as Record<string, unknown>[] };
      }
    } catch {
      return null;
    }
    return null;
  }, [selected]);

  const handleSelectDataset = (ds: VaultDataset) => {
    setSelectedId(ds.id);
    if (activeTab === 'edit') {
      if (ds.format === 'image') {
        setActiveTab('preview');
      } else {
        setEditDraft(ds.content);
      }
    } else if (activeTab === 'charts' && ds.format !== 'csv' && ds.format !== 'json') {
      setActiveTab('preview');
    }
  };

  const handleEnterEdit = () => {
    if (!selected || selected.format === 'image') return;
    setEditDraft(selected.content);
    setActiveTab('edit');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawName = newName.trim() || `dataset_${Date.now().toString().slice(-4)}`;
    const ext = `.${newFormat === 'text' ? 'txt' : newFormat}`;
    const finalName = rawName.toLowerCase().endsWith(ext) ? rawName : `${rawName}${ext}`;
    const tags = newTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    await onCreateDataset({
      name: finalName,
      format: newFormat,
      content: newContent,
      description: `Created locally inside the offline Kaggle Vault (${newFormat.toUpperCase()}).`,
      tags: tags.length > 0 ? tags : ['local', 'offline'],
    });
    setCreating(false);
    setNewName('');
    setNewContent(
      newFormat === 'csv'
        ? 'item,value\nsample,42'
        : newFormat === 'json'
        ? '[\n  { "item": "sample", "value": 42 }\n]'
        : 'Local note created offline.'
    );
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onImportFiles(e.dataTransfer.files);
    }
  };

  const handleExportDataset = (ds: VaultDataset) => {
    if (ds.format === 'image' && ds.imageDataUrl) {
      triggerDataUrlDownload(ds.name, ds.imageDataUrl);
      return;
    }
    const mime =
      ds.format === 'csv'
        ? 'text/csv;charset=utf-8'
        : ds.format === 'json'
        ? 'application/json'
        : 'text/plain;charset=utf-8';
    triggerLocalDownload(ds.name, ds.content, mime);
  };

  const handleExportManifest = (ds: VaultDataset) => {
    triggerLocalDownload(
      `${ds.name.replace(/\.[^/.]+$/, '')}-dataset-metadata.json`,
      JSON.stringify(ds.metadata, null, 2),
      'application/json'
    );
  };

  const handleExportAllCsvBundle = () => {
    const manifest = {
      vault: 'skydive-noca-kaggle-local',
      storage: 'browser-indexeddb-offline',
      exportedAt: new Date().toISOString(),
      datasets: datasets.map((d) => ({
        name: d.name,
        slug: d.slug,
        format: d.format,
        sizeBytes: d.sizeBytes,
        rowCount: d.rowCount,
        checksumSha256: d.checksumSha256,
      })),
    };
    triggerLocalDownload(
      'kaggle-local-vault-index.json',
      JSON.stringify(manifest, null, 2),
      'application/json'
    );
  };

  const hasDirectoryPicker =
    typeof window !== 'undefined' && 'showDirectoryPicker' in window;

  return (
    <div className="space-y-8 animate-panel-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--line-hairline)] pb-6">
        <div>
          <p className="text-xs font-mono text-[var(--accent-noca)]">Local Kaggle Storage Vault</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink-primary)] mt-1">
            Offline Dataset Repository
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-2xl mt-2">
            Packages datasets in Kaggle-compatible metadata schemas inside your browser&apos;s private
            IndexedDB storage. Create, edit, clone, verify SHA-256 digests, and export entirely
            offline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
            <span>New Dataset</span>
          </button>
          {hasDirectoryPicker && (
            <button
              type="button"
              onClick={onOpenFolderPicker}
              className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Scan Folder</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportAllCsvBundle}
            className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Export Index</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-3.5 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Files</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".csv,.json,.txt,.md,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void onImportFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </div>
      </div>

      {!allowLocalFileBridge && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-[var(--ink-primary)]">
          Local File &amp; Vault Writes are paused in your Noca Sandbox Policy (Skydive Hub).
          Automatic screenshots will be skipped until re-enabled.
        </div>
      )}

      {/* Create Dataset inline drawer */}
      {creating && (
        <form
          onSubmit={(e) => void handleCreateSubmit(e)}
          className="bg-[var(--surface-panel)] border border-[var(--accent-noca)]/60 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Create Local Dataset
            </h2>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              aria-label="Close creator"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Filename (e.g. notes or metrics)"
              className="h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
            />
            <select
              value={newFormat}
              onChange={(e) => {
                const fmt = e.target.value as 'csv' | 'json' | 'text';
                setNewFormat(fmt);
                setNewContent(
                  fmt === 'csv'
                    ? 'item,value\nsample,42'
                    : fmt === 'json'
                    ? '[\n  { "item": "sample", "value": 42 }\n]'
                    : 'Local note created offline.'
                );
              }}
              className="h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
            >
              <option value="csv">CSV Table (.csv)</option>
              <option value="json">JSON Data (.json)</option>
              <option value="text">Text / Note (.txt)</option>
            </select>
            <input
              type="text"
              value={newTags}
              onChange={(e) => setNewTags(e.target.value)}
              placeholder="Tags (comma-separated)"
              className="h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
            />
          </div>
          <textarea
            rows={5}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            className="w-full rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none p-3 text-xs font-mono text-[var(--ink-primary)]"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="h-9 px-3.5 rounded-md border border-[var(--line-hairline)] text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save to Vault</span>
            </button>
          </div>
        </form>
      )}

      {/* Summary metrics row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-4">
          <div className="text-xs text-[var(--ink-secondary)]">Stored Datasets</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--ink-primary)] mt-1">
            {datasets.length}
          </div>
        </div>
        <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-4">
          <div className="text-xs text-[var(--ink-secondary)]">Local Vault Size</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--ink-primary)] mt-1">
            {formatBytes(totalBytes)}
          </div>
        </div>
        <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-4">
          <div className="text-xs text-[var(--ink-secondary)]">Checksum Verified</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--accent-noca)] mt-1">
            {datasets.filter((d) => d.verified).length}/{datasets.length}
          </div>
        </div>
        <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-4">
          <div className="text-xs text-[var(--ink-secondary)]">Storage Backend</div>
          <div className="text-lg font-mono font-semibold text-[var(--ink-primary)] mt-1.5">
            IndexedDB
          </div>
        </div>
      </div>

      {/* Main split workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => void handleDrop(e)}
            onClick={() => fileInputRef.current?.click()}
            className={`border border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors ${
              dragActive
                ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)]'
                : 'border-[var(--line-strong)] bg-[var(--surface-panel)] hover:border-[var(--accent-noca)]'
            }`}
          >
            <Upload className="w-4 h-4 mx-auto text-[var(--accent-noca)]" />
            <p className="text-xs font-medium text-[var(--ink-primary)] mt-2">
              Drop CSV, JSON, Text, or Image files here
            </p>
            <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
              Processed strictly on device with zero upload
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search datasets or tags..."
                  className="w-full h-9 pl-9 pr-3 rounded-md bg-[var(--surface-panel)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                aria-label="Sort datasets"
                className="h-9 px-2.5 rounded-md bg-[var(--surface-panel)] border border-[var(--line-hairline)] text-[11px] text-[var(--ink-primary)] focus:border-[var(--accent-noca)] focus:outline-none"
              >
                <option value="newest">Newest</option>
                <option value="name">Name</option>
                <option value="size">Size</option>
                <option value="rows">Rows</option>
              </select>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-md">
              {(['all', 'csv', 'json', 'image', 'text'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormatFilter(fmt)}
                  className={`flex-1 py-1 text-[11px] font-medium rounded transition-colors capitalize whitespace-nowrap ${
                    formatFilter === fmt
                      ? 'bg-[var(--accent-noca)] text-[var(--accent-noca-fg)] font-semibold'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg divide-y divide-[var(--line-hairline)] overflow-hidden max-h-[520px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
                No datasets match your current filter.
              </div>
            ) : (
              filtered.map((ds) => {
                const isSelected = selected?.id === ds.id;
                return (
                  <button
                    key={ds.id}
                    type="button"
                    onClick={() => handleSelectDataset(ds)}
                    className={`w-full text-left p-3.5 transition-colors flex flex-col gap-1 ${
                      isSelected ? 'bg-[var(--surface-elevated)]' : 'hover:bg-[var(--surface-elevated)]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-medium truncate ${
                          isSelected ? 'text-[var(--accent-noca)]' : 'text-[var(--ink-primary)]'
                        }`}
                      >
                        {ds.name}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--ink-muted)] uppercase shrink-0">
                        {ds.format}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--ink-secondary)] font-mono tabular-nums">
                      {ds.rowCount} rows · {formatBytes(ds.sizeBytes)}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Dataset Inspector */}
        <div className="lg:col-span-8 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden min-h-[460px]">
          {!selected ? (
            <div className="h-full min-h-[460px] flex flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-medium text-[var(--ink-primary)]">
                Select a dataset to inspect
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-1">
                Create a dataset, import local files, or browse any pre-loaded collection on the left.
              </p>
            </div>
          ) : (
            <div className="flex flex-col">
              <div className="p-5 border-b border-[var(--line-hairline)] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] font-mono">
                    <span className="text-[var(--accent-noca)] truncate">{selected.slug}</span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                      {selected.verified ? 'Verified' : 'Unverified'}
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold text-[var(--ink-primary)] mt-1 truncate">
                    {selected.name}
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)] mt-1">
                    {selected.metadata.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--ink-muted)] mt-2 tabular-nums">
                    <span>SHA-256: {selected.checksumSha256.slice(0, 20)}…</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(selected.checksumSha256);
                        setCopiedHash(true);
                        setTimeout(() => setCopiedHash(false), 1400);
                      }}
                      className="text-[var(--accent-noca)] hover:underline inline-flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      {copiedHash ? 'Copied' : 'Copy'}
                    </button>
                    <span>· {selected.tags.join(' / ')}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {selected.format === 'csv' && (
                    <button
                      type="button"
                      onClick={() => void onCleanCsvDataset(selected.id)}
                      className="h-8 px-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                      <span>Dedupe</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void onDuplicateDataset(selected.id)}
                    className="h-8 px-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
                    title="Clone dataset"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Clone</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportDataset(selected)}
                    className="h-8 px-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportManifest(selected)}
                    className="h-8 px-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    <span>Metadata</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void shareContent({
                        title: selected.name,
                        text:
                          selected.format === 'image'
                            ? `${selected.name} (${selected.metadata.description})`
                            : `${selected.name}\n\n${selected.content.slice(0, 1200)}`,
                      });
                    }}
                    className="h-8 px-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
                    title="Share via browser / copy"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteDataset(selected.id)}
                    className="h-8 px-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-rose-500/40 text-xs text-[var(--ink-secondary)] hover:text-rose-500 flex items-center gap-1.5 whitespace-nowrap"
                    aria-label="Delete dataset"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Sub-tabs */}
              <div className="px-5 border-b border-[var(--line-hairline)] flex flex-wrap items-center gap-6 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`py-3 border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === 'preview'
                      ? 'border-[var(--accent-noca)] text-[var(--ink-primary)]'
                      : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  Data Preview
                </button>
                {(selected.format === 'csv' || selected.format === 'json') && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('charts')}
                    className={`py-3 border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                      activeTab === 'charts'
                        ? 'border-[var(--accent-noca)] text-[var(--ink-primary)]'
                        : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Charts</span>
                  </button>
                )}
                {selected.format !== 'image' && (
                  <button
                    type="button"
                    onClick={handleEnterEdit}
                    className={`py-3 border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                      activeTab === 'edit'
                        ? 'border-[var(--accent-noca)] text-[var(--ink-primary)]'
                        : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('stats')}
                  className={`py-3 border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === 'stats'
                      ? 'border-[var(--accent-noca)] text-[var(--ink-primary)]'
                      : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  Column Statistics
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('manifest')}
                  className={`py-3 border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === 'manifest'
                      ? 'border-[var(--accent-noca)] text-[var(--ink-primary)]'
                      : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  Kaggle Manifest
                </button>
              </div>

              <div className="p-5 overflow-x-auto">
                {activeTab === 'preview' && (
                  <>
                    {selected.format === 'image' && selected.imageDataUrl && (
                      <div className="space-y-3">
                        <img
                          src={selected.imageDataUrl}
                          alt={selected.name}
                          className="max-h-[380px] w-auto rounded-md border border-[var(--line-hairline)] mx-auto"
                        />
                        <p className="text-center text-xs text-[var(--ink-muted)] font-mono">
                          Captured optical frame stored offline inside IndexedDB ·{' '}
                          {formatBytes(selected.sizeBytes)}
                        </p>
                      </div>
                    )}

                    {csvPreview && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line-hairline)]">
                          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                            <div className="relative flex-1 min-w-[160px] max-w-xs">
                              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                value={tableFilter}
                                onChange={(e) => setTableFilter(e.target.value)}
                                placeholder="Filter rows…"
                                className="w-full h-8 pl-8 pr-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
                              />
                            </div>
                            <select
                              value={tableFilterCol}
                              onChange={(e) => setTableFilterCol(e.target.value)}
                              aria-label="Filter column"
                              className="h-8 px-2 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] text-[11px] text-[var(--ink-primary)]"
                            >
                              <option value="__all__">All columns</option>
                              {csvPreview.headers.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                            {(tableFilter || tableSort) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTableFilter('');
                                  setTableFilterCol('__all__');
                                  setTableSort(null);
                                }}
                                className="h-8 px-2 rounded border border-[var(--line-hairline)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                              >
                                Clear
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={handleAddCsvRow}
                              className="h-8 px-2.5 rounded border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                              <span>Add Row</span>
                            </button>
                            {csvDirty && (
                              <>
                                <button
                                  type="button"
                                  onClick={handleDiscardCsvTable}
                                  className="h-8 px-2.5 rounded border border-[var(--line-hairline)] text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Discard</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={csvSaving}
                                  onClick={() => void handleSaveCsvTable()}
                                  className="h-8 px-3 rounded bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  <span>{csvSaving ? 'Saving…' : 'Save Table'}</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] font-mono text-[var(--ink-muted)]">
                          <span>
                            Showing {csvPreview.rows.length} of {csvPreview.matchedCount} matching row(s)
                            {csvPreview.matchedCount !== csvPreview.totalRows
                              ? ` (${csvPreview.totalRows} total)`
                              : ''}
                          </span>
                          <span>Click any cell to edit inline · Click column headers to sort</span>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-[var(--line-hairline)] text-[var(--ink-secondary)] font-mono">
                                {csvPreview.headers.map((h, cidx) => {
                                  const isSorted = tableSort?.colIdx === cidx;
                                  return (
                                    <th key={`${h}-${cidx}`} className="py-2 pr-3 font-medium whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() => handleToggleSortCol(cidx)}
                                        className={`inline-flex items-center gap-1 hover:text-[var(--accent-noca)] ${
                                          isSorted ? 'text-[var(--accent-noca)] font-semibold' : ''
                                        }`}
                                      >
                                        <span>{h}</span>
                                        {isSorted ? (
                                          tableSort.dir === 'asc' ? (
                                            <ArrowUp className="w-3 h-3" />
                                          ) : (
                                            <ArrowDown className="w-3 h-3" />
                                          )
                                        ) : (
                                          <ArrowUpDown className="w-3 h-3 opacity-40" />
                                        )}
                                      </button>
                                    </th>
                                  );
                                })}
                                <th className="py-2 w-8 text-right font-medium text-[var(--ink-muted)]">
                                  Row
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--line-hairline)] font-mono tabular-nums">
                              {csvPreview.rows.length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={csvPreview.headers.length + 1}
                                    className="py-6 text-center text-xs text-[var(--ink-muted)]"
                                  >
                                    No rows match your current filter.
                                  </td>
                                </tr>
                              ) : (
                                csvPreview.rows.map(({ row, origIdx }) => (
                                  <tr key={origIdx} className="hover:bg-[var(--surface-elevated)]/60 group">
                                    {csvPreview.headers.map((_, cidx) => {
                                      const cell = row[cidx] ?? '';
                                      const isEditing =
                                        editingCell?.rowIdx === origIdx &&
                                        editingCell?.colIdx === cidx;
                                      return (
                                        <td key={cidx} className="py-1.5 pr-3 whitespace-nowrap">
                                          {isEditing ? (
                                            <input
                                              type="text"
                                              autoFocus
                                              value={editingCellValue}
                                              onChange={(e) => setEditingCellValue(e.target.value)}
                                              onBlur={() =>
                                                handleCommitCell(origIdx, cidx, editingCellValue)
                                              }
                                              onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                  e.preventDefault();
                                                  handleCommitCell(origIdx, cidx, editingCellValue);
                                                } else if (e.key === 'Escape') {
                                                  setEditingCell(null);
                                                }
                                              }}
                                              className="h-7 min-w-[90px] px-2 rounded border border-[var(--accent-noca)] bg-[var(--surface-canvas)] text-xs font-mono text-[var(--ink-primary)] focus:outline-none"
                                            />
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setEditingCell({ rowIdx: origIdx, colIdx: cidx });
                                                setEditingCellValue(cell);
                                              }}
                                              title="Click to edit cell"
                                              className="text-left min-w-[36px] min-h-[24px] px-1.5 py-0.5 -mx-1.5 rounded hover:bg-[var(--surface-canvas)] hover:ring-1 hover:ring-[var(--line-strong)] text-[var(--ink-primary)] transition-colors"
                                            >
                                              {cell || <span className="text-[var(--ink-muted)]">—</span>}
                                            </button>
                                          )}
                                        </td>
                                      );
                                    })}
                                    <td className="py-1.5 text-right">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteCsvRow(origIdx)}
                                        aria-label={`Delete row ${origIdx + 1}`}
                                        className="p-1 text-[var(--ink-muted)] hover:text-rose-500 opacity-60 group-hover:opacity-100"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {jsonPreview && (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--line-hairline)] text-[var(--ink-secondary)] font-mono">
                            {jsonPreview.keys.map((k) => (
                              <th key={k} className="py-2 pr-4 font-medium whitespace-nowrap">
                                {k}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--line-hairline)] font-mono tabular-nums">
                          {jsonPreview.rows.map((row, idx) => (
                            <tr key={idx} className="hover:bg-[var(--surface-elevated)]/60">
                              {jsonPreview.keys.map((k) => (
                                <td
                                  key={k}
                                  className="py-2 pr-4 text-[var(--ink-primary)] whitespace-nowrap"
                                >
                                  {String(row[k] ?? '')}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {!csvPreview && !jsonPreview && selected.format !== 'image' && (
                      <pre className="text-xs font-mono text-[var(--ink-primary)] whitespace-pre-wrap bg-[var(--surface-canvas)] p-4 rounded-md border border-[var(--line-hairline)] max-h-[360px] overflow-y-auto">
                        {selected.content}
                      </pre>
                    )}
                    {csvPreview && csvPreview.matchedCount > 50 && (
                      <p className="text-[11px] font-mono text-[var(--ink-muted)] mt-3">
                        Showing first 50 of {csvPreview.matchedCount} rows. Use the filter bar above
                        to narrow down rows or download the full file.
                      </p>
                    )}
                  </>
                )}

                {activeTab === 'charts' && (selected.format === 'csv' || selected.format === 'json') && (
                  <DatasetCharts dataset={selected} />
                )}

                {activeTab === 'edit' && selected.format !== 'image' && (
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Edit raw content below. Saving automatically recalculates row counts, column
                      statistics, and the SHA-256 checksum.
                    </p>
                    <textarea
                      rows={13}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none p-3 text-xs font-mono text-[var(--ink-primary)]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('preview')}
                        className="h-9 px-3.5 rounded-md border border-[var(--line-hairline)] text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onUpdateDatasetContent(selected.id, editDraft).then(() =>
                            setActiveTab('preview')
                          );
                        }}
                        className="h-9 px-4 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save &amp; Re-hash</span>
                      </button>
                    </div>
                  </div>
                )}

                {activeTab === 'stats' && (
                  <>
                    {selected.stats.length === 0 ? (
                      <div className="py-12 text-center text-xs text-[var(--ink-muted)]">
                        Column statistics are computed automatically for tabular CSV and JSON array
                        datasets.
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--line-hairline)] text-[var(--ink-secondary)] font-mono">
                            <th className="py-2 pr-4 font-medium">Column</th>
                            <th className="py-2 pr-4 font-medium">Type</th>
                            <th className="py-2 pr-4 font-medium text-right">Unique</th>
                            <th className="py-2 pr-4 font-medium text-right">Nulls</th>
                            <th className="py-2 pr-4 font-medium text-right">Min</th>
                            <th className="py-2 pr-4 font-medium text-right">Max</th>
                            <th className="py-2 text-right">Mean</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--line-hairline)] font-mono tabular-nums">
                          {selected.stats.map((st) => (
                            <tr key={st.name} className="hover:bg-[var(--surface-elevated)]/60">
                              <td className="py-2.5 pr-4 text-[var(--ink-primary)]">{st.name}</td>
                              <td className="py-2.5 pr-4 text-[var(--accent-noca)]">{st.type}</td>
                              <td className="py-2.5 pr-4 text-right text-[var(--ink-primary)]">
                                {st.uniqueCount}
                              </td>
                              <td className="py-2.5 pr-4 text-right text-[var(--ink-secondary)]">
                                {st.nullCount}
                              </td>
                              <td className="py-2.5 pr-4 text-right text-[var(--ink-primary)]">
                                {st.min !== undefined ? st.min.toFixed(2) : '—'}
                              </td>
                              <td className="py-2.5 pr-4 text-right text-[var(--ink-primary)]">
                                {st.max !== undefined ? st.max.toFixed(2) : '—'}
                              </td>
                              <td className="py-2.5 text-right text-[var(--ink-primary)]">
                                {st.mean !== undefined ? st.mean.toFixed(2) : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </>
                )}

                {activeTab === 'manifest' && (
                  <pre className="text-xs font-mono text-[var(--accent-noca)] bg-[var(--surface-canvas)] p-4 rounded-md border border-[var(--line-hairline)] overflow-x-auto">
                    {JSON.stringify(selected.metadata, null, 2)}
                  </pre>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export { rowsToCsv };
