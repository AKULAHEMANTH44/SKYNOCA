import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CustomInstalledApp,
  CustomVoiceMacro,
  NavSection,
  VaultDataset,
} from '../types/studio';
import { getAllMessagingApps } from '../lib/appMessaging';
import {
  ArrowRight,
  Clock,
  Database,
  ExternalLink,
  Mic,
  Moon,
  Play,
  Search,
  Sun,
  X,
} from 'lucide-react';

interface QuickPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (target: NavSection) => void;
  customMacros: CustomVoiceMacro[];
  onRunMacro: (macro: CustomVoiceMacro) => void;
  customApps: CustomInstalledApp[];
  onLaunchApp: (appId: string, label: string, appUri: string, webUrl: string) => void;
  datasets: VaultDataset[];
  onSelectDataset: (datasetId: string) => void;
  onStartTimer: (durationSec: number, label: string) => void;
  onRunCommand: (command: string) => void;
  onToggleVoice: () => void;
  onToggleTheme: () => void;
  theme: 'dark' | 'light';
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  detail: string;
  searchExtra?: string;
  icon: 'nav' | 'macro' | 'app' | 'timer' | 'action' | 'dataset';
  action: () => void;
}

export const QuickPalette: React.FC<QuickPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  customMacros,
  onRunMacro,
  customApps,
  onLaunchApp,
  datasets,
  onSelectDataset,
  onStartTimer,
  onRunCommand,
  onToggleVoice,
  onToggleTheme,
  theme,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const navs: Array<[NavSection, string, string]> = [
      ['studio', 'Home', 'Voice-first command center'],
      ['voice', 'Macros', 'Custom voice macros & website shortcuts'],
      ['skydive', 'Skydive Hub', 'Screen watch, coordinates & companion scripts'],
      ['mail', 'Messages & Email', '24+ installed apps, custom apps & email'],
      ['vault', 'Kaggle Vault', 'Offline CSV/JSON storage, editor & charts'],
      ['tools', 'On-Device Tools', 'JSON, image optics, codecs, SHA-256 & synth'],
      ['timers', 'Timers & Reminders', 'Voice timers, chimes & snooze'],
      ['autonomous', 'Autonomous Engine', 'Scheduled local integrity & cleanup rules'],
      ['collections', 'Reference Archive', 'Static offline reference plates'],
    ];

    const list: PaletteItem[] = [
      {
        id: 'act-voice',
        group: 'Actions',
        label: 'Start / Stop Voice Listening',
        detail: 'Shortcut: Alt+V',
        icon: 'action',
        action: onToggleVoice,
      },
      {
        id: 'act-theme',
        group: 'Actions',
        label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`,
        detail: 'Instant dual-theme switch',
        icon: 'action',
        action: onToggleTheme,
      },
      ...[
        [60, '1 minute timer'],
        [300, '5 minute timer'],
        [900, '15 minute focus timer'],
        [1800, '30 minute timer'],
      ].map(([sec, lbl]) => ({
        id: `tm-${sec}`,
        group: 'Timers',
        label: `Start ${lbl}`,
        detail: 'Offline chime & banner',
        icon: 'timer' as const,
        action: () => onStartTimer(Number(sec), String(lbl)),
      })),
      ...customMacros.map((m) => ({
        id: `mac-${m.id}`,
        group: 'Macros',
        label: m.name,
        detail: `Say "${m.triggerPhrase}" · ${m.actions.length} step${m.actions.length === 1 ? '' : 's'}`,
        icon: 'macro' as const,
        action: () => onRunMacro(m),
      })),
      ...navs.map(([target, label, detail]) => ({
        id: `nav-${target}`,
        group: 'Navigate',
        label,
        detail,
        icon: 'nav' as const,
        action: () => onNavigate(target),
      })),
      ...datasets.map((ds) => {
        const colNames = ds.stats.map((s) => s.name);
        const colsPreview =
          colNames.length > 0
            ? `Cols: ${colNames.slice(0, 5).join(', ')}${colNames.length > 5 ? '…' : ''}`
            : ds.metadata.description;
        return {
          id: `ds-${ds.id}`,
          group: 'Kaggle Vault',
          label: ds.name,
          detail: `${ds.format.toUpperCase()} · ${ds.rowCount} rows · ${colsPreview}`,
          searchExtra: `${ds.slug} ${ds.tags.join(' ')} ${colNames.join(' ')} ${ds.metadata.description}`,
          icon: 'dataset' as const,
          action: () => onSelectDataset(ds.id),
        };
      }),
      ...getAllMessagingApps(customApps).map((app) => {
        const links = app.buildLinks('', '');
        return {
          id: `app-${app.id}`,
          group: 'Installed Apps',
          label: `Open ${app.label}`,
          detail: links.appUri,
          icon: 'app' as const,
          action: () => onLaunchApp(app.id, app.label, links.appUri, links.webUrl),
        };
      }),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 20);
    return list
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.detail.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q) ||
          (item.searchExtra?.toLowerCase().includes(q) ?? false)
      )
      .slice(0, 24);
  }, [
    customApps,
    customMacros,
    datasets,
    onLaunchApp,
    onNavigate,
    onRunMacro,
    onSelectDataset,
    onStartTimer,
    onToggleTheme,
    onToggleVoice,
    query,
    theme,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const runDirectCommand = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    onRunCommand(trimmed);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[selectedIndex]) {
        items[selectedIndex].action();
        onClose();
      } else {
        runDirectCommand();
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Skynoca Quick Command Palette"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl rounded-xl border border-[var(--line-strong)] bg-[var(--surface-panel)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--line-hairline)]">
          <Search className="w-4 h-4 text-[var(--accent-noca)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Jump anywhere, open an app, or run "Open Instagram and message Alex hi"…'
            className="flex-1 bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick palette"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto divide-y divide-[var(--line-hairline)]">
          {query.trim() && (
            <button
              type="button"
              onClick={runDirectCommand}
              className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 bg-[var(--accent-noca-soft)] hover:opacity-90"
            >
              <div className="min-w-0">
                <div className="text-[10px] font-mono text-[var(--accent-noca)]">
                  Run as Skynoca Command
                </div>
                <div className="text-xs font-medium text-[var(--ink-primary)] truncate">
                  &ldquo;{query.trim()}&rdquo;
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-noca)] shrink-0" />
            </button>
          )}

          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onMouseEnter={() => setSelectedIndex(idx)}
              onClick={() => {
                item.action();
                onClose();
              }}
              className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 ${
                idx === selectedIndex
                  ? 'bg-[var(--surface-elevated)]'
                  : 'hover:bg-[var(--surface-elevated)]/60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-[var(--accent-noca)] shrink-0">
                  {item.icon === 'macro' && <Play className="w-3.5 h-3.5" />}
                  {item.icon === 'app' && <ExternalLink className="w-3.5 h-3.5" />}
                  {item.icon === 'timer' && <Clock className="w-3.5 h-3.5" />}
                  {item.icon === 'dataset' && <Database className="w-3.5 h-3.5" />}
                  {item.icon === 'nav' && <ArrowRight className="w-3.5 h-3.5" />}
                  {item.icon === 'action' &&
                    (item.id === 'act-voice' ? (
                      <Mic className="w-3.5 h-3.5" />
                    ) : theme === 'dark' ? (
                      <Sun className="w-3.5 h-3.5" />
                    ) : (
                      <Moon className="w-3.5 h-3.5" />
                    ))}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--ink-primary)] truncate">
                    {item.label}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--ink-muted)] truncate">
                    {item.detail}
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-mono text-[var(--ink-muted)] shrink-0">
                {item.group}
              </span>
            </button>
          ))}
        </div>

        <div className="px-4 py-2 border-t border-[var(--line-hairline)] bg-[var(--surface-elevated)] flex items-center justify-between text-[10px] font-mono text-[var(--ink-muted)]">
          <span>↑↓ Navigate · Enter Run · Esc Close</span>
          <span>100% Local · Zero API Keys</span>
        </div>
      </div>
    </div>
  );
};
