import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActionMacro,
  AutonomousLogEntry,
  AutonomousRule,
  CustomInstalledApp,
  CustomMacroAction,
  CustomVoiceMacro,
  DatasetFormat,
  HomeLayoutConfig,
  HomeSectionId,
  LaunchedWebAction,
  LocalContact,
  LocalReminder,
  MacroStep,
  MailDraft,
  MessageTemplate,
  MessagingAppId,
  NavSection,
  SandboxPolicy,
  ScreenAnnotation,
  SiteShortcut,
  SocialMessageDraft,
  VaultDataset,
  VoiceHistoryEntry,
  WorkspaceBackup,
} from './types/studio';
import {
  DEFAULT_AUTONOMOUS_RULES,
  DEFAULT_CONTACTS,
  DEFAULT_CUSTOM_VOICE_MACROS,
  DEFAULT_MACROS,
  DEFAULT_SANDBOX_POLICY,
} from './data/collections';
import {
  appendAutonomousLog,
  createVaultDataset,
  deleteVaultDataset,
  formatBytes,
  loadAutonomousLogs,
  loadVaultDatasets,
  parseCsv,
  rowsToCsv,
  saveAllVaultDatasets,
  saveVaultDataset,
  sha256Hex,
  analyzeDatasetContent,
  buildKaggleMetadata,
  triggerLocalDownload,
} from './lib/localVault';
import { runAutonomousRule } from './lib/autonomousEngine';
import {
  buildMailtoHref,
  convertVoiceCommandToMacroActions,
  DEFAULT_SITE_SHORTCUTS,
  openExternalAnchor,
  openMailtoLink,
  parseAwaitingMessageReply,
  parseSiteSearchCommentValue,
  parseVoiceCommand,
  resolveSiteSearchUrl,
  speakLocal,
  splitVoiceChain,
  stripWakePhrase,
} from './lib/voiceEngine';
import {
  buildSingleMessageScript,
  createSocialMessageDraft,
  getContactHandleForApp,
  getMessagingApp,
  launchAppOrWebUri,
  matchMessagingApp,
  resolveMessagingRecipient,
} from './lib/appMessaging';
import {
  mergeImportedContacts,
  type ImportedContactDraft,
} from './lib/contactImportExport';
import { playReminderChime, playWakeChime } from './lib/chime';
import {
  isWakeLockSupported,
  readClipboardText,
  releaseScreenWakeLock,
  requestScreenWakeLock,
  TAB_SYNC_CHANNEL_NAME,
  toggleDocumentFullscreen,
  type TabSyncMessage,
  updateAppBadge,
} from './lib/webSpecialties';
import { VoicePanel } from './components/VoicePanel';
import { SkydivePanel } from './components/SkydivePanel';
import { MailPanel } from './components/MailPanel';
import { VaultPanel } from './components/VaultPanel';
import { ToolsPanel, type ToolTab } from './components/ToolsPanel';
import { AutonomousPanel } from './components/AutonomousPanel';
import { CollectionsView } from './components/CollectionsView';
import { RemindersPanel } from './components/RemindersPanel';
import { QuickPalette } from './components/QuickPalette';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Pin,
  Play,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

const LS_CONTACTS_KEY = 'skydive_noca_contacts_v1';
const LS_VOICE_HISTORY_KEY = 'skydive_noca_voice_history_v1';
const LS_CUSTOM_MACROS_KEY = 'skydive_noca_custom_macros_v1';
const LS_THEME_KEY = 'skydive_noca_theme_v1';
const LS_SHORTCUTS_KEY = 'skydive_noca_shortcuts_v1';
const LS_SPEECH_LANG_KEY = 'skydive_noca_speech_lang_v1';
const LS_SPEECH_VOICE_KEY = 'skydive_noca_speech_voice_v1';
const LS_POLICY_KEY = 'skydive_noca_policy_v1';
const LS_ANNOTATIONS_KEY = 'skydive_noca_annotations_v1';
const LS_LAUNCHED_SITES_KEY = 'skydive_noca_launched_sites_v1';
const LS_SAVED_DRAFTS_KEY = 'skydive_noca_saved_drafts_v1';
const LS_RULES_KEY = 'skydive_noca_rules_v1';
const LS_AUTONOMOUS_ENABLED_KEY = 'skydive_noca_auto_enabled_v1';
const LS_WAKE_ENABLED_KEY = 'skydive_noca_wake_enabled_v1';
const LS_WAKE_PHRASE_KEY = 'skydive_noca_wake_phrase_v1';
const LS_REMINDERS_KEY = 'skydive_noca_reminders_v1';
const LS_MESSAGES_KEY = 'skydive_noca_messages_v1';
const LS_CUSTOM_APPS_KEY = 'skydive_noca_custom_apps_v1';
const LS_TEMPLATES_KEY = 'skydive_noca_templates_v1';
const LS_PINNED_CONTACTS_KEY = 'skydive_noca_pinned_contacts_v1';
const LS_FAVORITE_SITES_KEY = 'skydive_noca_favorite_sites_v1';
const LS_HOME_LAYOUT_KEY = 'skydive_noca_home_layout_v1';

const DEFAULT_MESSAGE_TEMPLATES: MessageTemplate[] = [
  { id: 'mtpl-hi', name: 'Hi', text: 'Hi!' },
  { id: 'mtpl-hello', name: 'Hello', text: 'Hello!' },
  { id: 'mtpl-omw', name: 'On my way', text: 'On my way there now.' },
  { id: 'mtpl-late', name: 'Running late', text: 'Running a few minutes late — be there soon.' },
  { id: 'mtpl-call', name: 'Call later', text: 'Call me whenever you are free.' },
  { id: 'mtpl-thanks', name: 'Thanks', text: 'Thanks!' },
];

const SS_ACTIVE_NAV_KEY = 'skynoca_active_nav_v1';
const VALID_NAV_SECTIONS: NavSection[] = [
  'studio',
  'skydive',
  'voice',
  'mail',
  'vault',
  'tools',
  'timers',
  'autonomous',
  'collections',
];

function sanitizeReminders(raw: unknown): LocalReminder[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is LocalReminder => {
    if (!item || typeof item !== 'object') return false;
    const r = item as Partial<LocalReminder>;
    const targetMs = typeof r.targetAt === 'string' ? new Date(r.targetAt).getTime() : NaN;
    return (
      typeof r.id === 'string' &&
      (r.kind === 'timer' || r.kind === 'reminder') &&
      typeof r.label === 'string' &&
      Number.isFinite(targetMs)
    );
  });
}

function formatLiveCountdown(targetIso: string, nowMs: number): string {
  const targetMs = new Date(targetIso).getTime();
  if (!Number.isFinite(targetMs)) return 'Due now';
  const diffSec = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  if (diffSec === 0) return 'Due now';
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechConstructor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function detectFormat(filename: string): DatasetFormat {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.json')) return 'json';
  if (/\.(png|jpg|jpeg|webp|gif|svg)$/.test(lower)) return 'image';
  return 'text';
}

interface AwaitingMessagePrompt {
  app: MessagingAppId;
  appLabel: string;
  recipientName: string;
  handleOrPhone: string;
  prefilledText?: string;
  webUrl: string;
  appUri: string;
  stage: 'need-recipient-and-text' | 'need-recipient' | 'need-text';
  question: string;
}

function emptyDraft(): MailDraft {
  return {
    id: `draft-${Date.now()}`,
    to: '',
    cc: '',
    subject: '',
    body: '',
    createdAt: new Date().toISOString(),
    status: 'draft',
  };
}

export default function App() {
  const [nav, setNav] = useState<NavSection>(() => {
    try {
      const saved = sessionStorage.getItem(SS_ACTIVE_NAV_KEY) as NavSection | null;
      if (saved && VALID_NAV_SECTIONS.includes(saved)) return saved;
    } catch {
      // Ignore
    }
    return 'studio';
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(SS_ACTIVE_NAV_KEY, nav);
    } catch {
      // Ignore
    }
  }, [nav]);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(LS_THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore
    }
    return 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(LS_THEME_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  const [datasets, setDatasets] = useState<VaultDataset[]>([]);
  const [logs, setLogs] = useState<AutonomousLogEntry[]>([]);
  const [rules, setRules] = useState<AutonomousRule[]>(() => {
    try {
      const raw = localStorage.getItem(LS_RULES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AutonomousRule[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore
    }
    return DEFAULT_AUTONOMOUS_RULES;
  });
  const [autonomousEnabled, setAutonomousEnabled] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(LS_AUTONOMOUS_ENABLED_KEY);
      if (raw === 'false') return false;
    } catch {
      // Ignore
    }
    return true;
  });
  const [homeCommand, setHomeCommand] = useState<string>('');
  const [notice, setNotice] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [vaultFocusId, setVaultFocusId] = useState<string | null>(null);
  const [requestedToolTab, setRequestedToolTab] = useState<{ tab: ToolTab; nonce: number } | null>(
    null
  );
  const [homeNowMs, setHomeNowMs] = useState(() => Date.now());
  const [customizeHomeOpen, setCustomizeHomeOpen] = useState(false);
  const [homeLayout, setHomeLayout] = useState<HomeLayoutConfig>(() => {
    try {
      const raw = localStorage.getItem(LS_HOME_LAYOUT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<HomeLayoutConfig>;
        return {
          collapsed: Array.isArray(parsed.collapsed) ? parsed.collapsed : [],
          hidden: Array.isArray(parsed.hidden) ? parsed.hidden : [],
        };
      }
    } catch {
      // Ignore
    }
    return { collapsed: [], hidden: [] };
  });
  const [pendingMacroSeed, setPendingMacroSeed] = useState<{
    name: string;
    triggerPhrase: string;
    description: string;
    actions: CustomMacroAction[];
    nonce: number;
  } | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  // Voice & Custom Macros state
  const speechSupported = useMemo(() => Boolean(getSpeechConstructor()), []);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [listening, setListening] = useState(false);
  const listeningRef = useRef(false);
  listeningRef.current = listening;
  const pendingPromptRearmRef = useRef(false);
  const lastSpokenReplyRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const startVoiceListeningRef = useRef<(fromPrompt?: boolean) => void>(() => {});
  const [continuousMode, setContinuousMode] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [speakReplies, setSpeakReplies] = useState(true);
  const [wakePhraseEnabled, setWakePhraseEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS_WAKE_ENABLED_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [wakePhrase, setWakePhrase] = useState<string>(() => {
    try {
      return localStorage.getItem(LS_WAKE_PHRASE_KEY) || 'hey noca';
    } catch {
      return 'hey noca';
    }
  });
  const [wakeArmed, setWakeArmed] = useState(false);
  const wakeArmedUntilRef = useRef<number>(0);
  const wakePhraseEnabledRef = useRef<boolean>(wakePhraseEnabled);
  const wakePhraseRef = useRef<string>(wakePhrase);
  wakePhraseEnabledRef.current = wakePhraseEnabled;
  wakePhraseRef.current = wakePhrase;

  const [reminders, setReminders] = useState<LocalReminder[]>(() => {
    try {
      const raw = localStorage.getItem(LS_REMINDERS_KEY);
      if (raw) {
        return sanitizeReminders(JSON.parse(raw));
      }
    } catch {
      // Ignore
    }
    return [];
  });
  const remindersRef = useRef<LocalReminder[]>(reminders);
  remindersRef.current = reminders;
  const [speechLang, setSpeechLang] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LS_SPEECH_LANG_KEY);
      if (saved) return saved;
    } catch {
      // Ignore
    }
    return 'en-US';
  });
  const [speechVoiceURI, setSpeechVoiceURI] = useState<string>(() => {
    try {
      return localStorage.getItem(LS_SPEECH_VOICE_KEY) || '';
    } catch {
      return '';
    }
  });
  const speechVoiceURIRef = useRef<string>(speechVoiceURI);
  speechVoiceURIRef.current = speechVoiceURI;
  const wakeLockSupported = useMemo(() => isWakeLockSupported(), []);
  const [wakeLockEnabled, setWakeLockEnabled] = useState(false);
  const wakeLockSentinelRef = useRef<WakeLockSentinel | null>(null);
  const tabIdRef = useRef<string>(Math.random().toString(36).slice(2));
  const suppressBroadcastRef = useRef(false);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const [siteShortcuts, setSiteShortcuts] = useState<SiteShortcut[]>(() => {
    try {
      const raw = localStorage.getItem(LS_SHORTCUTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SiteShortcut[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore
    }
    return DEFAULT_SITE_SHORTCUTS;
  });
  const [launchedSites, setLaunchedSites] = useState<LaunchedWebAction[]>(() => {
    try {
      const raw = localStorage.getItem(LS_LAUNCHED_SITES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LaunchedWebAction[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore
    }
    return [];
  });
  const continuousModeRef = useRef(continuousMode);
  continuousModeRef.current = continuousMode;
  const userStoppedRef = useRef(false);

  const [customMacros, setCustomMacros] = useState<CustomVoiceMacro[]>(() => {
    try {
      const raw = localStorage.getItem(LS_CUSTOM_MACROS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CustomVoiceMacro[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore
    }
    return DEFAULT_CUSTOM_VOICE_MACROS;
  });

  const [voiceHistory, setVoiceHistory] = useState<VoiceHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(LS_VOICE_HISTORY_KEY);
      if (raw) return JSON.parse(raw) as VoiceHistoryEntry[];
    } catch {
      // Ignore
    }
    return [];
  });

  // Mail & local contacts state
  const [mailDraft, setMailDraft] = useState<MailDraft>(emptyDraft);
  const [savedDrafts, setSavedDrafts] = useState<MailDraft[]>(() => {
    try {
      const raw = localStorage.getItem(LS_SAVED_DRAFTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MailDraft[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore
    }
    return [];
  });
  const [pendingMailConfirm, setPendingMailConfirm] = useState(false);
  const [mailSubTab, setMailSubTab] = useState<'apps' | 'email'>('apps');
  const [savedMessages, setSavedMessages] = useState<SocialMessageDraft[]>(() => {
    try {
      const raw = localStorage.getItem(LS_MESSAGES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SocialMessageDraft[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore
    }
    return [];
  });
  const [customApps, setCustomApps] = useState<CustomInstalledApp[]>(() => {
    try {
      const raw = localStorage.getItem(LS_CUSTOM_APPS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CustomInstalledApp[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore
    }
    return [];
  });
  const [messageTemplates, setMessageTemplates] = useState<MessageTemplate[]>(() => {
    try {
      const raw = localStorage.getItem(LS_TEMPLATES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MessageTemplate[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore
    }
    return DEFAULT_MESSAGE_TEMPLATES;
  });
  const [pinnedContactIds, setPinnedContactIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LS_PINNED_CONTACTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore
    }
    return ['contact-self', 'contact-alex', 'contact-mom'];
  });
  const [favoriteSiteIds, setFavoriteSiteIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LS_FAVORITE_SITES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore
    }
    return ['site-youtube', 'site-instagram', 'site-google', 'site-reddit', 'site-github', 'site-wikipedia'];
  });
  const [manageFavSitesOpen, setManageFavSitesOpen] = useState(false);
  const [dockSiteName, setDockSiteName] = useState('YouTube');
  const [dockQuery, setDockQuery] = useState('');
  const [dockComment, setDockComment] = useState('');
  const [pendingAppMessage, setPendingAppMessage] = useState<SocialMessageDraft | null>(null);
  const [awaitingMessagePrompt, setAwaitingMessagePrompt] = useState<AwaitingMessagePrompt | null>(
    null
  );
  const [awaitingRecipientInput, setAwaitingRecipientInput] = useState('');
  const [awaitingReplyInput, setAwaitingReplyInput] = useState('');
  const [latestAppLaunch, setLatestAppLaunch] = useState<{
    appLabel: string;
    appUri: string;
    webUrl: string;
    text?: string;
    recipient?: string;
    draft?: SocialMessageDraft;
  } | null>(null);
  const [contacts, setContacts] = useState<LocalContact[]>(() => {
    try {
      const raw = localStorage.getItem(LS_CONTACTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LocalContact[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore
    }
    return DEFAULT_CONTACTS;
  });

  // Skydive screen watch & Noca sandbox policy state
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [screenActive, setScreenActive] = useState(false);
  const [lastCapturedUrl, setLastCapturedUrl] = useState<string | null>(null);
  const [sandboxPolicy, setSandboxPolicy] = useState<SandboxPolicy>(() => {
    try {
      const raw = localStorage.getItem(LS_POLICY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SandboxPolicy;
        if (parsed && typeof parsed === 'object') return { ...DEFAULT_SANDBOX_POLICY, ...parsed };
      }
    } catch {
      // Ignore
    }
    return DEFAULT_SANDBOX_POLICY;
  });
  const [macros, setMacros] = useState<ActionMacro[]>(DEFAULT_MACROS);
  const [annotations, setAnnotations] = useState<ScreenAnnotation[]>(() => {
    try {
      const raw = localStorage.getItem(LS_ANNOTATIONS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ScreenAnnotation[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore
    }
    return [];
  });
  const screenStreamRef = useRef<MediaStream | null>(null);
  screenStreamRef.current = screenStream;

  const topFileInputRef = useRef<HTMLInputElement | null>(null);
  const datasetsRef = useRef<VaultDataset[]>(datasets);
  const rulesRef = useRef<AutonomousRule[]>(rules);
  const contactsRef = useRef<LocalContact[]>(contacts);
  const customMacrosRef = useRef<CustomVoiceMacro[]>(customMacros);
  const siteShortcutsRef = useRef<SiteShortcut[]>(siteShortcuts);
  const speechLangRef = useRef<string>(speechLang);
  const speakRepliesRef = useRef<boolean>(speakReplies);
  const mailDraftRef = useRef<MailDraft>(mailDraft);
  const pendingMailConfirmRef = useRef<boolean>(pendingMailConfirm);
  const themeRef = useRef<'dark' | 'light'>(theme);
  const sandboxPolicyRef = useRef<SandboxPolicy>(sandboxPolicy);
  const annotationsRef = useRef<ScreenAnnotation[]>(annotations);
  const savedDraftsRef = useRef<MailDraft[]>(savedDrafts);
  const savedMessagesRef = useRef<SocialMessageDraft[]>(savedMessages);
  const messageTemplatesRef = useRef<MessageTemplate[]>(messageTemplates);
  const customAppsRef = useRef<CustomInstalledApp[]>(customApps);
  const pendingAppMessageRef = useRef<SocialMessageDraft | null>(pendingAppMessage);
  const awaitingMessagePromptRef = useRef<AwaitingMessagePrompt | null>(awaitingMessagePrompt);
  const autonomousEnabledRef = useRef<boolean>(autonomousEnabled);

  datasetsRef.current = datasets;
  rulesRef.current = rules;
  contactsRef.current = contacts;
  customMacrosRef.current = customMacros;
  siteShortcutsRef.current = siteShortcuts;
  speechLangRef.current = speechLang;
  speakRepliesRef.current = speakReplies;
  mailDraftRef.current = mailDraft;
  pendingMailConfirmRef.current = pendingMailConfirm;
  themeRef.current = theme;
  sandboxPolicyRef.current = sandboxPolicy;
  annotationsRef.current = annotations;
  savedDraftsRef.current = savedDrafts;
  savedMessagesRef.current = savedMessages;
  messageTemplatesRef.current = messageTemplates;
  customAppsRef.current = customApps;
  pendingAppMessageRef.current = pendingAppMessage;
  awaitingMessagePromptRef.current = awaitingMessagePrompt;
  autonomousEnabledRef.current = autonomousEnabled;

  useEffect(() => {
    try {
      localStorage.setItem(LS_CONTACTS_KEY, JSON.stringify(contacts));
    } catch {
      // Ignore
    }
  }, [contacts]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_POLICY_KEY, JSON.stringify(sandboxPolicy));
    } catch {
      // Ignore
    }
  }, [sandboxPolicy]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_ANNOTATIONS_KEY, JSON.stringify(annotations));
    } catch {
      // Ignore
    }
  }, [annotations]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_LAUNCHED_SITES_KEY, JSON.stringify(launchedSites.slice(0, 20)));
    } catch {
      // Ignore
    }
  }, [launchedSites]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_SAVED_DRAFTS_KEY, JSON.stringify(savedDrafts.slice(0, 30)));
    } catch {
      // Ignore
    }
  }, [savedDrafts]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_MESSAGES_KEY, JSON.stringify(savedMessages.slice(0, 40)));
    } catch {
      // Ignore
    }
  }, [savedMessages]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_CUSTOM_APPS_KEY, JSON.stringify(customApps.slice(0, 40)));
    } catch {
      // Ignore
    }
  }, [customApps]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_TEMPLATES_KEY, JSON.stringify(messageTemplates.slice(0, 40)));
    } catch {
      // Ignore
    }
  }, [messageTemplates]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_PINNED_CONTACTS_KEY, JSON.stringify(pinnedContactIds.slice(0, 12)));
    } catch {
      // Ignore
    }
  }, [pinnedContactIds]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_FAVORITE_SITES_KEY, JSON.stringify(favoriteSiteIds.slice(0, 24)));
    } catch {
      // Ignore
    }
  }, [favoriteSiteIds]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_HOME_LAYOUT_KEY, JSON.stringify(homeLayout));
    } catch {
      // Ignore
    }
  }, [homeLayout]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_RULES_KEY, JSON.stringify(rules));
    } catch {
      // Ignore
    }
  }, [rules]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_AUTONOMOUS_ENABLED_KEY, String(autonomousEnabled));
    } catch {
      // Ignore
    }
  }, [autonomousEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_WAKE_ENABLED_KEY, String(wakePhraseEnabled));
    } catch {
      // Ignore
    }
  }, [wakePhraseEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_WAKE_PHRASE_KEY, wakePhrase);
    } catch {
      // Ignore
    }
  }, [wakePhrase]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_REMINDERS_KEY, JSON.stringify(reminders.slice(0, 60)));
    } catch {
      // Ignore
    }
  }, [reminders]);

  // Offline reminder & timer watcher (runs locally every second)
  useEffect(() => {
    const tick = window.setInterval(() => {
      try {
        const now = Date.now();
        if (wakeArmedUntilRef.current > 0 && now > wakeArmedUntilRef.current) {
          wakeArmedUntilRef.current = 0;
          setWakeArmed(false);
        }
        const due = remindersRef.current.filter((r) => {
          if (r.completed || r.notified) return false;
          const targetMs = new Date(r.targetAt).getTime();
          return !Number.isFinite(targetMs) || targetMs <= now;
        });
        if (due.length > 0) {
          const dueIds = new Set(due.map((d) => d.id));
          setReminders((prev) =>
            prev.map((r) => (dueIds.has(r.id) ? { ...r, notified: true } : r))
          );
          try {
            playReminderChime();
          } catch {
            // Ignore audio restrictions
          }
          due.forEach((item) => {
            const msg = `${item.kind === 'timer' ? 'Timer finished' : 'Reminder'}: ${item.label}`;
            try {
              speakLocal(msg, speakRepliesRef.current, speechVoiceURIRef.current);
            } catch {
              // Ignore speech errors
            }
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              try {
                new Notification('Skynoca', { body: msg, icon: '/pwa-192x192.png' });
              } catch {
                // Ignore
              }
            }
          });
        }
      } catch {
        // Keep interval healthy
      }
    }, 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LS_CUSTOM_MACROS_KEY, JSON.stringify(customMacros));
    } catch {
      // Ignore
    }
  }, [customMacros]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_SHORTCUTS_KEY, JSON.stringify(siteShortcuts));
    } catch {
      // Ignore
    }
  }, [siteShortcuts]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_SPEECH_LANG_KEY, speechLang);
    } catch {
      // Ignore
    }
  }, [speechLang]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_SPEECH_VOICE_KEY, speechVoiceURI);
    } catch {
      // Ignore
    }
  }, [speechVoiceURI]);

  // Keep Screen Awake (Wake Lock API) lifecycle with visibility re-acquisition
  useEffect(() => {
    if (!wakeLockEnabled) {
      if (wakeLockSentinelRef.current) {
        void releaseScreenWakeLock(wakeLockSentinelRef.current);
        wakeLockSentinelRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const acquire = async () => {
      const sentinel = await requestScreenWakeLock();
      if (cancelled) {
        await releaseScreenWakeLock(sentinel);
        return;
      }
      wakeLockSentinelRef.current = sentinel;
    };

    void acquire();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && wakeLockEnabled) {
        void acquire();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (wakeLockSentinelRef.current) {
        void releaseScreenWakeLock(wakeLockSentinelRef.current);
        wakeLockSentinelRef.current = null;
      }
    };
  }, [wakeLockEnabled]);

  // Multi-Tab Live Sync via BroadcastChannel (zero server / zero API)
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(TAB_SYNC_CHANNEL_NAME);
    broadcastChannelRef.current = ch;
    ch.onmessage = (ev: MessageEvent<TabSyncMessage>) => {
      const msg = ev.data;
      if (!msg || msg.sender === tabIdRef.current) return;
      suppressBroadcastRef.current = true;
      try {
        if (msg.type === 'theme') {
          setTheme(msg.value);
        } else if (msg.type === 'reminders') {
          setReminders(sanitizeReminders(JSON.parse(msg.value)));
        } else if (msg.type === 'customMacros') {
          const parsed = JSON.parse(msg.value) as CustomVoiceMacro[];
          if (Array.isArray(parsed)) setCustomMacros(parsed);
        } else if (msg.type === 'favoriteSiteIds') {
          const parsed = JSON.parse(msg.value) as string[];
          if (Array.isArray(parsed)) setFavoriteSiteIds(parsed);
        }
      } catch {
        // Ignore malformed sync payload
      } finally {
        window.setTimeout(() => {
          suppressBroadcastRef.current = false;
        }, 0);
      }
    };
    return () => {
      ch.close();
      broadcastChannelRef.current = null;
    };
  }, []);

  const didMountSyncRef = useRef(false);
  useEffect(() => {
    if (!didMountSyncRef.current) {
      didMountSyncRef.current = true;
      return;
    }
    if (suppressBroadcastRef.current || !broadcastChannelRef.current) return;
    broadcastChannelRef.current.postMessage({
      type: 'theme',
      sender: tabIdRef.current,
      value: theme,
    } satisfies TabSyncMessage);
  }, [theme]);

  const didMountRemSyncRef = useRef(false);
  useEffect(() => {
    if (!didMountRemSyncRef.current) {
      didMountRemSyncRef.current = true;
      return;
    }
    if (suppressBroadcastRef.current || !broadcastChannelRef.current) return;
    broadcastChannelRef.current.postMessage({
      type: 'reminders',
      sender: tabIdRef.current,
      value: JSON.stringify(reminders.slice(0, 60)),
    } satisfies TabSyncMessage);
  }, [reminders]);

  const didMountMacroSyncRef = useRef(false);
  useEffect(() => {
    if (!didMountMacroSyncRef.current) {
      didMountMacroSyncRef.current = true;
      return;
    }
    if (suppressBroadcastRef.current || !broadcastChannelRef.current) return;
    broadcastChannelRef.current.postMessage({
      type: 'customMacros',
      sender: tabIdRef.current,
      value: JSON.stringify(customMacros),
    } satisfies TabSyncMessage);
  }, [customMacros]);

  const didMountFavSyncRef = useRef(false);
  useEffect(() => {
    if (!didMountFavSyncRef.current) {
      didMountFavSyncRef.current = true;
      return;
    }
    if (suppressBroadcastRef.current || !broadcastChannelRef.current) return;
    broadcastChannelRef.current.postMessage({
      type: 'favoriteSiteIds',
      sender: tabIdRef.current,
      value: JSON.stringify(favoriteSiteIds.slice(0, 24)),
    } satisfies TabSyncMessage);
  }, [favoriteSiteIds]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_VOICE_HISTORY_KEY, JSON.stringify(voiceHistory.slice(0, 60)));
    } catch {
      // Ignore
    }
  }, [voiceHistory]);

  const showToast = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((cur) => (cur === msg ? '' : cur));
    }, 3200);
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([loadVaultDatasets(), loadAutonomousLogs()]).then(
      async ([loadedDs, loadedLogs]) => {
        if (!active) return;
        setDatasets(loadedDs);
        if (loadedLogs.length > 0) {
          setLogs(loadedLogs);
        } else {
          const bootEntry: AutonomousLogEntry = {
            id: `log-boot-${Date.now()}`,
            timestamp: new Date().toISOString(),
            ruleId: 'system-boot',
            ruleName: 'Offline Boot Verification',
            outcome: 'completed',
            summary: `Initialized local IndexedDB vault with ${loadedDs.length} Kaggle-schema datasets. Zero API keys or local LLMs used.`,
            itemsProcessed: loadedDs.length,
            durationMs: 2,
          };
          setLogs([bootEntry]);
          await appendAutonomousLog(bootEntry);
        }
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const executeRule = useCallback(async (ruleId: string) => {
    const rule = rulesRef.current.find((r) => r.id === ruleId);
    if (!rule) return;
    const result = await runAutonomousRule(rule, datasetsRef.current);
    setDatasets(result.updatedDatasets);
    await saveAllVaultDatasets(result.updatedDatasets);
    setLogs((prev) => [result.logEntry, ...prev].slice(0, 120));
    await appendAutonomousLog(result.logEntry);
    setRules((prev) =>
      prev.map((r) =>
        r.id === rule.id
          ? { ...r, lastRunAt: result.logEntry.timestamp, runCount: r.runCount + 1 }
          : r
      )
    );
  }, []);

  useEffect(() => {
    if (!autonomousEnabled || datasets.length === 0) return;
    const interval = window.setInterval(() => {
      const nowMs = Date.now();
      for (const rule of rulesRef.current) {
        if (!rule.enabled) continue;
        const lastMs = rule.lastRunAt ? new Date(rule.lastRunAt).getTime() : 0;
        if (lastMs === 0 || nowMs - lastMs >= rule.intervalSeconds * 1000) {
          void executeRule(rule.id);
          break;
        }
      }
    }, 15000);
    return () => window.clearInterval(interval);
  }, [autonomousEnabled, datasets.length, executeRule]);

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      const created: VaultDataset[] = [];
      for (const file of list) {
        const format = detectFormat(file.name);
        if (format === 'image') {
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.readAsDataURL(file);
          });
          created.push(
            await createVaultDataset({
              name: file.name,
              format: 'image',
              source: 'local-import',
              content: '',
              imageDataUrl: dataUrl,
              description: `Local image imported directly into IndexedDB (${file.type || 'image'}).`,
              tags: ['local-import', 'image', 'offline'],
            })
          );
        } else {
          const content = await file.text();
          created.push(
            await createVaultDataset({
              name: file.name,
              format,
              source: 'local-import',
              content,
              description: 'Imported locally from device into Kaggle-schema vault with zero upload.',
              tags: ['local-import', format, 'offline'],
            })
          );
        }
      }
      if (created.length > 0) {
        setDatasets((prev) => [...created, ...prev]);
        await saveAllVaultDatasets(created);
        showToast(`Imported ${created.length} file${created.length > 1 ? 's' : ''} privately to local vault`);
      }
    },
    [showToast]
  );

  const handleOpenFolderPicker = useCallback(async () => {
    const win = window as unknown as {
      showDirectoryPicker?: () => Promise<{
        values: () => AsyncIterable<{ kind: string; getFile: () => Promise<File> }>;
      }>;
    };
    if (win.showDirectoryPicker) {
      try {
        const dirHandle = await win.showDirectoryPicker();
        const collected: File[] = [];
        for await (const entry of dirHandle.values()) {
          if (entry.kind === 'file') {
            const file = await entry.getFile();
            if (/\.(csv|json|txt|md|png|jpg|jpeg|webp)$/i.test(file.name) && collected.length < 15) {
              collected.push(file);
            }
          }
        }
        if (collected.length > 0) {
          await handleImportFiles(collected);
          setNav('vault');
        } else {
          showToast('No supported CSV, JSON, Text, or Image files found in folder.');
        }
        return;
      } catch {
        // Fallback below
      }
    }
    topFileInputRef.current?.click();
  }, [handleImportFiles, showToast]);

  const handleSaveToolOutput = useCallback(
    async (params: {
      name: string;
      format: DatasetFormat;
      content: string;
      imageDataUrl?: string;
      description: string;
      tags: string[];
    }) => {
      const ds = await createVaultDataset({
        ...params,
        source: 'tool-output',
      });
      setDatasets((prev) => [ds, ...prev]);
      await saveVaultDataset(ds);
      showToast(`Saved ${params.name} to local Kaggle Vault`);
    },
    [showToast]
  );

  const handleSaveDraftToVault = useCallback(
    async (draft: MailDraft) => {
      const content = `To: ${draft.to}\n${draft.cc ? `Cc: ${draft.cc}\n` : ''}Subject: ${draft.subject}\nCreated: ${draft.createdAt}\n\n${draft.body}`;
      const ds = await createVaultDataset({
        name: `mail_draft_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.txt`,
        format: 'text',
        source: 'mail-draft',
        content,
        description: `Local email draft addressed to ${draft.to || 'unspecified recipient'}.`,
        tags: ['mail-draft', 'voice-local', 'offline'],
      });
      setDatasets((prev) => [ds, ...prev]);
      await saveVaultDataset(ds);
      showToast('Saved email draft to local Kaggle Vault');
    },
    [showToast]
  );

  const handleDeleteDataset = useCallback(
    async (id: string) => {
      setDatasets((prev) => prev.filter((d) => d.id !== id));
      await deleteVaultDataset(id);
      showToast('Removed dataset from local vault');
    },
    [showToast]
  );

  const handleCleanCsvDataset = useCallback(
    async (id: string) => {
      const target = datasetsRef.current.find((d) => d.id === id);
      if (!target || target.format !== 'csv') return;
      const { headers, rows } = parseCsv(target.content);
      const seen = new Set<string>();
      const unique: string[][] = [];
      for (const r of rows) {
        const key = r.join('\u0001');
        if (!seen.has(key)) {
          seen.add(key);
          unique.push(r);
        }
      }
      const nextContent = rowsToCsv(headers, unique);
      const digest = await sha256Hex(nextContent);
      const { rowCount, columnCount, stats } = analyzeDatasetContent('csv', nextContent);
      const updated: VaultDataset = {
        ...target,
        content: nextContent,
        rowCount,
        columnCount,
        stats,
        sizeBytes: new Blob([nextContent]).size,
        checksumSha256: digest,
        updatedAt: new Date().toISOString(),
        verified: true,
        metadata: buildKaggleMetadata(
          target.name,
          target.slug,
          target.metadata.description,
          target.tags,
          digest,
          target.createdAt
        ),
      };
      setDatasets((prev) => prev.map((d) => (d.id === id ? updated : d)));
      await saveVaultDataset(updated);
      const removed = rows.length - unique.length;
      showToast(
        removed > 0
          ? `Removed ${removed} duplicate row(s) and updated SHA-256`
          : 'No duplicate rows found in this CSV'
      );
    },
    [showToast]
  );

  const handleRunAllEnabled = useCallback(async () => {
    for (const rule of rulesRef.current) {
      if (rule.enabled) {
        await executeRule(rule.id);
      }
    }
    showToast('Completed all enabled local autonomous rules');
  }, [executeRule, showToast]);

  const handleAddContact = useCallback((name: string, email: string) => {
    setContacts((prev) => [
      { id: `contact-${Date.now()}`, name, email: email.toLowerCase() },
      ...prev.filter((c) => c.email.toLowerCase() !== email.toLowerCase()),
    ]);
  }, []);

  const handleDeleteContact = useCallback((id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const handleSaveCustomMacro = useCallback(
    (macro: CustomVoiceMacro) => {
      setCustomMacros((prev) => {
        const exists = prev.some((m) => m.id === macro.id);
        return exists ? prev.map((m) => (m.id === macro.id ? macro : m)) : [macro, ...prev];
      });
      showToast(`Saved custom macro "${macro.name}".`);
    },
    [showToast]
  );

  const handleAddShortcut = useCallback(
    (shortcut: SiteShortcut) => {
      const normalized: SiteShortcut = {
        ...shortcut,
        id: shortcut.id.startsWith('custom-site-') ? shortcut.id : `custom-site-${Date.now()}`,
      };
      setSiteShortcuts((prev) => [
        normalized,
        ...prev.filter((s) => s.spokenName.toLowerCase() !== normalized.spokenName.toLowerCase()),
      ]);
      showToast(`Added voice shortcut "${normalized.spokenName}".`);
    },
    [showToast]
  );

  const handleUpdateShortcut = useCallback(
    (shortcut: SiteShortcut) => {
      setSiteShortcuts((prev) =>
        prev.map((s) => (s.id === shortcut.id ? shortcut : s))
      );
      showToast(`Updated voice shortcut "${shortcut.spokenName}".`);
    },
    [showToast]
  );

  const handleDeleteShortcut = useCallback(
    (id: string) => {
      if (!id.startsWith('custom-site-')) return;
      setSiteShortcuts((prev) => prev.filter((s) => s.id !== id));
      showToast('Removed custom voice website shortcut.');
    },
    [showToast]
  );

  const handleSaveTranscriptAsMacro = useCallback(
    (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) return;
      const actions = convertVoiceCommandToMacroActions(
        clean,
        contactsRef.current,
        siteShortcutsRef.current,
        customMacrosRef.current,
        customAppsRef.current,
        messageTemplatesRef.current
      );
      if (actions.length === 0) {
        showToast('Run a recognized command first to save it as a macro.');
        return;
      }
      const shortName = clean.replace(/\s+/g, ' ').split(' ').slice(0, 4).join(' ');
      setPendingMacroSeed({
        name: shortName.charAt(0).toUpperCase() + shortName.slice(1),
        triggerPhrase: shortName.toLowerCase(),
        description: `Saved from voice command: "${clean}"`,
        actions,
        nonce: Date.now(),
      });
      setNav('voice');
      showToast(`Loaded ${actions.length} step(s) into the Macro Builder.`);
    },
    [showToast]
  );

  const toggleHomeCollapse = useCallback((id: HomeSectionId) => {
    setHomeLayout((prev) => ({
      ...prev,
      collapsed: prev.collapsed.includes(id)
        ? prev.collapsed.filter((x) => x !== id)
        : [...prev.collapsed, id],
    }));
  }, []);

  const toggleHomeVisibility = useCallback((id: HomeSectionId) => {
    setHomeLayout((prev) => ({
      ...prev,
      hidden: prev.hidden.includes(id)
        ? prev.hidden.filter((x) => x !== id)
        : [...prev.hidden, id],
    }));
  }, []);

  const toggleFavoriteSite = useCallback((id: string) => {
    setFavoriteSiteIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  const handleExportBackup = useCallback(() => {
    const backup: WorkspaceBackup = {
      version: 1,
      exportedAt: new Date().toISOString(),
      customMacros: customMacrosRef.current,
      contacts: contactsRef.current,
      siteShortcuts: siteShortcutsRef.current,
      speechLang: speechLangRef.current,
      theme: themeRef.current,
      sandboxPolicy: sandboxPolicyRef.current,
      annotations: annotationsRef.current,
      mailDrafts: savedDraftsRef.current,
      savedMessages: savedMessagesRef.current,
      messageTemplates: messageTemplatesRef.current,
      pinnedContactIds,
      favoriteSiteIds,
      homeLayout,
      customApps: customAppsRef.current,
      autonomousEnabled: autonomousEnabledRef.current,
      wakePhraseEnabled: wakePhraseEnabledRef.current,
      wakePhrase: wakePhraseRef.current,
      reminders: remindersRef.current,
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerLocalDownload(
      `skynoca-backup-${dateStamp}.json`,
      JSON.stringify(backup, null, 2),
      'application/json'
    );
    showToast(`Exported offline profile backup (skynoca-backup-${dateStamp}.json).`);
  }, [favoriteSiteIds, homeLayout, pinnedContactIds, showToast]);

  const handleCreateVaultDataset = useCallback(
    async (params: {
      name: string;
      format: 'csv' | 'json' | 'text';
      content: string;
      description: string;
      tags: string[];
    }) => {
      const ds = await createVaultDataset({
        ...params,
        source: 'local-import',
      });
      setDatasets((prev) => [ds, ...prev]);
      await saveVaultDataset(ds);
      showToast(`Created ${ds.name} inside local Kaggle Vault.`);
    },
    [showToast]
  );

  const handleUpdateDatasetContent = useCallback(
    async (id: string, nextContent: string) => {
      const target = datasetsRef.current.find((d) => d.id === id);
      if (!target || target.format === 'image') return;
      const digest = await sha256Hex(nextContent);
      const { rowCount, columnCount, stats } = analyzeDatasetContent(target.format, nextContent);
      const updated: VaultDataset = {
        ...target,
        content: nextContent,
        rowCount,
        columnCount,
        stats,
        sizeBytes: new Blob([nextContent]).size,
        checksumSha256: digest,
        updatedAt: new Date().toISOString(),
        verified: true,
        metadata: buildKaggleMetadata(
          target.name,
          target.slug,
          target.metadata.description,
          target.tags,
          digest,
          target.createdAt
        ),
      };
      setDatasets((prev) => prev.map((d) => (d.id === id ? updated : d)));
      await saveVaultDataset(updated);
      showToast(`Updated ${target.name} and recomputed SHA-256.`);
    },
    [showToast]
  );

  const handleDuplicateDataset = useCallback(
    async (id: string) => {
      const target = datasetsRef.current.find((d) => d.id === id);
      if (!target) return;
      const extMatch = target.name.match(/(\.[^/.]+)$/);
      const ext = extMatch ? extMatch[1] : '';
      const base = ext ? target.name.slice(0, -ext.length) : target.name;
      const copyDs = await createVaultDataset({
        name: `${base}_copy${ext}`,
        format: target.format,
        source: target.source,
        content: target.content,
        imageDataUrl: target.imageDataUrl,
        description: `Copy of ${target.name}.`,
        tags: target.tags,
      });
      setDatasets((prev) => [copyDs, ...prev]);
      await saveVaultDataset(copyDs);
      showToast(`Cloned ${target.name} as ${copyDs.name}.`);
    },
    [showToast]
  );

  const handleUpdateContact = useCallback((id: string, name: string, email: string) => {
    setContacts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, name, email: email.toLowerCase() } : c))
    );
  }, []);

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Partial<WorkspaceBackup>;
        if (!parsed || parsed.version !== 1) {
          showToast('Invalid backup file format.');
          return;
        }
        let restored = 0;
        if (Array.isArray(parsed.customMacros)) {
          const validMacros = parsed.customMacros.filter(
            (m): m is CustomVoiceMacro =>
              Boolean(m && typeof m.id === 'string' && typeof m.name === 'string' && Array.isArray(m.actions))
          );
          if (validMacros.length > 0) {
            setCustomMacros(validMacros);
            restored += validMacros.length;
          }
        }
        if (Array.isArray(parsed.contacts)) {
          const validContacts = parsed.contacts.filter(
            (c): c is LocalContact =>
              Boolean(c && typeof c.id === 'string' && typeof c.email === 'string' && c.email.includes('@'))
          );
          if (validContacts.length > 0) {
            setContacts(validContacts);
            restored += validContacts.length;
          }
        }
        if (Array.isArray(parsed.siteShortcuts)) {
          const validSites = parsed.siteShortcuts.filter(
            (s): s is SiteShortcut =>
              Boolean(s && typeof s.id === 'string' && typeof s.spokenName === 'string' && typeof s.url === 'string')
          );
          if (validSites.length > 0) {
            setSiteShortcuts(validSites);
            restored += validSites.length;
          }
        }
        if (typeof parsed.speechLang === 'string' && parsed.speechLang.trim()) {
          setSpeechLang(parsed.speechLang);
        }
        if (parsed.theme === 'dark' || parsed.theme === 'light') {
          setTheme(parsed.theme);
        }
        if (parsed.sandboxPolicy && typeof parsed.sandboxPolicy === 'object') {
          setSandboxPolicy({ ...DEFAULT_SANDBOX_POLICY, ...parsed.sandboxPolicy });
        }
        if (Array.isArray(parsed.annotations)) {
          setAnnotations(parsed.annotations);
        }
        if (Array.isArray(parsed.mailDrafts)) {
          setSavedDrafts(parsed.mailDrafts);
        }
        if (Array.isArray(parsed.savedMessages)) {
          setSavedMessages(parsed.savedMessages);
        }
        if (Array.isArray(parsed.messageTemplates) && parsed.messageTemplates.length > 0) {
          setMessageTemplates(parsed.messageTemplates);
        }
        if (Array.isArray(parsed.pinnedContactIds)) {
          setPinnedContactIds(parsed.pinnedContactIds);
        }
        if (Array.isArray(parsed.favoriteSiteIds)) {
          setFavoriteSiteIds(parsed.favoriteSiteIds);
        }
        if (parsed.homeLayout && typeof parsed.homeLayout === 'object') {
          setHomeLayout({
            collapsed: Array.isArray(parsed.homeLayout.collapsed) ? parsed.homeLayout.collapsed : [],
            hidden: Array.isArray(parsed.homeLayout.hidden) ? parsed.homeLayout.hidden : [],
          });
        }
        if (Array.isArray(parsed.customApps)) {
          setCustomApps(parsed.customApps);
        }
        if (typeof parsed.autonomousEnabled === 'boolean') {
          setAutonomousEnabled(parsed.autonomousEnabled);
        }
        if (typeof parsed.wakePhraseEnabled === 'boolean') {
          setWakePhraseEnabled(parsed.wakePhraseEnabled);
        }
        if (typeof parsed.wakePhrase === 'string' && parsed.wakePhrase.trim()) {
          setWakePhrase(parsed.wakePhrase.trim());
        }
        if (Array.isArray(parsed.reminders)) {
          setReminders(parsed.reminders);
        }
        showToast(`Restored offline profile backup (${restored} saved items).`);
      } catch {
        showToast('Could not read backup JSON file.');
      }
    },
    [showToast]
  );

  const handleConfirmPendingMail = useCallback(() => {
    const draft = mailDraftRef.current;
    if (!draft.to || !draft.to.includes('@')) {
      setPendingMailConfirm(false);
      showToast('Enter a valid recipient email address first.');
      return;
    }
    openMailtoLink(buildMailtoHref(draft));
    setMailDraft((prev) => ({ ...prev, status: 'opened-in-mail' }));
    setPendingMailConfirm(false);
    const msg = `Confirmed and opened your mail app for ${draft.to}.`;
    showToast(msg);
    speakLocal(msg, speakRepliesRef.current, speechVoiceURIRef.current);
  }, [showToast]);

  const handleCancelPendingMail = useCallback(() => {
    setPendingMailConfirm(false);
    const msg = 'Cancelled email handoff. Your draft is still saved here.';
    showToast(msg);
    speakLocal(msg, speakRepliesRef.current, speechVoiceURIRef.current);
  }, [showToast]);

  const handleStopScreenShare = useCallback(() => {
    const stream = screenStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    setScreenStream(null);
    setScreenActive(false);
    showToast('Stopped local screen watch.');
  }, [showToast]);

  const handleStartScreenShare = useCallback(async () => {
    if (!sandboxPolicy.allowScreenCapture) {
      showToast('Screen watch is blocked by your Noca Sandbox policy.');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      showToast('Screen capture API is unavailable in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          setScreenStream(null);
          setScreenActive(false);
        };
      });
      setScreenStream(stream);
      setScreenActive(true);
      setNav('skydive');
      showToast('Watching screen locally — zero frames leave your device.');
    } catch {
      showToast('Screen share cancelled or blocked by browser permissions.');
    }
  }, [sandboxPolicy.allowScreenCapture, showToast]);

  const handleCaptureScreenFrame = useCallback(async (): Promise<string | null> => {
    const stream = screenStreamRef.current;
    if (!stream) {
      showToast('Start screen share first before capturing a frame.');
      return null;
    }
    try {
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');
      video.srcObject = null;
      setLastCapturedUrl(dataUrl);

      if (sandboxPolicy.allowLocalFileBridge) {
        const ds = await createVaultDataset({
          name: `skydive_screen_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.png`,
          format: 'image',
          source: 'local-import',
          content: '',
          imageDataUrl: dataUrl,
          description: 'Local screen frame captured via Skydive Hub with zero cloud transmission.',
          tags: ['skydive', 'screenshot', 'offline'],
        });
        setDatasets((prev) => [ds, ...prev]);
        await saveVaultDataset(ds);
        showToast(`Captured ${ds.name} into local Kaggle Vault.`);
      }
      return dataUrl;
    } catch {
      showToast('Could not capture frame from active screen stream.');
      return null;
    }
  }, [sandboxPolicy.allowLocalFileBridge, showToast]);

  useEffect(() => {
    return () => {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleRunCustomMacro = useCallback(
    async (macro: CustomVoiceMacro) => {
      let lastUrl: string | undefined;
      for (const act of macro.actions) {
        if (act.kind === 'open-url') {
          const url = act.value.startsWith('http') ? act.value : `https://${act.value}`;
          lastUrl = url;
          openExternalAnchor(url);
          setLaunchedSites((prev) =>
            [
              {
                id: `web-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                timestamp: new Date().toISOString(),
                spokenCommand: macro.triggerPhrase,
                siteName: act.label.replace(/^Open\s+/i, ''),
                query: '',
                url,
              },
              ...prev,
            ].slice(0, 20)
          );
        } else if (act.kind === 'search-web') {
          const url = `https://www.google.com/search?q=${encodeURIComponent(act.value)}`;
          lastUrl = url;
          openExternalAnchor(url);
          setLaunchedSites((prev) =>
            [
              {
                id: `web-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                timestamp: new Date().toISOString(),
                spokenCommand: macro.triggerPhrase,
                siteName: 'Google Search',
                query: act.value,
                url,
              },
              ...prev,
            ].slice(0, 20)
          );
        } else if (act.kind === 'site-search-comment') {
          const payload = parseSiteSearchCommentValue(act.value);
          const built = resolveSiteSearchUrl(
            payload.site,
            payload.query,
            siteShortcutsRef.current
          );
          lastUrl = built.url;
          if (payload.comment) {
            void navigator.clipboard?.writeText(payload.comment);
          }
          openExternalAnchor(built.url);
          setLaunchedSites((prev) =>
            [
              {
                id: `web-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                timestamp: new Date().toISOString(),
                spokenCommand: macro.triggerPhrase,
                siteName: built.siteName,
                query: payload.query,
                url: built.url,
                commentText: payload.comment || undefined,
              },
              ...prev,
            ].slice(0, 20)
          );
        } else if (act.kind === 'audit-vault') {
          const r = rulesRef.current.find((x) => x.kind === 'integrity-audit');
          if (r) await executeRule(r.id);
        } else if (act.kind === 'dedupe-csv') {
          const r = rulesRef.current.find((x) => x.kind === 'auto-deduplicate-csv');
          if (r) await executeRule(r.id);
        } else if (act.kind === 'export-manifest') {
          const manifest = {
            vault: 'skydive-noca-kaggle-local',
            exportedAt: new Date().toISOString(),
            datasets: datasetsRef.current.map((d) => ({
              name: d.name,
              slug: d.slug,
              rows: d.rowCount,
              sha256: d.checksumSha256,
            })),
          };
          triggerLocalDownload(
            'kaggle-local-vault-index.json',
            JSON.stringify(manifest, null, 2),
            'application/json'
          );
        } else if (act.kind === 'capture-screen') {
          await handleCaptureScreenFrame();
        } else if (act.kind === 'open-mail') {
          setNav('mail');
        } else if (act.kind === 'open-app-message') {
          const [rawApp = 'instagram', rawWho = '', rawText = ''] = act.value
            .split('|')
            .map((part) => part.trim());
          const matched = matchMessagingApp(rawApp, customAppsRef.current);
          const appId = matched?.id ?? getMessagingApp(rawApp, customAppsRef.current).id;
          const spec = getMessagingApp(appId, customAppsRef.current);
          const resolved = resolveMessagingRecipient(appId, rawWho, contactsRef.current);
          const draft = createSocialMessageDraft(
            {
              app: appId,
              recipientName: resolved.recipientName,
              handleOrPhone: resolved.handleOrPhone,
              text: rawText,
            },
            customAppsRef.current
          );
          if (draft.text) {
            void navigator.clipboard?.writeText(draft.text);
            if (draft.webUrl.startsWith('http')) {
              openExternalAnchor(draft.webUrl);
            } else {
              launchAppOrWebUri(draft.appUri, false);
            }
          }
          const finalMacroDraft: SocialMessageDraft = draft.text
            ? { ...draft, status: 'copied-and-opened' }
            : draft;
          setSavedMessages((prev) =>
            [finalMacroDraft, ...prev.filter((m) => m.id !== finalMacroDraft.id)].slice(0, 40)
          );
          setPendingAppMessage(draft.text ? null : finalMacroDraft);
          setLatestAppLaunch({
            appLabel: spec.label,
            appUri: draft.appUri,
            webUrl: draft.webUrl,
            text: draft.text || undefined,
            recipient: draft.recipientName || undefined,
          });
        } else if (act.kind === 'set-timer') {
          const [rawSecs = '300', rawLabel = ''] = act.value.split('|').map((part) => part.trim());
          const parsedSecs = Number(rawSecs);
          const durationSec = Number.isFinite(parsedSecs) && parsedSecs > 0 ? Math.round(parsedSecs) : 300;
          const timerLabel = rawLabel || act.label || `${Math.round(durationSec / 60) || 1}m timer`;
          const item: LocalReminder = {
            id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            kind: 'timer',
            label: timerLabel,
            durationSec,
            targetAt: new Date(Date.now() + durationSec * 1000).toISOString(),
            completed: false,
            notified: false,
            createdAt: new Date().toISOString(),
          };
          setReminders((prev) => [item, ...prev]);
        } else if (act.kind === 'navigate') {
          const validNavs: NavSection[] = [
            'studio',
            'skydive',
            'voice',
            'mail',
            'vault',
            'tools',
            'timers',
            'autonomous',
            'collections',
          ];
          if (validNavs.includes(act.value as NavSection)) {
            setNav(act.value as NavSection);
          }
        } else if (act.kind === 'save-note') {
          const note = await createVaultDataset({
            name: `macro_note_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.txt`,
            format: 'text',
            source: 'autonomous-job',
            content: act.value || `Macro "${macro.name}" ran at ${new Date().toLocaleString()}.`,
            description: `Saved by custom voice macro "${macro.name}".`,
            tags: ['voice-macro', 'offline'],
          });
          setDatasets((prev) => [note, ...prev]);
          await saveVaultDataset(note);
        }
      }

      setCustomMacros((prev) =>
        prev.map((m) =>
          m.id === macro.id
            ? { ...m, runCount: m.runCount + 1, lastRunAt: new Date().toISOString() }
            : m
        )
      );

      const summary = `Ran custom macro "${macro.name}" (${macro.actions.length} step${macro.actions.length > 1 ? 's' : ''}).`;
      setVoiceHistory((prev) =>
        [
          {
            id: `vh-${Date.now()}`,
            timestamp: new Date().toISOString(),
            transcript: macro.triggerPhrase,
            actionLabel: `Macro: ${macro.name}`,
            outcome: summary,
            source: 'voice' as const,
            launchUrl: lastUrl,
          },
          ...prev,
        ].slice(0, 60)
      );
      showToast(summary);
      speakLocal(summary, speakRepliesRef.current, speechVoiceURIRef.current);
    },
    [executeRule, handleCaptureScreenFrame, showToast]
  );

  const handleRunMacroStep = useCallback(
    async (step: MacroStep): Promise<string> => {
      if (step.kind === 'capture-screen') {
        const frame = await handleCaptureScreenFrame();
        return frame ? 'Saved frame to local vault.' : 'Skipped (no active screen share).';
      }
      if (step.kind === 'audit-vault') {
        const r = rulesRef.current.find((x) => x.kind === 'integrity-audit');
        if (r) await executeRule(r.id);
        return `Verified ${datasetsRef.current.length} local dataset digests.`;
      }
      if (step.kind === 'dedupe-csv') {
        const r = rulesRef.current.find((x) => x.kind === 'auto-deduplicate-csv');
        if (r) await executeRule(r.id);
        return 'Deduplicated CSV records locally.';
      }
      if (step.kind === 'export-manifest') {
        const manifest = {
          vault: 'skydive-noca-kaggle-local',
          exportedAt: new Date().toISOString(),
          datasets: datasetsRef.current.map((d) => ({
            name: d.name,
            slug: d.slug,
            rows: d.rowCount,
            sha256: d.checksumSha256,
          })),
        };
        triggerLocalDownload(
          'kaggle-local-vault-index.json',
          JSON.stringify(manifest, null, 2),
          'application/json'
        );
        return 'Downloaded kaggle-local-vault-index.json.';
      }
      if (step.kind === 'copy-digest') {
        const summary = `Skynoca Digest (${new Date().toLocaleString()}): ${datasetsRef.current.length} local datasets verified with zero API keys and zero local LLMs.`;
        void navigator.clipboard?.writeText(summary);
        return 'Copied local digest to clipboard.';
      }
      if (step.kind === 'open-mail') {
        setNav('mail');
        return 'Opened local Mail Composer.';
      }
      const note = await createVaultDataset({
        name: `skydive_workflow_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.txt`,
        format: 'text',
        source: 'autonomous-job',
        content: `Skydive workflow completed at ${new Date().toISOString()}.\nDatasets in vault: ${datasetsRef.current.length}\nAPI keys used: 0\nLocal LLMs used: 0`,
        description: 'Automated workflow note created locally.',
        tags: ['skydive', 'workflow', 'offline'],
      });
      setDatasets((prev) => [note, ...prev]);
      await saveVaultDataset(note);
      return `Saved ${note.name}.`;
    },
    [executeRule, handleCaptureScreenFrame]
  );

  const finalizeAwaitingPromptReply = useCallback(
    (
      prompt: AwaitingMessagePrompt,
      recipientInput: string,
      handleOverride: string,
      rawMessageText: string,
      mode: 'web' | 'app' = 'web'
    ): string => {
      const cleanText = rawMessageText.trim();
      const spec = getMessagingApp(prompt.app, customAppsRef.current);
      const resolved = recipientInput.trim()
        ? resolveMessagingRecipient(prompt.app, recipientInput.trim(), contactsRef.current)
        : { recipientName: '', handleOrPhone: '' };
      const finalName = resolved.recipientName || recipientInput.trim() || `${spec.label} Contact`;
      const finalHandle = handleOverride.trim() || resolved.handleOrPhone;
      const draft = createSocialMessageDraft(
        {
          app: prompt.app,
          recipientName: finalName,
          handleOrPhone: finalHandle,
          text: cleanText,
        },
        customAppsRef.current
      );
      if (draft.text) {
        void navigator.clipboard?.writeText(draft.text);
      }
      const savedDraft: SocialMessageDraft = { ...draft, status: 'copied-and-opened' };
      setSavedMessages((prev) => [savedDraft, ...prev.filter((m) => m.id !== savedDraft.id)].slice(0, 40));
      setPendingAppMessage(null);
      setLatestAppLaunch({
        appLabel: spec.label,
        appUri: draft.appUri,
        webUrl: draft.webUrl,
        text: draft.text || undefined,
        recipient: draft.recipientName,
        draft: savedDraft,
      });

      if (mode === 'app') {
        launchAppOrWebUri(draft.appUri, false);
      } else if (draft.webUrl.startsWith('http')) {
        openExternalAnchor(draft.webUrl);
      } else {
        launchAppOrWebUri(draft.appUri, false);
      }

      setAwaitingMessagePrompt(null);
      setAwaitingRecipientInput('');
      setAwaitingReplyInput('');

      const targetLabel = recipientInput.trim() ? ` for ${draft.recipientName}` : '';
      return spec.supportsPrefillText
        ? `Sent directly to ${spec.label}${targetLabel} with "${draft.text}" ready.`
        : `Copied "${draft.text}" and opened ${spec.label}${targetLabel} directly — paste and send.`;
    },
    []
  );

  const executeSingleCommand = useCallback(
    async (transcript: string, source: 'voice' | 'typed'): Promise<string> => {
      const parsed = parseVoiceCommand(
        transcript,
        contactsRef.current,
        siteShortcutsRef.current,
        customMacrosRef.current,
        customAppsRef.current,
        messageTemplatesRef.current
      );

      if (parsed.kind === 'run-custom-macro') {
        setAwaitingMessagePrompt(null);
        await handleRunCustomMacro(parsed.macro);
        return `Ran custom macro "${parsed.macro.name}".`;
      }

      const activePrompt = awaitingMessagePromptRef.current;
      const bypassPromptKinds = new Set([
        'set-timer',
        'set-reminder',
        'list-reminders',
        'clear-reminders',
        'read-status',
        'help',
        'start-screen-share',
        'stop-screen-share',
        'capture-screen',
        'cancel-app-message',
        'confirm-app-message',
        'open-app',
        'send-app-message',
        'open-website',
      ]);

      if (activePrompt && !bypassPromptKinds.has(parsed.kind)) {
        const interp = parseAwaitingMessageReply(
          transcript,
          activePrompt.app,
          activePrompt.recipientName,
          activePrompt.handleOrPhone,
          activePrompt.stage,
          contactsRef.current,
          messageTemplatesRef.current,
          activePrompt.prefilledText ?? ''
        );
        let promptOutcome = '';
        if (interp.action === 'cancel') {
          setAwaitingMessagePrompt(null);
          setAwaitingRecipientInput('');
          setAwaitingReplyInput('');
          promptOutcome = `Cancelled ${activePrompt.appLabel} message prompt.`;
        } else if (interp.action === 'set-recipient') {
          const updatedDraft = createSocialMessageDraft(
            {
              app: activePrompt.app,
              recipientName: interp.recipientName,
              handleOrPhone: interp.handleOrPhone,
              text: '',
            },
            customAppsRef.current
          );
          if (interp.handleOrPhone && updatedDraft.webUrl.startsWith('http')) {
            openExternalAnchor(updatedDraft.webUrl);
          }
          const nextQuestion = `What would you like to text ${interp.recipientName} in ${activePrompt.appLabel}?`;
          setAwaitingRecipientInput(interp.recipientName);
          setAwaitingMessagePrompt({
            ...activePrompt,
            recipientName: interp.recipientName,
            handleOrPhone: interp.handleOrPhone,
            webUrl: updatedDraft.webUrl,
            appUri: updatedDraft.appUri,
            stage: 'need-text',
            question: nextQuestion,
          });
          promptOutcome = nextQuestion;
        } else if (interp.text) {
          promptOutcome = finalizeAwaitingPromptReply(
            activePrompt,
            interp.recipientName,
            interp.handleOrPhone,
            interp.text,
            'web'
          );
        } else {
          promptOutcome = activePrompt.question;
        }

        setVoiceHistory((prev) =>
          [
            {
              id: `vh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              timestamp: new Date().toISOString(),
              transcript,
              actionLabel: `${activePrompt.appLabel} Reply`,
              outcome: promptOutcome,
              source,
            },
            ...prev,
          ].slice(0, 60)
        );
        return promptOutcome;
      }

      let outcome = '';
      let launchUrl: string | undefined;

      switch (parsed.kind) {
        case 'open-web-specialties':
          setRequestedToolTab({ tab: 'web-lab', nonce: Date.now() });
          setNav('tools');
          outcome = 'Opened Web Specialties Lab.';
          break;
        case 'toggle-fullscreen': {
          const entered = await toggleDocumentFullscreen(parsed.enabled);
          outcome = entered ? 'Entered fullscreen workspace mode.' : 'Exited fullscreen mode.';
          break;
        }
        case 'toggle-wakelock':
          if (!wakeLockSupported) {
            outcome = 'Screen Wake Lock API is not supported in this browser context.';
          } else {
            setWakeLockEnabled(parsed.enabled);
            outcome = parsed.enabled ? 'Enabled Screen Wake Lock.' : 'Released Screen Wake Lock.';
          }
          break;
        case 'navigate':
          setNav(parsed.target);
          outcome = `Switched to ${parsed.label.replace('Open ', '')}.`;
          break;
        case 'open-website': {
          launchUrl = parsed.url;
          if (parsed.commentText) {
            void navigator.clipboard?.writeText(parsed.commentText);
          }
          const action: LaunchedWebAction = {
            id: `web-${Date.now()}`,
            timestamp: new Date().toISOString(),
            spokenCommand: transcript,
            siteName: parsed.siteName,
            query: parsed.query,
            url: parsed.url,
            commentText: parsed.commentText,
          };
          setLaunchedSites((prev) => [action, ...prev].slice(0, 20));
          openExternalAnchor(parsed.url);
          if (parsed.commentText) {
            outcome = `Opened ${parsed.siteName}${parsed.query ? ` search for "${parsed.query}"` : ''} and copied comment "${parsed.commentText}" to clipboard — paste on the post.`;
          } else {
            outcome = parsed.query
              ? `Searching ${parsed.siteName} for "${parsed.query}".`
              : `Opening ${parsed.siteName} in your browser.`;
          }
          break;
        }
        case 'prepare-comment': {
          void navigator.clipboard?.writeText(parsed.commentText);
          if (parsed.url) {
            launchUrl = parsed.url;
            const action: LaunchedWebAction = {
              id: `web-${Date.now()}`,
              timestamp: new Date().toISOString(),
              spokenCommand: transcript,
              siteName: parsed.siteName || 'Web',
              query: '',
              url: parsed.url,
              commentText: parsed.commentText,
            };
            setLaunchedSites((prev) => [action, ...prev].slice(0, 20));
            openExternalAnchor(parsed.url);
            outcome = `Opened ${parsed.siteName || 'site'} and copied comment "${parsed.commentText}" to clipboard.`;
          } else {
            setLaunchedSites((prev) => {
              if (prev.length > 0) {
                const [first, ...rest] = prev;
                return [
                  {
                    ...first,
                    commentText: parsed.commentText,
                    spokenCommand: transcript,
                  },
                  ...rest,
                ];
              }
              return [
                {
                  id: `web-${Date.now()}`,
                  timestamp: new Date().toISOString(),
                  spokenCommand: transcript,
                  siteName: parsed.siteName || 'Clipboard Comment',
                  query: '',
                  url: 'https://www.youtube.com',
                  commentText: parsed.commentText,
                },
              ];
            });
            outcome = `Copied comment "${parsed.commentText}" to clipboard — paste it on the video or post.`;
          }
          break;
        }
        case 'start-screen-share':
          await handleStartScreenShare();
          outcome = 'Requested local screen share stream.';
          break;
        case 'stop-screen-share':
          handleStopScreenShare();
          outcome = 'Stopped local screen share stream.';
          break;
        case 'capture-screen': {
          const url = await handleCaptureScreenFrame();
          outcome = url
            ? 'Captured active screen frame into your local Kaggle Vault.'
            : 'Start screen share first to capture a frame.';
          break;
        }
        case 'run-macro':
          setNav('skydive');
          outcome = 'Opened Skydive Hub ready to run workflows.';
          break;
        case 'open-app': {
          const spec = getMessagingApp(parsed.app, customAppsRef.current);
          const hasWeb = parsed.webUrl.startsWith('http');
          if (hasWeb) {
            openExternalAnchor(parsed.webUrl);
            launchUrl = parsed.webUrl;
          } else {
            launchAppOrWebUri(parsed.appUri, false);
          }
          setLatestAppLaunch({
            appLabel: spec.label,
            appUri: parsed.appUri,
            webUrl: parsed.webUrl,
          });
          if (parsed.openMessages) {
            const q = `Opened ${spec.label} Messages. Who would you like to text, and what should it say?`;
            setAwaitingRecipientInput('');
            setAwaitingReplyInput('');
            setAwaitingMessagePrompt({
              app: parsed.app,
              appLabel: spec.label,
              recipientName: '',
              handleOrPhone: '',
              webUrl: parsed.webUrl,
              appUri: parsed.appUri,
              stage: 'need-recipient-and-text',
              question: q,
            });
            outcome = q;
          } else {
            setAwaitingMessagePrompt(null);
            outcome = hasWeb
              ? `Opened ${spec.label} on the web.`
              : `Launching installed ${spec.label} app.`;
          }
          break;
        }
        case 'send-app-message': {
          const spec = getMessagingApp(parsed.app, customAppsRef.current);
          const draft = createSocialMessageDraft(
            {
              app: parsed.app,
              recipientName: parsed.recipientName,
              handleOrPhone: parsed.handleOrPhone,
              text: parsed.text,
            },
            customAppsRef.current
          );
          const hasWeb = draft.webUrl.startsWith('http');

          if (!draft.text) {
            if (hasWeb) {
              openExternalAnchor(draft.webUrl);
              launchUrl = draft.webUrl;
            } else {
              launchAppOrWebUri(draft.appUri, false);
            }
            setPendingAppMessage(draft);
            setSavedMessages((prev) => [draft, ...prev.filter((m) => m.id !== draft.id)].slice(0, 40));
            setLatestAppLaunch({
              appLabel: spec.label,
              appUri: draft.appUri,
              webUrl: draft.webUrl,
              text: draft.text,
              recipient: parsed.recipientName || undefined,
              draft,
            });
            const hasNamedWho = Boolean(parsed.recipientName) && !parsed.needsRecipient;
            const q = hasNamedWho
              ? `Opened ${spec.label} for ${parsed.recipientName}. Speak what to text ${parsed.recipientName}.`
              : `Opened ${spec.label} Messages. Who would you like to text, and what should it say?`;
            setAwaitingRecipientInput(hasNamedWho ? parsed.recipientName : '');
            setAwaitingReplyInput('');
            setAwaitingMessagePrompt({
              app: parsed.app,
              appLabel: spec.label,
              recipientName: hasNamedWho ? parsed.recipientName : '',
              handleOrPhone: hasNamedWho ? parsed.handleOrPhone : '',
              webUrl: draft.webUrl,
              appUri: draft.appUri,
              stage: hasNamedWho ? 'need-text' : 'need-recipient-and-text',
              question: q,
            });
            outcome = q;
          } else if (parsed.needsRecipient) {
            void navigator.clipboard?.writeText(draft.text);
            if (hasWeb) {
              openExternalAnchor(draft.webUrl);
              launchUrl = draft.webUrl;
            } else {
              launchAppOrWebUri(draft.appUri, false);
            }
            const directDraft: SocialMessageDraft = { ...draft, status: 'copied-and-opened' };
            setPendingAppMessage(null);
            setSavedMessages((prev) =>
              [directDraft, ...prev.filter((m) => m.id !== directDraft.id)].slice(0, 40)
            );
            setLatestAppLaunch({
              appLabel: spec.label,
              appUri: draft.appUri,
              webUrl: draft.webUrl,
              text: draft.text,
              draft: directDraft,
            });
            const q = `Copied "${draft.text}" and opened ${spec.label} Messages. Who do you want to send "${draft.text}" to?`;
            setAwaitingRecipientInput('');
            setAwaitingReplyInput(draft.text);
            setAwaitingMessagePrompt({
              app: parsed.app,
              appLabel: spec.label,
              recipientName: '',
              handleOrPhone: '',
              prefilledText: draft.text,
              webUrl: draft.webUrl,
              appUri: draft.appUri,
              stage: 'need-recipient',
              question: q,
            });
            outcome = q;
          } else {
            void navigator.clipboard?.writeText(draft.text);
            if (hasWeb) {
              openExternalAnchor(draft.webUrl);
              launchUrl = draft.webUrl;
            } else {
              launchAppOrWebUri(draft.appUri, false);
            }
            const directDraft: SocialMessageDraft = { ...draft, status: 'copied-and-opened' };
            setPendingAppMessage(null);
            setAwaitingMessagePrompt(null);
            setAwaitingRecipientInput('');
            setAwaitingReplyInput('');
            setSavedMessages((prev) =>
              [directDraft, ...prev.filter((m) => m.id !== directDraft.id)].slice(0, 40)
            );
            setLatestAppLaunch({
              appLabel: spec.label,
              appUri: draft.appUri,
              webUrl: draft.webUrl,
              text: draft.text,
              recipient: parsed.recipientName || undefined,
              draft: directDraft,
            });
            const whoText = parsed.recipientName ? ` for ${parsed.recipientName}` : '';
            outcome = spec.supportsPrefillText
              ? `Sent "${draft.text}" directly to ${spec.label}${whoText}.`
              : `Copied "${draft.text}" and opened ${spec.label}${whoText} directly — paste & send.`;
          }
          break;
        }
        case 'confirm-app-message': {
          const draft = pendingAppMessageRef.current;
          if (draft) {
            if (draft.text) void navigator.clipboard?.writeText(draft.text);
            launchAppOrWebUri(draft.appUri, false);
            setSavedMessages((prev) =>
              prev.map((m) => (m.id === draft.id ? { ...m, status: 'copied-and-opened' } : m))
            );
            setPendingAppMessage(null);
            setAwaitingMessagePrompt(null);
            const spec = getMessagingApp(draft.app, customAppsRef.current);
            outcome = spec.supportsPrefillText
              ? `Opened ${spec.label} app for ${draft.recipientName} with message pre-filled.`
              : `Opened ${spec.label} app and copied your text — press Paste & Send.`;
          } else {
            outcome = 'No pending app message to open.';
          }
          break;
        }
        case 'cancel-app-message':
          setAwaitingMessagePrompt(null);
          setAwaitingRecipientInput('');
          setAwaitingReplyInput('');
          if (pendingAppMessageRef.current) {
            setPendingAppMessage(null);
            outcome = 'Cancelled pending app message.';
          } else {
            outcome = 'Cancelled app message prompt.';
          }
          break;
        case 'confirm-mail': {
          const draft = mailDraftRef.current;
          if (pendingMailConfirmRef.current || (draft.to && draft.to.includes('@'))) {
            openMailtoLink(buildMailtoHref(draft));
            setMailDraft((prev) => ({ ...prev, status: 'opened-in-mail' }));
            setPendingMailConfirm(false);
            outcome = `Confirmed and opened your mail app for ${draft.to}.`;
          } else {
            setMailSubTab('email');
            setNav('mail');
            outcome = 'No pending email draft ready to confirm yet.';
          }
          break;
        }
        case 'cancel-mail':
          if (pendingMailConfirmRef.current) {
            setPendingMailConfirm(false);
            outcome = 'Cancelled email handoff. Draft kept safely in composer.';
          } else {
            outcome = 'No pending email confirmation to cancel.';
          }
          break;
        case 'export-profile':
          handleExportBackup();
          outcome = 'Exported your offline profile backup JSON.';
          break;
        case 'compose-email': {
          const updated: MailDraft = {
            id: `draft-${Date.now()}`,
            to: parsed.to,
            cc: '',
            subject: parsed.subject,
            body: parsed.body,
            createdAt: new Date().toISOString(),
            status: 'draft',
          };
          setMailDraft(updated);
          setMailSubTab('email');
          setNav('mail');
          if (parsed.openMailClient && parsed.to) {
            setPendingMailConfirm(true);
            outcome = `Draft ready for ${parsed.to}.`;
          } else if (parsed.to) {
            setPendingMailConfirm(false);
            outcome = `Filled email draft to ${parsed.to}.`;
          } else {
            setPendingMailConfirm(false);
            outcome = 'Opened mail composer.';
          }
          break;
        }
        case 'add-contact':
          handleAddContact(parsed.name, parsed.email);
          outcome = `Saved ${parsed.name} (${parsed.email}) locally.`;
          break;
        case 'open-file':
          topFileInputRef.current?.click();
          outcome = 'Opened local file picker.';
          break;
        case 'scan-folder':
          await handleOpenFolderPicker();
          outcome = 'Launched local folder picker.';
          break;
        case 'run-autonomous':
          await handleRunAllEnabled();
          setNav('autonomous');
          outcome = 'Executed all enabled deterministic rules locally.';
          break;
        case 'toggle-autonomous':
          setAutonomousEnabled(parsed.enabled);
          outcome = parsed.enabled ? 'Autonomous mode enabled.' : 'Autonomous mode paused.';
          break;
        case 'dedupe-vault': {
          const dedupeRule = rulesRef.current.find((r) => r.kind === 'auto-deduplicate-csv');
          if (dedupeRule) await executeRule(dedupeRule.id);
          setNav('vault');
          outcome = 'Ran deterministic CSV deduplication across local vault.';
          break;
        }
        case 'export-vault-index': {
          const manifest = {
            vault: 'skydive-noca-kaggle-local',
            exportedAt: new Date().toISOString(),
            datasets: datasetsRef.current.map((d) => ({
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
          outcome = 'Downloaded kaggle-local-vault-index.json.';
          break;
        }
        case 'save-note': {
          const ds = await createVaultDataset({
            name: parsed.title,
            format: 'text',
            source: 'tool-output',
            content: parsed.body,
            description: 'Voice note saved privately inside local IndexedDB.',
            tags: ['voice-note', 'offline'],
          });
          setDatasets((prev) => [ds, ...prev]);
          await saveVaultDataset(ds);
          outcome = `Saved note "${parsed.title}" to your local vault.`;
          break;
        }
        case 'hash-text': {
          const digest = await sha256Hex(parsed.text);
          outcome = `SHA-256: ${digest.slice(0, 32)}…`;
          void navigator.clipboard?.writeText(digest);
          break;
        }
        case 'set-timer': {
          const item: LocalReminder = {
            id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            kind: 'timer',
            label: parsed.title,
            durationSec: parsed.durationSec,
            targetAt: new Date(Date.now() + parsed.durationSec * 1000).toISOString(),
            completed: false,
            notified: false,
            createdAt: new Date().toISOString(),
          };
          setReminders((prev) => [item, ...prev]);
          setNav('timers');
          outcome = `Started ${parsed.durationSec >= 60 ? `${Math.round(parsed.durationSec / 60)} minute` : `${parsed.durationSec} second`} timer: "${parsed.title}".`;
          break;
        }
        case 'set-reminder': {
          const item: LocalReminder = {
            id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            kind: 'reminder',
            label: parsed.title,
            targetAt: parsed.targetAt,
            completed: false,
            notified: false,
            createdAt: new Date().toISOString(),
          };
          setReminders((prev) => [item, ...prev]);
          setNav('timers');
          outcome = `Reminder set for ${new Date(parsed.targetAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}: "${parsed.title}".`;
          break;
        }
        case 'list-reminders':
          setNav('timers');
          outcome = `You have ${remindersRef.current.filter((r) => !r.completed).length} active timers and reminders.`;
          break;
        case 'clear-reminders':
          setReminders((prev) => prev.filter((r) => !r.completed));
          outcome = 'Cleared completed timers and reminders.';
          break;
        case 'read-status': {
          const totalBytes = datasetsRef.current.reduce((a, d) => a + d.sizeBytes, 0);
          outcome = `${datasetsRef.current.length} local datasets (${formatBytes(totalBytes)}), ${customMacrosRef.current.length} custom voice macros, ${remindersRef.current.filter((r) => !r.completed).length} active timers, zero API keys.`;
          break;
        }
        case 'help':
          setNav('voice');
          outcome = 'Say "Hey Noca", a macro name, "Set a 5 minute timer", "Open YouTube", or "Send email to…".';
          break;
        default:
          outcome = 'Phrase not matched. Try "Hey Noca open YouTube" or "Set a 5 minute timer".';
      }

      const entry: VoiceHistoryEntry = {
        id: `vh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        transcript,
        actionLabel: parsed.label,
        outcome,
        source,
        launchUrl,
      };
      setVoiceHistory((prev) => [entry, ...prev].slice(0, 60));
      return outcome;
    },
    [
      executeRule,
      finalizeAwaitingPromptReply,
      handleAddContact,
      handleCancelPendingMail,
      handleCaptureScreenFrame,
      handleConfirmPendingMail,
      handleExportBackup,
      handleOpenFolderPicker,
      handleRunAllEnabled,
      handleRunCustomMacro,
      handleStartScreenShare,
      handleStopScreenShare,
    ]
  );

  const handleExecuteVoiceCommand = useCallback(
    async (transcript: string, source: 'voice' | 'typed') => {
      const speakWithFollowUp = (spokenOutcome: string) => {
        lastSpokenReplyRef.current = { text: spokenOutcome, at: Date.now() };
        const shouldAutoListenReply =
          source === 'voice' &&
          !continuousModeRef.current &&
          Boolean(awaitingMessagePromptRef.current);
        speakLocal(
          spokenOutcome,
          speakRepliesRef.current,
          speechVoiceURIRef.current,
          shouldAutoListenReply
            ? () => {
                window.setTimeout(() => {
                  if (!awaitingMessagePromptRef.current || userStoppedRef.current) return;
                  if (listeningRef.current) {
                    pendingPromptRearmRef.current = true;
                  } else {
                    startVoiceListeningRef.current(true);
                  }
                }, 260);
              }
            : undefined
        );
      };

      try {
        if (awaitingMessagePromptRef.current) {
          const outcome = await executeSingleCommand(transcript, source);
          showToast(outcome);
          speakWithFollowUp(outcome);
          return;
        }

        const steps = splitVoiceChain(transcript);
        if (steps.length <= 1) {
          const outcome = await executeSingleCommand(transcript, source);
          showToast(outcome);
          speakWithFollowUp(outcome);
          return;
        }

        const outcomes: string[] = [];
        for (const step of steps) {
          const res = await executeSingleCommand(step, source);
          outcomes.push(res);
        }
        const combined = `Ran ${steps.length} chained actions: ${outcomes.join(' ')}`;
        showToast(combined);
        speakWithFollowUp(combined);
      } catch {
        showToast('Could not finish that command cleanly — workspace state preserved.');
      }
    },
    [executeSingleCommand, showToast]
  );

  const startVoiceListening = useCallback(
    (fromPrompt = false) => {
      const Ctor = getSpeechConstructor();
      if (!Ctor) {
        showToast('Voice recognition is unavailable in this browser.');
        return;
      }
      if (listeningRef.current && recognitionRef.current) return;

      try {
        userStoppedRef.current = false;
        const rec = new Ctor();
        rec.continuous = continuousModeRef.current;
        rec.interimResults = true;
        rec.lang = speechLangRef.current;
        rec.onresult = (ev) => {
          let finalText = '';
          let interimText = '';
          for (let i = 0; i < ev.results.length; i++) {
            const res = ev.results[i];
            if (res.isFinal) {
              finalText += res[0].transcript;
            } else {
              interimText += res[0].transcript;
            }
          }
          const combined = (finalText || interimText).trim();
          setLiveTranscript(combined);
          if (finalText.trim()) {
            const raw = finalText.trim();
            // Guard against picking up Skynoca's own spoken reply through laptop speakers
            const lastSpoken = lastSpokenReplyRef.current;
            if (
              Date.now() - lastSpoken.at < 7000 &&
              raw.length >= 16 &&
              lastSpoken.text.toLowerCase().includes(raw.toLowerCase())
            ) {
              setLiveTranscript('');
              return;
            }

            const useWakeGate =
              continuousModeRef.current &&
              wakePhraseEnabledRef.current &&
              !awaitingMessagePromptRef.current &&
              Date.now() > wakeArmedUntilRef.current;

            if (useWakeGate) {
              const checked = stripWakePhrase(raw, wakePhraseRef.current);
              if (!checked.triggered) {
                setLiveTranscript('');
                return;
              }
              if (!checked.command) {
                playWakeChime();
                wakeArmedUntilRef.current = Date.now() + 8000;
                setWakeArmed(true);
                showToast('Wake phrase heard — listening for 8 seconds…');
                setLiveTranscript('');
                return;
              }
              playWakeChime();
              void handleExecuteVoiceCommand(checked.command, 'voice');
              setLiveTranscript('');
              return;
            }

            if (Date.now() <= wakeArmedUntilRef.current) {
              wakeArmedUntilRef.current = 0;
              setWakeArmed(false);
            }
            void handleExecuteVoiceCommand(raw, 'voice');
            setLiveTranscript('');
          }
        };
        rec.onerror = (ev) => {
          if (
            ev.error === 'not-allowed' ||
            ev.error === 'service-not-allowed' ||
            ev.error === 'audio-capture' ||
            ev.error === 'network'
          ) {
            userStoppedRef.current = true;
          }
          setListening(false);
          showToast(
            ev.error === 'not-allowed'
              ? 'Microphone permission denied. Allow mic access in your browser bar.'
              : `Voice recognition stopped (${ev.error}).`
          );
        };
        rec.onend = () => {
          if (continuousModeRef.current && !userStoppedRef.current) {
            window.setTimeout(() => {
              if (!continuousModeRef.current || userStoppedRef.current) return;
              try {
                rec.start();
                setListening(true);
              } catch {
                setListening(false);
              }
            }, 350);
            return;
          }
          listeningRef.current = false;
          setListening(false);
          if (
            pendingPromptRearmRef.current &&
            awaitingMessagePromptRef.current &&
            !userStoppedRef.current
          ) {
            pendingPromptRearmRef.current = false;
            window.setTimeout(() => {
              if (awaitingMessagePromptRef.current && !userStoppedRef.current && !listeningRef.current) {
                startVoiceListeningRef.current(true);
              }
            }, 200);
          }
        };
        recognitionRef.current = rec;
        rec.start();
        setListening(true);
        showToast(
          fromPrompt
            ? 'Listening for your reply (e.g. "Tell Alex like hello")…'
            : 'Listening for your voice command…'
        );
      } catch {
        setListening(false);
        showToast('Could not start microphone in this browser.');
      }
    },
    [handleExecuteVoiceCommand, showToast]
  );

  startVoiceListeningRef.current = startVoiceListening;

  const handleToggleListen = useCallback(() => {
    if (listening && recognitionRef.current) {
      userStoppedRef.current = true;
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    startVoiceListening(false);
  }, [listening, startVoiceListening]);

  // Global keyboard shortcuts: Ctrl+K / Cmd+K for quick palette, Alt+V for voice listening
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.altKey && (e.key === 'v' || e.key === 'V')) {
        e.preventDefault();
        handleToggleListen();
      }
      if (e.key === 'Escape') {
        if (paletteOpen) setPaletteOpen(false);
        if (mobileMenuOpen) setMobileMenuOpen(false);
        if (moreMenuOpen) setMoreMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleListen, mobileMenuOpen, moreMenuOpen, paletteOpen]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [moreMenuOpen]);

  const primaryNavItems: { id: NavSection; label: string }[] = [
    { id: 'studio', label: 'Home' },
    { id: 'voice', label: 'Macros' },
    { id: 'mail', label: 'Messages' },
    { id: 'timers', label: 'Timers' },
    { id: 'vault', label: 'Vault' },
  ];

  const secondaryNavItems: { id: NavSection; label: string; desc: string }[] = [
    { id: 'skydive', label: 'Skydive Hub', desc: 'Screen watch & companion scripts' },
    { id: 'tools', label: 'On-Device Tools', desc: 'JSON, optics, codecs & SHA-256' },
    { id: 'autonomous', label: 'Autonomous Rules', desc: 'Offline audit & cleanup rules' },
    { id: 'collections', label: 'Reference Archive', desc: 'Static offline reference plates' },
  ];

  const allNavItems = [
    ...primaryNavItems,
    ...secondaryNavItems.map(({ id, label }) => ({ id, label })),
  ];

  const isSecondaryActive = secondaryNavItems.some((item) => item.id === nav);

  const activeReminders = useMemo(
    () => reminders.filter((r) => !r.completed),
    [reminders]
  );
  const activeRemindersCount = activeReminders.length;
  const dueReminders = useMemo(
    () => activeReminders.filter((r) => r.notified),
    [activeReminders]
  );

  useEffect(() => {
    if (activeRemindersCount === 0) return;
    setHomeNowMs(Date.now());
    const timer = window.setInterval(() => setHomeNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeRemindersCount]);

  // Live Browser Tab Title & PWA App Badging API
  useEffect(() => {
    if (listening) {
      document.title = '🎙 Listening · Skynoca';
    } else if (activeRemindersCount > 0) {
      const sorted = [...activeReminders].sort((a, b) => {
        const ta = new Date(a.targetAt).getTime();
        const tb = new Date(b.targetAt).getTime();
        return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
      });
      const first = sorted[0];
      const nextCountdown = first ? formatLiveCountdown(first.targetAt, homeNowMs) : '00:00';
      document.title = `⏱ ${nextCountdown} · Skynoca`;
    } else {
      document.title = 'Skynoca';
    }
    updateAppBadge(dueReminders.length > 0 ? dueReminders.length : activeRemindersCount);
  }, [listening, activeRemindersCount, activeReminders, dueReminders.length, homeNowMs]);

  const latestWebLaunch = launchedSites[0] ?? null;

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--ink-primary)] flex flex-col">
      <input
        ref={topFileInputRef}
        type="file"
        multiple
        accept=".csv,.json,.txt,.md,.png,.jpg,.jpeg,.webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportFiles(e.target.files);
            setNav('vault');
            e.target.value = '';
          }
        }}
      />

      {/* Crisp 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 h-16 border-b border-[var(--line-hairline)] bg-[var(--surface-canvas)]/95 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-4 lg:gap-8">
          <button
            type="button"
            onClick={() => {
              setNav('studio');
              setMobileMenuOpen(false);
            }}
            className="text-lg font-semibold tracking-tight text-[var(--ink-primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sky<span className="text-[var(--accent-noca)]">noca</span>
          </button>

          <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium">
            {primaryNavItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setNav(item.id);
                  setMoreMenuOpen(false);
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  nav === item.id
                    ? 'border-[var(--accent-noca)] text-[var(--ink-primary)]'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {item.label}
              </button>
            ))}

            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setMoreMenuOpen((v) => !v)}
                aria-expanded={moreMenuOpen}
                aria-haspopup="menu"
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                  isSecondaryActive
                    ? 'border-[var(--accent-noca)] text-[var(--ink-primary)]'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span>More</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {moreMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-60 rounded-lg border border-[var(--line-strong)] bg-[var(--surface-panel)] shadow-xl py-1.5 z-50"
                >
                  {secondaryNavItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setNav(item.id);
                        setMoreMenuOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 hover:bg-[var(--surface-elevated)] transition-colors ${
                        nav === item.id ? 'bg-[var(--accent-noca-soft)]' : ''
                      }`}
                    >
                      <div
                        className={`text-xs font-medium ${
                          nav === item.id ? 'text-[var(--accent-noca)]' : 'text-[var(--ink-primary)]'
                        }`}
                      >
                        {item.label}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)]">{item.desc}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              title="Quick Command Palette (Ctrl+K)"
              aria-label="Quick command palette (Ctrl+K)"
              className="h-9 w-9 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-panel)] hover:border-[var(--line-strong)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center transition-colors shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="h-9 w-9 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-panel)] hover:border-[var(--line-strong)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleToggleListen}
              className={`h-9 px-4 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                listening
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)]'
              }`}
            >
              {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{listening ? 'Stop Mic' : 'Start Voice'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden h-9 px-3 rounded-md border border-[var(--line-hairline)] text-xs text-[var(--ink-primary)] whitespace-nowrap"
            >
              Menu
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[var(--line-hairline)] bg-[var(--surface-panel)] px-5 py-3 flex flex-wrap gap-2">
            {allNavItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`px-3 py-1.5 rounded text-xs font-medium ${
                  nav === item.id
                    ? 'bg-[var(--accent-noca)] text-[var(--accent-noca-fg)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {notice && (
        <div className="fixed bottom-6 right-6 z-50 bg-[var(--surface-panel)] border border-[var(--accent-noca)] text-[var(--ink-primary)] text-xs font-medium px-4 py-2.5 rounded-md shadow-xl max-w-md">
          {notice}
        </div>
      )}

      <OfflineIndicator />

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-5 sm:px-8 py-10 sm:py-12">
        {/* Due Timer / Reminder Alert Banner */}
        {dueReminders.length > 0 && (
          <div className="mb-6 rounded-lg border border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono text-[var(--accent-noca)]">
                {dueReminders[0].kind === 'timer' ? 'Timer Complete' : 'Reminder Due'}
              </div>
              <div className="text-sm font-semibold text-[var(--ink-primary)]">
                {dueReminders[0].label}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const id = dueReminders[0].id;
                  setReminders((prev) =>
                    prev.map((r) =>
                      r.id === id
                        ? {
                            ...r,
                            targetAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
                            notified: false,
                          }
                        : r
                    )
                  );
                }}
                className="h-8 px-3 rounded border border-[var(--line-strong)] bg-[var(--surface-panel)] text-xs text-[var(--ink-primary)]"
              >
                Snooze +5m
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = dueReminders[0].id;
                  setReminders((prev) =>
                    prev.map((r) => (r.id === id ? { ...r, completed: true } : r))
                  );
                }}
                className="h-8 px-3 rounded bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Interactive Ask-What-to-Text Web Messaging Prompt */}
        {awaitingMessagePrompt && (
          <div className="mb-6 rounded-xl border border-[var(--accent-noca)] bg-[var(--surface-panel)] p-5 shadow-lg space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-[11px] font-mono text-[var(--accent-noca)]">
                  Clear Voice Commands Only · {awaitingMessagePrompt.appLabel} Opened
                  {awaitingMessagePrompt.recipientName
                    ? ` → ${awaitingMessagePrompt.recipientName}`
                    : ''}
                </div>
                <h2 className="text-base sm:text-lg font-semibold text-[var(--ink-primary)]">
                  {awaitingMessagePrompt.question}
                </h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  {awaitingMessagePrompt.prefilledText
                    ? `Message "${awaitingMessagePrompt.prefilledText}" is copied to clipboard. Speak who to text (e.g. "Alex" or "@handle") and Skynoca will open their chat directly.`
                    : 'Speak a clear voice command (e.g. "Tell Alex like hello" or "Like hello") and Skynoca will copy, open & dispatch directly — or pick a contact or quick text below.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {awaitingMessagePrompt.webUrl.startsWith('http') && (
                  <a
                    href={awaitingMessagePrompt.webUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                    <span>Open {awaitingMessagePrompt.appLabel} Web</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setAwaitingMessagePrompt(null);
                    setAwaitingRecipientInput('');
                    setAwaitingReplyInput('');
                  }}
                  aria-label="Dismiss prompt"
                  className="h-8 w-8 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--ink-muted)] mr-1">Who:</span>
              {contacts.slice(0, 8).map((c) => {
                const handle = getContactHandleForApp(c, awaitingMessagePrompt.app);
                const selected =
                  awaitingRecipientInput.trim().toLowerCase() === c.name.toLowerCase();
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setAwaitingRecipientInput(c.name);
                      const updated = createSocialMessageDraft(
                        {
                          app: awaitingMessagePrompt.app,
                          recipientName: c.name,
                          handleOrPhone: handle,
                          text: awaitingReplyInput,
                        },
                        customApps
                      );
                      setAwaitingMessagePrompt({
                        ...awaitingMessagePrompt,
                        recipientName: c.name,
                        handleOrPhone: handle,
                        webUrl: updated.webUrl,
                        appUri: updated.appUri,
                        stage: 'need-text',
                        question: `What would you like to text ${c.name} in ${awaitingMessagePrompt.appLabel}?`,
                      });
                    }}
                    className={`h-7 px-2.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                      selected
                        ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                        : 'border-[var(--line-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:border-[var(--accent-noca)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {c.name}
                    {handle ? ` (${handle})` : ''}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const msgText = awaitingReplyInput.trim();
                if (!msgText) {
                  showToast(`Type or speak what you want to text in ${awaitingMessagePrompt.appLabel}.`);
                  return;
                }
                const who =
                  awaitingRecipientInput.trim() || awaitingMessagePrompt.recipientName;
                const resolved = who
                  ? resolveMessagingRecipient(awaitingMessagePrompt.app, who, contacts)
                  : { recipientName: '', handleOrPhone: '' };
                const msg = finalizeAwaitingPromptReply(
                  awaitingMessagePrompt,
                  resolved.recipientName || who,
                  resolved.handleOrPhone || awaitingMessagePrompt.handleOrPhone,
                  msgText,
                  'web'
                );
                showToast(msg);
                speakLocal(msg, speakReplies, speechVoiceURI);
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                value={awaitingRecipientInput}
                onChange={(e) => setAwaitingRecipientInput(e.target.value)}
                placeholder={`Recipient or @handle on ${awaitingMessagePrompt.appLabel} (optional)`}
                className="sm:col-span-4 h-10 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
              />
              <input
                type="text"
                value={awaitingReplyInput}
                onChange={(e) => setAwaitingReplyInput(e.target.value)}
                placeholder={`What should I text ${awaitingRecipientInput.trim() || awaitingMessagePrompt.recipientName || `in ${awaitingMessagePrompt.appLabel}`}?`}
                className="sm:col-span-5 h-10 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-strong)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
              />
              <div className="sm:col-span-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleListen}
                  disabled={!speechSupported}
                  title="Speak your reply by voice"
                  className={`h-10 px-3 rounded-md border text-xs font-medium flex items-center gap-1.5 shrink-0 disabled:opacity-40 ${
                    listening
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[var(--ink-primary)]'
                  }`}
                >
                  {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[var(--accent-noca)]" />}
                  <span>{listening ? 'Stop' : 'Speak'}</span>
                </button>
                <button
                  type="submit"
                  className="flex-1 h-10 px-3.5 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Copy &amp; Open</span>
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--ink-muted)] mr-1">Quick texts:</span>
              {messageTemplates.slice(0, 6).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    const who =
                      awaitingRecipientInput.trim() || awaitingMessagePrompt.recipientName;
                    const resolved = who
                      ? resolveMessagingRecipient(awaitingMessagePrompt.app, who, contacts)
                      : { recipientName: '', handleOrPhone: '' };
                    const msg = finalizeAwaitingPromptReply(
                      awaitingMessagePrompt,
                      resolved.recipientName || who,
                      resolved.handleOrPhone || awaitingMessagePrompt.handleOrPhone,
                      tpl.text,
                      'web'
                    );
                    showToast(msg);
                    speakLocal(msg, speakReplies, speechVoiceURI);
                  }}
                  className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] whitespace-nowrap"
                >
                  {tpl.name}: &ldquo;{tpl.text}&rdquo;
                </button>
              ))}
            </div>
          </div>
        )}
        {/* Streamlined Voice-First Home */}
        {nav === 'studio' && (
          <div className="space-y-10 animate-panel-in">
            <section className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-xl p-7 sm:p-10 space-y-7">
              <div className="space-y-3 max-w-2xl">
                <p className="text-xs font-mono text-[var(--accent-noca)]">
                  Clear Voice Commands Only · Direct Web &amp; App Send · No API Keys · No Local LLMs
                </p>
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.15] text-[var(--ink-primary)]">
                  Speak clear voice commands to text and launch directly.
                </h1>
                <p className="text-sm sm:text-[15px] text-[var(--ink-secondary)] leading-relaxed">
                  Note: Give clear voice commands only. Say &ldquo;Open Instagram and text Alex saying
                  hi&rdquo; or &ldquo;Open WhatsApp and message Mom I&apos;m home&rdquo; to copy &amp;
                  launch directly, or say &ldquo;Open Instagram and open messages and text someone&rdquo;
                  so Skynoca opens it and asks what to text.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleListen}
                  disabled={!speechSupported}
                  className={`h-12 px-7 rounded-md text-sm font-semibold flex items-center gap-2.5 transition-colors whitespace-nowrap disabled:opacity-40 ${
                    listening
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)]'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  <span>{listening ? 'Stop Listening' : 'Start Voice Command'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setContinuousMode((v) => !v)}
                  className={`h-12 px-4 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                    continuousMode
                      ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                      : 'border-[var(--line-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {continuousMode ? 'Hands-Free Loop On' : 'Hands-Free Loop Off'}
                </button>

                <button
                  type="button"
                  onClick={() => setWakePhraseEnabled((v) => !v)}
                  className={`h-12 px-4 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                    wakePhraseEnabled
                      ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                      : 'border-[var(--line-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {wakeArmed
                    ? 'Listening Now…'
                    : wakePhraseEnabled
                    ? `Wake: "${wakePhrase}"`
                    : 'Wake Phrase Off'}
                </button>

                <button
                  type="button"
                  onClick={() => setSpeakReplies((v) => !v)}
                  className="h-12 px-4 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
                >
                  {speakReplies ? (
                    <Volume2 className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  )}
                  <span>{speakReplies ? 'Replies On' : 'Replies Off'}</span>
                </button>

                <button
                  type="button"
                  disabled={!wakeLockSupported}
                  title={
                    wakeLockSupported
                      ? 'Use Screen Wake Lock API to prevent screen dimming while listening or timing'
                      : 'Screen Wake Lock API is not supported in this browser context'
                  }
                  onClick={() => setWakeLockEnabled((v) => !v)}
                  className={`h-12 px-4 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-40 ${
                    wakeLockEnabled
                      ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                      : 'border-[var(--line-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{wakeLockEnabled ? 'Screen Awake On' : 'Keep Screen Awake'}</span>
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cmd = homeCommand.trim();
                  if (!cmd) return;
                  void handleExecuteVoiceCommand(cmd, 'typed');
                  setHomeCommand('');
                }}
                className="flex flex-col sm:flex-row gap-2 max-w-2xl"
              >
                <input
                  type="text"
                  value={homeCommand}
                  onChange={(e) => setHomeCommand(e.target.value)}
                  placeholder='Clear voice commands only (Alt+V) — e.g. "Open Instagram and text Alex saying hi"'
                  className="flex-1 h-10 px-3.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                />
                <button
                  type="submit"
                  className="h-10 px-4 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] whitespace-nowrap"
                >
                  Run Command
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const pasted = await readClipboardText();
                    if (!pasted || !pasted.trim()) {
                      showToast('Clipboard is empty or browser clipboard read permission was blocked.');
                      return;
                    }
                    const clean = pasted.trim();
                    setHomeCommand(clean);
                    await handleExecuteVoiceCommand(clean, 'typed');
                  }}
                  title="Read text from OS clipboard and execute immediately"
                  className="h-10 px-3.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                  <span>Paste &amp; Run</span>
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-[var(--ink-muted)] mr-1">Try a command:</span>
                {[
                  'Open Instagram and open messages and text someone',
                  'Open YouTube and search for new folk songs and comment Amazing voice!',
                  'Open Instagram and message Alex hi then set a 5 minute timer',
                  'Send my Running late template to Alex on WhatsApp',
                  'Morning Desk',
                  'Read status',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => void handleExecuteVoiceCommand(sample, 'typed')}
                    className="h-7 px-2.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors whitespace-nowrap"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              {liveTranscript && (
                <div className="text-xs font-mono text-[var(--accent-noca)] bg-[var(--surface-elevated)] border border-[var(--accent-noca)]/40 rounded-md px-4 py-2.5">
                  Heard: &ldquo;{liveTranscript}&rdquo;
                </div>
              )}

              {latestAppLaunch && (
                <div className="p-4 rounded-lg bg-[var(--surface-elevated)] border border-[var(--accent-noca)]/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11px] font-mono text-[var(--accent-noca)]">
                      Direct Launch Ready · {latestAppLaunch.appLabel}
                      {latestAppLaunch.recipient ? ` → ${latestAppLaunch.recipient}` : ''}
                    </div>
                    <div className="text-xs text-[var(--ink-secondary)] truncate max-w-md">
                      {latestAppLaunch.text
                        ? `Copied directly: "${latestAppLaunch.text}" — paste & press Enter in ${latestAppLaunch.appLabel}`
                        : latestAppLaunch.appUri}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (latestAppLaunch.text) {
                          void navigator.clipboard?.writeText(latestAppLaunch.text);
                        }
                        launchAppOrWebUri(latestAppLaunch.appUri, false);
                      }}
                      className="h-9 px-4 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold whitespace-nowrap"
                    >
                      Open Installed App
                    </button>
                    <a
                      href={latestAppLaunch.webUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3 rounded-md border border-[var(--line-strong)] bg-[var(--surface-panel)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Web</span>
                    </a>
                    {latestAppLaunch.draft && latestAppLaunch.draft.text && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!latestAppLaunch.draft) return;
                          const script = buildSingleMessageScript(
                            latestAppLaunch.draft,
                            'py',
                            customApps
                          );
                          triggerLocalDownload(script.filename, script.content, script.mime);
                          showToast(
                            `Downloaded ${script.filename} — run with --autosend to paste & press Enter automatically.`
                          );
                        }}
                        title="Download Python helper that copies, opens the chat, and auto-pastes + presses Enter with --autosend"
                        className="h-9 px-3 rounded-md border border-[var(--line-strong)] bg-[var(--surface-panel)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                        <span>Auto-Send (.py)</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {latestWebLaunch && (
                <div className="p-4 rounded-lg bg-[var(--surface-elevated)] border border-[var(--accent-noca)]/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11px] font-mono text-[var(--accent-noca)]">
                      Ready · {latestWebLaunch.siteName}
                      {latestWebLaunch.query ? ` · "${latestWebLaunch.query}"` : ''}
                    </div>
                    {latestWebLaunch.commentText && (
                      <div className="text-xs font-medium text-[var(--ink-primary)] truncate max-w-lg">
                        Copied Comment: &ldquo;{latestWebLaunch.commentText}&rdquo;
                      </div>
                    )}
                    <div className="text-xs text-[var(--ink-secondary)] truncate max-w-md">
                      {latestWebLaunch.url}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {latestWebLaunch.commentText && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(latestWebLaunch.commentText ?? '');
                          showToast('Copied comment — press Paste in the site.');
                        }}
                        className="h-9 px-3 rounded-md border border-[var(--line-strong)] bg-[var(--surface-panel)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Comment</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSaveTranscriptAsMacro(latestWebLaunch.spokenCommand)}
                      className="h-9 px-3 rounded-md border border-[var(--line-strong)] bg-[var(--surface-panel)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                      <span>Save as Macro</span>
                    </button>
                    <a
                      href={latestWebLaunch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-4 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open in Browser</span>
                    </a>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-[var(--line-hairline)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-secondary)]">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <span className="flex items-center gap-1.5 text-[var(--ink-primary)] font-medium">
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                    100% Local Privacy
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{datasets.length} Vault Datasets</span>
                  <span aria-hidden="true">·</span>
                  <span>{customMacros.length} Custom Voice Macros</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeRemindersCount} Active {activeRemindersCount === 1 ? 'Timer' : 'Timers'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
                </div>
                <div className="flex items-center gap-2">
                  {voiceHistory[0] && (
                    <button
                      type="button"
                      onClick={() => handleSaveTranscriptAsMacro(voiceHistory[0].transcript)}
                      className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] font-medium text-[var(--ink-primary)] flex items-center gap-1 whitespace-nowrap"
                    >
                      <BookmarkPlus className="w-3 h-3 text-[var(--accent-noca)]" />
                      <span>Save Last Command</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCustomizeHomeOpen((v) => !v)}
                    className={`h-7 px-2.5 rounded border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap ${
                      customizeHomeOpen
                        ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                        : 'border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[var(--ink-primary)]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Customize Home</span>
                  </button>
                </div>
              </div>

              {customizeHomeOpen && (
                <div className="p-3.5 rounded-lg border border-[var(--line-hairline)] bg-[var(--surface-elevated)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-[var(--ink-secondary)] mr-1">
                      Visible Home sections:
                    </span>
                    {(
                      [
                        { id: 'specialties', label: 'App Specialties' },
                        { id: 'timers', label: 'Active Timers' },
                        { id: 'pinned', label: 'Pinned Contacts' },
                        { id: 'websites', label: 'Favorite Websites' },
                        { id: 'macros', label: 'Voice Macros' },
                        { id: 'shortcuts', label: 'Workspace Links' },
                      ] as const
                    ).map((sec) => {
                      const visible = !homeLayout.hidden.includes(sec.id);
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => toggleHomeVisibility(sec.id)}
                          className={`h-7 px-2.5 rounded border text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
                            visible
                              ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                              : 'border-[var(--line-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-muted)]'
                          }`}
                        >
                          <span>{visible ? 'Shown' : 'Hidden'}:</span>
                          <span>{sec.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHomeLayout({ collapsed: [], hidden: [] })}
                      className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    >
                      Expand &amp; Show All
                    </button>
                  </div>
                </div>
              )}
            </section>

            {activeRemindersCount > 0 && !homeLayout.hidden.includes('timers') && (
              <section className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg px-5 py-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--accent-noca)]">
                    <Clock className="w-3.5 h-3.5" />
                    Active Timers ({activeRemindersCount})
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setNav('timers')}
                      className="text-xs font-medium text-[var(--accent-noca)] hover:underline whitespace-nowrap shrink-0"
                    >
                      Open Timers
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleHomeCollapse('timers')}
                      aria-label={
                        homeLayout.collapsed.includes('timers')
                          ? 'Expand Active Timers'
                          : 'Collapse Active Timers'
                      }
                      className="h-6 w-6 rounded border border-[var(--line-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center"
                    >
                      {homeLayout.collapsed.includes('timers') ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronUp className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                {!homeLayout.collapsed.includes('timers') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {activeReminders.slice(0, 6).map((r) => {
                    const remaining = formatLiveCountdown(r.targetAt, homeNowMs);
                    const isDue = remaining === 'Due now';
                    return (
                      <div
                        key={r.id}
                        className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 ${
                          isDue
                            ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)]'
                            : 'border-[var(--line-hairline)] bg-[var(--surface-elevated)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--ink-primary)] truncate">
                            {r.label}
                          </div>
                          <div className="text-xs font-mono tabular-nums text-[var(--accent-noca)]">
                            {remaining}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setReminders((prev) =>
                              prev.map((item) =>
                                item.id === r.id ? { ...item, completed: true } : item
                              )
                            )
                          }
                          aria-label={`Mark ${r.label} done`}
                          title="Mark done"
                          className="h-7 w-7 rounded border border-[var(--line-strong)] bg-[var(--surface-panel)] hover:border-[var(--accent-noca)] text-[var(--ink-secondary)] hover:text-[var(--accent-noca)] flex items-center justify-center shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
                )}
              </section>
            )}

            {/* Pinned Favorites: Top Contacts & Quick-Message Shortcuts */}
            {!homeLayout.hidden.includes('pinned') && (() => {
              const pinnedList = contacts.filter((c) => pinnedContactIds.includes(c.id));
              if (pinnedList.length === 0) return null;
              const quickAppIds = ['instagram', 'whatsapp', 'telegram', 'sms'] as const;
              const isCollapsed = homeLayout.collapsed.includes('pinned');
              return (
                <section className="space-y-3">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-semibold text-[var(--ink-primary)] flex items-center gap-2">
                        <Pin className="w-4 h-4 text-[var(--accent-noca)]" />
                        <span>Pinned Contacts &amp; Quick Messages</span>
                      </h2>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                        One-click reach out via saved apps, email, or your reusable message templates.
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setMailSubTab('apps');
                          setNav('mail');
                        }}
                        className="text-xs font-medium text-[var(--accent-noca)] hover:underline whitespace-nowrap"
                      >
                        Manage pins
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleHomeCollapse('pinned')}
                        aria-label={isCollapsed ? 'Expand Pinned Contacts' : 'Collapse Pinned Contacts'}
                        className="h-7 w-7 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center"
                      >
                        {isCollapsed ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronUp className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {!isCollapsed && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {pinnedList.map((contact) => {
                      const availableChannels = quickAppIds
                        .map((id) => ({
                          id,
                          spec: getMessagingApp(id, customApps),
                          handle: getContactHandleForApp(contact, id),
                        }))
                        .filter((ch) => Boolean(ch.handle));
                      const primaryApp = availableChannels[0]?.id ?? 'instagram';
                      return (
                        <div
                          key={contact.id}
                          className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-4 space-y-3 flex flex-col justify-between"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[var(--ink-primary)] truncate">
                                {contact.name}
                              </div>
                              <div className="text-[11px] font-mono text-[var(--ink-muted)] truncate">
                                {contact.instagram
                                  ? `@${contact.instagram}`
                                  : contact.phone || contact.email || 'Pinned contact'}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const handle = getContactHandleForApp(contact, primaryApp);
                                const draft = createSocialMessageDraft(
                                  {
                                    app: primaryApp,
                                    recipientName: contact.name,
                                    handleOrPhone: handle,
                                    text: '',
                                  },
                                  customApps
                                );
                                setPendingAppMessage(draft);
                                setMailSubTab('apps');
                                setNav('mail');
                              }}
                              className="h-7 px-2.5 rounded border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] font-medium text-[var(--ink-primary)] flex items-center gap-1 shrink-0"
                            >
                              <MessageSquare className="w-3 h-3 text-[var(--accent-noca)]" />
                              <span>Message</span>
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {messageTemplates.slice(0, 3).map((tpl) => (
                              <button
                                key={tpl.id}
                                type="button"
                                onClick={() => {
                                  const targetApp = tpl.defaultApp ?? primaryApp;
                                  const handle = getContactHandleForApp(contact, targetApp);
                                  const spec = getMessagingApp(targetApp, customApps);
                                  const draft = createSocialMessageDraft(
                                    {
                                      app: targetApp,
                                      recipientName: contact.name,
                                      handleOrPhone: handle,
                                      text: tpl.text,
                                    },
                                    customApps
                                  );
                                  void navigator.clipboard?.writeText(tpl.text);
                                  setPendingAppMessage(draft);
                                  setSavedMessages((prev) =>
                                    [draft, ...prev.filter((m) => m.id !== draft.id)].slice(0, 40)
                                  );
                                  setLatestAppLaunch({
                                    appLabel: spec.label,
                                    appUri: draft.appUri,
                                    webUrl: draft.webUrl,
                                    text: draft.text,
                                    recipient: draft.recipientName,
                                  });
                                  launchAppOrWebUri(draft.appUri, false);
                                  showToast(`Copied "${tpl.text}" & opening ${spec.label} for ${contact.name}.`);
                                }}
                                title={`Send "${tpl.text}" to ${contact.name}`}
                                className="h-7 px-2 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] whitespace-nowrap"
                              >
                                {tpl.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  )}
                </section>
              );
            })()}

            {/* Favorite Websites Quick-Launch Dock */}
            {!homeLayout.hidden.includes('websites') && (() => {
              const favSites = siteShortcuts.filter((s) => favoriteSiteIds.includes(s.id));
              const isCollapsed = homeLayout.collapsed.includes('websites');
              return (
                <section className="space-y-3">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-semibold text-[var(--ink-primary)] flex items-center gap-2">
                        <Globe className="w-4 h-4 text-[var(--accent-noca)]" />
                        <span>Favorite Websites Quick-Launch</span>
                      </h2>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                        One-click launch or search any favorite site and copy a comment to clipboard.
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setManageFavSitesOpen((v) => !v)}
                        className="text-xs font-medium text-[var(--accent-noca)] hover:underline whitespace-nowrap"
                      >
                        {manageFavSitesOpen ? 'Done' : 'Choose favorites'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleHomeCollapse('websites')}
                        aria-label={
                          isCollapsed ? 'Expand Favorite Websites' : 'Collapse Favorite Websites'
                        }
                        className="h-7 w-7 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center"
                      >
                        {isCollapsed ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronUp className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="space-y-3">
                      {manageFavSitesOpen && (
                        <div className="p-3.5 rounded-lg border border-[var(--line-hairline)] bg-[var(--surface-elevated)] space-y-2">
                          <div className="text-[11px] font-medium text-[var(--ink-secondary)]">
                            Toggle sites to pin in your Home quick-launch dock:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {siteShortcuts.map((site) => {
                              const pinned = favoriteSiteIds.includes(site.id);
                              return (
                                <button
                                  key={site.id}
                                  type="button"
                                  onClick={() => toggleFavoriteSite(site.id)}
                                  className={`h-7 px-2.5 rounded border text-[11px] font-medium transition-colors ${
                                    pinned
                                      ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                                      : 'border-[var(--line-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                                  }`}
                                >
                                  {pinned ? '★ ' : '+ '}
                                  {site.spokenName}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                        {favSites.map((site) => (
                          <div
                            key={site.id}
                            className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] hover:border-[var(--accent-noca)] rounded-lg p-3 flex flex-col justify-between gap-2 transition-colors"
                          >
                            <a
                              href={site.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-noca)] flex items-center justify-between gap-1 truncate"
                            >
                              <span className="truncate">{site.spokenName}</span>
                              <ExternalLink className="w-3 h-3 text-[var(--ink-muted)] shrink-0" />
                            </a>
                            <button
                              type="button"
                              onClick={() => setDockSiteName(site.spokenName)}
                              className={`h-6 px-2 rounded border text-[10px] font-medium transition-colors text-left truncate ${
                                dockSiteName === site.spokenName
                                  ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                                  : 'border-[var(--line-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                              }`}
                            >
                              {site.searchUrlTemplate ? 'Search + Comment' : 'Quick Launch'}
                            </button>
                          </div>
                        ))}
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const q = dockQuery.trim();
                          const comment = dockComment.trim();
                          const built = resolveSiteSearchUrl(dockSiteName, q, siteShortcuts);
                          if (comment) {
                            void navigator.clipboard?.writeText(comment);
                          }
                          openExternalAnchor(built.url);
                          const spokenSummary = [
                            `Open ${built.siteName}`,
                            q ? `and search for ${q}` : '',
                            comment ? `and comment ${comment}` : '',
                          ]
                            .filter(Boolean)
                            .join(' ');
                          setLaunchedSites((prev) =>
                            [
                              {
                                id: `web-${Date.now()}`,
                                timestamp: new Date().toISOString(),
                                spokenCommand: spokenSummary,
                                siteName: built.siteName,
                                query: q,
                                url: built.url,
                                commentText: comment || undefined,
                              },
                              ...prev,
                            ].slice(0, 20)
                          );
                          showToast(
                            comment
                              ? `Opened ${built.siteName} and copied comment "${comment}".`
                              : `Opened ${built.siteName}${q ? ` search for "${q}"` : ''}.`
                          );
                          setDockQuery('');
                          setDockComment('');
                        }}
                        className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <select
                          value={dockSiteName}
                          onChange={(e) => setDockSiteName(e.target.value)}
                          aria-label="Choose website"
                          className="sm:col-span-3 h-9 px-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-strong)] text-xs text-[var(--ink-primary)]"
                        >
                          {siteShortcuts.map((s) => (
                            <option key={s.id} value={s.spokenName}>
                              {s.spokenName}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={dockQuery}
                          onChange={(e) => setDockQuery(e.target.value)}
                          placeholder="Search query (optional, e.g. new folk songs)"
                          className="sm:col-span-4 h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
                        />
                        <input
                          type="text"
                          value={dockComment}
                          onChange={(e) => setDockComment(e.target.value)}
                          placeholder="Comment to copy (optional)"
                          className="sm:col-span-3 h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
                        />
                        <button
                          type="submit"
                          className="sm:col-span-2 h-9 px-3 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold whitespace-nowrap"
                        >
                          Go &amp; Copy
                        </button>
                      </form>
                    </div>
                  )}
                </section>
              );
            })()}

            {/* Your Custom Voice Macros Deck */}
            {!homeLayout.hidden.includes('macros') && (
            <section className="space-y-4">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
                    Your Custom Voice Macros ({customMacros.length})
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                    Speak any phrase below or click Run to execute immediately.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setNav('voice')}
                    className="text-xs font-medium text-[var(--accent-noca)] hover:underline whitespace-nowrap"
                  >
                    Create or edit macros
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleHomeCollapse('macros')}
                    aria-label={
                      homeLayout.collapsed.includes('macros')
                        ? 'Expand Custom Voice Macros'
                        : 'Collapse Custom Voice Macros'
                    }
                    className="h-7 w-7 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center"
                  >
                    {homeLayout.collapsed.includes('macros') ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronUp className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {!homeLayout.collapsed.includes('macros') && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {customMacros.map((macro) => (
                  <div
                    key={macro.id}
                    className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-mono text-[var(--accent-noca)]">
                        Say &ldquo;{macro.triggerPhrase}&rdquo;
                      </div>
                      <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                        {macro.name}
                      </h3>
                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                        {macro.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRunCustomMacro(macro)}
                      className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                      <span>Run Macro ({macro.actions.length} steps)</span>
                    </button>
                  </div>
                ))}
              </div>
              )}
            </section>
            )}

            {/* Compact Workspace Jump Rail */}
            {!homeLayout.hidden.includes('shortcuts') && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-[var(--ink-secondary)]">
                  Workspace Quick Links
                </h2>
                <button
                  type="button"
                  onClick={() => toggleHomeCollapse('shortcuts')}
                  aria-label={
                    homeLayout.collapsed.includes('shortcuts')
                      ? 'Expand Workspace Quick Links'
                      : 'Collapse Workspace Quick Links'
                  }
                  className="h-7 w-7 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center"
                >
                  {homeLayout.collapsed.includes('shortcuts') ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              {!homeLayout.collapsed.includes('shortcuts') && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Skydive Screen Hub', desc: 'Screen watch & Python/PS1/Shell scripts', target: 'skydive' as const },
                  { label: 'Messages & Mail', desc: 'Instagram, WhatsApp, SMS & email handoff', target: 'mail' as const },
                  { label: 'Local Kaggle Vault', desc: `${datasets.length} datasets · ${formatBytes(datasets.reduce((s, d) => s + d.sizeBytes, 0))}`, target: 'vault' as const },
                  { label: 'Autonomous Rules', desc: `${rules.filter((r) => r.enabled).length} rules active offline`, target: 'autonomous' as const },
                ].map((tile) => (
                  <button
                    key={tile.label}
                    type="button"
                    onClick={() => setNav(tile.target)}
                    className="text-left bg-[var(--surface-panel)] border border-[var(--line-hairline)] hover:border-[var(--accent-noca)] rounded-lg p-4 transition-colors flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[var(--ink-primary)]">{tile.label}</div>
                      <div className="text-xs text-[var(--ink-secondary)] mt-0.5">{tile.desc}</div>
                    </div>
                    <span className="text-xs text-[var(--accent-noca)] flex items-center gap-1 font-medium">
                      Open <ArrowRight className="w-3 h-3" />
                    </span>
                  </button>
                ))}
              </div>
              )}
            </section>
            )}
            {/* Skynoca Updated Specialties */}
            {!homeLayout.hidden.includes('specialties') && (
              <section className="space-y-3">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
                      Updated App Specialties
                    </h2>
                    <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                      Offline-first browser superpowers and voice workflows running with zero API keys or LLMs.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setRequestedToolTab({ tab: 'web-lab', nonce: Date.now() });
                        setNav('tools');
                      }}
                      className="text-xs font-medium text-[var(--accent-noca)] hover:underline whitespace-nowrap"
                    >
                      Open Web Specialties Lab
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleHomeCollapse('specialties')}
                      aria-label={
                        homeLayout.collapsed.includes('specialties')
                          ? 'Expand App Specialties'
                          : 'Collapse App Specialties'
                      }
                      className="h-7 w-7 rounded border border-[var(--line-hairline)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center"
                    >
                      {homeLayout.collapsed.includes('specialties') ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronUp className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {!homeLayout.collapsed.includes('specialties') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {[
                      {
                        title: 'Hands-Free Direct App Texting',
                        desc: 'Say "Open Instagram and text someone in the messages" -> Skynoca opens DM inbox, asks aloud, auto-rearms mic, and dispatches directly.',
                        actionLabel: 'Open Messages Hub',
                        onClick: () => {
                          setMailSubTab('apps');
                          setNav('mail');
                        },
                      },
                      {
                        title: 'Web Search & Comment Launch',
                        desc: 'Speak any site (YouTube, Reddit, Instagram, or custom URLs) with a search query and comment copied straight to your clipboard.',
                        actionLabel: 'Try Voice Studio',
                        onClick: () => setNav('voice'),
                      },
                      {
                        title: 'Desktop Auto-Send Helpers (--autosend)',
                        desc: 'Download zero-key Python, PowerShell, or Shell helpers to open chats, paste messages, and press Enter locally.',
                        actionLabel: 'Open Skydive Scripts',
                        onClick: () => setNav('skydive'),
                      },
                      {
                        title: 'Web Specialties Lab & Recorder',
                        desc: 'Read OS clipboard to Vault, record offline audio voice memos, sample screen colors via EyeDropper, and lock IndexedDB persistence.',
                        actionLabel: 'Open Web Specialties',
                        onClick: () => {
                          setRequestedToolTab({ tab: 'web-lab', nonce: Date.now() });
                          setNav('tools');
                        },
                      },
                      {
                        title: 'Interactive Vault CSV Editor',
                        desc: 'Sort, filter, edit CSV cells inline, verify SHA-256 checksums, and search columns instantly via Ctrl+K.',
                        actionLabel: 'Open Kaggle Vault',
                        onClick: () => setNav('vault'),
                      },
                      {
                        title: 'Wake Lock, Fullscreen & Tab Sync',
                        desc: 'Prevent display sleep, toggle fullscreen by voice, sync macros across open tabs, and launch via Clipboard Paste & Run.',
                        actionLabel: isWakeLockSupported()
                          ? wakeLockEnabled
                            ? 'Release Wake Lock'
                            : 'Keep Screen Awake'
                          : 'Toggle Fullscreen',
                        onClick: () => {
                          if (isWakeLockSupported()) {
                            setWakeLockEnabled((v) => !v);
                          } else {
                            void toggleDocumentFullscreen();
                          }
                        },
                      },
                    ].map((item) => (
                      <div
                        key={item.title}
                        className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                            {item.title}
                          </h3>
                          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={item.onClick}
                          className="self-start text-xs font-medium text-[var(--accent-noca)] hover:underline flex items-center gap-1"
                        >
                          <span>{item.actionLabel}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {nav === 'voice' && (
          <VoicePanel
            listening={listening}
            continuousMode={continuousMode}
            speechSupported={speechSupported}
            speechLang={speechLang}
            onChangeSpeechLang={(lang) => {
              setSpeechLang(lang);
              showToast(`Voice language set to ${lang}.`);
            }}
            speechVoiceURI={speechVoiceURI}
            onChangeSpeechVoiceURI={(uri) => {
              setSpeechVoiceURI(uri);
              showToast(uri ? 'Updated local TTS voice.' : 'Reset TTS voice to browser default.');
            }}
            liveTranscript={liveTranscript}
            speakReplies={speakReplies}
            onToggleListen={handleToggleListen}
            onToggleContinuous={() => setContinuousMode((v) => !v)}
            onToggleSpeakReplies={() => setSpeakReplies((v) => !v)}
            onSubmitCommand={handleExecuteVoiceCommand}
            customMacros={customMacros}
            onSaveCustomMacro={handleSaveCustomMacro}
            onDeleteCustomMacro={(id) =>
              setCustomMacros((prev) => prev.filter((m) => m.id !== id))
            }
            onRunCustomMacro={handleRunCustomMacro}
            history={voiceHistory}
            launchedSites={launchedSites}
            annotations={annotations}
            shortcuts={siteShortcuts}
            onAddShortcut={handleAddShortcut}
            onUpdateShortcut={handleUpdateShortcut}
            onDeleteShortcut={handleDeleteShortcut}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            contacts={contacts}
            customApps={customApps}
            messageTemplates={messageTemplates}
            pendingMacroSeed={pendingMacroSeed}
            onConsumeMacroSeed={() => setPendingMacroSeed(null)}
          />
        )}

        {nav === 'skydive' && (
          <SkydivePanel
            screenActive={screenActive}
            screenStream={screenStream}
            lastCapturedUrl={lastCapturedUrl}
            policy={sandboxPolicy}
            onTogglePolicy={(key) =>
              setSandboxPolicy((prev) => ({ ...prev, [key]: !prev[key] }))
            }
            onStartScreenShare={handleStartScreenShare}
            onStopScreenShare={handleStopScreenShare}
            onCaptureScreenFrame={handleCaptureScreenFrame}
            macros={macros}
            customMacros={customMacros}
            launchedSites={launchedSites}
            contacts={contacts}
            customApps={customApps}
            onRunMacroStep={handleRunMacroStep}
            onMacroCompleted={(macroId) =>
              setMacros((prev) =>
                prev.map((m) =>
                  m.id === macroId
                    ? { ...m, runCount: m.runCount + 1, lastRunAt: new Date().toISOString() }
                    : m
                )
              )
            }
            onAddAnnotation={(ann) => setAnnotations((prev) => [...prev, ann])}
            onDeleteAnnotation={(id) =>
              setAnnotations((prev) => prev.filter((a) => a.id !== id))
            }
            annotations={annotations}
            onClearAnnotations={() => setAnnotations([])}
            onToggleVoiceListen={handleToggleListen}
            listening={listening}
            speechSupported={speechSupported}
          />
        )}

        {nav === 'mail' && (
          <MailPanel
            draft={mailDraft}
            onUpdateDraft={(patch) => {
              if (patch.status === 'opened-in-mail') {
                setPendingMailConfirm(false);
              }
              setMailDraft((prev) => ({ ...prev, ...patch }));
            }}
            onResetDraft={() => {
              setPendingMailConfirm(false);
              setMailDraft(emptyDraft());
            }}
            onSaveDraftToVault={handleSaveDraftToVault}
            savedDrafts={savedDrafts}
            onSaveLocalDraft={(d) =>
              setSavedDrafts((prev) => [d, ...prev.filter((x) => x.id !== d.id)].slice(0, 30))
            }
            onLoadLocalDraft={(d) => {
              setPendingMailConfirm(false);
              setMailDraft({ ...d });
            }}
            onDeleteLocalDraft={(id) =>
              setSavedDrafts((prev) => prev.filter((d) => d.id !== id))
            }
            contacts={contacts}
            onAddContact={handleAddContact}
            onUpdateContact={handleUpdateContact}
            onDeleteContact={handleDeleteContact}
            onAddOrUpdateContact={(c) => {
              setContacts((prev) => {
                if (c.id && prev.some((item) => item.id === c.id)) {
                  return prev.map((item) =>
                    item.id === c.id ? { ...item, ...c, id: item.id } : item
                  );
                }
                const byName = prev.find(
                  (item) => item.name.toLowerCase() === c.name.toLowerCase()
                );
                if (byName) {
                  return prev.map((item) =>
                    item.id === byName.id ? { ...item, ...c, id: item.id } : item
                  );
                }
                return [
                  ...prev,
                  {
                    id: `contact-${Date.now()}`,
                    name: c.name,
                    email: c.email,
                    phone: c.phone,
                    instagram: c.instagram,
                    telegram: c.telegram,
                    messenger: c.messenger,
                    discord: c.discord,
                  },
                ];
              });
            }}
            onToggleVoiceListen={handleToggleListen}
            listening={listening}
            speechSupported={speechSupported}
            allowMailHandoff={sandboxPolicy.allowMailHandoff}
            pendingVoiceConfirm={pendingMailConfirm}
            onConfirmSend={handleConfirmPendingMail}
            onCancelPending={handleCancelPendingMail}
            activeTab={mailSubTab}
            onChangeTab={setMailSubTab}
            savedMessages={savedMessages}
            onSaveMessage={(msg) =>
              setSavedMessages((prev) => [msg, ...prev.filter((m) => m.id !== msg.id)].slice(0, 40))
            }
            onDeleteMessage={(id) =>
              setSavedMessages((prev) => prev.filter((m) => m.id !== id))
            }
            onImportContacts={(incoming: ImportedContactDraft[]) => {
              const res = mergeImportedContacts(contactsRef.current, incoming);
              setContacts(res.merged);
              showToast(`Imported ${res.added + res.updated} contacts (${res.added} new, ${res.updated} updated).`);
              return { added: res.added, updated: res.updated };
            }}
            pinnedContactIds={pinnedContactIds}
            onTogglePinContact={(id) =>
              setPinnedContactIds((prev) =>
                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 12)
              )
            }
            messageTemplates={messageTemplates}
            onSaveTemplate={(tpl) =>
              setMessageTemplates((prev) => [tpl, ...prev.filter((t) => t.id !== tpl.id)].slice(0, 40))
            }
            onDeleteTemplate={(id) =>
              setMessageTemplates((prev) => prev.filter((t) => t.id !== id))
            }
            customApps={customApps}
            onAddCustomApp={(app) => setCustomApps((prev) => [...prev, app])}
            onDeleteCustomApp={(id) =>
              setCustomApps((prev) => prev.filter((a) => a.id !== id))
            }
            pendingAppMessage={pendingAppMessage}
            onConfirmPendingAppMessage={(override) => {
              const base = pendingAppMessageRef.current;
              if (!base) return;
              const merged = createSocialMessageDraft(
                {
                  app: override?.app ?? base.app,
                  recipientName: override?.recipientName ?? base.recipientName,
                  handleOrPhone: override?.handleOrPhone ?? base.handleOrPhone,
                  text: override?.text ?? base.text,
                },
                customAppsRef.current
              );
              if (merged.text) void navigator.clipboard?.writeText(merged.text);
              launchAppOrWebUri(merged.appUri, false);
              setSavedMessages((prev) =>
                [{ ...merged, status: 'copied-and-opened' as const }, ...prev.filter((m) => m.id !== base.id)].slice(0, 40)
              );
              setPendingAppMessage(null);
              const spec = getMessagingApp(merged.app, customAppsRef.current);
              showToast(
                spec.supportsPrefillText
                  ? `Opened ${spec.label} app for ${merged.recipientName} with message ready.`
                  : `Opened ${spec.label} app — text copied, press Paste & Send.`
              );
            }}
            onCancelPendingAppMessage={() => setPendingAppMessage(null)}
          />
        )}

        {nav === 'vault' && (
          <VaultPanel
            datasets={datasets}
            onImportFiles={handleImportFiles}
            onCreateDataset={handleCreateVaultDataset}
            onUpdateDatasetContent={handleUpdateDatasetContent}
            onDuplicateDataset={handleDuplicateDataset}
            onDeleteDataset={handleDeleteDataset}
            onCleanCsvDataset={handleCleanCsvDataset}
            onOpenFolderPicker={handleOpenFolderPicker}
            allowLocalFileBridge={sandboxPolicy.allowLocalFileBridge}
            externalSelectedId={vaultFocusId}
          />
        )}

        {nav === 'tools' && (
          <ToolsPanel
            onSaveOutputToVault={handleSaveToolOutput}
            datasets={datasets}
            onOpenFolderPicker={handleOpenFolderPicker}
            requestedTab={requestedToolTab}
          />
        )}

        {nav === 'autonomous' && (
          <AutonomousPanel
            autonomousEnabled={autonomousEnabled}
            onToggleAutonomous={() => setAutonomousEnabled((v) => !v)}
            rules={rules}
            onToggleRule={(ruleId) =>
              setRules((prev) =>
                prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r))
              )
            }
            onUpdateRuleInterval={(ruleId, intervalSeconds) =>
              setRules((prev) =>
                prev.map((r) => (r.id === ruleId ? { ...r, intervalSeconds } : r))
              )
            }
            onRunRuleNow={executeRule}
            onRunAllEnabled={handleRunAllEnabled}
            logs={logs}
            onClearLogs={() => {
              setLogs([]);
              showToast('Cleared autonomous execution ledger display.');
            }}
          />
        )}

        {nav === 'timers' && (
          <RemindersPanel
            reminders={reminders}
            onAddTimer={(durationSec, label) => {
              const item: LocalReminder = {
                id: `rem-${Date.now()}`,
                kind: 'timer',
                label,
                durationSec,
                targetAt: new Date(Date.now() + durationSec * 1000).toISOString(),
                completed: false,
                notified: false,
                createdAt: new Date().toISOString(),
              };
              setReminders((prev) => [item, ...prev]);
              showToast(`Started timer: ${label}.`);
            }}
            onAddReminder={(targetAt, label) => {
              const item: LocalReminder = {
                id: `rem-${Date.now()}`,
                kind: 'reminder',
                label,
                targetAt,
                completed: false,
                notified: false,
                createdAt: new Date().toISOString(),
              };
              setReminders((prev) => [item, ...prev]);
              showToast(`Scheduled reminder: ${label}.`);
            }}
            onCompleteReminder={(id) =>
              setReminders((prev) =>
                prev.map((r) => (r.id === id ? { ...r, completed: true } : r))
              )
            }
            onSnoozeReminder={(id, mins) =>
              setReminders((prev) =>
                prev.map((r) =>
                  r.id === id
                    ? {
                        ...r,
                        targetAt: new Date(Date.now() + mins * 60 * 1000).toISOString(),
                        notified: false,
                        completed: false,
                      }
                    : r
                )
              )
            }
            onDeleteReminder={(id) =>
              setReminders((prev) => prev.filter((r) => r.id !== id))
            }
            onClearCompleted={() =>
              setReminders((prev) => prev.filter((r) => !r.completed))
            }
            onToggleVoiceListen={handleToggleListen}
            listening={listening}
            speechSupported={speechSupported}
          />
        )}

        {nav === 'collections' && <CollectionsView />}
      </main>

      <footer className="border-t border-[var(--line-hairline)] py-6 mt-8">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Skynoca · Calm voice-first local workstation</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setNav('collections')}
              className="hover:text-[var(--accent-noca)] underline-offset-2 hover:underline"
            >
              Reference Archive
            </button>
          </div>
          <div className="font-mono tabular-nums">
            Ctrl+K Palette · Alt+V Mic · No API keys · No local LLMs · Python / PowerShell / Shell helpers
          </div>
        </div>
      </footer>

      <QuickPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setNav}
        customMacros={customMacros}
        onRunMacro={(macro) => void handleRunCustomMacro(macro)}
        customApps={customApps}
        onLaunchApp={(appId, label, appUri, webUrl) => {
          launchAppOrWebUri(appUri, false);
          setLatestAppLaunch({ appLabel: label, appUri, webUrl });
          setMailSubTab('apps');
          showToast(`Opening ${label} (${appId})…`);
        }}
        datasets={datasets}
        onSelectDataset={(datasetId) => {
          setVaultFocusId(datasetId);
          setNav('vault');
        }}
        onStartTimer={(durationSec, label) => {
          const item: LocalReminder = {
            id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            kind: 'timer',
            label,
            durationSec,
            targetAt: new Date(Date.now() + durationSec * 1000).toISOString(),
            completed: false,
            notified: false,
            createdAt: new Date().toISOString(),
          };
          setReminders((prev) => [item, ...prev]);
          showToast(`Started timer: ${label}.`);
        }}
        onRunCommand={(cmd) => void handleExecuteVoiceCommand(cmd, 'typed')}
        onToggleVoice={handleToggleListen}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        theme={theme}
      />
    </div>
  );
}
