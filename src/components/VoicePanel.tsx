import React, { useEffect, useRef, useState } from 'react';
import type {
  CustomInstalledApp,
  CustomMacroAction,
  CustomMacroActionKind,
  CustomVoiceMacro,
  LaunchedWebAction,
  LocalContact,
  MessageTemplate,
  ScreenAnnotation,
  SiteShortcut,
  VoiceHistoryEntry,
} from '../types/studio';
import {
  buildPowerShellCompanionScript,
  buildPythonCompanionScript,
  buildShellCompanionScript,
} from '../lib/desktopScripts';
import { getAllMessagingApps, getMessagingApp } from '../lib/appMessaging';
import {
  convertVoiceCommandToMacroActions,
  getAvailableSpeechVoices,
  parseSiteSearchCommentValue,
  serializeSiteSearchCommentValue,
  SPEECH_LANGUAGES,
} from '../lib/voiceEngine';
import { shareContent } from '../lib/webSpecialties';
import { triggerLocalDownload } from '../lib/localVault';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Mic,
  MicOff,
  Pencil,
  Play,
  Plus,
  Share2,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface VoicePanelProps {
  listening: boolean;
  continuousMode: boolean;
  speechSupported: boolean;
  speechLang: string;
  onChangeSpeechLang: (lang: string) => void;
  speechVoiceURI?: string;
  onChangeSpeechVoiceURI?: (uri: string) => void;
  liveTranscript: string;
  speakReplies: boolean;
  onToggleListen: () => void;
  onToggleContinuous: () => void;
  onToggleSpeakReplies: () => void;
  onSubmitCommand: (text: string, source: 'voice' | 'typed') => Promise<void>;
  customMacros: CustomVoiceMacro[];
  onSaveCustomMacro: (macro: CustomVoiceMacro) => void;
  onDeleteCustomMacro: (id: string) => void;
  onRunCustomMacro: (macro: CustomVoiceMacro) => Promise<void>;
  history: VoiceHistoryEntry[];
  launchedSites: LaunchedWebAction[];
  annotations: ScreenAnnotation[];
  shortcuts: SiteShortcut[];
  onAddShortcut: (shortcut: SiteShortcut) => void;
  onUpdateShortcut?: (shortcut: SiteShortcut) => void;
  onDeleteShortcut: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
  contacts: LocalContact[];
  customApps?: CustomInstalledApp[];
  messageTemplates?: MessageTemplate[];
  pendingMacroSeed?: {
    name: string;
    triggerPhrase: string;
    description: string;
    actions: CustomMacroAction[];
    nonce: number;
  } | null;
  onConsumeMacroSeed?: () => void;
}

const ACTION_KIND_OPTIONS: Array<{
  kind: CustomMacroActionKind;
  label: string;
  placeholder: string;
  needsValue: boolean;
}> = [
  { kind: 'open-url', label: 'Open Website', placeholder: 'https://www.youtube.com', needsValue: true },
  { kind: 'search-web', label: 'Search Web', placeholder: 'NVIDIA CUDA docs', needsValue: true },
  { kind: 'site-search-comment', label: 'Site Search & Comment', placeholder: '', needsValue: false },
  { kind: 'open-app-message', label: 'Message on App', placeholder: '', needsValue: false },
  { kind: 'set-timer', label: 'Start Timer', placeholder: '', needsValue: false },
  { kind: 'navigate', label: 'Open Tab', placeholder: '', needsValue: false },
  { kind: 'audit-vault', label: 'Audit Vault (SHA-256)', placeholder: '', needsValue: false },
  { kind: 'dedupe-csv', label: 'Deduplicate CSVs', placeholder: '', needsValue: false },
  { kind: 'export-manifest', label: 'Export Vault Index', placeholder: '', needsValue: false },
  { kind: 'capture-screen', label: 'Capture Screen Frame', placeholder: '', needsValue: false },
  { kind: 'open-mail', label: 'Open Mail Composer', placeholder: '', needsValue: false },
  { kind: 'save-note', label: 'Save Local Note', placeholder: 'Check dataset audit log', needsValue: true },
];

const TIMER_PRESETS: Array<{ seconds: number; label: string }> = [
  { seconds: 30, label: '30 sec' },
  { seconds: 60, label: '1 min' },
  { seconds: 120, label: '2 min' },
  { seconds: 300, label: '5 min' },
  { seconds: 600, label: '10 min' },
  { seconds: 900, label: '15 min' },
  { seconds: 1500, label: '25 min (Focus)' },
  { seconds: 1800, label: '30 min' },
  { seconds: 3600, label: '1 hour' },
];

const NAV_TAB_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'studio', label: 'Home' },
  { value: 'voice', label: 'Macros' },
  { value: 'mail', label: 'Messages & Email' },
  { value: 'timers', label: 'Timers & Reminders' },
  { value: 'vault', label: 'Kaggle Vault' },
  { value: 'skydive', label: 'Skydive Hub' },
  { value: 'tools', label: 'On-Device Tools' },
  { value: 'autonomous', label: 'Autonomous Rules' },
  { value: 'collections', label: 'Reference Archive' },
];

function formatDurationShort(secs: number): string {
  if (secs < 60) return `${secs}s`;
  if (secs % 3600 === 0) return `${secs / 3600}h`;
  if (secs % 60 === 0) return `${secs / 60}m`;
  return `${Math.floor(secs / 60)}m ${secs % 60}s`;
}

function formatActionDisplay(act: CustomMacroAction, customApps: CustomInstalledApp[]): string {
  if (act.kind === 'site-search-comment') {
    const parsed = parseSiteSearchCommentValue(act.value);
    const siteLabel = parsed.site || 'YouTube';
    const base = parsed.query
      ? `Search ${siteLabel} for "${parsed.query}"`
      : `Open ${siteLabel}`;
    return parsed.comment
      ? `${base} & copy "${parsed.comment.slice(0, 22)}${parsed.comment.length > 22 ? '…' : ''}"`
      : base;
  }
  if (act.kind === 'open-app-message') {
    const [appId = 'instagram', who = '', msg = ''] = act.value.split('|').map((s) => s.trim());
    const appLabel = getMessagingApp(appId, customApps).label;
    const base = who ? `Message ${who} on ${appLabel}` : `Open ${appLabel}`;
    return msg ? `${base}: "${msg.slice(0, 22)}${msg.length > 22 ? '…' : ''}"` : base;
  }
  if (act.kind === 'set-timer') {
    const [rawSecs = '300', rawLabel = ''] = act.value.split('|').map((s) => s.trim());
    const secs = Number(rawSecs);
    const dur = Number.isFinite(secs) && secs > 0 ? formatDurationShort(secs) : '5m';
    return `Timer: ${rawLabel || 'Focus Timer'} (${dur})`;
  }
  if (act.kind === 'navigate') {
    const hit = NAV_TAB_OPTIONS.find((t) => t.value === act.value);
    return `Open ${hit ? hit.label : act.value}`;
  }
  return act.label;
}

export const VoicePanel: React.FC<VoicePanelProps> = ({
  listening,
  continuousMode,
  speechSupported,
  speechLang,
  onChangeSpeechLang,
  speechVoiceURI = '',
  onChangeSpeechVoiceURI,
  liveTranscript,
  speakReplies,
  onToggleListen,
  onToggleContinuous,
  onToggleSpeakReplies,
  onSubmitCommand,
  customMacros,
  onSaveCustomMacro,
  onDeleteCustomMacro,
  onRunCustomMacro,
  history,
  launchedSites,
  annotations,
  shortcuts,
  onAddShortcut,
  onUpdateShortcut,
  onDeleteShortcut,
  onExportBackup,
  onImportBackup,
  contacts,
  customApps = [],
  messageTemplates = [],
  pendingMacroSeed,
  onConsumeMacroSeed,
}) => {
  const [editingMacroId, setEditingMacroId] = useState<string | null>(null);
  const [macroName, setMacroName] = useState('');
  const [macroTrigger, setMacroTrigger] = useState('');
  const [macroDesc, setMacroDesc] = useState('');
  const [draftActions, setDraftActions] = useState<CustomMacroAction[]>([
    { id: 'da-1', kind: 'open-url', label: 'Open Website', value: 'https://www.youtube.com' },
  ]);
  const [newActionKind, setNewActionKind] = useState<CustomMacroActionKind>('site-search-comment');
  const [newActionValue, setNewActionValue] = useState('');
  const [pickSiteName, setPickSiteName] = useState<string>('YouTube');
  const [pickSiteCustom, setPickSiteCustom] = useState('');
  const [pickSiteQuery, setPickSiteQuery] = useState('');
  const [pickSiteComment, setPickSiteComment] = useState('');
  const [pickAppId, setPickAppId] = useState<string>('instagram');
  const [pickContactKey, setPickContactKey] = useState<string>('__custom__');
  const [pickCustomRecipient, setPickCustomRecipient] = useState('');
  const [pickMsgText, setPickMsgText] = useState('');
  const [pickTimerPreset, setPickTimerPreset] = useState<string>('300');
  const [pickTimerCustomMins, setPickTimerCustomMins] = useState('5');
  const [pickTimerLabel, setPickTimerLabel] = useState('Focus Break');
  const [pickNavTab, setPickNavTab] = useState<string>('timers');
  const [builderFeedback, setBuilderFeedback] = useState('');
  const [copiedLaunchComment, setCopiedLaunchComment] = useState(false);

  const availableApps = getAllMessagingApps(customApps);

  // Custom voice website shortcut builder
  const [editingSiteId, setEditingSiteId] = useState<string | null>(null);
  const [siteName, setSiteName] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [siteSearchTemplate, setSiteSearchTemplate] = useState('');
  const [siteFeedback, setSiteFeedback] = useState('');

  const [showFallbackInput, setShowFallbackInput] = useState(false);
  const [fallbackCmd, setFallbackCmd] = useState('');
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>(() =>
    getAvailableSpeechVoices()
  );
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const builderFormRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refresh = () => setSpeechVoices(getAvailableSpeechVoices());
    refresh();
    window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refresh);
    };
  }, []);

  useEffect(() => {
    if (!pendingMacroSeed) return;
    setEditingMacroId(null);
    setMacroName(pendingMacroSeed.name);
    setMacroTrigger(pendingMacroSeed.triggerPhrase);
    setMacroDesc(pendingMacroSeed.description);
    setDraftActions(pendingMacroSeed.actions.map((a) => ({ ...a })));
    setBuilderFeedback(
      `Loaded ${pendingMacroSeed.actions.length} step(s) from your command — give it a trigger phrase and click Save.`
    );
    onConsumeMacroSeed?.();
    window.setTimeout(() => {
      builderFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }, [pendingMacroSeed, onConsumeMacroSeed]);

  const latestLaunch = launchedSites[0] ?? null;
  const selectedActionMeta =
    ACTION_KIND_OPTIONS.find((o) => o.kind === newActionKind) ?? ACTION_KIND_OPTIONS[0];

  const resetMacroForm = () => {
    setEditingMacroId(null);
    setMacroName('');
    setMacroTrigger('');
    setMacroDesc('');
    setDraftActions([
      { id: `da-${Date.now()}`, kind: 'open-url', label: 'Open Website', value: 'https://www.google.com' },
    ]);
  };

  const handleEditMacro = (macro: CustomVoiceMacro) => {
    setEditingMacroId(macro.id);
    setMacroName(macro.name);
    setMacroTrigger(macro.triggerPhrase);
    setMacroDesc(macro.description);
    setDraftActions(macro.actions.map((a) => ({ ...a })));
    setBuilderFeedback(`Editing "${macro.name}". Update fields and save.`);
  };

  const handleMoveAction = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draftActions.length) return;
    setDraftActions((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleAddAction = () => {
    if (newActionKind === 'site-search-comment') {
      const resolvedSite = (
        pickSiteName === '__custom__' ? pickSiteCustom : pickSiteName
      ).trim();
      if (!resolvedSite) {
        setBuilderFeedback('Choose a website or enter a site name.');
        return;
      }
      const query = pickSiteQuery.trim();
      const comment = pickSiteComment.trim();
      const value = serializeSiteSearchCommentValue(resolvedSite, query, comment);
      const label = query
        ? `Search ${resolvedSite} for "${query}"${comment ? ` & copy "${comment.slice(0, 16)}"` : ''}`
        : comment
        ? `Open ${resolvedSite} & copy "${comment.slice(0, 16)}"`
        : `Open ${resolvedSite}`;
      setDraftActions((prev) => [
        ...prev,
        {
          id: `da-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          kind: 'site-search-comment',
          label,
          value,
        },
      ]);
      setPickSiteQuery('');
      setPickSiteComment('');
      setPickSiteCustom('');
      setBuilderFeedback('');
      return;
    }

    if (newActionKind === 'open-app-message') {
      const selectedContact =
        pickContactKey !== '__custom__'
          ? contacts.find((c) => c.id === pickContactKey)
          : undefined;
      const who = (selectedContact?.name ?? pickCustomRecipient).trim();
      const msg = pickMsgText.trim();
      const appSpec = getMessagingApp(pickAppId, customApps);
      const value = `${pickAppId}|${who}|${msg}`;
      const label = who
        ? `Message ${who} on ${appSpec.label}${msg ? `: "${msg.slice(0, 18)}${msg.length > 18 ? '…' : ''}"` : ''}`
        : `Open ${appSpec.label}`;
      setDraftActions((prev) => [
        ...prev,
        {
          id: `da-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          kind: 'open-app-message',
          label,
          value,
        },
      ]);
      setPickMsgText('');
      setPickCustomRecipient('');
      setBuilderFeedback('');
      return;
    }

    if (newActionKind === 'set-timer') {
      const secs =
        pickTimerPreset === 'custom'
          ? Math.max(10, Math.round((Number(pickTimerCustomMins) || 1) * 60))
          : Number(pickTimerPreset) || 300;
      const tLabel = pickTimerLabel.trim() || `${formatDurationShort(secs)} Timer`;
      setDraftActions((prev) => [
        ...prev,
        {
          id: `da-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          kind: 'set-timer',
          label: `Timer: ${tLabel} (${formatDurationShort(secs)})`,
          value: `${secs}|${tLabel}`,
        },
      ]);
      setBuilderFeedback('');
      return;
    }

    if (newActionKind === 'navigate') {
      const hit = NAV_TAB_OPTIONS.find((t) => t.value === pickNavTab);
      setDraftActions((prev) => [
        ...prev,
        {
          id: `da-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          kind: 'navigate',
          label: `Open ${hit?.label ?? pickNavTab}`,
          value: pickNavTab,
        },
      ]);
      setBuilderFeedback('');
      return;
    }

    const val = newActionValue.trim();
    if (selectedActionMeta.needsValue && !val) {
      setBuilderFeedback(`Enter a value for "${selectedActionMeta.label}".`);
      return;
    }
    const label =
      newActionKind === 'open-url'
        ? `Open ${val.replace(/^https?:\/\//, '').split('/')[0]}`
        : newActionKind === 'search-web'
        ? `Search "${val}"`
        : newActionKind === 'save-note'
        ? `Note: ${val.slice(0, 26)}`
        : selectedActionMeta.label;
    setDraftActions((prev) => [
      ...prev,
      {
        id: `da-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kind: newActionKind,
        label,
        value: val,
      },
    ]);
    setNewActionValue('');
    setBuilderFeedback('');
  };

  const handleSaveMacro = (e: React.FormEvent) => {
    e.preventDefault();
    const name = macroName.trim();
    const trigger = macroTrigger.trim().toLowerCase();
    if (!name || !trigger) {
      setBuilderFeedback('Give your macro both a name and a spoken trigger phrase.');
      return;
    }
    if (draftActions.length === 0) {
      setBuilderFeedback('Add at least one action step.');
      return;
    }
    const existing = editingMacroId ? customMacros.find((m) => m.id === editingMacroId) : undefined;
    const saved: CustomVoiceMacro = {
      id: existing ? existing.id : `vm-${Date.now()}`,
      name,
      triggerPhrase: trigger,
      description:
        macroDesc.trim() || `Runs ${draftActions.length} local step(s) when you say "${trigger}".`,
      actions: draftActions,
      runCount: existing ? existing.runCount : 0,
      lastRunAt: existing?.lastRunAt,
    };
    onSaveCustomMacro(saved);
    resetMacroForm();
    setBuilderFeedback(
      existing
        ? `Updated "${name}". Say "${trigger}" to run.`
        : `Saved "${name}". Say "${trigger}" anytime to run it.`
    );
  };

  const resetSiteForm = () => {
    setEditingSiteId(null);
    setSiteName('');
    setSiteUrl('');
    setSiteSearchTemplate('');
  };

  const handleAddSiteShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    const name = siteName.trim();
    let url = siteUrl.trim();
    if (!name || !url) {
      setSiteFeedback('Enter both a spoken site name and a URL.');
      return;
    }
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('Invalid');
      url = parsed.href;
    } catch {
      setSiteFeedback('Enter a valid website address (e.g. docs.python.org).');
      return;
    }
    const template = siteSearchTemplate.trim();
    const normalizedTemplate = template && template.includes('{q}') ? template : undefined;
    if (editingSiteId && onUpdateShortcut) {
      onUpdateShortcut({
        id: editingSiteId,
        spokenName: name,
        url,
        searchUrlTemplate: normalizedTemplate,
      });
      resetSiteForm();
      setSiteFeedback(`Updated "${name}". Say "Open ${name}${normalizedTemplate ? ' and search for …' : ''}" anytime.`);
      return;
    }
    onAddShortcut({
      id: `custom-site-${Date.now()}`,
      spokenName: name,
      url,
      searchUrlTemplate: normalizedTemplate,
    });
    resetSiteForm();
    setSiteFeedback(`Added "${name}". Say "Open ${name}${normalizedTemplate ? ' and search for …' : ''}" anytime.`);
  };

  const handleLoadHistoryAsMacro = (entry: VoiceHistoryEntry) => {
    const actions = convertVoiceCommandToMacroActions(
      entry.transcript,
      contacts,
      shortcuts,
      customMacros,
      customApps,
      messageTemplates
    );
    if (actions.length === 0) {
      setBuilderFeedback(`Could not extract macro steps from "${entry.transcript}".`);
      return;
    }
    const shortName = entry.transcript
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .slice(0, 4)
      .join(' ');
    setEditingMacroId(null);
    setMacroName(shortName.charAt(0).toUpperCase() + shortName.slice(1));
    setMacroTrigger(shortName.toLowerCase());
    setMacroDesc(`Saved from voice command: "${entry.transcript}"`);
    setDraftActions(actions);
    setBuilderFeedback(`Loaded ${actions.length} step(s) from history — edit trigger phrase and click Save.`);
    builderFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleExportScript = (kind: 'py' | 'ps1' | 'sh') => {
    const payload = { macros: customMacros, launchedSites, annotations, contacts, customApps };
    if (kind === 'py') {
      triggerLocalDownload(
        'skynoca_helper.py',
        buildPythonCompanionScript(payload),
        'text/x-python'
      );
      return;
    }
    if (kind === 'ps1') {
      triggerLocalDownload(
        'skynoca_helper.ps1',
        buildPowerShellCompanionScript(payload),
        'text/plain'
      );
      return;
    }
    triggerLocalDownload(
      'skynoca_helper.sh',
      buildShellCompanionScript(payload),
      'text/x-shellscript'
    );
  };

  const handleFallbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = fallbackCmd.trim();
    if (!cmd) return;
    await onSubmitCommand(cmd, 'typed');
    setFallbackCmd('');
  };

  return (
    <div className="space-y-8 animate-panel-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--line-hairline)] pb-6">
        <div>
          <p className="text-xs font-mono text-[var(--accent-noca)]">
            Clear Voice Commands Only · Custom Voice Macros · No API Keys · No Local LLMs
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink-primary)] mt-1">
            Voice Control & Macro Builder
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-2xl mt-2">
            Speak clear voice commands only to trigger direct app &amp; web texting, search-and-comment
            launches, custom spoken macros, and multi-step chains privately on-device.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={speechLang}
            onChange={(e) => onChangeSpeechLang(e.target.value)}
            aria-label="Voice recognition language"
            className="h-9 px-3 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-xs font-medium text-[var(--ink-primary)]"
          >
            {SPEECH_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
          {onChangeSpeechVoiceURI && speechVoices.length > 0 && (
            <select
              value={speechVoiceURI}
              onChange={(e) => onChangeSpeechVoiceURI(e.target.value)}
              aria-label="Reply speaker voice"
              className="h-9 max-w-[190px] px-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
            >
              <option value="">Default Browser Voice</option>
              {speechVoices.slice(0, 40).map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={onToggleContinuous}
            className={`h-9 px-3.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
              continuousMode
                ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                : 'border-[var(--line-hairline)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {continuousMode ? 'Hands-Free Loop On' : 'Hands-Free Loop Off'}
          </button>
          <button
            type="button"
            onClick={onToggleSpeakReplies}
            className="h-9 px-3.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
          >
            {speakReplies ? (
              <Volume2 className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
            )}
            <span>{speakReplies ? 'Replies On' : 'Replies Off'}</span>
          </button>
        </div>
      </div>

      {/* Microphone deck + Backup/Script bar */}
      <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              {listening
                ? 'Listening — speak a macro name, website, search, or mail command'
                : 'Voice-only mode ready'}
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              {speechSupported
                ? liveTranscript
                  ? `Heard: "${liveTranscript}"`
                  : `Recognition language: ${SPEECH_LANGUAGES.find((l) => l.code === speechLang)?.label ?? speechLang}. Click Start Voice and speak naturally.`
                : 'Web Speech recognition is unavailable here. Use the optional test box below.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleListen}
            disabled={!speechSupported}
            className={`h-11 px-6 rounded-md text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
              listening
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)]'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{listening ? 'Stop Listening' : 'Start Voice'}</span>
          </button>
        </div>

        {latestLaunch && (
          <div className="p-3.5 rounded-md bg-[var(--surface-elevated)] border border-[var(--accent-noca)]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-mono text-[var(--accent-noca)]">
                Last Launch · {latestLaunch.siteName}
                {latestLaunch.query ? ` · "${latestLaunch.query}"` : ''}
              </div>
              {latestLaunch.commentText && (
                <div className="text-xs font-medium text-[var(--ink-primary)] truncate max-w-lg">
                  Copied Comment: &ldquo;{latestLaunch.commentText}&rdquo;
                </div>
              )}
              <div className="text-xs text-[var(--ink-secondary)] truncate max-w-md">
                {latestLaunch.url}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {latestLaunch.commentText && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(latestLaunch.commentText ?? '');
                    setCopiedLaunchComment(true);
                    window.setTimeout(() => setCopiedLaunchComment(false), 2000);
                  }}
                  className="h-8 px-3 rounded-md border border-[var(--line-strong)] bg-[var(--surface-panel)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copiedLaunchComment ? (
                    <Check className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedLaunchComment ? 'Copied' : 'Copy Comment'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  void shareContent({
                    title: latestLaunch.siteName,
                    text: latestLaunch.commentText || latestLaunch.query || latestLaunch.siteName,
                    url: latestLaunch.url,
                  });
                }}
                className="h-8 px-3 rounded-md border border-[var(--line-strong)] bg-[var(--surface-panel)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
              <a
                href={latestLaunch.url}
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-3.5 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Browser</span>
              </a>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--line-hairline)] text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[var(--ink-muted)]">Helpers:</span>
            <button
              type="button"
              onClick={() => handleExportScript('py')}
              className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-primary)] flex items-center gap-1"
            >
              <Download className="w-3 h-3" /> Python .py
            </button>
            <button
              type="button"
              onClick={() => handleExportScript('ps1')}
              className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-primary)] flex items-center gap-1"
            >
              <Download className="w-3 h-3" /> PowerShell .ps1
            </button>
            <button
              type="button"
              onClick={() => handleExportScript('sh')}
              className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-primary)] flex items-center gap-1"
            >
              <Download className="w-3 h-3" /> Shell .sh
            </button>
            <span className="text-[var(--ink-muted)] pl-2">Profile:</span>
            <button
              type="button"
              onClick={onExportBackup}
              className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-primary)] flex items-center gap-1"
            >
              <Download className="w-3 h-3" /> Backup JSON
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-primary)] flex items-center gap-1"
            >
              <Upload className="w-3 h-3" /> Restore
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void onImportBackup(file);
                  e.target.value = '';
                }
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFallbackInput((v) => !v)}
            className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline underline-offset-4"
          >
            {showFallbackInput ? 'Hide test box' : 'No mic? Test phrase'}
          </button>
        </div>

        {showFallbackInput && (
          <form onSubmit={(e) => void handleFallbackSubmit(e)} className="flex gap-2">
            <input
              type="text"
              value={fallbackCmd}
              onChange={(e) => setFallbackCmd(e.target.value)}
              placeholder='Try: "Morning Desk" or "Search YouTube for space documentary"'
              className="flex-1 h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-strong)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
            />
            <button
              type="submit"
              className="h-9 px-4 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] text-xs font-medium text-[var(--ink-primary)]"
            >
              Run
            </button>
          </form>
        )}
      </div>

      {/* Custom Voice Macro Manager + Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              Your Custom Voice Macros ({customMacros.length})
            </h2>
            <span className="text-xs font-mono text-[var(--ink-muted)]">Saved locally on device</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {customMacros.map((macro) => (
              <div
                key={macro.id}
                className={`bg-[var(--surface-panel)] border rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors ${
                  editingMacroId === macro.id
                    ? 'border-[var(--accent-noca)]'
                    : 'border-[var(--line-hairline)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-mono text-[var(--accent-noca)]">
                        Say &ldquo;{macro.triggerPhrase}&rdquo;
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--ink-primary)] mt-0.5">
                        {macro.name}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditMacro(macro)}
                        aria-label={`Edit ${macro.name}`}
                        className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent-noca)] transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingMacroId === macro.id) resetMacroForm();
                          onDeleteCustomMacro(macro.id);
                        }}
                        aria-label={`Delete ${macro.name}`}
                        className="p-1 text-[var(--ink-muted)] hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                    {macro.description}
                  </p>
                  <ul className="space-y-1 pt-1 text-[11px] font-mono text-[var(--ink-muted)]">
                    {macro.actions.map((act, idx) => (
                      <li key={act.id} className="truncate">
                        {idx + 1}. {formatActionDisplay(act, customApps)}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--line-hairline)]">
                  <span className="text-[11px] font-mono tabular-nums text-[var(--ink-muted)]">
                    {macro.runCount} run(s)
                  </span>
                  <button
                    type="button"
                    onClick={() => void onRunCustomMacro(macro)}
                    className="h-8 px-3 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1"
                  >
                    <Play className="w-3 h-3" />
                    <span>Run</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Create / Edit macro form with step reordering */}
        <form
          ref={builderFormRef}
          onSubmit={handleSaveMacro}
          className="lg:col-span-5 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                {editingMacroId ? 'Edit Voice Macro' : 'Create Custom Voice Macro'}
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                Define a spoken phrase and reorder multi-step local actions.
              </p>
            </div>
            {editingMacroId && (
              <button
                type="button"
                onClick={resetMacroForm}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                aria-label="Cancel edit"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <span className="text-xs text-[var(--ink-secondary)]">Macro name</span>
              <input
                type="text"
                value={macroName}
                onChange={(e) => setMacroName(e.target.value)}
                placeholder="Study Mode"
                className="w-full h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-strong)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs text-[var(--ink-secondary)]">Spoken trigger phrase</span>
              <input
                type="text"
                value={macroTrigger}
                onChange={(e) => setMacroTrigger(e.target.value)}
                placeholder="study mode"
                className="w-full h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-strong)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="text-xs text-[var(--ink-secondary)]">Description (optional)</span>
            <input
              type="text"
              value={macroDesc}
              onChange={(e) => setMacroDesc(e.target.value)}
              placeholder="Opens Wikipedia and saves a session note"
              className="w-full h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-strong)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
            />
          </label>

          <div className="space-y-2.5 pt-2 border-t border-[var(--line-hairline)]">
            <div className="text-xs font-medium text-[var(--ink-primary)]">Action Steps</div>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={newActionKind}
                onChange={(e) => setNewActionKind(e.target.value as CustomMacroActionKind)}
                aria-label="Choose macro action type"
                className="flex-1 h-9 px-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-strong)] text-xs text-[var(--ink-primary)]"
              >
                {ACTION_KIND_OPTIONS.map((opt) => (
                  <option key={opt.kind} value={opt.kind}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddAction}
                className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                <span>Add Step</span>
              </button>
            </div>

            {selectedActionMeta.needsValue && (
              <input
                type="text"
                value={newActionValue}
                onChange={(e) => setNewActionValue(e.target.value)}
                placeholder={selectedActionMeta.placeholder}
                className="w-full h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-strong)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
              />
            )}

            {newActionKind === 'site-search-comment' && (
              <div className="rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)] p-3 space-y-2">
                <label className="space-y-1 block">
                  <span className="text-[11px] text-[var(--ink-secondary)]">Website</span>
                  <select
                    value={pickSiteName}
                    onChange={(e) => setPickSiteName(e.target.value)}
                    className="w-full h-8 px-2 rounded border border-[var(--line-strong)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
                  >
                    {shortcuts.map((s) => (
                      <option key={s.id} value={s.spokenName}>
                        {s.spokenName}
                        {s.searchUrlTemplate ? ' (Searchable)' : ''}
                      </option>
                    ))}
                    <option value="__custom__">Custom website or URL…</option>
                  </select>
                </label>
                {pickSiteName === '__custom__' && (
                  <input
                    type="text"
                    value={pickSiteCustom}
                    onChange={(e) => setPickSiteCustom(e.target.value)}
                    placeholder="Site name or URL (e.g. Wikipedia or https://...)"
                    className="w-full h-8 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
                  />
                )}
                <input
                  type="text"
                  value={pickSiteQuery}
                  onChange={(e) => setPickSiteQuery(e.target.value)}
                  placeholder='Search query (optional, e.g. "new folk songs")'
                  className="w-full h-8 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
                />
                <input
                  type="text"
                  value={pickSiteComment}
                  onChange={(e) => setPickSiteComment(e.target.value)}
                  placeholder='Comment to copy to clipboard (optional, e.g. "Amazing voice!")'
                  className="w-full h-8 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
                />
              </div>
            )}

            {newActionKind === 'open-app-message' && (
              <div className="rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)] p-3 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="space-y-1 block">
                    <span className="text-[11px] text-[var(--ink-secondary)]">Installed app</span>
                    <select
                      value={pickAppId}
                      onChange={(e) => setPickAppId(e.target.value)}
                      className="w-full h-8 px-2 rounded border border-[var(--line-strong)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
                    >
                      {availableApps.map((app) => (
                        <option key={app.id} value={app.id}>
                          {app.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[11px] text-[var(--ink-secondary)]">Contact</span>
                    <select
                      value={pickContactKey}
                      onChange={(e) => setPickContactKey(e.target.value)}
                      className="w-full h-8 px-2 rounded border border-[var(--line-strong)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
                    >
                      <option value="__custom__">Type name or @handle…</option>
                      {contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {pickContactKey === '__custom__' && (
                  <input
                    type="text"
                    value={pickCustomRecipient}
                    onChange={(e) => setPickCustomRecipient(e.target.value)}
                    placeholder="Recipient name, @handle, or phone (optional)"
                    className="w-full h-8 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
                  />
                )}
                <input
                  type="text"
                  value={pickMsgText}
                  onChange={(e) => setPickMsgText(e.target.value)}
                  placeholder='Message text (e.g. "Hi! Free to talk?")'
                  className="w-full h-8 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
                />
              </div>
            )}

            {newActionKind === 'set-timer' && (
              <div className="rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)] p-3 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="space-y-1 block">
                    <span className="text-[11px] text-[var(--ink-secondary)]">Duration</span>
                    <select
                      value={pickTimerPreset}
                      onChange={(e) => setPickTimerPreset(e.target.value)}
                      className="w-full h-8 px-2 rounded border border-[var(--line-strong)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
                    >
                      {TIMER_PRESETS.map((p) => (
                        <option key={p.seconds} value={String(p.seconds)}>
                          {p.label}
                        </option>
                      ))}
                      <option value="custom">Custom minutes…</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[11px] text-[var(--ink-secondary)]">Timer label</span>
                    <input
                      type="text"
                      value={pickTimerLabel}
                      onChange={(e) => setPickTimerLabel(e.target.value)}
                      placeholder="Focus Break"
                      className="w-full h-8 px-2.5 rounded border border-[var(--line-strong)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
                    />
                  </label>
                </div>
                {pickTimerPreset === 'custom' && (
                  <label className="flex items-center gap-2 text-[11px] text-[var(--ink-secondary)]">
                    <span>Minutes:</span>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={pickTimerCustomMins}
                      onChange={(e) => setPickTimerCustomMins(e.target.value)}
                      className="w-24 h-8 px-2 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-xs font-mono text-[var(--ink-primary)]"
                    />
                  </label>
                )}
              </div>
            )}

            {newActionKind === 'navigate' && (
              <label className="block rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)] p-3 space-y-1">
                <span className="text-[11px] text-[var(--ink-secondary)]">Destination tab</span>
                <select
                  value={pickNavTab}
                  onChange={(e) => setPickNavTab(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-[var(--line-strong)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
                >
                  {NAV_TAB_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="divide-y divide-[var(--line-hairline)] border border-[var(--line-hairline)] rounded-md bg-[var(--surface-canvas)] overflow-hidden">
              {draftActions.length === 0 ? (
                <div className="p-3 text-xs text-[var(--ink-muted)] text-center">No steps added yet.</div>
              ) : (
                draftActions.map((act, idx) => (
                  <div key={act.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-mono text-[var(--ink-primary)]">
                      {idx + 1}. {formatActionDisplay(act, customApps)}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveAction(idx, -1)}
                        className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] disabled:opacity-30"
                        aria-label="Move step up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draftActions.length - 1}
                        onClick={() => handleMoveAction(idx, 1)}
                        className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] disabled:opacity-30"
                        aria-label="Move step down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftActions((prev) => prev.filter((a) => a.id !== act.id))}
                        className="p-0.5 text-[var(--ink-muted)] hover:text-rose-500"
                        aria-label="Remove step"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-10 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold"
          >
            {editingMacroId ? 'Update Voice Macro' : 'Save Voice Macro'}
          </button>

          {builderFeedback && (
            <p className="text-xs font-mono text-[var(--accent-noca)]">{builderFeedback}</p>
          )}
        </form>
      </div>

      {/* Custom Voice Website Shortcuts Manager + History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
              <Globe className="w-4 h-4 text-[var(--accent-noca)]" />
              <span>Custom Site Manager &amp; Voice Shortcuts ({shortcuts.length})</span>
            </div>
            {editingSiteId ? (
              <button
                type="button"
                onClick={resetSiteForm}
                className="text-[11px] font-mono text-[var(--accent-noca)] hover:underline"
              >
                Cancel edit
              </button>
            ) : (
              <span className="text-[11px] font-mono text-[var(--ink-muted)]">Add or edit sites</span>
            )}
          </div>

          <form onSubmit={handleAddSiteShortcut} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="Name (e.g. Python Docs)"
              className="h-9 px-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-strong)] text-xs text-[var(--ink-primary)]"
            />
            <input
              type="text"
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              placeholder="docs.python.org"
              className="h-9 px-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-strong)] text-xs text-[var(--ink-primary)]"
            />
            <button
              type="submit"
              className="h-9 px-3 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold whitespace-nowrap"
            >
              {editingSiteId ? 'Update Site' : 'Add Site'}
            </button>
          </form>
          <input
            type="text"
            value={siteSearchTemplate}
            onChange={(e) => setSiteSearchTemplate(e.target.value)}
            placeholder="Optional search URL template with {q} (e.g. https://docs.python.org/3/search.html?q={q})"
            className="w-full h-8 px-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] text-[11px] font-mono text-[var(--ink-secondary)]"
          />
          {siteFeedback && <p className="text-xs font-mono text-[var(--accent-noca)]">{siteFeedback}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 max-h-[240px] overflow-y-auto">
            {shortcuts.map((site) => {
              const isCustom = site.id.startsWith('custom-site-');
              return (
                <div
                  key={site.id}
                  className={`px-2.5 py-2 rounded border bg-[var(--surface-elevated)] flex items-center justify-between gap-2 ${
                    editingSiteId === site.id
                      ? 'border-[var(--accent-noca)]'
                      : 'border-[var(--line-hairline)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <a
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-[var(--ink-primary)] hover:text-[var(--accent-noca)] truncate block"
                    >
                      {site.spokenName}
                    </a>
                    <div className="text-[10px] font-mono text-[var(--ink-muted)] truncate">
                      {site.searchUrlTemplate ? 'Searchable ({q})' : site.url.replace(/^https?:\/\//, '')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {isCustom && onUpdateShortcut && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSiteId(site.id);
                          setSiteName(site.spokenName);
                          setSiteUrl(site.url);
                          setSiteSearchTemplate(site.searchUrlTemplate ?? '');
                          setSiteFeedback(`Editing "${site.spokenName}".`);
                        }}
                        aria-label={`Edit ${site.spokenName}`}
                        className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent-noca)]"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                    {isCustom && (
                      <button
                        type="button"
                        onClick={() => {
                          if (editingSiteId === site.id) resetSiteForm();
                          onDeleteShortcut(site.id);
                        }}
                        aria-label={`Remove ${site.spokenName}`}
                        className="p-1 text-[var(--ink-muted)] hover:text-rose-500"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {contacts.length > 0 && (
            <p className="text-[11px] text-[var(--ink-muted)] pt-2 border-t border-[var(--line-hairline)]">
              Voice mail contacts: {contacts.map((c) => c.name).join(', ')}
            </p>
          )}
        </div>

        <div className="lg:col-span-6 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden">
          <div className="px-5 py-3 text-xs font-medium text-[var(--ink-secondary)] bg-[var(--surface-elevated)] border-b border-[var(--line-hairline)] flex items-center justify-between">
            <span>Voice Execution History</span>
            <span className="font-mono tabular-nums">{history.length}</span>
          </div>
          <div className="divide-y divide-[var(--line-hairline)] max-h-[360px] overflow-y-auto">
            {history.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
                No commands executed yet.
              </div>
            ) : (
              history.map((entry) => (
                <div key={entry.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span className="text-[var(--accent-noca)] truncate">{entry.actionLabel}</span>
                    <span className="text-[var(--ink-muted)] shrink-0">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-primary)]">&ldquo;{entry.transcript}&rdquo;</p>
                  <p className="text-xs text-[var(--ink-secondary)]">{entry.outcome}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLoadHistoryAsMacro(entry)}
                        className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] font-medium text-[var(--ink-primary)] flex items-center gap-1"
                      >
                        <BookmarkPlus className="w-3 h-3 text-[var(--accent-noca)]" />
                        <span>Save as Macro</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onSubmitCommand(entry.transcript, 'typed')}
                        className="h-7 px-2 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1"
                      >
                        <Play className="w-3 h-3" />
                        <span>Run again</span>
                      </button>
                    </div>
                    {entry.launchUrl && (
                      <a
                        href={entry.launchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium text-[var(--accent-noca)] hover:underline shrink-0"
                      >
                        Open
                      </a>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
