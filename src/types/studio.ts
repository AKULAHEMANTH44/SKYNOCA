export type NavSection = 'studio' | 'skydive' | 'voice' | 'mail' | 'vault' | 'tools' | 'autonomous' | 'timers' | 'collections';

export interface SandboxPolicy {
  allowScreenCapture: boolean;
  allowLocalFileBridge: boolean;
  allowMailHandoff: boolean;
  requireStepApproval: boolean;
  blockExternalNetwork: boolean;
}

export type MacroStepKind =
  | 'capture-screen'
  | 'audit-vault'
  | 'dedupe-csv'
  | 'export-manifest'
  | 'open-mail'
  | 'copy-digest'
  | 'log-note';

export interface MacroStep {
  id: string;
  kind: MacroStepKind;
  label: string;
  detail: string;
  targetCoord?: { x: number; y: number };
}

export interface ActionMacro {
  id: string;
  name: string;
  description: string;
  steps: MacroStep[];
  runCount: number;
  lastRunAt?: string;
}

export interface ScreenAnnotation {
  id: string;
  x: number;
  y: number;
  xPct: number;
  yPct: number;
  hex: string;
  label: string;
  createdAt: string;
}

export interface StaticCollectionItem {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  lineage: string;
  description: string;
  plateImage: string;
}

export type MessagingAppId =
  | 'instagram'
  | 'whatsapp'
  | 'telegram'
  | 'sms'
  | 'messenger'
  | 'discord'
  | 'signal'
  | 'slack'
  | 'x'
  | 'teams'
  | 'snapchat'
  | 'linkedin'
  | 'viber'
  | 'line'
  | 'skype'
  | 'facetime'
  | 'zoom'
  | 'googlechat'
  | 'reddit'
  | 'tiktok'
  | 'threads'
  | 'bluesky'
  | 'wechat'
  | 'kakaotalk'
  | (string & {});

export interface CustomInstalledApp {
  id: string;
  label: string;
  uriTemplate: string; // e.g. "element://user/{handle}" or "myapp://"
  webUrlTemplate?: string; // e.g. "https://app.element.io/#/user/{handle}"
  targetHint?: string;
}

export interface LocalContact {
  id: string;
  name: string;
  email: string;
  phone?: string;
  instagram?: string;
  telegram?: string;
  messenger?: string;
  discord?: string;
  handles?: Record<string, string>;
}

export interface SocialMessageDraft {
  id: string;
  app: MessagingAppId;
  recipientName: string;
  handleOrPhone: string;
  text: string;
  appUri: string;
  webUrl: string;
  createdAt: string;
  status: 'pending' | 'copied-and-opened' | 'script-downloaded';
}

export interface MailDraft {
  id: string;
  to: string;
  cc: string;
  subject: string;
  body: string;
  createdAt: string;
  status: 'draft' | 'opened-in-mail' | 'exported-eml';
}

export interface VoiceHistoryEntry {
  id: string;
  timestamp: string;
  transcript: string;
  actionLabel: string;
  outcome: string;
  source: 'voice' | 'typed';
  launchUrl?: string;
}

export interface LaunchedWebAction {
  id: string;
  timestamp: string;
  spokenCommand: string;
  siteName: string;
  query: string;
  url: string;
  commentText?: string;
}

export interface SiteShortcut {
  id: string;
  spokenName: string;
  url: string;
  searchUrlTemplate?: string;
}

export type CustomMacroActionKind =
  | 'open-url'
  | 'search-web'
  | 'site-search-comment'
  | 'open-app-message'
  | 'set-timer'
  | 'audit-vault'
  | 'dedupe-csv'
  | 'export-manifest'
  | 'capture-screen'
  | 'open-mail'
  | 'save-note'
  | 'navigate';

export interface CustomMacroAction {
  id: string;
  kind: CustomMacroActionKind;
  label: string;
  value: string;
}

export interface CustomVoiceMacro {
  id: string;
  name: string;
  triggerPhrase: string;
  description: string;
  actions: CustomMacroAction[];
  runCount: number;
  lastRunAt?: string;
}

export interface SpeechLanguageOption {
  code: string;
  label: string;
}

export interface MailTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
}

export interface MessageTemplate {
  id: string;
  name: string;
  text: string;
  defaultApp?: MessagingAppId;
}

export interface LocalReminder {
  id: string;
  kind: 'timer' | 'reminder';
  label: string;
  targetAt: string;
  durationSec?: number;
  completed: boolean;
  notified: boolean;
  createdAt: string;
}

export type HomeSectionId = 'specialties' | 'timers' | 'pinned' | 'websites' | 'macros' | 'shortcuts';

export interface HomeLayoutConfig {
  collapsed: HomeSectionId[];
  hidden: HomeSectionId[];
}

export interface WorkspaceBackup {
  version: 1;
  exportedAt: string;
  customMacros: CustomVoiceMacro[];
  contacts: LocalContact[];
  siteShortcuts: SiteShortcut[];
  speechLang: string;
  theme: 'dark' | 'light';
  sandboxPolicy?: SandboxPolicy;
  annotations?: ScreenAnnotation[];
  mailDrafts?: MailDraft[];
  savedMessages?: SocialMessageDraft[];
  messageTemplates?: MessageTemplate[];
  pinnedContactIds?: string[];
  favoriteSiteIds?: string[];
  homeLayout?: HomeLayoutConfig;
  customApps?: CustomInstalledApp[];
  autonomousEnabled?: boolean;
  wakePhraseEnabled?: boolean;
  wakePhrase?: string;
  reminders?: LocalReminder[];
}

export type DatasetFormat = 'csv' | 'json' | 'text' | 'image';

export interface ColumnStat {
  name: string;
  type: 'numeric' | 'string';
  nullCount: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
  stdDev?: number;
}

export interface KaggleMetadata {
  title: string;
  id: string;
  licenses: { name: string }[];
  keywords: string[];
  description: string;
  storageMode: 'local-indexeddb';
  createdAt: string;
  checksumSha256: string;
}

export interface VaultDataset {
  id: string;
  name: string;
  slug: string;
  format: DatasetFormat;
  source: 'local-import' | 'mail-draft' | 'tool-output' | 'seed-collection' | 'autonomous-job';
  sizeBytes: number;
  rowCount: number;
  columnCount: number;
  checksumSha256: string;
  createdAt: string;
  updatedAt: string;
  content: string;
  imageDataUrl?: string;
  tags: string[];
  stats: ColumnStat[];
  metadata: KaggleMetadata;
  verified: boolean;
}

export type AutonomousRuleKind =
  | 'integrity-audit'
  | 'auto-deduplicate-csv'
  | 'manifest-refresh'
  | 'statistical-digest'
  | 'vault-health-log';

export interface AutonomousRule {
  id: string;
  kind: AutonomousRuleKind;
  name: string;
  description: string;
  enabled: boolean;
  intervalSeconds: number;
  lastRunAt?: string;
  runCount: number;
}

export interface AutonomousLogEntry {
  id: string;
  timestamp: string;
  ruleId: string;
  ruleName: string;
  outcome: 'completed' | 'skipped' | 'info';
  summary: string;
  itemsProcessed: number;
  durationMs: number;
}
