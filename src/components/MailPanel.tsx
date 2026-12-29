import React, { useRef, useState } from 'react';
import type {
  CustomInstalledApp,
  LocalContact,
  MailDraft,
  MailTemplate,
  MessageTemplate,
  SocialMessageDraft,
} from '../types/studio';
import {
  buildEmlContent,
  buildMailtoHref,
  openMailtoLink,
} from '../lib/voiceEngine';
import {
  exportContactsCsv,
  parseContactsFile,
  type ImportedContactDraft,
} from '../lib/contactImportExport';
import { triggerLocalDownload } from '../lib/localVault';
import { AppMessagesSection } from './AppMessagesSection';
import {
  Check,
  Copy,
  Download,
  FileText,
  History,
  Mail,
  Mic,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

const DEFAULT_TEMPLATES: MailTemplate[] = [
  {
    id: 'tpl-status',
    name: 'Quick Status Update',
    subject: 'Status update',
    body: 'Hi,\n\nSharing a brief update on progress today:\n- Completed:\n- Next step:\n- Blockers: None\n\nBest,',
  },
  {
    id: 'tpl-followup',
    name: 'Meeting Follow-Up',
    subject: 'Follow-up & next steps',
    body: 'Hi,\n\nThanks for speaking earlier. Here is a quick recap of our action items:\n1. \n2. \n\nLet me know if anything needs adjusting.',
  },
  {
    id: 'tpl-dataset',
    name: 'Dataset Summary',
    subject: 'Local dataset ready',
    body: 'Hi,\n\nThe local dataset has been audited and verified with SHA-256 checksums. Let me know when you are ready to review the exported CSV/JSON bundle.\n\nRegards,',
  },
  {
    id: 'tpl-quick',
    name: 'Brief Note',
    subject: 'Quick note',
    body: 'Hi,\n\nSending you a quick note — please let me know when you have a moment to catch up.\n\nThanks,',
  },
];

interface MailPanelProps {
  draft: MailDraft;
  onUpdateDraft: (patch: Partial<MailDraft>) => void;
  onResetDraft: () => void;
  onSaveDraftToVault: (draft: MailDraft) => Promise<void>;
  savedDrafts: MailDraft[];
  onSaveLocalDraft: (draft: MailDraft) => void;
  onLoadLocalDraft: (draft: MailDraft) => void;
  onDeleteLocalDraft: (id: string) => void;
  contacts: LocalContact[];
  onAddContact: (name: string, email: string) => void;
  onUpdateContact: (id: string, name: string, email: string) => void;
  onDeleteContact: (id: string) => void;
  onToggleVoiceListen: () => void;
  listening: boolean;
  speechSupported: boolean;
  allowMailHandoff?: boolean;
  pendingVoiceConfirm?: boolean;
  onConfirmSend?: () => void;
  onCancelPending?: () => void;
  activeTab?: 'apps' | 'email';
  onChangeTab?: (tab: 'apps' | 'email') => void;
  onAddOrUpdateContact?: (contact: Omit<LocalContact, 'id'> & { id?: string }) => void;
  onImportContacts?: (incoming: ImportedContactDraft[]) => { added: number; updated: number };
  pinnedContactIds?: string[];
  onTogglePinContact?: (id: string) => void;
  savedMessages?: SocialMessageDraft[];
  onSaveMessage?: (msg: SocialMessageDraft) => void;
  onDeleteMessage?: (id: string) => void;
  messageTemplates?: MessageTemplate[];
  onSaveTemplate?: (tpl: MessageTemplate) => void;
  onDeleteTemplate?: (id: string) => void;
  customApps?: CustomInstalledApp[];
  onAddCustomApp?: (app: CustomInstalledApp) => void;
  onDeleteCustomApp?: (id: string) => void;
  pendingAppMessage?: SocialMessageDraft | null;
  onConfirmPendingAppMessage?: (override?: Partial<SocialMessageDraft>) => void;
  onCancelPendingAppMessage?: () => void;
}

export const MailPanel: React.FC<MailPanelProps> = ({
  draft,
  onUpdateDraft,
  onResetDraft,
  onSaveDraftToVault,
  savedDrafts,
  onSaveLocalDraft,
  onLoadLocalDraft,
  onDeleteLocalDraft,
  contacts,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  onToggleVoiceListen,
  listening,
  speechSupported,
  allowMailHandoff = true,
  pendingVoiceConfirm = false,
  onConfirmSend,
  onCancelPending,
  activeTab,
  onChangeTab,
  onAddOrUpdateContact,
  onImportContacts,
  pinnedContactIds = [],
  onTogglePinContact,
  savedMessages = [],
  onSaveMessage,
  onDeleteMessage,
  messageTemplates,
  onSaveTemplate,
  onDeleteTemplate,
  customApps = [],
  onAddCustomApp,
  onDeleteCustomApp,
  pendingAppMessage = null,
  onConfirmPendingAppMessage,
  onCancelPendingAppMessage,
}) => {
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [sideTab, setSideTab] = useState<'contacts' | 'templates' | 'drafts'>('contacts');
  const [internalTab, setInternalTab] = useState<'apps' | 'email'>('apps');
  const emailImportRef = useRef<HTMLInputElement | null>(null);
  const currentTab = activeTab ?? internalTab;
  const setCurrentTab = (t: 'apps' | 'email') => {
    if (onChangeTab) onChangeTab(t);
    else setInternalTab(t);
  };

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((cur) => (cur === msg ? '' : cur)), 2800);
  };

  const canSend = draft.to.trim().length > 3 && draft.to.includes('@');
  const mailtoPreview = canSend ? buildMailtoHref(draft) : '';

  const handleOpenMailClient = () => {
    if (!allowMailHandoff) {
      flash('Mail handoff is paused by your Noca Sandbox Policy (enable it in Skydive Hub).');
      return;
    }
    if (!canSend) {
      flash('Enter a valid recipient email address first.');
      return;
    }
    openMailtoLink(buildMailtoHref(draft));
    onUpdateDraft({ status: 'opened-in-mail' });
    onSaveLocalDraft({ ...draft, status: 'opened-in-mail' });
    flash('Handed draft to your computer mail app to send from your real account.');
  };

  const handleDownloadEml = () => {
    if (!canSend) {
      flash('Enter a valid recipient email address first.');
      return;
    }
    const eml = buildEmlContent(draft);
    const slug = (draft.subject || 'message')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    triggerLocalDownload(`${slug || 'email'}.eml`, eml, 'message/rfc822');
    onUpdateDraft({ status: 'exported-eml' });
    flash('Downloaded .eml draft file. Double-click it to open in Mail, Outlook, or Thunderbird.');
  };

  const handleCopyDraft = () => {
    const formatted = `To: ${draft.to}\n${draft.cc ? `Cc: ${draft.cc}\n` : ''}Subject: ${draft.subject}\n\n${draft.body}`;
    void navigator.clipboard?.writeText(formatted);
    flash('Copied full email draft to clipboard.');
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    const email = newEmail.trim().toLowerCase();
    if (!name || !email.includes('@')) {
      flash('Enter both a contact name and a valid email address.');
      return;
    }
    if (editingContactId) {
      onUpdateContact(editingContactId, name, email);
      setEditingContactId(null);
      flash(`Updated ${name} locally.`);
    } else {
      onAddContact(name, email);
      flash(`Saved ${name} locally for voice lookup.`);
    }
    setNewName('');
    setNewEmail('');
  };

  const startEditContact = (c: LocalContact) => {
    setEditingContactId(c.id);
    setNewName(c.name);
    setNewEmail(c.email);
  };

  const cancelEditContact = () => {
    setEditingContactId(null);
    setNewName('');
    setNewEmail('');
  };

  return (
    <div className="space-y-8 animate-panel-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--line-hairline)] pb-6">
        <div>
          <p className="text-xs font-mono text-[var(--accent-noca)]">
            Clear Voice Commands Only · Direct Web &amp; App Messaging · Zero API Keys
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink-primary)] mt-1">
            Messages &amp; Email Hub
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-2xl mt-2">
            Give clear voice commands only — say &ldquo;Open Instagram and text Alex saying hi&rdquo;
            or &ldquo;Text Mom on WhatsApp I&apos;m home&rdquo; to copy &amp; open the chat directly,
            or download local helper scripts with zero API keys or LLMs.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleVoiceListen}
          disabled={!speechSupported}
          className={`h-9 px-4 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 ${
            listening
              ? 'bg-rose-600 text-white'
              : 'border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[var(--ink-primary)]'
          }`}
        >
          <Mic className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
          <span>{listening ? 'Stop Listening' : 'Voice Message / Mail'}</span>
        </button>
      </div>

      {/* Mode Switch: App Messages vs Email */}
      <div className="flex items-center gap-2 border-b border-[var(--line-hairline)]">
        {(
          [
            ['apps', 'App Messages (All Apps + Custom)'],
            ['email', 'Email Composer'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setCurrentTab(id)}
            className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              currentTab === id
                ? 'border-[var(--accent-noca)] text-[var(--ink-primary)]'
                : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {currentTab === 'apps' ? (
        <AppMessagesSection
          contacts={contacts}
          onAddOrUpdateContact={(c) => {
            if (onAddOrUpdateContact) {
              onAddOrUpdateContact(c);
            } else {
              onAddContact(c.name, c.email);
            }
          }}
          onDeleteContact={onDeleteContact}
          onImportContacts={onImportContacts}
          pinnedContactIds={pinnedContactIds}
          onTogglePinContact={onTogglePinContact}
          savedMessages={savedMessages}
          onSaveMessage={(msg) => onSaveMessage?.(msg)}
          onDeleteMessage={(id) => onDeleteMessage?.(id)}
          messageTemplates={messageTemplates}
          onSaveTemplate={onSaveTemplate}
          onDeleteTemplate={onDeleteTemplate}
          customApps={customApps}
          onAddCustomApp={(app) => onAddCustomApp?.(app)}
          onDeleteCustomApp={(id) => onDeleteCustomApp?.(id)}
          pendingMessage={pendingAppMessage}
          onConfirmPendingMessage={(override) => onConfirmPendingAppMessage?.(override)}
          onCancelPendingMessage={() => onCancelPendingAppMessage?.()}
        />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Composer */}
        <div className="lg:col-span-8 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-6 space-y-5">
          {!allowMailHandoff && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-[var(--ink-primary)]">
              Mail App Handoff is currently turned off in your Noca Sandbox Policy (Skydive Hub). You
              can still draft, export <span className="font-mono">.eml</span>, or save to the Vault.
            </div>
          )}

          {pendingVoiceConfirm && (
            <div
              role="region"
              aria-label="Confirm voice email send"
              className="rounded-lg border border-[var(--accent-noca)]/50 bg-[var(--accent-noca-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-mono text-[var(--accent-noca)]">
                  Voice Safety Confirmation
                </div>
                <p className="text-sm text-[var(--ink-primary)]">
                  Ready to open your mail app for{' '}
                  <span className="font-semibold break-all">{draft.to || 'recipient'}</span>
                  {draft.subject ? (
                    <>
                      {' '}
                      with subject <span className="font-medium">&ldquo;{draft.subject}&rdquo;</span>
                    </>
                  ) : null}
                  .
                </p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Say &ldquo;Confirm send&rdquo; to launch your mail app, or &ldquo;Cancel email&rdquo;
                  to hold the draft.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => (onConfirmSend ? onConfirmSend() : handleOpenMailClient())}
                  className="h-9 px-3.5 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Confirm &amp; Open Mail App</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCancelPending?.()}
                  className="h-9 px-3 rounded-md border border-[var(--line-strong)] bg-[var(--surface-panel)] text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1 whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs text-[var(--ink-secondary)]">To (recipient email)</span>
              <input
                type="email"
                value={draft.to}
                onChange={(e) => onUpdateDraft({ to: e.target.value })}
                placeholder="recipient@example.com"
                className="w-full h-10 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-sm text-[var(--ink-primary)]"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs text-[var(--ink-secondary)]">Cc (optional)</span>
              <input
                type="email"
                value={draft.cc}
                onChange={(e) => onUpdateDraft({ cc: e.target.value })}
                placeholder="cc@example.com"
                className="w-full h-10 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-sm text-[var(--ink-primary)]"
              />
            </label>
          </div>

          <label className="space-y-1.5 block">
            <span className="text-xs text-[var(--ink-secondary)]">Subject</span>
            <input
              type="text"
              value={draft.subject}
              onChange={(e) => onUpdateDraft({ subject: e.target.value })}
              placeholder="Project update"
              className="w-full h-10 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-sm text-[var(--ink-primary)]"
            />
          </label>

          <label className="space-y-1.5 block">
            <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
              <span>Message</span>
              <span className="font-mono tabular-nums text-[var(--ink-muted)]">
                {draft.body.length} chars
                {mailtoPreview ? ` · mailto ${mailtoPreview.length} B` : ''}
              </span>
            </div>
            <textarea
              rows={9}
              value={draft.body}
              onChange={(e) => onUpdateDraft({ body: e.target.value })}
              placeholder="Write your email, pick a template on the right, or dictate it with a voice command..."
              className="w-full rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none p-3 text-sm text-[var(--ink-primary)] leading-relaxed"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--line-hairline)]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenMailClient}
                className="h-10 px-5 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-2 whitespace-nowrap"
              >
                <Mail className="w-4 h-4" />
                <span>Open in Mail App</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadEml}
                className="h-10 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export .eml</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveLocalDraft({ ...draft, id: `draft-${Date.now()}`, createdAt: new Date().toISOString() });
                  setSideTab('drafts');
                  flash('Saved draft locally in your Drafts history.');
                }}
                className="h-10 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5" />
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                onClick={handleCopyDraft}
                className="h-10 px-3 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--line-strong)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
              <button
                type="button"
                onClick={() => void onSaveDraftToVault(draft)}
                className="h-10 px-3 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--line-strong)] text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1.5 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                <span>Vault</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onResetDraft}
              className="text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              Clear
            </button>
          </div>

          {feedback && (
            <p className="text-xs font-mono text-[var(--accent-noca)]">{feedback}</p>
          )}
        </div>

        {/* Right Side Panel: Contacts / Templates / Drafts */}
        <div className="lg:col-span-4 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden">
          <div className="grid grid-cols-3 text-xs font-medium bg-[var(--surface-elevated)] border-b border-[var(--line-hairline)]">
            {(
              [
                ['contacts', `Contacts (${contacts.length})`],
                ['templates', 'Templates'],
                ['drafts', `Drafts (${savedDrafts.length})`],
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

          {sideTab === 'contacts' && (
            <div className="p-4 space-y-4">
              <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
                Stored privately on device. Say &ldquo;Send email to [Name] saying…&rdquo; to
                auto-fill their address.
              </p>

              <form onSubmit={handleContactSubmit} className="space-y-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contact name (e.g. Sarah)"
                  className="w-full h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
                />
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="sarah@example.com"
                  className="w-full h-9 px-3 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-xs text-[var(--ink-primary)]"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="flex-1 h-9 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-xs font-medium text-[var(--ink-primary)] flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                    <span>{editingContactId ? 'Update Contact' : 'Add Local Contact'}</span>
                  </button>
                  {editingContactId && (
                    <button
                      type="button"
                      onClick={cancelEditContact}
                      className="h-9 px-3 rounded-md border border-[var(--line-hairline)] text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="flex items-center gap-1.5 pt-1">
                <input
                  ref={emailImportRef}
                  type="file"
                  accept=".csv,.vcf,.vcard,text/csv,text/vcard"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const content = await file.text();
                    const parsed = parseContactsFile(file.name, content);
                    if (parsed.length === 0) {
                      flash('No contacts found in file.');
                    } else if (onImportContacts) {
                      const res = onImportContacts(parsed);
                      flash(`Imported ${res.added + res.updated} contacts (${res.added} new, ${res.updated} updated).`);
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => emailImportRef.current?.click()}
                  className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-primary)] flex items-center gap-1"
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
                  className="h-7 px-2 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--line-strong)] text-[11px] text-[var(--ink-secondary)]"
                >
                  Export CSV
                </button>
              </div>

              <div className="divide-y divide-[var(--line-hairline)] border-t border-[var(--line-hairline)] pt-2 max-h-[300px] overflow-y-auto">
                {contacts.map((contact) => (
                  <div key={contact.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onUpdateDraft({ to: contact.email })}
                        className="text-left w-full hover:text-[var(--accent-noca)] transition-colors"
                      >
                        <div className="text-xs font-medium text-[var(--ink-primary)] truncate">
                          {contact.name}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--ink-muted)] truncate">
                          {contact.email}
                        </div>
                      </button>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateDraft({ cc: contact.email })}
                        title="Add to Cc"
                        className="px-1.5 py-1 text-[10px] font-mono text-[var(--ink-muted)] hover:text-[var(--accent-noca)]"
                      >
                        Cc
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditContact(contact)}
                        aria-label={`Edit ${contact.name}`}
                        className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteContact(contact.id)}
                        aria-label={`Remove ${contact.name}`}
                        className="p-1.5 text-[var(--ink-muted)] hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {sideTab === 'templates' && (
            <div className="p-4 space-y-2.5">
              <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed mb-2">
                Click any offline template to fill the subject and message body instantly.
              </p>
              {DEFAULT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onUpdateDraft({ subject: tpl.subject, body: tpl.body });
                    flash(`Applied template "${tpl.name}".`);
                  }}
                  className="w-full text-left p-3 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] transition-colors space-y-1"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                    <FileText className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                    <span>{tpl.name}</span>
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] truncate">
                    {tpl.subject}
                  </div>
                </button>
              ))}
            </div>
          )}

          {sideTab === 'drafts' && (
            <div className="p-4 space-y-2.5">
              {savedDrafts.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--ink-muted)]">
                  No saved drafts yet. Click &ldquo;Save Draft&rdquo; to keep a local copy here.
                </div>
              ) : (
                <div className="divide-y divide-[var(--line-hairline)] max-h-[380px] overflow-y-auto">
                  {savedDrafts.map((d) => (
                    <div key={d.id} className="py-3 flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadLocalDraft(d);
                          flash('Loaded saved draft into composer.');
                        }}
                        className="text-left min-w-0 flex-1 space-y-0.5 hover:text-[var(--accent-noca)]"
                      >
                        <div className="text-xs font-medium text-[var(--ink-primary)] truncate">
                          {d.subject || '(No subject)'}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--ink-muted)] truncate">
                          To: {d.to || 'unspecified'}
                        </div>
                        <div className="text-[10px] font-mono text-[var(--ink-muted)]">
                          {new Date(d.createdAt).toLocaleString()}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLocalDraft(d.id)}
                        aria-label="Delete saved draft"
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
      )}
    </div>
  );
};
