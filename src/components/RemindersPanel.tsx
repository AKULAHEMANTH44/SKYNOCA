import React, { useEffect, useState } from 'react';
import type { LocalReminder } from '../types/studio';
import { playReminderChime } from '../lib/chime';
import {
  Bell,
  BellOff,
  Check,
  Clock,
  Mic,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
} from 'lucide-react';

interface RemindersPanelProps {
  reminders: LocalReminder[];
  onAddTimer: (durationSec: number, label: string) => void;
  onAddReminder: (targetAt: string, label: string) => void;
  onCompleteReminder: (id: string) => void;
  onSnoozeReminder: (id: string, minutes: number) => void;
  onDeleteReminder: (id: string) => void;
  onClearCompleted: () => void;
  onToggleVoiceListen: () => void;
  listening: boolean;
  speechSupported: boolean;
}

function formatCountdown(msLeft: number): string {
  const clamped = Math.max(0, Math.floor(msLeft / 1000));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const RemindersPanel: React.FC<RemindersPanelProps> = ({
  reminders,
  onAddTimer,
  onAddReminder,
  onCompleteReminder,
  onSnoozeReminder,
  onDeleteReminder,
  onClearCompleted,
  onToggleVoiceListen,
  listening,
  speechSupported,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [timerMinutes, setTimerMinutes] = useState('5');
  const [timerLabel, setTimerLabel] = useState('');
  const [remLabel, setRemLabel] = useState('');
  const [remTime, setRemTime] = useState(() => {
    const d = new Date(Date.now() + 30 * 60 * 1000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const res = await Notification.requestPermission();
      setNotifPerm(res);
    } catch {
      // Ignore
    }
  };

  const handleCreateTimer = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = parseFloat(timerMinutes);
    if (!Number.isFinite(mins) || mins <= 0) return;
    const clampedSec = Math.max(1, Math.round(mins * 60));
    onAddTimer(clampedSec, timerLabel.trim() || `${mins}m Timer`);
    setTimerLabel('');
  };

  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
    const [hh, mm] = remTime.split(':').map((v) => parseInt(v, 10));
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;
    const target = new Date();
    target.setHours(hh, mm, 0, 0);
    if (target.getTime() <= Date.now()) {
      target.setDate(target.getDate() + 1);
    }
    onAddReminder(target.toISOString(), remLabel.trim() || 'Local Reminder');
    setRemLabel('');
  };

  const activeItems = [...reminders]
    .filter((r) => !r.completed)
    .sort((a, b) => {
      const ta = new Date(a.targetAt).getTime();
      const tb = new Date(b.targetAt).getTime();
      return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
    });
  const completedItems = reminders.filter((r) => r.completed);

  return (
    <div className="space-y-8 animate-panel-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--line-hairline)] pb-6">
        <div>
          <p className="text-xs font-mono text-[var(--accent-noca)]">
            Offline Timers &amp; Reminders · Zero Cloud · Local Chime
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink-primary)] mt-1">
            Voice Timers &amp; Reminders
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-2xl mt-2">
            Say &ldquo;Hey Noca set a 5 minute timer&rdquo;, &ldquo;Remind me in 10 minutes to
            stretch&rdquo;, or &ldquo;Remind me at 4:30 PM to send update&rdquo;. Alerts run
            locally with synthesized Web Audio chimes and optional desktop notifications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => playReminderChime()}
            className="h-9 px-3 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
            <span>Test Chime</span>
          </button>
          {notifPerm === 'default' && (
            <button
              type="button"
              onClick={() => void handleRequestNotifications()}
              className="h-9 px-3 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
              <span>Enable Alerts</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleVoiceListen}
            disabled={!speechSupported}
            className={`h-9 px-4 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 ${
              listening
                ? 'bg-rose-600 text-white'
                : 'bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{listening ? 'Stop Mic' : 'Voice Timer'}</span>
          </button>
        </div>
      </div>

      {/* Creators */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleCreateTimer}
          className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--ink-primary)] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--accent-noca)]" />
              Quick Countdown Timer
            </h2>
            <div className="flex items-center gap-1">
              {[1, 5, 15, 30].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onAddTimer(m * 60, `${m}m Focus Timer`)}
                  className="px-2 py-1 rounded border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] font-mono text-[var(--ink-primary)]"
                >
                  +{m}m
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="number"
              min="0.1"
              step="0.5"
              value={timerMinutes}
              onChange={(e) => setTimerMinutes(e.target.value)}
              placeholder="Minutes"
              className="h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs font-mono text-[var(--ink-primary)]"
            />
            <input
              type="text"
              value={timerLabel}
              onChange={(e) => setTimerLabel(e.target.value)}
              placeholder="Label (e.g. Coffee break)"
              className="sm:col-span-2 h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-4 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Start Timer</span>
          </button>
        </form>

        <form
          onSubmit={handleCreateReminder}
          className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--ink-primary)] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[var(--accent-noca)]" />
              Scheduled Reminder
            </h2>
            <span className="text-[11px] font-mono text-[var(--ink-muted)] flex items-center gap-1">
              {notifPerm === 'granted' ? (
                <>
                  <Bell className="w-3 h-3 text-[var(--accent-noca)]" /> Alerts On
                </>
              ) : (
                <>
                  <BellOff className="w-3 h-3" /> In-App + Chime
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="time"
              value={remTime}
              onChange={(e) => setRemTime(e.target.value)}
              className="h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs font-mono text-[var(--ink-primary)]"
            />
            <input
              type="text"
              value={remLabel}
              onChange={(e) => setRemLabel(e.target.value)}
              placeholder="What to remind you about…"
              className="sm:col-span-2 h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-4 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
            <span>Schedule Reminder</span>
          </button>
        </form>
      </div>

      {/* Active List */}
      <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 text-xs font-medium text-[var(--ink-secondary)] bg-[var(--surface-elevated)] border-b border-[var(--line-hairline)] flex items-center justify-between">
          <span>Active ({activeItems.length})</span>
          <span className="font-mono text-[11px]">Stored locally on device</span>
        </div>
        {activeItems.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--ink-muted)]">
            No active timers or reminders. Click +5m above or say &ldquo;Set a 5 minute timer&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-[var(--line-hairline)]">
            {activeItems.map((item) => {
              const parsedTarget = new Date(item.targetAt).getTime();
              const targetMs = Number.isFinite(parsedTarget) ? parsedTarget : nowMs;
              const msLeft = targetMs - nowMs;
              const isDue = msLeft <= 0;
              return (
                <div
                  key={item.id}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isDue ? 'bg-[var(--accent-noca-soft)]' : ''
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--ink-primary)] truncate">
                        {item.label}
                      </span>
                      <span className="text-[10px] font-mono uppercase text-[var(--accent-noca)]">
                        {item.kind}
                      </span>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[var(--ink-secondary)]">
                      {isDue
                        ? 'Due now!'
                        : `At ${new Date(item.targetAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-lg font-mono tabular-nums font-semibold mr-2 ${
                        isDue ? 'text-[var(--accent-noca)]' : 'text-[var(--ink-primary)]'
                      }`}
                    >
                      {isDue ? '00:00' : formatCountdown(msLeft)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSnoozeReminder(item.id, 5)}
                      className="h-8 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-primary)] flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> +5m
                    </button>
                    <button
                      type="button"
                      onClick={() => onCompleteReminder(item.id)}
                      className="h-8 px-2.5 rounded bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Done
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(item.id)}
                      aria-label={`Delete ${item.label}`}
                      className="p-1.5 text-[var(--ink-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Completed */}
      {completedItems.length > 0 && (
        <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden">
          <div className="px-5 py-3 text-xs font-medium text-[var(--ink-secondary)] bg-[var(--surface-elevated)] border-b border-[var(--line-hairline)] flex items-center justify-between">
            <span>Completed ({completedItems.length})</span>
            <button
              type="button"
              onClick={onClearCompleted}
              className="text-[11px] text-[var(--ink-muted)] hover:text-rose-500"
            >
              Clear Completed
            </button>
          </div>
          <div className="divide-y divide-[var(--line-hairline)]">
            {completedItems.map((item) => (
              <div
                key={item.id}
                className="px-5 py-3 flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]"
              >
                <span className="line-through truncate">{item.label}</span>
                <button
                  type="button"
                  onClick={() => onDeleteReminder(item.id)}
                  aria-label={`Remove ${item.label}`}
                  className="p-1 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
