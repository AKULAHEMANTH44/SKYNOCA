import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CustomInstalledApp,
  LocalContact,
  MessageTemplate,
  MessagingAppId,
  SocialMessageDraft,
} from '../types/studio';
import {
  buildSingleMessageScript,
  createSocialMessageDraft,
  getAllMessagingApps,
  getContactHandleForApp,
  getMessagingApp,
  launchAppOrWebUri,
  type MessagingAppCategory,
} from '../lib/appMessaging';
import {
  exportContactsCsv,
  exportContactsVCard,
  parseContactsFile,
  type ImportedContactDraft,
} from '../lib/contactImportExport';
import { triggerLocalDownload } from '../lib/localVault';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

const FALLBACK_TEMPLATES: MessageTemplate[] = [
  { id: 'tpl-hi', name: 'Hi', text: 'Hi!' },
  { id: 'tpl-hello', name: 'Hello', text: 'Hello!' },
  { id: 'tpl-how', name: 'Check in', text: 'How are you?' },
  { id: 'tpl-omw', name: 'On my way', text: 'On my way.' },
  { id: 'tpl-call', name: 'Call later', text: 'Call me when free.' },
  { id: 'tpl-thanks', name: 'Thanks', text: 'Thanks!' },
];

interface AppMessagesSectionProps {
  contacts: LocalContact[];
  onAddOrUpdateContact: (contact: Omit<LocalContact, 'id'> & { id?: string }) => void;
  onDeleteContact: (id: string) => void;
  onImportContacts?: (incoming: ImportedContactDraft[]) => { added: number; updated: number };
  pinnedContactIds?: string[];
  onTogglePinContact?: (id: string) => void;
  savedMessages: SocialMessageDraft[];
  onSaveMessage: (msg: SocialMessageDraft) => void;
  onDeleteMessage: (id: string) => void;
  messageTemplates?: MessageTemplate[];
  onSaveTemplate?: (tpl: MessageTemplate) => void;
  onDeleteTemplate?: (id: string) => void;
  customApps: CustomInstalledApp[];
  onAddCustomApp: (app: CustomInstalledApp) => void;
  onDeleteCustomApp: (id: string) => void;
  pendingMessage: SocialMessageDraft | null;
  onConfirmPendingMessage: (override?: Partial<SocialMessageDraft>) => void;
  onCancelPendingMessage: () => void;
}

export const AppMessagesSection: React.FC<AppMessagesSectionProps> = ({
  contacts,
  onAddOrUpdateContact,
  onDeleteContact,
  onImportContacts,
  pinnedContactIds = [],
  onTogglePinContact,
  savedMessages,
  onSaveMessage,
  onDeleteMessage,
  messageTemplates,
  onSaveTemplate,
  onDeleteTemplate,
  customApps,
  onAddCustomApp,
  onDeleteCustomApp,
  pendingMessage,
  onConfirmPendingMessage,
  onCancelPendingMessage,
}) => {
  const allApps = useMemo(() => getAllMessagingApps(customApps), [customApps]);
  const templates = messageTemplates && messageTemplates.length > 0 ? messageTemplates : FALLBACK_TEMPLATES;
  const contactFileInputRef = useRef<HTMLInputElement | null>(null);

  const [appId, setAppId] = useState<MessagingAppId>('instagram');
  const [appQuery, setAppQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MessagingAppCategory>('all');
  const [showAddApp, setShowAddApp] = useState(false);
  const [newAppName, setNewAppName] = useState('');
  const [newAppUri, setNewAppUri] = useState('');
  const [newAppWeb, setNewAppWeb] = useState('');

  const [recipientName, setRecipientName] = useState('');
  const [handleOrPhone, setHandleOrPhone] = useState('');
  const [text, setText] = useState('');
  const [feedback, setFeedback] = useState('');
  const [sideTab, setSideTab] = useState<'handles' | 'templates' | 'history'>('handles');

  // Message template creator
  const [tplName, setTplName] = useState('');
  const [tplText, setTplText] = useState('');
  const [tplDefaultApp, setTplDefaultApp] = useState<string>('');

  // Universal contact handle editor
  const [cName, setCName] = useState('');
  const [cAppId, setCAppId] = useState<MessagingAppId>('instagram');
  const [cHandle, setCHandle] = useState('');
  const [cPhone, setCPhone] = useState('');

  useEffect(() => {
    if (pendingMessage) {
      setAppId(pendingMessage.app);
      setRecipientName(pendingMessage.recipientName);
      setHandleOrPhone(pendingMessage.handleOrPhone);
      setText(pendingMessage.text);
    }
  }, [pendingMessage]);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback((cur) => (cur === msg ? '' : cur)), 3200);
  };

  const filteredApps = useMemo(() => {
    const q = appQuery.trim().toLowerCase();
    return allApps.filter((app) => {
      const catOk = categoryFilter === 'all' || app.category === categoryFilter;
      const qOk =
        !q ||
        app.label.toLowerCase().includes(q) ||
        app.aliases.some((a) => a.includes(q));
      return catOk && qOk;
    });
  }, [allApps, appQuery, categoryFilter]);

  const activeSpec = getMessagingApp(appId, customApps);

  const buildCurrentDraft = (): SocialMessageDraft =>
    createSocialMessageDraft(
      {
        app: appId,
        recipientName: recipientName || handleOrPhone || 'Recipient',
        handleOrPhone,
        text,
      },
      customApps
    );

  const handleCopyText = (content: string) => {
    if (!content.trim()) {
      flash('Enter a message first.');
      return;
    }
    void navigator.clipboard?.writeText(content);
    flash('Copied message text to clipboard — press Paste in the app.');
  };

  const handleOpenInstalledApp = (targetDraft?: SocialMessageDraft) => {
    const draft = targetDraft ?? buildCurrentDraft();
    const spec = getMessagingApp(draft.app, customApps);
    if (draft.text) {
      void navigator.clipboard?.writeText(draft.text);
    }
    const launched = launchAppOrWebUri(draft.appUri, false);
    const updated: SocialMessageDraft = { ...draft, status: 'copied-and-opened' };
    onSaveMessage(updated);
    if (pendingMessage) onCancelPendingMessage();
    flash(
      launched
        ? spec.supportsPrefillText
          ? `Opened ${spec.label} with your message ready.`
          : `Opened ${spec.label} — text copied, press Paste & Send.`
        : 'Could not launch app protocol here. Try Web Chat.'
    );
  };

  const handleOpenWebChat = (targetDraft?: SocialMessageDraft) => {
    const draft = targetDraft ?? buildCurrentDraft();
    const spec = getMessagingApp(draft.app, customApps);
    if (draft.text) {
      void navigator.clipboard?.writeText(draft.text);
    }
    launchAppOrWebUri(draft.webUrl, true);
    onSaveMessage({ ...draft, status: 'copied-and-opened' });
    flash(`Opened ${spec.label} web chat — message copied to clipboard.`);
  };

  const handleDownloadScript = (format: 'py' | 'ps1' | 'sh', targetDraft?: SocialMessageDraft) => {
    const draft = targetDraft ?? buildCurrentDraft();
    const spec = getMessagingApp(draft.app, customApps);
    const { filename, content, mime } = buildSingleMessageScript(draft, format, customApps);
    triggerLocalDownload(filename, content, mime);
    onSaveMessage({ ...draft, status: 'script-downloaded' });
    flash(`Downloaded ${filename} — run it locally to open ${spec.label}.`);
  };

  const handleAddCustomAppSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newAppName.trim();
    const uriTemplate = newAppUri.trim();
    if (!label || !uriTemplate) {
      flash('Enter both an app name and its URI scheme (e.g. element://).');
      return;
    }
    const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || `app-${Date.now()}`;
    const created: CustomInstalledApp = {
      id: `${id}-${Date.now().toString(36).slice(-3)}`,
      label,
      uriTemplate: uriTemplate.includes(':') ? uriTemplate : `${uriTemplate}://`,
      webUrlTemplate: newAppWeb.trim() || undefined,
    };
    onAddCustomApp(created);
    setAppId(`custom-${created.id}`);
    setNewAppName('');
    setNewAppUri('');
    setNewAppWeb('');
    setShowAddApp(false);
    flash(`Added ${label} — you can now say "Open ${label} and message…" by voice.`);
  };

  const handlePickContact = (contact: LocalContact) => {
    setRecipientName(contact.name);
    setHandleOrPhone(getContactHandleForApp(contact, appId));
  };

  const handleSaveContactHandle = (e: React.FormEvent) => {
    e.preventDefault();
    const name = cName.trim();
    const val = cHandle.trim();
    const phone = cPhone.trim();
    if (!name || (!val && !phone)) {
      flash('Enter a contact name and a handle or phone number.');
      return;
    }
    const existing = contacts.find((c) => c.name.toLowerCase() === name.toLowerCase());
    const nextHandles: Record<string, string> = { ...(existing?.handles ?? {}) };
    if (val) nextHandles[cAppId] = val.replace(/^@+/, '');

    onAddOrUpdateContact({
      id: existing?.id,
      name,
      email: existing?.email ?? '',
      phone: phone || existing?.phone,
      instagram: cAppId === 'instagram' && val ? val.replace(/^@+/, '') : existing?.instagram,
      telegram: cAppId === 'telegram' && val ? val.replace(/^@+/, '') : existing?.telegram,
      messenger: cAppId === 'messenger' && val ? val.replace(/^@+/, '') : existing?.messenger,
      discord: cAppId === 'discord' && val ? val.replace(/^@+/, '') : existing?.discord,
      handles: nextHandles,
    });
    setCHandle('');
    setCPhone('');
    flash(`Saved ${getMessagingApp(cAppId, customApps).label} handle for ${name}.`);
  };

  const handleSaveNewTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const name = tplName.trim();
    const body = tplText.trim();
    if (!name || !body) {
      flash('Enter both a template name and message text.');
      return;
    }
    const created: MessageTemplate = {
      id: `mtpl-${Date.now()}`,
      name,
      text: body,
      defaultApp: tplDefaultApp || undefined,
    };
    onSaveTemplate?.(created);
    setTplName('');
    setTplText('');
    setTplDefaultApp('');
    flash(`Saved template "${name}".`);
  };

  const handleImportContactFile = async (file: File) => {
    try {
      const content = await file.text();
      const parsed = parseContactsFile(file.name, content);
      if (parsed.length === 0) {
        flash('No contacts found in that file. Use a .csv with name/email/phone headers or a .vcf vCard.');
        return;
      }
      if (onImportContacts) {
        const res = onImportContacts(parsed);
        flash(`Imported ${res.added + res.updated} contacts (${res.added} new, ${res.updated} updated).`);
      } else {
        parsed.forEach((p) => onAddOrUpdateContact(p));
        flash(`Imported ${parsed.length} contacts.`);
      }
    } catch {
      flash('Could not read that contact file.');
    }
  };

  const liveDraft = buildCurrentDraft();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-5">
        {pendingMessage && (
          <div
            role="region"
            aria-label="Pending voice app message"
            className="rounded-lg border border-[var(--accent-noca)]/50 bg-[var(--accent-noca-soft)] p-4 flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-mono text-[var(--accent-noca)]">
                  Voice Message Ready · {getMessagingApp(pendingMessage.app, customApps).label}
                </div>
                <p className="text-sm text-[var(--ink-primary)]">
                  To <span className="font-semibold">{pendingMessage.recipientName}</span>
                  {handleOrPhone ? (
                    <span className="font-mono text-xs text-[var(--ink-secondary)]">
                      {' '}
                      ({handleOrPhone})
                    </span>
                  ) : null}
                  {text ? (
                    <>
                      : <span className="font-medium">&ldquo;{text}&rdquo;</span>
                    </>
                  ) : null}
                </p>
                <p className="text-[11px] text-[var(--ink-secondary)]">
                  {getMessagingApp(pendingMessage.app, customApps).installHint} Say &ldquo;Open
                  app&rdquo; to launch or &ldquo;Cancel message&rdquo; to discard.
                </p>
              </div>
              <button
                type="button"
                onClick={onCancelPendingMessage}
                aria-label="Cancel pending message"
                className="p-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onConfirmPendingMessage({
                    app: appId,
                    recipientName,
                    handleOrPhone,
                    text,
                  })
                }
                className="h-9 px-4 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Copy &amp; Open {getMessagingApp(pendingMessage.app, customApps).label}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenWebChat(liveDraft)}
                className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-panel)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Web Chat</span>
              </button>
            </div>
          </div>
        )}

        {/* All Apps Picker + Search + Custom App Adder */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[var(--ink-secondary)]">
              All Installed Apps ({allApps.length})
            </span>
            <button
              type="button"
              onClick={() => setShowAddApp((v) => !v)}
              className="h-7 px-2.5 rounded border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] font-medium text-[var(--ink-primary)] flex items-center gap-1"
            >
              <Plus className="w-3 h-3 text-[var(--accent-noca)]" />
              <span>{showAddApp ? 'Close' : 'Add Any App'}</span>
            </button>
          </div>

          {showAddApp && (
            <form
              onSubmit={handleAddCustomAppSubmit}
              className="rounded-lg border border-[var(--accent-noca)]/40 bg-[var(--surface-canvas)] p-3.5 space-y-2.5"
            >
              <div className="text-[11px] font-mono text-[var(--accent-noca)]">
                Add any installed app for voice commands
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newAppName}
                  onChange={(e) => setNewAppName(e.target.value)}
                  placeholder="App name (e.g. Element)"
                  className="h-9 px-2.5 rounded bg-[var(--surface-panel)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
                />
                <input
                  type="text"
                  value={newAppUri}
                  onChange={(e) => setNewAppUri(e.target.value)}
                  placeholder="URI e.g. element://user/{handle}"
                  className="h-9 px-2.5 rounded bg-[var(--surface-panel)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs font-mono text-[var(--ink-primary)]"
                />
                <input
                  type="text"
                  value={newAppWeb}
                  onChange={(e) => setNewAppWeb(e.target.value)}
                  placeholder="Web fallback (optional)"
                  className="h-9 px-2.5 rounded bg-[var(--surface-panel)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs font-mono text-[var(--ink-primary)]"
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--ink-muted)]">
                <span>
                  Optional placeholders: <code>{'{handle}'}</code> and <code>{'{text}'}</code>
                </span>
                <button
                  type="submit"
                  className="h-8 px-3 rounded bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold"
                >
                  Save App
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={appQuery}
                onChange={(e) => setAppQuery(e.target.value)}
                placeholder="Search 24+ apps (Instagram, Snapchat, LinkedIn, Viber, LINE, Zoom…)"
                className="w-full h-8 pl-8 pr-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {(['all', 'social', 'chat', 'work', 'custom'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`h-8 px-2.5 rounded border text-[11px] capitalize ${
                    categoryFilter === cat
                      ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                      : 'border-[var(--line-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-1.5 max-h-[172px] overflow-y-auto pr-1">
            {filteredApps.map((app) => (
              <div key={app.id} className="relative group">
                <button
                  type="button"
                  onClick={() => setAppId(app.id)}
                  className={`w-full h-8 px-2 rounded-md border text-[11px] font-medium whitespace-nowrap truncate ${
                    appId === app.id
                      ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                      : 'border-[var(--line-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--line-strong)]'
                  }`}
                >
                  {app.shortLabel}
                </button>
                {app.isCustom && (
                  <button
                    type="button"
                    onClick={() => {
                      const rawId = app.id.replace(/^custom-/, '');
                      onDeleteCustomApp(rawId);
                      if (appId === app.id) setAppId('instagram');
                    }}
                    aria-label={`Remove ${app.label}`}
                    className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-rose-600 text-white hidden group-hover:flex items-center justify-center"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">{activeSpec.installHint}</p>
        </div>

        {/* Recipient */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5">
            <span className="text-xs text-[var(--ink-secondary)]">Recipient name</span>
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="e.g. Alex"
              className="w-full h-10 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-sm text-[var(--ink-primary)]"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs text-[var(--ink-secondary)]">{activeSpec.targetHint}</span>
            <input
              type="text"
              value={handleOrPhone}
              onChange={(e) => setHandleOrPhone(e.target.value)}
              placeholder={
                appId === 'whatsapp' || appId === 'sms' || appId === 'signal' || appId === 'viber'
                  ? '+919876543210'
                  : 'username'
              }
              className="w-full h-10 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-sm font-mono text-[var(--ink-primary)]"
            />
          </label>
        </div>

        {/* Message Text */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
            <span>Message text</span>
            <span className="font-mono tabular-nums text-[var(--ink-muted)]">
              {text.length} chars
            </span>
          </div>
          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Say "Open ${activeSpec.label} and message Alex saying hi" or type here…`}
            className="w-full rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none p-3 text-sm text-[var(--ink-primary)] leading-relaxed"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {templates.slice(0, 8).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setText(tpl.text);
                  if (tpl.defaultApp) setAppId(tpl.defaultApp);
                }}
                title={tpl.text}
                className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-primary)] whitespace-nowrap"
              >
                {tpl.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSideTab('templates')}
              className="h-7 px-2 rounded text-[11px] text-[var(--accent-noca)] hover:underline whitespace-nowrap"
            >
              + Manage templates
            </button>
          </div>
        </div>

        {/* Primary Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--line-hairline)]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleOpenInstalledApp()}
              className="h-10 px-5 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-2 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Copy &amp; Open {activeSpec.label}</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenWebChat()}
              className="h-10 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Web Chat</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyText(text)}
              className="h-10 px-3 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--line-strong)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setRecipientName('');
              setHandleOrPhone('');
              setText('');
            }}
            className="text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            Clear
          </button>
        </div>

        {/* Downloadable Local Helper Scripts */}
        <div className="pt-3 border-t border-[var(--line-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--ink-muted)]">
            Laptop helper script for this message (zero API keys):
          </span>
          <div className="flex items-center gap-1.5">
            {(['py', 'ps1', 'sh'] as const).map((ext) => (
              <button
                key={ext}
                type="button"
                onClick={() => handleDownloadScript(ext)}
                className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] text-[11px] font-mono text-[var(--ink-primary)] flex items-center gap-1"
              >
                <Download className="w-3 h-3 text-[var(--accent-noca)]" />
                <span>.{ext}</span>
              </button>
            ))}
          </div>
        </div>

        <p className="text-[11px] font-mono text-[var(--ink-muted)] break-all">
          App URI: {liveDraft.appUri}
        </p>

        {feedback && <p className="text-xs font-mono text-[var(--accent-noca)]">{feedback}</p>}
      </div>

      {/* Right Column: Universal Contact Handles & History */}
      <div className="lg:col-span-4 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden">
        <div className="grid grid-cols-3 text-xs font-medium bg-[var(--surface-elevated)] border-b border-[var(--line-hairline)]">
          {(
            [
              ['handles', `Contacts (${contacts.length})`],
              ['templates', `Templates (${templates.length})`],
              ['history', `Recent (${savedMessages.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSideTab(id)}
              className={`py-3 text-center border-b-2 transition-colors whitespace-nowrap text-[11px] ${
                sideTab === id
                  ? 'border-[var(--accent-noca)] text-[var(--ink-primary)]'
                  : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {sideTab === 'handles' && (
          <div className="p-4 space-y-4">
            <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
              Save a handle for <strong>any app</strong> or import contacts from CSV / vCard (.vcf)
              for instant voice lookup.
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={contactFileInputRef}
                type="file"
                accept=".csv,.vcf,.vcard,text/csv,text/vcard"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleImportContactFile(file);
                    e.target.value = '';
                  }
                }}
              />
              <button
                type="button"
                onClick={() => contactFileInputRef.current?.click()}
                className="h-7 px-2.5 rounded border border-[var(--line-strong)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] text-[11px] font-medium text-[var(--ink-primary)] flex items-center gap-1"
              >
                <Upload className="w-3 h-3 text-[var(--accent-noca)]" />
                <span>Import CSV / vCard</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerLocalDownload('skynoca-contacts.csv', exportContactsCsv(contacts), 'text/csv');
                  flash(`Exported ${contacts.length} contacts as CSV.`);
                }}
                className="h-7 px-2 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--line-strong)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                .csv
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerLocalDownload('skynoca-contacts.vcf', exportContactsVCard(contacts), 'text/vcard');
                  flash(`Exported ${contacts.length} contacts as vCard.`);
                }}
                className="h-7 px-2 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--line-strong)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                .vcf
              </button>
            </div>
            <form onSubmit={handleSaveContactHandle} className="space-y-2">
              <input
                type="text"
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="Contact name (e.g. Alex)"
                className="w-full h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
              />
              <select
                value={cAppId}
                onChange={(e) => setCAppId(e.target.value as MessagingAppId)}
                aria-label="Choose app for handle"
                className="w-full h-9 px-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
              >
                {allApps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={cHandle}
                onChange={(e) => setCHandle(e.target.value)}
                placeholder={`${getMessagingApp(cAppId, customApps).label} @handle / ID`}
                className="w-full h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs font-mono text-[var(--ink-primary)]"
              />
              <input
                type="text"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="Phone (optional, shared across WA/SMS/Viber)"
                className="w-full h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs font-mono text-[var(--ink-primary)]"
              />
              <button
                type="submit"
                className="w-full h-9 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                <span>Save Handle</span>
              </button>
            </form>

            <div className="divide-y divide-[var(--line-hairline)] border-t border-[var(--line-hairline)] pt-2 max-h-[300px] overflow-y-auto">
              {contacts.map((c) => {
                const summaryParts: string[] = [];
                if (c.instagram) summaryParts.push(`ig:@${c.instagram}`);
                if (c.phone) summaryParts.push(c.phone);
                if (c.telegram) summaryParts.push(`tg:@${c.telegram}`);
                Object.entries(c.handles ?? {}).forEach(([k, v]) => {
                  if (k !== 'instagram' && k !== 'telegram' && v) {
                    summaryParts.push(`${k}:${v}`);
                  }
                });
                return (
                  <div key={c.id} className="py-2.5 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        handlePickContact(c);
                        flash(`Selected ${c.name} for ${activeSpec.label}.`);
                      }}
                      className="text-left min-w-0 flex-1 space-y-0.5 hover:text-[var(--accent-noca)]"
                    >
                      <div className="text-xs font-medium text-[var(--ink-primary)] truncate">
                        {c.name}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--ink-muted)] truncate">
                        {summaryParts.length > 0 ? summaryParts.join(' · ') : c.email || 'No handles yet'}
                      </div>
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {onTogglePinContact && (
                        <button
                          type="button"
                          onClick={() => onTogglePinContact(c.id)}
                          aria-label={pinnedContactIds.includes(c.id) ? `Unpin ${c.name}` : `Pin ${c.name} to Home`}
                          title={pinnedContactIds.includes(c.id) ? 'Pinned on Home' : 'Pin to Home'}
                          className={`p-1.5 transition-colors ${
                            pinnedContactIds.includes(c.id)
                              ? 'text-[var(--accent-noca)]'
                              : 'text-[var(--ink-muted)] hover:text-[var(--accent-noca)]'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteContact(c.id)}
                        aria-label={`Remove ${c.name}`}
                        className="p-1.5 text-[var(--ink-muted)] hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {sideTab === 'templates' && (
          <div className="p-4 space-y-4">
            <form onSubmit={handleSaveNewTemplate} className="space-y-2">
              <input
                type="text"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Template name (e.g. Running late)"
                className="w-full h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
              />
              <textarea
                rows={2}
                value={tplText}
                onChange={(e) => setTplText(e.target.value)}
                placeholder="Message text to reuse…"
                className="w-full p-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
              />
              <select
                value={tplDefaultApp}
                onChange={(e) => setTplDefaultApp(e.target.value)}
                aria-label="Default app for template"
                className="w-full h-9 px-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
              >
                <option value="">Any app (keep selected)</option>
                {allApps.map((a) => (
                  <option key={a.id} value={a.id}>
                    Default: {a.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full h-9 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                <span>Save Template</span>
              </button>
            </form>

            <div className="divide-y divide-[var(--line-hairline)] border-t border-[var(--line-hairline)] pt-2 max-h-[300px] overflow-y-auto">
              {templates.map((tpl) => (
                <div key={tpl.id} className="py-2.5 flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setText(tpl.text);
                      if (tpl.defaultApp) setAppId(tpl.defaultApp);
                      flash(`Applied template "${tpl.name}".`);
                    }}
                    className="text-left min-w-0 flex-1 space-y-0.5 hover:text-[var(--accent-noca)]"
                  >
                    <div className="text-xs font-medium text-[var(--ink-primary)] truncate">
                      {tpl.name}
                      {tpl.defaultApp ? (
                        <span className="ml-1.5 text-[10px] font-mono text-[var(--accent-noca)]">
                          {getMessagingApp(tpl.defaultApp, customApps).shortLabel}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] truncate">{tpl.text}</div>
                  </button>
                  {onDeleteTemplate && (
                    <button
                      type="button"
                      onClick={() => onDeleteTemplate(tpl.id)}
                      aria-label={`Delete template ${tpl.name}`}
                      className="p-1.5 text-[var(--ink-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {sideTab === 'history' && (
          <div className="p-4 space-y-2">
            {savedMessages.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--ink-muted)] flex flex-col items-center gap-2">
                <MessageSquare className="w-5 h-5 opacity-50" />
                <span>No app messages prepared yet.</span>
              </div>
            ) : (
              <div className="divide-y divide-[var(--line-hairline)] max-h-[420px] overflow-y-auto">
                {savedMessages.map((m) => (
                  <div key={m.id} className="py-3 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAppId(m.app);
                        setRecipientName(m.recipientName);
                        setHandleOrPhone(m.handleOrPhone);
                        setText(m.text);
                        flash('Loaded message into composer.');
                      }}
                      className="text-left min-w-0 flex-1 space-y-0.5 hover:text-[var(--accent-noca)]"
                    >
                      <div className="text-[11px] font-mono text-[var(--accent-noca)]">
                        {getMessagingApp(m.app, customApps).label} · {m.recipientName}
                      </div>
                      <div className="text-xs text-[var(--ink-primary)] truncate">
                        {m.text || '(No message text)'}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--ink-muted)]">
                        {new Date(m.createdAt).toLocaleString()}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMessage(m.id)}
                      aria-label="Delete message history item"
                      className="p-1.5 text-[var(--ink-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
