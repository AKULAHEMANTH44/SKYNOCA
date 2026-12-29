import React, { useEffect, useState } from 'react';
import type { AutonomousLogEntry, AutonomousRule } from '../types/studio';
import { formatBytes, triggerLocalDownload } from '../lib/localVault';
import { Check, Download, Play, ShieldCheck, Trash2 } from 'lucide-react';

interface AutonomousPanelProps {
  autonomousEnabled: boolean;
  onToggleAutonomous: () => void;
  rules: AutonomousRule[];
  onToggleRule: (ruleId: string) => void;
  onUpdateRuleInterval: (ruleId: string, intervalSeconds: number) => void;
  onRunRuleNow: (ruleId: string) => Promise<void>;
  onRunAllEnabled: () => Promise<void>;
  logs: AutonomousLogEntry[];
  onClearLogs: () => void;
}

export const AutonomousPanel: React.FC<AutonomousPanelProps> = ({
  autonomousEnabled,
  onToggleAutonomous,
  rules,
  onToggleRule,
  onUpdateRuleInterval,
  onRunRuleNow,
  onRunAllEnabled,
  logs,
  onClearLogs,
}) => {
  const [storageInfo, setStorageInfo] = useState<{ usage: number; quota: number } | null>(null);
  const [externalRequests, setExternalRequests] = useState<number>(0);
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'completed' | 'skipped' | 'info'>('all');

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      void navigator.storage.estimate().then((est) => {
        setStorageInfo({ usage: est.usage ?? 0, quota: est.quota ?? 0 });
      });
    }
    if (typeof performance !== 'undefined' && performance.getEntriesByType) {
      const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      const origin = window.location.origin;
      const ext = entries.filter((e) => {
        try {
          return new URL(e.name).origin !== origin;
        } catch {
          return false;
        }
      });
      setExternalRequests(ext.length);
    }
  }, [logs.length]);

  const cryptoReady = typeof crypto !== 'undefined' && Boolean(crypto.subtle);
  const filteredLogs = logs.filter((l) => outcomeFilter === 'all' || l.outcome === outcomeFilter);

  const handleExportLogs = () => {
    triggerLocalDownload(
      `autonomous-ledger-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(logs, null, 2),
      'application/json'
    );
  };

  return (
    <div className="space-y-8 animate-panel-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--line-hairline)] pb-6">
        <div>
          <p className="text-xs font-mono text-[var(--accent-noca)]">
            Zero-API Deterministic Automation
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink-primary)] mt-1">
            Autonomous On-Device Engine
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-2xl mt-2">
            Runs scheduled data integrity, deduplication, manifest syncing, and collection archival
            automatically without human intervention, API keys, cloud servers, or local LLMs. Say
            &ldquo;Run autonomous rules&rdquo; anytime by voice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void onRunAllEnabled()}
            className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
            <span>Run Enabled Rules</span>
          </button>
          <button
            type="button"
            onClick={onToggleAutonomous}
            className={`h-9 px-4 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              autonomousEnabled
                ? 'bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)]'
                : 'border border-[var(--line-strong)] bg-[var(--surface-elevated)] text-[var(--ink-primary)] hover:border-[var(--accent-noca)]'
            }`}
          >
            {autonomousEnabled ? 'Autonomous Mode Active' : 'Enable Autonomous Mode'}
          </button>
        </div>
      </div>

      {/* Zero-network privacy audit */}
      <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-5">
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)] mb-4">
          <ShieldCheck className="w-4 h-4 text-[var(--accent-noca)]" />
          <span>On-Device Privacy &amp; Offline Verification</span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
          <div>
            <div className="text-[var(--ink-muted)]">API Keys &amp; Local LLMs</div>
            <div className="font-mono tabular-nums text-base font-semibold text-[var(--accent-noca)] mt-1">
              0 (None used)
            </div>
          </div>
          <div>
            <div className="text-[var(--ink-muted)]">External Requests</div>
            <div className="font-mono tabular-nums text-base font-semibold text-[var(--ink-primary)] mt-1">
              {externalRequests} hosts
            </div>
          </div>
          <div>
            <div className="text-[var(--ink-muted)]">Local Storage Used</div>
            <div className="font-mono tabular-nums text-base font-semibold text-[var(--ink-primary)] mt-1">
              {storageInfo ? formatBytes(storageInfo.usage) : 'Private IDB'}
            </div>
          </div>
          <div>
            <div className="text-[var(--ink-muted)]">Web Crypto Hashing</div>
            <div className="font-mono text-base font-semibold text-[var(--ink-primary)] mt-1">
              {cryptoReady ? 'SHA-256 Ready' : 'JS Fallback'}
            </div>
          </div>
        </div>
      </div>

      {/* Rules list + Execution Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg divide-y divide-[var(--line-hairline)] overflow-hidden">
          <div className="px-5 py-3.5 text-xs font-medium text-[var(--ink-secondary)] bg-[var(--surface-elevated)]">
            Deterministic Pipeline Rules
          </div>
          {rules.map((rule) => (
            <div key={rule.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-[var(--ink-primary)]">{rule.name}</h3>
                  <span className="text-[11px] font-mono text-[var(--ink-muted)] tabular-nums">
                    {rule.runCount} runs
                  </span>
                </div>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  {rule.description}
                </p>
                {rule.lastRunAt && (
                  <p className="text-[11px] font-mono text-[var(--ink-muted)] tabular-nums">
                    Last run: {new Date(rule.lastRunAt).toLocaleTimeString()}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={rule.intervalSeconds}
                  onChange={(e) => onUpdateRuleInterval(rule.id, Number(e.target.value))}
                  aria-label={`Schedule interval for ${rule.name}`}
                  className="h-8 px-2 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)] text-[11px] font-mono text-[var(--ink-primary)]"
                >
                  <option value={15}>15s</option>
                  <option value={30}>30s</option>
                  <option value={60}>60s</option>
                  <option value={120}>2m</option>
                  <option value={300}>5m</option>
                </select>
                <button
                  type="button"
                  onClick={() => void onRunRuleNow(rule.id)}
                  className="h-8 px-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] whitespace-nowrap"
                >
                  Run Now
                </button>
                <button
                  type="button"
                  onClick={() => onToggleRule(rule.id)}
                  aria-label={`Toggle ${rule.name}`}
                  className={`h-8 w-8 rounded-md border flex items-center justify-center transition-colors ${
                    rule.enabled
                      ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                      : 'border-[var(--line-hairline)] bg-[var(--surface-elevated)] text-transparent hover:border-[var(--line-strong)]'
                  }`}
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Execution Ledger */}
        <div className="lg:col-span-5 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden">
          <div className="px-4 py-3 text-xs font-medium text-[var(--ink-secondary)] bg-[var(--surface-elevated)] border-b border-[var(--line-hairline)] flex flex-wrap items-center justify-between gap-2">
            <span>Execution Ledger ({filteredLogs.length})</span>
            <div className="flex items-center gap-1.5">
              <select
                value={outcomeFilter}
                onChange={(e) =>
                  setOutcomeFilter(e.target.value as 'all' | 'completed' | 'skipped' | 'info')
                }
                aria-label="Filter ledger events"
                className="h-7 px-2 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] text-[11px] text-[var(--ink-primary)]"
              >
                <option value="all">All</option>
                <option value="completed">Completed</option>
                <option value="skipped">Skipped</option>
                <option value="info">Info</option>
              </select>
              <button
                type="button"
                onClick={handleExportLogs}
                disabled={logs.length === 0}
                title="Export ledger JSON"
                className="h-7 w-7 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] disabled:opacity-40 flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClearLogs}
                disabled={logs.length === 0}
                title="Clear ledger"
                className="h-7 w-7 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-rose-500/40 disabled:opacity-40 flex items-center justify-center text-[var(--ink-secondary)] hover:text-rose-500"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="divide-y divide-[var(--line-hairline)] max-h-[520px] overflow-y-auto">
            {filteredLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--ink-muted)]">
                No autonomous events match the current filter.
              </div>
            ) : (
              filteredLogs.map((entry) => (
                <div key={entry.id} className="p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span className="text-[var(--accent-noca)] truncate">{entry.ruleName}</span>
                    <span className="text-[var(--ink-muted)] shrink-0">
                      {new Date(entry.timestamp).toLocaleTimeString()} · {entry.durationMs}ms
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-primary)] leading-relaxed">
                    {entry.summary}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
