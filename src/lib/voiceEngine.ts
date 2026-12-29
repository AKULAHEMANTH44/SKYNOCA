import type {
  CustomInstalledApp,
  CustomMacroAction,
  CustomVoiceMacro,
  LocalContact,
  MailDraft,
  MessageTemplate,
  MessagingAppId,
  NavSection,
  SiteShortcut,
} from '../types/studio';
import {
  getAllMessagingApps,
  getMessagingApp,
  matchMessagingApp,
  resolveMessagingRecipient,
} from './appMessaging';

export const DEFAULT_SITE_SHORTCUTS: SiteShortcut[] = [
  {
    id: 'site-google',
    spokenName: 'Google',
    url: 'https://www.google.com',
    searchUrlTemplate: 'https://www.google.com/search?q={q}',
  },
  {
    id: 'site-youtube',
    spokenName: 'YouTube',
    url: 'https://www.youtube.com',
    searchUrlTemplate: 'https://www.youtube.com/results?search_query={q}',
  },
  {
    id: 'site-kaggle',
    spokenName: 'Kaggle',
    url: 'https://www.kaggle.com',
    searchUrlTemplate: 'https://www.kaggle.com/search?q={q}',
  },
  {
    id: 'site-gmail',
    spokenName: 'Gmail',
    url: 'https://mail.google.com',
    searchUrlTemplate: 'https://mail.google.com/mail/u/0/#search/{q}',
  },
  {
    id: 'site-github',
    spokenName: 'GitHub',
    url: 'https://github.com',
    searchUrlTemplate: 'https://github.com/search?q={q}',
  },
  {
    id: 'site-wikipedia',
    spokenName: 'Wikipedia',
    url: 'https://en.wikipedia.org',
    searchUrlTemplate: 'https://en.wikipedia.org/wiki/Special:Search?search={q}',
  },
  {
    id: 'site-nvidia',
    spokenName: 'NVIDIA',
    url: 'https://www.nvidia.com',
    searchUrlTemplate: 'https://www.nvidia.com/en-us/search/?q={q}',
  },
  {
    id: 'site-maps',
    spokenName: 'Google Maps',
    url: 'https://maps.google.com',
    searchUrlTemplate: 'https://www.google.com/maps/search/{q}',
  },
  {
    id: 'site-drive',
    spokenName: 'Google Drive',
    url: 'https://drive.google.com',
    searchUrlTemplate: 'https://drive.google.com/drive/search?q={q}',
  },
  {
    id: 'site-docs',
    spokenName: 'Google Docs',
    url: 'https://docs.google.com',
  },
  {
    id: 'site-sheets',
    spokenName: 'Google Sheets',
    url: 'https://sheets.google.com',
  },
  {
    id: 'site-calendar',
    spokenName: 'Google Calendar',
    url: 'https://calendar.google.com',
  },
  {
    id: 'site-reddit',
    spokenName: 'Reddit',
    url: 'https://www.reddit.com',
    searchUrlTemplate: 'https://www.reddit.com/search/?q={q}',
  },
  {
    id: 'site-stackoverflow',
    spokenName: 'Stack Overflow',
    url: 'https://stackoverflow.com',
    searchUrlTemplate: 'https://stackoverflow.com/search?q={q}',
  },
  {
    id: 'site-amazon',
    spokenName: 'Amazon',
    url: 'https://www.amazon.com',
    searchUrlTemplate: 'https://www.amazon.com/s?k={q}',
  },
  {
    id: 'site-linkedin',
    spokenName: 'LinkedIn',
    url: 'https://www.linkedin.com',
    searchUrlTemplate: 'https://www.linkedin.com/search/results/all/?keywords={q}',
  },
  {
    id: 'site-twitter',
    spokenName: 'X',
    url: 'https://x.com',
    searchUrlTemplate: 'https://x.com/search?q={q}',
  },
  {
    id: 'site-spotify',
    spokenName: 'Spotify',
    url: 'https://open.spotify.com',
    searchUrlTemplate: 'https://open.spotify.com/search/{q}',
  },
  {
    id: 'site-netflix',
    spokenName: 'Netflix',
    url: 'https://www.netflix.com',
    searchUrlTemplate: 'https://www.netflix.com/search?q={q}',
  },
  {
    id: 'site-news',
    spokenName: 'Google News',
    url: 'https://news.google.com',
    searchUrlTemplate: 'https://news.google.com/search?q={q}',
  },
  {
    id: 'site-instagram',
    spokenName: 'Instagram',
    url: 'https://www.instagram.com/direct/inbox/',
    searchUrlTemplate: 'https://www.instagram.com/explore/search/keyword/?q={q}',
  },
  {
    id: 'site-whatsapp',
    spokenName: 'WhatsApp',
    url: 'https://web.whatsapp.com',
  },
  {
    id: 'site-telegram',
    spokenName: 'Telegram',
    url: 'https://web.telegram.org',
  },
  {
    id: 'site-messenger',
    spokenName: 'Messenger',
    url: 'https://www.messenger.com',
  },
  {
    id: 'site-discord',
    spokenName: 'Discord',
    url: 'https://discord.com/channels/@me',
  },
  {
    id: 'site-slack',
    spokenName: 'Slack',
    url: 'https://app.slack.com/client',
  },
  {
    id: 'site-snapchat',
    spokenName: 'Snapchat',
    url: 'https://web.snapchat.com/',
  },
  {
    id: 'site-tiktok',
    spokenName: 'TikTok',
    url: 'https://www.tiktok.com/messages',
  },
  {
    id: 'site-threads',
    spokenName: 'Threads',
    url: 'https://www.threads.net/',
  },
  {
    id: 'site-bluesky',
    spokenName: 'Bluesky',
    url: 'https://bsky.app/messages',
  },
  {
    id: 'site-zoom',
    spokenName: 'Zoom',
    url: 'https://app.zoom.us/wc',
  },
  {
    id: 'site-googlechat',
    spokenName: 'Google Chat',
    url: 'https://chat.google.com/',
  },
];

export const SPEECH_LANGUAGES = [
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-IN', label: 'English (India)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'es-ES', label: 'Spanish' },
  { code: 'fr-FR', label: 'French' },
  { code: 'de-DE', label: 'German' },
  { code: 'ja-JP', label: 'Japanese' },
] as const;

export type ParsedVoiceCommand =
  | { kind: 'run-custom-macro'; macro: CustomVoiceMacro; label: string }
  | { kind: 'confirm-mail'; label: string }
  | { kind: 'cancel-mail'; label: string }
  | { kind: 'confirm-app-message'; label: string }
  | { kind: 'cancel-app-message'; label: string }
  | {
      kind: 'send-app-message';
      app: MessagingAppId;
      recipientName: string;
      handleOrPhone: string;
      text: string;
      openWeb?: boolean;
      needsRecipient?: boolean;
      label: string;
    }
  | {
      kind: 'open-app';
      app: MessagingAppId;
      appUri: string;
      webUrl: string;
      openMessages?: boolean;
      label: string;
    }
  | { kind: 'export-profile'; label: string }
  | { kind: 'open-web-specialties'; label: string }
  | { kind: 'toggle-fullscreen'; enabled?: boolean; label: string }
  | { kind: 'toggle-wakelock'; enabled: boolean; label: string }
  | { kind: 'navigate'; target: NavSection; label: string }
  | {
      kind: 'open-website';
      siteName: string;
      url: string;
      query: string;
      commentText?: string;
      label: string;
    }
  | {
      kind: 'prepare-comment';
      siteName?: string;
      url?: string;
      commentText: string;
      label: string;
    }
  | {
      kind: 'compose-email';
      to: string;
      subject: string;
      body: string;
      openMailClient: boolean;
      label: string;
    }
  | { kind: 'start-screen-share'; label: string }
  | { kind: 'stop-screen-share'; label: string }
  | { kind: 'capture-screen'; label: string }
  | { kind: 'run-macro'; query: string; label: string }
  | { kind: 'open-file'; label: string }
  | { kind: 'scan-folder'; label: string }
  | { kind: 'run-autonomous'; label: string }
  | { kind: 'toggle-autonomous'; enabled: boolean; label: string }
  | { kind: 'dedupe-vault'; label: string }
  | { kind: 'export-vault-index'; label: string }
  | { kind: 'save-note'; title: string; body: string; label: string }
  | { kind: 'hash-text'; text: string; label: string }
  | { kind: 'add-contact'; name: string; email: string; label: string }
  | { kind: 'set-timer'; durationSec: number; title: string; label: string }
  | { kind: 'set-reminder'; targetAt: string; title: string; label: string }
  | { kind: 'list-reminders'; label: string }
  | { kind: 'clear-reminders'; label: string }
  | { kind: 'read-status'; label: string }
  | { kind: 'help'; label: string }
  | { kind: 'unknown'; label: string };

/**
 * Checks whether a spoken transcript starts with or contains the wake phrase
 * (e.g. "Hey Noca"). Returns the remaining command text if triggered, or null.
 */
export function stripWakePhrase(
  rawTranscript: string,
  wakePhrase = 'hey noca'
): { triggered: boolean; command: string } {
  const cleaned = rawTranscript.trim();
  const phrase = wakePhrase.trim().toLowerCase().replace(/\s+/g, '\\s+');
  if (!phrase) return { triggered: true, command: cleaned };

  // Accept natural phonetic variants of "Hey Noca" and "Sky Nova" / "Skynoca"
  const fuzzy = phrase
    .replace(/\bhey\b/g, '(?:hey|ok|hi)')
    .replace(/noca/g, '(?:(?:sky\\s*)?(?:noca|noka|nokka|nova|no\\s*ka|nokia)|skynoca|skynova)');
  const re = new RegExp(`(?:^|\\b)(?:${fuzzy}|sky\\s*nova|skynova|skynoca)\\b[,.:!?\\s]*`, 'i');
  const match = cleaned.match(re);
  if (!match || match.index === undefined) {
    return { triggered: false, command: '' };
  }
  const remainder = cleaned.slice(match.index + match[0].length).trim();
  return { triggered: true, command: remainder };
}

function parseSpokenDurationSeconds(text: string): number | null {
  const low = text.toLowerCase();
  let total = 0;
  let matched = false;
  const regex = /(\d+(?:\.\d+)?|a|an|one|two|three|four|five|ten|fifteen|twenty|thirty|half)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/gi;
  const wordNums: Record<string, number> = {
    a: 1,
    an: 1,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    ten: 10,
    fifteen: 15,
    twenty: 20,
    thirty: 30,
    half: 0.5,
  };
  let m: RegExpExecArray | null;
  while ((m = regex.exec(low)) !== null) {
    const rawNum = m[1].toLowerCase();
    const n = wordNums[rawNum] ?? parseFloat(rawNum);
    if (!Number.isFinite(n) || n <= 0) continue;
    const unit = m[2].toLowerCase();
    if (unit.startsWith('h')) total += n * 3600;
    else if (unit.startsWith('m')) total += n * 60;
    else total += n;
    matched = true;
  }
  return matched && total > 0 ? Math.round(total) : null;
}

function parseSpokenClockTarget(text: string): Date | null {
  const m = text.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (!m) return null;
  let hour = parseInt(m[1], 10);
  const minute = m[2] ? parseInt(m[2], 10) : 0;
  const meridiem = m[3]?.toLowerCase();
  if (hour > 23 || minute > 59) return null;
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  const target = new Date();
  target.setHours(hour, minute, 0, 0);
  if (target.getTime() <= Date.now()) {
    target.setDate(target.getDate() + 1);
  }
  return target;
}

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

function resolveRecipient(raw: string, contacts: LocalContact[]): string {
  const emailMatch = raw.match(EMAIL_REGEX);
  if (emailMatch) return emailMatch[0].toLowerCase();

  // Handle spoken "at" / "dot" email dictation like "alice at gmail dot com"
  const spoken = raw
    .toLowerCase()
    .replace(/\s+at\s+/g, '@')
    .replace(/\s+dot\s+/g, '.')
    .replace(/\s+/g, '');
  const spokenMatch = spoken.match(EMAIL_REGEX);
  if (spokenMatch) return spokenMatch[0];

  const normalized = raw.trim().toLowerCase();
  const contact = contacts.find(
    (c) =>
      c.name.toLowerCase() === normalized ||
      normalized.includes(c.name.toLowerCase()) ||
      c.name.toLowerCase().includes(normalized)
  );
  return contact ? contact.email : '';
}

function cleanSpokenEmailPhrase(phrase: string): string {
  return phrase
    .replace(/\bat\b/gi, '@')
    .replace(/\bdot\b/gi, '.')
    .replace(/\s*@\s*/g, '@')
    .replace(/\s*\.\s*/g, '.')
    .trim();
}

function matchKnownSite(raw: string, shortcuts: SiteShortcut[]): SiteShortcut | undefined {
  const norm = raw.toLowerCase().replace(/\s+/g, ' ').trim();
  const aliases: Record<string, string> = {
    'you tube': 'youtube',
    'yt': 'youtube',
    'g mail': 'gmail',
    'mail google': 'gmail',
    'git hub': 'github',
    'wiki': 'wikipedia',
    'maps': 'google maps',
    'drive': 'google drive',
    'docs': 'google docs',
    'sheets': 'google sheets',
    'calendar': 'google calendar',
    'news': 'google news',
    'twitter': 'x',
    'stack overflow': 'stack overflow',
    'stackoverflow': 'stack overflow',
  };
  const resolved = aliases[norm] ?? norm;
  return shortcuts.find((s) => {
    const sLow = s.spokenName.toLowerCase();
    return resolved === sLow || norm.includes(sLow) || (resolved.length >= 3 && sLow.includes(resolved));
  });
}

function safeHttpsUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function openExternalAnchor(url: string): boolean {
  const safe = safeHttpsUrl(url);
  if (!safe) return false;
  try {
    const a = document.createElement('a');
    a.href = safe;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    return false;
  }
}

const CHAIN_START_VERB_RX =
  /^(?:open|launch|start|set|remind|timer|run|execute|go\s+to|switch\s+to|send|text|dm|message|ping|email|mail|save|create|take|capture|screenshot|export|backup|hash|checksum|read\s+status|search|find|clean|dedupe)\b/i;

export function splitVoiceChain(rawTranscript: string): string[] {
  const cleaned = rawTranscript.trim();
  if (!cleaned) return [];

  // First pass: split on explicit multi-step delimiters ("then", "and then", "after that", ";")
  const primaryParts = cleaned
    .split(/\s*(?:;+|\b(?:and\s+then|after\s+that|then)\b)\s*/i)
    .map((p) => p.trim().replace(/^[,.\s]+|[,.\s]+$/g, ''))
    .filter(Boolean);

  // Second pass: carefully split on " and <action>" when it links two independent commands
  // while preserving "open instagram and message alex hi", "open youtube and search cats",
  // and duration phrases like "5 minutes and 30 seconds".
  const out: string[] = [];
  for (const part of primaryParts) {
    const tokens = part.split(/\s+\band\b\s+/i);
    if (tokens.length === 1) {
      out.push(part);
      continue;
    }
    let buffer = tokens[0].trim();
    for (let i = 1; i < tokens.length; i++) {
      const rhs = tokens[i].trim();
      const isAppTargetBuffer =
        /^(?:open|launch|start|go\s+to)\s+(?:my\s+|the\s+)?[a-z0-9 ._+-]{2,28}(?:\s+(?:and\s+)?(?:(?:open|go\s+to|check|view|show)\s+)?(?:my\s+|the\s+)?(?:messages?|dms?|inbox|chats?|direct\s+messages?))?$/i.test(
          buffer
        );
      const isRhsInboxOrMsg =
        /^(?:(?:open|go\s+to|check|view|show)\s+(?:my\s+|the\s+)?(?:messages?|dms?|inbox|chats?|direct\s+messages?)|(?:directly\s+)?(?:message|text|dm|ping|chat|send|write)|search|find|look\s+up|play|comment|reply)\b/i.test(
          rhs
        );
      const isOpenAppMsgJoin = isAppTargetBuffer && isRhsInboxOrMsg;
      const isSendAfterTextJoin =
        /\b(?:text|message|dm|ping)\s+(?:someone|anyone|somebody|him|her|them|@[a-z0-9._-]+|[a-z]{2,20})(?:\s+(?:in|on)\s+(?:the\s+)?(?:messages?|dms?|inbox))?$/i.test(
          buffer
        ) && /^(?:send|say)\b/i.test(rhs);
      const isSearchCommentJoin =
        /(?:open|search|find|look\s+up|play)\b/i.test(buffer) &&
        /^(?:(?:post|write|leave|add)\s+(?:a\s+)?)?(?:comment|reply)\b/i.test(rhs);
      const isDurationJoin =
        /\b(?:hours?|hrs?|minutes?|mins?)\s*$/i.test(buffer) &&
        /^(?:\d+|a|an|one|two|five|ten|fifteen|twenty|thirty|half)\s*(?:minutes?|mins?|seconds?|secs?)/i.test(rhs);

      if (
        !isOpenAppMsgJoin &&
        !isSendAfterTextJoin &&
        !isSearchCommentJoin &&
        !isDurationJoin &&
        CHAIN_START_VERB_RX.test(rhs)
      ) {
        if (buffer) out.push(buffer);
        buffer = rhs;
      } else {
        buffer = `${buffer} and ${rhs}`;
      }
    }
    if (buffer) out.push(buffer);
  }

  return out.length > 0 ? out : [cleaned];
}

const GENERIC_RECIPIENT_RX =
  /^(?:someone|anyone|somebody|anybody|(?:a\s+|the\s+|my\s+)?(?:person|friend|contact|buddy|one)|them|him|her|some\s+one|someone\s+there)$/i;

export function isGenericRecipient(raw: string): boolean {
  const cleaned = raw.trim().replace(/[.!?]+$/, '');
  return !cleaned || GENERIC_RECIPIENT_RX.test(cleaned);
}

export function parseVoiceCommand(
  rawTranscript: string,
  contacts: LocalContact[],
  shortcuts: SiteShortcut[] = DEFAULT_SITE_SHORTCUTS,
  customMacros: CustomVoiceMacro[] = [],
  customApps: CustomInstalledApp[] = [],
  messageTemplates: MessageTemplate[] = []
): ParsedVoiceCommand {
  const text = rawTranscript.trim();
  const lower = text.toLowerCase().replace(/[.!?]+$/, '').trim();

  if (!text) {
    return { kind: 'unknown', label: 'Empty command' };
  }

  // Match user-named Custom Voice Macros FIRST so spoken shortcuts always win
  if (customMacros.length > 0) {
    const cleanedTrigger = lower.replace(/^(?:run|start|execute|trigger|open|do)\s+/i, '').trim();
    const matchedMacro = customMacros.find((m) => {
      const trig = m.triggerPhrase.toLowerCase().trim();
      const nameLow = m.name.toLowerCase().trim();
      return (
        (trig && (lower === trig || cleanedTrigger === trig || lower.includes(trig))) ||
        (nameLow && (lower === nameLow || cleanedTrigger === nameLow))
      );
    });
    if (matchedMacro) {
      return {
        kind: 'run-custom-macro',
        macro: matchedMacro,
        label: `Run custom macro "${matchedMacro.name}"`,
      };
    }
  }

  // Spoken app message & mail confirmation / cancellation & profile export
  if (/^(?:confirm|yes)\s+(?:message|dm|text|app)\b|^open\s+(?:the\s+)?app$/.test(lower)) {
    return { kind: 'confirm-app-message', label: 'Copy text & open installed app' };
  }
  if (/^(?:cancel|abort|discard)\s+(?:message|dm|text)\b/.test(lower)) {
    return { kind: 'cancel-app-message', label: 'Cancel pending app message' };
  }
  if (/^(?:confirm|yes)\s+(?:send|email|mail)\b|^confirm\s+send$|^send\s+it$/.test(lower)) {
    return { kind: 'confirm-mail', label: 'Confirm & open mail app' };
  }
  if (/^(?:cancel|abort|discard)\s+(?:email|mail|draft|send)\b/.test(lower)) {
    return { kind: 'cancel-mail', label: 'Cancel pending email handoff' };
  }
  if (/\b(?:export|backup|save)\s+(?:my\s+)?(?:profile|macros|settings|backup)\b/.test(lower)) {
    return { kind: 'export-profile', label: 'Export local profile backup' };
  }

  // Timers & Offline Reminders
  if (/\b(?:clear|delete|remove)\s+(?:all\s+)?(?:my\s+)?(?:timers|reminders)\b/.test(lower)) {
    return { kind: 'clear-reminders', label: 'Clear completed timers & reminders' };
  }
  if (/\b(?:list|show|view|open|my)\s+(?:all\s+)?(?:timers|reminders)\b/.test(lower)) {
    return { kind: 'list-reminders', label: 'Open offline timers & reminders' };
  }
  if (/\btimer\b/i.test(lower)) {
    const durationSec = parseSpokenDurationSeconds(text);
    if (durationSec) {
      const labelMatch = text.match(/(?:called|named|for\s+(?!\d|a\b|an\b|one\b|two\b|five\b|ten\b|fifteen\b|twenty\b|thirty\b)|label(?:ed)?)\s+(.+)$/i);
      const title = labelMatch
        ? labelMatch[1].replace(/\s*(?:timer|minutes?|mins?|seconds?|secs?|hours?|hrs?).*$/i, '').trim() || 'Voice Timer'
        : 'Voice Timer';
      return {
        kind: 'set-timer',
        durationSec,
        title: title.slice(0, 48),
        label: `Set ${durationSec >= 60 ? `${Math.round(durationSec / 60)}m` : `${durationSec}s`} timer`,
      };
    }
  }
  if (/\bremind(?:er)?\s+(?:me\b)?/i.test(lower)) {
    const durationSec = parseSpokenDurationSeconds(text);
    const clockDate = !durationSec ? parseSpokenClockTarget(text) : null;
    if (durationSec || clockDate) {
      const targetAt = durationSec
        ? new Date(Date.now() + durationSec * 1000).toISOString()
        : clockDate!.toISOString();
      const cleanedTitle = text
        .replace(/^.*?\bremind(?:er)?(?:\s+me)?\b/i, '')
        .replace(/\bin\s+(?:\d+(?:\.\d+)?|a|an|one|two|three|four|five|ten|fifteen|twenty|thirty|half)\s*(?:hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)(?:\s+and\s+(?:\d+(?:\.\d+)?)\s*(?:minutes?|mins?|seconds?|secs?))?/gi, '')
        .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/gi, '')
        .replace(/^\s*(?:to|that|about)\s+/i, '')
        .replace(/\s*(?:to|for)\s*$/i, '')
        .trim();
      const title = (cleanedTitle || 'Local Reminder').slice(0, 80);
      return {
        kind: 'set-reminder',
        targetAt,
        title,
        label: `Set reminder "${title}"`,
      };
    }
  }

  // Help
  if (/\b(help|what can you do|list commands|show commands)\b/.test(lower)) {
    return { kind: 'help', label: 'Show voice command guide' };
  }

  // Status readout
  if (/\b(read status|status report|summarize workspace|what is my status)\b/.test(lower)) {
    return { kind: 'read-status', label: 'Read local workspace status' };
  }

  // Add contact: "save contact Sarah sarah@example.com"
  const addContactMatch = text.match(
    /(?:add|save)\s+contact\s+([a-zA-Z\s]{2,30}?)\s+(?:as\s+|email\s+)?(.+)$/i
  );
  if (addContactMatch) {
    const emailCandidate = resolveRecipient(addContactMatch[2], []);
    if (emailCandidate) {
      return {
        kind: 'add-contact',
        name: addContactMatch[1].trim(),
        email: emailCandidate,
        label: `Save local contact ${addContactMatch[1].trim()}`,
      };
    }
  }

  // Dynamic app messaging across ALL 24 built-in apps + any user-added custom apps
  const allApps = getAllMessagingApps(customApps);
  const allAliases = Array.from(
    new Set(allApps.flatMap((a) => a.aliases).filter(Boolean))
  ).sort((a, b) => b.length - a.length);
  const escapeRx = (s: string) =>
    s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const appAlt = allAliases.map(escapeRx).join('|');

  const buildAppMessageResult = (
    appId: MessagingAppId,
    rawWho: string,
    rawMsg: string,
    opts?: { openWeb?: boolean }
  ): ParsedVoiceCommand => {
    const cleanedMsg = rawMsg
      .replace(/^(?:saying|that|like|as|message|text|with(?:\s+message|\s+text)?|:|,)\s+/i, '')
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .trim();
    const cleanedWho = rawWho
      .replace(/^(?:to|with|for)\s+/i, '')
      .replace(/\s+(?:on|in)\s+(?:the\s+)?(?:app|web|chat|messages?|dms?|inbox)$/i, '')
      .trim();
    const generic = isGenericRecipient(cleanedWho);
    const resolved = generic
      ? { recipientName: '', handleOrPhone: '' }
      : resolveMessagingRecipient(appId, cleanedWho, contacts);
    const spec = getMessagingApp(appId, customApps);
    const finalName = generic ? '' : resolved.recipientName || cleanedWho;
    return {
      kind: 'send-app-message',
      app: appId,
      recipientName: finalName,
      handleOrPhone: generic ? '' : resolved.handleOrPhone,
      text: cleanedMsg,
      openWeb: opts?.openWeb,
      needsRecipient: generic,
      label: finalName ? `Message ${finalName} on ${spec.label}` : `Open ${spec.label} Messages`,
    };
  };

  if (messageTemplates.length > 0) {
    const sortedTemplates = [...messageTemplates].sort((a, b) => b.name.length - a.name.length);
    const tplAlt = sortedTemplates.map((t) => escapeRx(t.name.toLowerCase())).join('|');
    if (tplAlt) {
      // Pattern T1: "send [my] <template> [template] to <who> [on <app>]"
      const sendTplMatch = text.match(
        new RegExp(
          `^(?:send|use)\\s+(?:my\\s+)?(?:the\\s+)?(${tplAlt})(?:\\s+template)?\\s+(?:to|for)\\s+(@?[a-zA-Z0-9._+ -]{1,32}?)(?:\\s+(?:on|in|via|using)\\s+(${appAlt || '[a-z0-9]+'}))?$`,
          'i'
        )
      );
      if (sendTplMatch) {
        const tplHit = sortedTemplates.find(
          (t) => t.name.toLowerCase() === sendTplMatch[1].trim().toLowerCase()
        );
        if (tplHit) {
          const matchedApp = sendTplMatch[3]
            ? matchMessagingApp(sendTplMatch[3], customApps)
            : tplHit.defaultApp
            ? getMessagingApp(tplHit.defaultApp, customApps)
            : undefined;
          return buildAppMessageResult(matchedApp?.id ?? 'instagram', sendTplMatch[2], tplHit.text);
        }
      }

      // Pattern T2: "message/text <who> [on <app>] [with] <template> template"
      const msgWithTplMatch = text.match(
        new RegExp(
          `^(?:message|text|dm|ping)\\s+(@?[a-zA-Z0-9._+-]+(?:\\s+[a-zA-Z0-9._+-]+)?)(?:\\s+(?:on|in|via|using)\\s+(${appAlt || '[a-z0-9]+'}))?\\s+(?:with\\s+|using\\s+|saying\\s+)?(?:my\\s+)?(${tplAlt})\\s+template$`,
          'i'
        )
      );
      if (msgWithTplMatch) {
        const tplHit = sortedTemplates.find(
          (t) => t.name.toLowerCase() === msgWithTplMatch[3].trim().toLowerCase()
        );
        if (tplHit) {
          const matchedApp = msgWithTplMatch[2]
            ? matchMessagingApp(msgWithTplMatch[2], customApps)
            : tplHit.defaultApp
            ? getMessagingApp(tplHit.defaultApp, customApps)
            : undefined;
          return buildAppMessageResult(matchedApp?.id ?? 'instagram', msgWithTplMatch[1], tplHit.text);
        }
      }
    }
  }

  if (appAlt) {
    const inboxClause =
      `(?:\\s+(?:and|to)\\s+(?:(?:open|go\\s+to|check|view|show)\\s+)?(?:my\\s+|the\\s+)?(?:messages?|dms?|inbox|chats?|direct\\s+messages?))?`;

    // Pattern 1-Direct: "open <app> [and open messages] and [directly] text [in the messages] saying/like <msg>"
    const openAppDirectBody = text.match(
      new RegExp(
        `^(?:open|launch|start|go\\s+to)\\s+(?:my\\s+|the\\s+)?(${appAlt})${inboxClause}\\s+(?:and|to)\\s+(?:directly\\s+)?(?:message|text|dm|send|say)(?:\\s+(?:in|on)\\s+(?:the\\s+)?(?:messages?|dms?|inbox))?\\s+(?:directly\\s+)?(?:saying|that|like|with(?:\\s+text|\\s+message)?|:|,)\\s*(.+)$`,
        'i'
      )
    );
    if (openAppDirectBody) {
      const appSpec = matchMessagingApp(openAppDirectBody[1], customApps);
      if (appSpec) {
        return buildAppMessageResult(appSpec.id, '', openAppDirectBody[2], {
          openWeb: true,
        });
      }
    }

    // Pattern 1A: "open <app> [and open messages] and message Alex [in the messages] saying hi"
    const openAppAndMsgCue = text.match(
      new RegExp(
        `^(?:open|launch|start|go\\s+to)\\s+(?:my\\s+|the\\s+)?(${appAlt})${inboxClause}\\s+(?:and|to)\\s+(?:directly\\s+)?(?:send\\s+(?:a\\s+)?(?:message|dm|text)\\s+to|message|text|dm|ping|chat\\s+with|write\\s+to)\\s+(@?[a-zA-Z0-9._+ -]{1,45}?)\\s+(?:directly\\s+)?(?:saying|that|with(?:\\s+text|\\s+message)?|:|,)\\s+(.+)$`,
        'i'
      )
    );
    if (openAppAndMsgCue) {
      const appSpec = matchMessagingApp(openAppAndMsgCue[1], customApps);
      if (appSpec) {
        return buildAppMessageResult(appSpec.id, openAppAndMsgCue[2], openAppAndMsgCue[3], {
          openWeb: true,
        });
      }
    }

    // Pattern 1B: "open <app> [and open messages] and text <who/someone> [in the messages] [like/saying <msg>]"
    const openAppAndMsgFlexible = text.match(
      new RegExp(
        `^(?:open|launch|start|go\\s+to)\\s+(?:my\\s+|the\\s+)?(${appAlt})${inboxClause}\\s+(?:and|to)\\s+(?:directly\\s+)?(?:send\\s+(?:a\\s+)?(?:message|dm|text)\\s+to|message|text|dm|ping|chat\\s+with|write\\s+to)\\s+(.+)$`,
        'i'
      )
    );
    if (openAppAndMsgFlexible) {
      const appSpec = matchMessagingApp(openAppAndMsgFlexible[1], customApps);
      if (appSpec) {
        const tail = openAppAndMsgFlexible[2]
          .replace(/^(?:to|for|directly|right\s+now)\s+/i, '')
          .replace(/\s+(?:directly|right\s+now)$/i, '')
          .trim();

        const tailNoInbox = tail
          .replace(/\s+(?:on|in)\s+(?:the\s+)?(?:app|web|chat|messages?|dms?|inbox)$/i, '')
          .trim();

        if (isGenericRecipient(tailNoInbox)) {
          return buildAppMessageResult(appSpec.id, '', '', { openWeb: true });
        }

        // Handle "text someone/him/her [in the messages] [like/saying/that] <msg>"
        const genericWithMsg = tail.match(
          /^(?:someone|anyone|somebody|anybody|him|her|them|some\s+one|(?:a|the|my)\s+(?:person|friend|contact|buddy|one))(?:\s+(?:on|in)\s+(?:the\s+)?(?:app|web|chat|messages?|dms?|inbox))?\s+(?:(?:saying|that|like|with(?:\s+text|\s+message)?|:|,)\s+)?(.+)$/i
        );
        if (genericWithMsg) {
          return buildAppMessageResult(appSpec.id, 'someone', genericWithMsg[1], {
            openWeb: true,
          });
        }

        // Check if tail starts with a known contact name or @handle followed by message text
        const sortedContacts = [...contacts].sort((a, b) => b.name.length - a.name.length);
        const contactHit = sortedContacts.find((c) => {
          const n = c.name.toLowerCase();
          const tLow = tailNoInbox.toLowerCase();
          return tLow === n || tLow.startsWith(`${n} `);
        });
        if (contactHit) {
          const rest = tailNoInbox
            .slice(contactHit.name.length)
            .replace(/^(?:on|in)\s+(?:the\s+)?(?:app|web|chat|messages?|dms?|inbox)\b/i, '')
            .replace(/^\s*(?:directly|right\s+now)\s+/i, '')
            .replace(/^\s*(?:saying|that|like|with(?:\s+text|\s+message)?|:|,)\s+/i, '')
            .trim();
          return buildAppMessageResult(appSpec.id, contactHit.name, rest, { openWeb: true });
        }

        const handleOrWordWithLike = tail.match(
          /^(@?[a-zA-Z0-9._-]+)(?:\s+(?:on|in)\s+(?:the\s+)?(?:app|web|chat|messages?|dms?|inbox))?\s+(?:like|saying|that)\s+(.+)$/i
        );
        if (handleOrWordWithLike) {
          return buildAppMessageResult(
            appSpec.id,
            handleOrWordWithLike[1],
            handleOrWordWithLike[2],
            { openWeb: true }
          );
        }

        const handleWithMsg = tailNoInbox.match(/^(@[a-zA-Z0-9._-]+)\s+(.+)$/);
        if (handleWithMsg) {
          return buildAppMessageResult(appSpec.id, handleWithMsg[1], handleWithMsg[2], {
            openWeb: true,
          });
        }
        const words = tailNoInbox.split(/\s+/);
        if (words.length >= 2 && /^(hi|hey|hello|yo|ok|good|happy|please|call|meet|see)\b/i.test(words[1])) {
          return buildAppMessageResult(appSpec.id, words[0], words.slice(1).join(' '), {
            openWeb: true,
          });
        }
        return buildAppMessageResult(appSpec.id, tailNoInbox, '', { openWeb: true });
      }
    }

    // Pattern 2: "send hi to Alex on <any app>"
    const sendTextToOnApp = text.match(
      new RegExp(
        `^(?:send|text|dm)\\s+(?!a\\s+(?:message|dm|text|mail|email)\\b|an?\\s+email\\b)(.+?)\\s+to\\s+(@?[a-zA-Z0-9._+ -]{1,32}?)\\s+(?:on|in|via|using)\\s+(${appAlt})\\b`,
        'i'
      )
    );
    if (sendTextToOnApp) {
      const appSpec = matchMessagingApp(sendTextToOnApp[3], customApps);
      if (appSpec) {
        return buildAppMessageResult(appSpec.id, sendTextToOnApp[2], sendTextToOnApp[1]);
      }
    }

    // Pattern 3: "message Alex on <any app> saying hi"
    const msgOnApp = text.match(
      new RegExp(
        `^(?:send\\s+(?:a\\s+)?(?:message|dm|text)\\s+to|message|text|dm|ping|chat\\s+with)\\s+(@?[a-zA-Z0-9._+-]+(?:\\s+[a-zA-Z0-9._+-]+)?)\\s+(?:on|in|via|using)\\s+(${appAlt})(?:\\s+(?:saying|that|like|with|text|message|:|,)\\s*|\\s+)(.+)$`,
        'i'
      )
    );
    if (msgOnApp) {
      const appSpec = matchMessagingApp(msgOnApp[2], customApps);
      if (appSpec) {
        return buildAppMessageResult(appSpec.id, msgOnApp[1], msgOnApp[3]);
      }
    }

    // Pattern 4: "message Alex on <any app>" (no body yet)
    const msgOnAppNoBody = text.match(
      new RegExp(
        `^(?:send\\s+(?:a\\s+)?(?:message|dm|text)\\s+to|message|text|dm|ping|chat\\s+with)\\s+(@?[a-zA-Z0-9._+ -]{1,32}?)\\s+(?:on|in|via|using)\\s+(${appAlt})$`,
        'i'
      )
    );
    if (msgOnAppNoBody) {
      const appSpec = matchMessagingApp(msgOnAppNoBody[2], customApps);
      if (appSpec) {
        return buildAppMessageResult(appSpec.id, msgOnAppNoBody[1], '', { openWeb: true });
      }
    }

    // Pattern 5: "<any app> Alex hi"
    const appFirst = text.match(
      new RegExp(
        `^(${appAlt})\\s+(?:dm|message|text|send)?\\s*(?:to\\s+)?(@?[a-zA-Z0-9._+-]+)\\s+(?:(?:saying|like)\\s+)?(.+)$`,
        'i'
      )
    );
    if (appFirst) {
      const appSpec = matchMessagingApp(appFirst[1], customApps);
      if (appSpec) {
        return buildAppMessageResult(appSpec.id, appFirst[2], appFirst[3]);
      }
    }

    // Pattern 6: "open <any app>" or "open <any app> and open messages" or "open <any app> messages"
    const openInstalledApp = text.match(
      new RegExp(
        `^(?:open|launch|start|go\\s+to)\\s+(?:my\\s+|the\\s+)?(${appAlt})(?:\\s+(?:app|web))?(?:(?:\\s+(?:and|to))?\\s+(?:(?:open|go\\s+to|check|view|show)\\s+)?(?:my\\s+|the\\s+)?(messages?|dms?|inbox|chats?|direct\\s+messages?))?$`,
        'i'
      )
    );
    if (openInstalledApp) {
      const appSpec = matchMessagingApp(openInstalledApp[1], customApps);
      if (appSpec) {
        const links = appSpec.buildLinks('', '');
        const hasMsgKeyword =
          Boolean(openInstalledApp[2]) || /\b(dm|messages?)\b/i.test(openInstalledApp[1]);
        return {
          kind: 'open-app',
          app: appSpec.id,
          appUri: links.appUri,
          webUrl: links.webUrl,
          openMessages: hasMsgKeyword,
          label: hasMsgKeyword ? `Open ${appSpec.label} Messages` : `Open ${appSpec.label}`,
        };
      }
    }
  }

  // Pattern 7: Generic "text/message Mom saying hi" or "text Mom" (no body yet)
  if (!/\b(mail|email|e-mail|@)\b/i.test(lower)) {
    const genericMsg = text.match(
      /^(?:text|sms|send\s+(?:a\s+)?text\s+to)\s+(?:(someone|anyone|somebody|him|her|them)(?:\s+(?:in|on)\s+(?:the\s+)?(?:messages?|dms?|inbox))?|(@?[a-zA-Z0-9._+-]+(?:\s+[a-zA-Z0-9._+-]+)?))\s+(?:saying|that|like|:|,)\s*(.+)$/i
    );
    if (genericMsg) {
      return buildAppMessageResult('sms', genericMsg[1] || genericMsg[2], genericMsg[3]);
    }
    const genericMsgNoBody = text.match(/^(?:text|sms|send\s+(?:a\s+)?text\s+to)\s+(.+)$/i);
    if (genericMsgNoBody) {
      return buildAppMessageResult('sms', genericMsgNoBody[1], '', { openWeb: false });
    }
  }

  // Send / compose / draft email (deterministic pattern extraction, zero LLM / zero API)
  if (/\b(send|write|compose|draft|open)\b.*\b(mail|email|e-mail)\b|\bemail\s+\S+/i.test(lower)) {
    const shouldLaunch = /\bsend\b/i.test(lower);
    let to = '';
    let subject = '';
    let body = '';

    const preNormalized = text.replace(
      /\b([a-zA-Z0-9._%+-]+)\s+at\s+([a-zA-Z0-9-]+)\s+dot\s+([a-zA-Z]{2,})\b/gi,
      '$1@$2.$3'
    );

    const directEmail = preNormalized.match(EMAIL_REGEX);
    if (directEmail) {
      to = directEmail[0].toLowerCase();
    } else {
      const toClause = preNormalized.match(
        /(?:email|mail|to)\s+([a-zA-Z][a-zA-Z0-9._%+@ -]{1,40}?)(?=\s+(?:subject|about|regarding|saying|message|body|with)\b|$)/i
      );
      if (toClause) {
        const cleaned = cleanSpokenEmailPhrase(toClause[1]);
        to = resolveRecipient(cleaned, contacts);
      }
    }

    const subjectMatch = preNormalized.match(
      /(?:subject|about|regarding)\s+(.+?)(?=\s+(?:message|body|saying|text)\b|$)/i
    );
    if (subjectMatch) {
      subject = subjectMatch[1].trim();
    }

    const bodyMatch = preNormalized.match(/(?:message|body|saying|text)\s+(.+)$/i);
    if (bodyMatch) {
      body = bodyMatch[1].trim();
    }

    if (!subject && body) {
      subject = body.split(/\s+/).slice(0, 5).join(' ');
    }

    return {
      kind: 'compose-email',
      to,
      subject,
      body,
      openMailClient: shouldLaunch && Boolean(to),
      label: to
        ? `${shouldLaunch ? 'Prepare & open mail to' : 'Draft mail to'} ${to}`
        : 'Open mail composer',
    };
  }

  // Save note to local Kaggle Vault
  const noteMatch = text.match(/(?:create|save|add|take)\s+(?:a\s+)?note\s+(?:called\s+|titled\s+)?(.+)$/i);
  if (noteMatch) {
    const content = noteMatch[1].trim();
    const title = `voice_note_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.txt`;
    return {
      kind: 'save-note',
      title,
      body: content,
      label: 'Save voice note to local vault',
    };
  }

  // SHA-256 hash text
  const hashMatch = text.match(/(?:hash|checksum|digest)\s+(.+)$/i);
  if (hashMatch) {
    return {
      kind: 'hash-text',
      text: hashMatch[1].trim(),
      label: 'Compute SHA-256 hash on device',
    };
  }

  // Skydive screen capture & sharing commands
  if (/\b(stop|end|close)\s+(?:screen\s*share|sharing|watching|capture|stream)\b/.test(lower)) {
    return { kind: 'stop-screen-share', label: 'Stop screen share' };
  }
  if (/\b(share|watch|stream|view|monitor)\s+(?:my\s+)?screen\b/.test(lower)) {
    return { kind: 'start-screen-share', label: 'Start live screen share' };
  }
  if (/\b(capture|screenshot|snap|grab)\s+(?:my\s+)?(?:screen|frame|window)\b/.test(lower)) {
    return { kind: 'capture-screen', label: 'Capture screen frame to vault' };
  }

  // Run macro workflow
  const macroMatch = text.match(/\b(?:run|execute)\s+(?:macro|workflow|sequence)\s+(.+)$/i);
  if (macroMatch) {
    return {
      kind: 'run-macro',
      query: macroMatch[1].trim(),
      label: `Run Skydive workflow "${macroMatch[1].trim()}"`,
    };
  }

  // Autonomous controls
  if (/\b(enable|start|turn on)\s+(?:auto|autonomous)\b/.test(lower)) {
    return { kind: 'toggle-autonomous', enabled: true, label: 'Enable autonomous engine' };
  }
  if (/\b(disable|stop|pause|turn off)\s+(?:auto|autonomous)\b/.test(lower)) {
    return { kind: 'toggle-autonomous', enabled: false, label: 'Pause autonomous engine' };
  }
  if (/\b(run|execute|start)\s+(?:all\s+)?(?:tasks|rules|audit|autonomous|cleanup|check)\b/.test(lower)) {
    return { kind: 'run-autonomous', label: 'Run enabled autonomous rules' };
  }

  // File / Vault actions
  if (/\b(scan|open)\s+(?:local\s+)?folder\b/.test(lower)) {
    return { kind: 'scan-folder', label: 'Scan local folder' };
  }
  if (/\b(open|import|upload|load)\s+(?:local\s+)?files?\b/.test(lower)) {
    return { kind: 'open-file', label: 'Open local file picker' };
  }
  if (/\b(clean|dedupe|deduplicate)\s+(?:csv|data|datasets?|vault)\b/.test(lower)) {
    return { kind: 'dedupe-vault', label: 'Deduplicate local CSV datasets' };
  }
  if (/\b(export|download)\s+(?:vault|index|manifest|kaggle)\b/.test(lower)) {
    return { kind: 'export-vault-index', label: 'Export local Kaggle vault index' };
  }

  const cleanCommentBody = (raw: string) =>
    raw
      .replace(/^(?:saying|that|as|like|with|:|,)\s+/i, '')
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .trim();

  const buildSiteSearchUrl = (siteCandidate: string, query: string): { siteName: string; url: string } => {
    const matched = matchKnownSite(siteCandidate, shortcuts);
    if (matched) {
      if (query && matched.searchUrlTemplate) {
        return {
          siteName: matched.spokenName,
          url: matched.searchUrlTemplate.replace('{q}', encodeURIComponent(query)),
        };
      }
      if (!query) {
        return { siteName: matched.spokenName, url: matched.url };
      }
      return {
        siteName: matched.spokenName,
        url: `https://www.google.com/search?q=${encodeURIComponent(`${matched.spokenName} ${query}`)}`,
      };
    }
    const combined = [siteCandidate, query].filter(Boolean).join(' ').trim();
    return {
      siteName: siteCandidate || 'Google',
      url: `https://www.google.com/search?q=${encodeURIComponent(combined)}`,
    };
  };

  // "open youtube and search for new folk songs and comment amazing song"
  const openSearchCommentMatch = text.match(
    /^(?:open|go\s+to|launch|visit)\s+([a-zA-Z0-9 .]+?)\s+(?:and\s+)?(?:search|find|look\s+up|play)\s+(?:for\s+)?(.+?)\s+(?:and|then)\s+(?:(?:post|write|leave|add)\s+(?:a\s+)?)?(?:comment|reply)\s+(.+)$/i
  );
  if (openSearchCommentMatch) {
    const siteCandidate = openSearchCommentMatch[1].trim();
    const query = openSearchCommentMatch[2].trim();
    const commentText = cleanCommentBody(openSearchCommentMatch[3]);
    const built = buildSiteSearchUrl(siteCandidate, query);
    return {
      kind: 'open-website',
      siteName: built.siteName,
      query,
      url: built.url,
      commentText,
      label: `Open ${built.siteName}, search "${query}" & copy comment`,
    };
  }

  // "search youtube for new folk songs and comment love it"
  const siteSearchCommentMatch = text.match(
    /^(?:search|find|look\s+up|play)\s+(?:on\s+)?([a-zA-Z0-9 ]+?)\s+(?:for|about)\s+(.+?)\s+(?:and|then)\s+(?:(?:post|write|leave|add)\s+(?:a\s+)?)?(?:comment|reply)\s+(.+)$/i
  );
  if (siteSearchCommentMatch) {
    const siteCandidate = siteSearchCommentMatch[1].trim();
    const query = siteSearchCommentMatch[2].trim();
    const commentText = cleanCommentBody(siteSearchCommentMatch[3]);
    const built = buildSiteSearchUrl(siteCandidate, query);
    return {
      kind: 'open-website',
      siteName: built.siteName,
      query,
      url: built.url,
      commentText,
      label: `Search ${built.siteName} for "${query}" & copy comment`,
    };
  }

  // "open youtube and comment nice video"
  const openSiteCommentMatch = text.match(
    /^(?:open|go\s+to|launch|visit)\s+([a-zA-Z0-9 .]+?)\s+(?:and|then)\s+(?:(?:post|write|leave|add)\s+(?:a\s+)?)?(?:comment|reply)\s+(.+)$/i
  );
  if (openSiteCommentMatch) {
    const siteCandidate = openSiteCommentMatch[1].trim();
    const commentText = cleanCommentBody(openSiteCommentMatch[2]);
    const built = buildSiteSearchUrl(siteCandidate, '');
    return {
      kind: 'open-website',
      siteName: built.siteName,
      query: '',
      url: built.url,
      commentText,
      label: `Open ${built.siteName} & copy comment`,
    };
  }

  // Standalone comment: "comment amazing song on youtube" or "comment amazing song"
  const standaloneCommentMatch = text.match(
    /^(?:(?:post|write|leave|add)\s+(?:a\s+)?)?(?:comment|reply)\s+(.+?)(?:\s+(?:on|in)\s+([a-zA-Z0-9 .]{2,28}))?$/i
  );
  if (standaloneCommentMatch) {
    const commentText = cleanCommentBody(standaloneCommentMatch[1]);
    const siteCandidate = standaloneCommentMatch[2]?.trim();
    const matchedSite = siteCandidate ? matchKnownSite(siteCandidate, shortcuts) : undefined;
    if (commentText) {
      return {
        kind: 'prepare-comment',
        siteName: matchedSite?.spokenName ?? siteCandidate,
        url: matchedSite?.url,
        commentText,
        label: matchedSite
          ? `Copy comment for ${matchedSite.spokenName}`
          : 'Copy comment to clipboard',
      };
    }
  }

  // Search on specific site: "search youtube for lofi", "open github and search for react"
  const siteSearchMatch = text.match(
    /(?:search|find|look\s+up|play)\s+(?:on\s+)?([a-zA-Z0-9 ]+?)\s+(?:for|about)\s+(.+)$/i
  );
  if (siteSearchMatch) {
    const siteCandidate = siteSearchMatch[1].trim();
    const query = siteSearchMatch[2].trim();
    const matched = matchKnownSite(siteCandidate, shortcuts);
    if (matched && matched.searchUrlTemplate) {
      return {
        kind: 'open-website',
        siteName: matched.spokenName,
        query,
        url: matched.searchUrlTemplate.replace('{q}', encodeURIComponent(query)),
        label: `Search ${matched.spokenName} for "${query}"`,
      };
    }
  }

  // "open youtube and search for cats"
  const openAndSearchMatch = text.match(
    /(?:open|go\s+to|launch|visit)\s+([a-zA-Z0-9 .]+?)\s+(?:and\s+)?(?:search|find|look\s+up|play)\s+(?:for\s+)?(.+)$/i
  );
  if (openAndSearchMatch) {
    const siteCandidate = openAndSearchMatch[1].trim();
    const query = openAndSearchMatch[2].trim();
    const matched = matchKnownSite(siteCandidate, shortcuts);
    if (matched && matched.searchUrlTemplate) {
      return {
        kind: 'open-website',
        siteName: matched.spokenName,
        query,
        url: matched.searchUrlTemplate.replace('{q}', encodeURIComponent(query)),
        label: `Open ${matched.spokenName} & search "${query}"`,
      };
    }
    return {
      kind: 'open-website',
      siteName: 'Google',
      query: `${siteCandidate} ${query}`,
      url: `https://www.google.com/search?q=${encodeURIComponent(`${siteCandidate} ${query}`)}`,
      label: `Search browser for "${siteCandidate} ${query}"`,
    };
  }

  // Internal app navigation & Web Specialties voice triggers (checked BEFORE generic "open <anything>" web fallback)
  if (
    /\b(?:open|go to|show|switch to)?\s*(?:web\s+specialt(?:y|ies)|specialt(?:y|ies)|web\s+lab|browser\s+capabilit(?:y|ies))\b/.test(
      lower
    )
  ) {
    return { kind: 'open-web-specialties', label: 'Open Web Specialties Lab' };
  }
  if (/\b(?:exit|leave|close|turn off)\s+full\s*screen\b/.test(lower)) {
    return { kind: 'toggle-fullscreen', enabled: false, label: 'Exit Fullscreen Mode' };
  }
  if (/\b(?:enter|open|start|turn on|enable)?\s*full\s*screen\b/.test(lower)) {
    return { kind: 'toggle-fullscreen', enabled: true, label: 'Enter Fullscreen Mode' };
  }
  if (/\b(?:keep\s+screen\s+awake|wake\s*lock\s+on|enable\s+wake\s*lock|prevent\s+sleep)\b/.test(lower)) {
    return { kind: 'toggle-wakelock', enabled: true, label: 'Enable Screen Wake Lock' };
  }
  if (/\b(?:allow\s+screen\s+sleep|wake\s*lock\s+off|disable\s+wake\s*lock|release\s+wake\s*lock)\b/.test(lower)) {
    return { kind: 'toggle-wakelock', enabled: false, label: 'Release Screen Wake Lock' };
  }
  if (/\b(open|go to|show|switch to)?\s*(?:skydive|screen|desktop|sandbox|noca)\b/.test(lower)) {
    return { kind: 'navigate', target: 'skydive', label: 'Open Skydive Desktop Hub' };
  }
  if (/\b(open|go to|show|switch to)?\s*(?:voice|commands|mic|microphone)\b/.test(lower)) {
    return { kind: 'navigate', target: 'voice', label: 'Open Voice Commands' };
  }
  if (/\b(open|go to|show|switch to)?\s*(?:mail|email|inbox|composer)\b/.test(lower) && !lower.includes('gmail')) {
    return { kind: 'navigate', target: 'mail', label: 'Open Mail Composer' };
  }
  if (/\b(open|go to|show|switch to)?\s*(?:vault|datasets?|storage|files)\b/.test(lower)) {
    return { kind: 'navigate', target: 'vault', label: 'Open Local Kaggle Vault' };
  }
  if (/\b(open|go to|show|switch to)?\s*(?:tools?|converter|optics|lab|crypto)\b/.test(lower)) {
    return { kind: 'navigate', target: 'tools', label: 'Open On-Device Tools' };
  }
  if (/\b(open|go to|show|switch to)?\s*(?:autonomous|automation|rules|privacy)\b/.test(lower)) {
    return { kind: 'navigate', target: 'autonomous', label: 'Open Autonomous Engine' };
  }
  if (/\b(open|go to|show|switch to)?\s*(?:collections?|gallery|plates|photos)\b/.test(lower)) {
    return { kind: 'navigate', target: 'collections', label: 'Open Static Collections' };
  }
  if (/\b(open|go to|show|back to)?\s*(?:home|studio|dashboard|main)\b/.test(lower)) {
    return { kind: 'navigate', target: 'studio', label: 'Open Studio Home' };
  }

  // Open website by name OR spoken domain ("open youtube", "go to kaggle", "open nvidia.com")
  const openSiteMatch = text.match(/^(?:open|go\s+to|launch|visit|browse|show\s+me)\s+(.+)$/i);
  if (openSiteMatch) {
    const target = openSiteMatch[1].trim().replace(/[.!?]+$/, '');
    const matched = matchKnownSite(target, shortcuts);
    if (matched) {
      return {
        kind: 'open-website',
        siteName: matched.spokenName,
        query: '',
        url: matched.url,
        label: `Open ${matched.spokenName}`,
      };
    }

    // Spoken domain like "example dot com" or "bbc.co.uk"
    const normalizedDomain = target
      .toLowerCase()
      .replace(/\s+dot\s+/g, '.')
      .replace(/\s+/g, '');
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(normalizedDomain)) {
      return {
        kind: 'open-website',
        siteName: normalizedDomain,
        query: '',
        url: `https://${normalizedDomain}`,
        label: `Open ${normalizedDomain}`,
      };
    }

    // Otherwise search directly in the browser — user never has to type a URL!
    return {
      kind: 'open-website',
      siteName: 'Google Search',
      query: target,
      url: `https://www.google.com/search?q=${encodeURIComponent(target)}`,
      label: `Search browser & open "${target}"`,
    };
  }

  // General search: "search for best laptops", "find weather in Mumbai", "google quantum physics"
  const genericSearchMatch = text.match(/^(?:search|find|google|look\s+up|browse)\s+(?:for\s+)?(.+)$/i);
  if (genericSearchMatch) {
    const query = genericSearchMatch[1].trim();
    return {
      kind: 'open-website',
      siteName: 'Google Search',
      query,
      url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
      label: `Search browser for "${query}"`,
    };
  }

  return { kind: 'unknown', label: 'Unrecognized phrase' };
}

export function buildMailtoHref(draft: Pick<MailDraft, 'to' | 'cc' | 'subject' | 'body'>): string {
  const params = new URLSearchParams();
  if (draft.cc.trim()) params.set('cc', draft.cc.trim());
  if (draft.subject.trim()) params.set('subject', draft.subject.trim());
  if (draft.body.trim()) params.set('body', draft.body.trim());
  const qs = params.toString();
  const toPart = encodeURIComponent(draft.to.trim()).replace(/%40/g, '@').replace(/%2C/gi, ',');
  return `mailto:${toPart}${qs ? `?${qs}` : ''}`;
}

export function openMailtoLink(href: string): void {
  try {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    // Ignore restricted launch errors
  }
}

export function buildEmlContent(draft: Pick<MailDraft, 'to' | 'cc' | 'subject' | 'body'>): string {
  const dateStr = new Date().toUTCString();
  const headers = [
    `Date: ${dateStr}`,
    `To: ${draft.to.trim()}`,
    ...(draft.cc.trim() ? [`Cc: ${draft.cc.trim()}`] : []),
    `Subject: ${draft.subject.trim()}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'X-Unsent: 1',
  ];
  return `${headers.join('\r\n')}\r\n\r\n${draft.body.replace(/\r?\n/g, '\r\n')}\r\n`;
}

export function getAvailableSpeechVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    return window.speechSynthesis.getVoices().slice().sort((a, b) => {
      if (a.localService !== b.localService) return a.localService ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  } catch {
    return [];
  }
}

export function speakLocal(
  text: string,
  enabled: boolean,
  voiceURI?: string,
  onEnd?: () => void
): void {
  const invokeOnEnd = (() => {
    let called = false;
    return () => {
      if (called) return;
      called = true;
      onEnd?.();
    };
  })();

  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (onEnd) window.setTimeout(invokeOnEnd, 0);
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    if (voiceURI) {
      const voices = window.speechSynthesis.getVoices();
      const matched = voices.find((v) => v.voiceURI === voiceURI || v.name === voiceURI);
      if (matched) utter.voice = matched;
    }
    utter.rate = 1.02;
    utter.pitch = 1.0;
    const fallbackMs = onEnd ? Math.min(9000, Math.max(2000, text.length * 75)) : 0;
    const timer = onEnd ? window.setTimeout(invokeOnEnd, fallbackMs) : 0;
    utter.onend = () => {
      if (timer) window.clearTimeout(timer);
      invokeOnEnd();
    };
    utter.onerror = () => {
      if (timer) window.clearTimeout(timer);
      invokeOnEnd();
    };
    window.speechSynthesis.speak(utter);
  } catch {
    if (onEnd) window.setTimeout(invokeOnEnd, 0);
  }
}

export interface SiteSearchCommentPayload {
  site: string;
  query: string;
  comment: string;
}

export function serializeSiteSearchCommentValue(
  site: string,
  query: string,
  comment: string
): string {
  return JSON.stringify({
    site: site.trim(),
    query: query.trim(),
    comment: comment.trim(),
  });
}

export function parseSiteSearchCommentValue(value: string): SiteSearchCommentPayload {
  const trimmed = (value || '').trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<SiteSearchCommentPayload>;
      return {
        site: typeof parsed.site === 'string' ? parsed.site : 'YouTube',
        query: typeof parsed.query === 'string' ? parsed.query : '',
        comment: typeof parsed.comment === 'string' ? parsed.comment : '',
      };
    } catch {
      // Fall through to pipe-delimited parsing
    }
  }
  const [site = 'YouTube', query = '', comment = ''] = trimmed.split('|').map((s) => s.trim());
  return { site, query, comment };
}

export function resolveSiteSearchUrl(
  siteCandidate: string,
  query: string,
  shortcuts: SiteShortcut[]
): { siteName: string; url: string } {
  const cleanSite = siteCandidate.trim();
  const cleanQuery = query.trim();
  const matched = cleanSite ? matchKnownSite(cleanSite, shortcuts) : undefined;
  if (matched) {
    if (cleanQuery && matched.searchUrlTemplate) {
      return {
        siteName: matched.spokenName,
        url: matched.searchUrlTemplate.replace('{q}', encodeURIComponent(cleanQuery)),
      };
    }
    if (!cleanQuery) {
      return { siteName: matched.spokenName, url: matched.url };
    }
    return {
      siteName: matched.spokenName,
      url: `https://www.google.com/search?q=${encodeURIComponent(`${matched.spokenName} ${cleanQuery}`)}`,
    };
  }
  if (/^https?:\/\//i.test(cleanSite)) {
    return {
      siteName: cleanSite.replace(/^https?:\/\//i, '').split('/')[0] || 'Website',
      url: cleanQuery
        ? `https://www.google.com/search?q=${encodeURIComponent(`site:${cleanSite} ${cleanQuery}`)}`
        : cleanSite,
    };
  }
  const combined = [cleanSite, cleanQuery].filter(Boolean).join(' ').trim();
  return {
    siteName: cleanSite || 'Google Search',
    url: `https://www.google.com/search?q=${encodeURIComponent(combined || 'search')}`,
  };
}

export function convertVoiceCommandToMacroActions(
  transcript: string,
  contacts: LocalContact[],
  shortcuts: SiteShortcut[],
  customMacros: CustomVoiceMacro[],
  customApps: CustomInstalledApp[],
  messageTemplates: MessageTemplate[]
): CustomMacroAction[] {
  const parts = splitVoiceChain(transcript);
  const segments = parts.length > 0 ? parts : [transcript.trim()].filter(Boolean);
  const actions: CustomMacroAction[] = [];

  segments.forEach((seg, idx) => {
    const parsed = parseVoiceCommand(
      seg,
      contacts,
      shortcuts,
      customMacros,
      customApps,
      messageTemplates
    );
    const id = `da-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;

    switch (parsed.kind) {
      case 'open-website': {
        if (parsed.query || parsed.commentText) {
          actions.push({
            id,
            kind: 'site-search-comment',
            label: parsed.label,
            value: serializeSiteSearchCommentValue(
              parsed.siteName,
              parsed.query,
              parsed.commentText ?? ''
            ),
          });
        } else {
          actions.push({
            id,
            kind: 'open-url',
            label: parsed.label,
            value: parsed.url,
          });
        }
        break;
      }
      case 'prepare-comment': {
        const prev = actions[actions.length - 1];
        if (!parsed.siteName && prev && prev.kind === 'site-search-comment') {
          const prevPayload = parseSiteSearchCommentValue(prev.value);
          if (!prevPayload.comment) {
            prev.value = serializeSiteSearchCommentValue(
              prevPayload.site,
              prevPayload.query,
              parsed.commentText
            );
            prev.label = `${prev.label} & copy "${parsed.commentText.slice(0, 18)}"`;
            break;
          }
        }
        actions.push({
          id,
          kind: 'site-search-comment',
          label: parsed.label,
          value: serializeSiteSearchCommentValue(
            parsed.siteName || 'YouTube',
            '',
            parsed.commentText
          ),
        });
        break;
      }
      case 'send-app-message':
        actions.push({
          id,
          kind: 'open-app-message',
          label: parsed.label,
          value: `${parsed.app}|${parsed.recipientName}|${parsed.text}`,
        });
        break;
      case 'open-app':
        actions.push({
          id,
          kind: 'open-app-message',
          label: parsed.label,
          value: `${parsed.app}||`,
        });
        break;
      case 'set-timer':
        actions.push({
          id,
          kind: 'set-timer',
          label: `${parsed.title} (${parsed.durationSec}s)`,
          value: `${parsed.durationSec}|${parsed.title}`,
        });
        break;
      case 'navigate':
        actions.push({
          id,
          kind: 'navigate',
          label: parsed.label,
          value: parsed.target,
        });
        break;
      case 'list-reminders':
        actions.push({
          id,
          kind: 'navigate',
          label: 'Open Timers & Reminders',
          value: 'timers',
        });
        break;
      case 'save-note':
        actions.push({
          id,
          kind: 'save-note',
          label: `Note: ${parsed.body.slice(0, 26)}`,
          value: parsed.body,
        });
        break;
      case 'capture-screen':
        actions.push({
          id,
          kind: 'capture-screen',
          label: 'Capture Screen Frame',
          value: '',
        });
        break;
      case 'dedupe-vault':
        actions.push({
          id,
          kind: 'dedupe-csv',
          label: 'Deduplicate CSVs',
          value: '',
        });
        break;
      case 'export-vault-index':
        actions.push({
          id,
          kind: 'export-manifest',
          label: 'Export Vault Index',
          value: '',
        });
        break;
      case 'run-autonomous':
        actions.push({
          id,
          kind: 'audit-vault',
          label: 'Audit Vault (SHA-256)',
          value: '',
        });
        break;
      case 'compose-email':
        actions.push({
          id,
          kind: 'open-mail',
          label: 'Open Mail Composer',
          value: '',
        });
        break;
      case 'run-custom-macro':
        parsed.macro.actions.forEach((sub, subIdx) => {
          actions.push({
            ...sub,
            id: `${id}-sub-${subIdx}`,
          });
        });
        break;
      default:
        break;
    }
  });

  return actions;
}

export interface AwaitingReplyInterpretation {
  action: 'cancel' | 'set-recipient' | 'complete';
  recipientName: string;
  handleOrPhone: string;
  text: string;
}

export function parseAwaitingMessageReply(
  rawReply: string,
  appId: MessagingAppId,
  currentRecipientName: string,
  currentHandleOrPhone: string,
  stage: 'need-recipient-and-text' | 'need-recipient' | 'need-text',
  contacts: LocalContact[],
  messageTemplates: MessageTemplate[],
  prefilledText = ''
): AwaitingReplyInterpretation {
  const cleaned = rawReply.trim();
  const lower = cleaned.toLowerCase().replace(/[.!?]+$/, '').trim();

  if (/^(?:cancel|stop|never\s*mind|abort|dismiss|forget\s+it|no\s+thanks)$/i.test(lower)) {
    return { action: 'cancel', recipientName: '', handleOrPhone: '', text: '' };
  }

  const resolveTemplateOrText = (rawMsg: string): string => {
    const trimmed = rawMsg
      .replace(
        /^(?:(?:tell|text|message|write(?:\s+to)?|dm|reply(?:\s+to)?|send(?:\s+to)?)\s+(?:him|her|them)\s+(?:(?:saying|that|like|with)\s+)?|(?:tell|say(?:ing)?|send|text|write|message|reply(?:\s+with)?|that|like|:|,)\s+)+/i,
        ''
      )
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .trim();
    if (!trimmed) return '';
    const tplHit = messageTemplates.find((t) => {
      const n = t.name.toLowerCase();
      const l = trimmed.toLowerCase();
      return l === n || l === `${n} template` || l === `my ${n} template`;
    });
    return tplHit ? tplHit.text : trimmed;
  };

  if (stage === 'need-recipient') {
    // User already gave a message (e.g. "hello"); now they are naming who to send it to
    const sendToWho = cleaned.match(/^send\s+(.+?)\s+to\s+(@?[a-zA-Z0-9._+ -]{1,32})$/i);
    if (sendToWho) {
      const resolved = resolveMessagingRecipient(appId, sendToWho[2], contacts);
      return {
        action: 'complete',
        recipientName: resolved.recipientName || sendToWho[2].trim(),
        handleOrPhone: resolved.handleOrPhone,
        text: resolveTemplateOrText(sendToWho[1]) || prefilledText,
      };
    }

    const toWhoSaying = cleaned.match(
      /^(?:to\s+|for\s+|tell\s+|text\s+|message\s+|dm\s+|send\s+to\s+)?(@?[a-zA-Z0-9._+ -]{1,32}?)\s+(?:saying|that|like|:|,)\s+(.+)$/i
    );
    if (toWhoSaying) {
      const whoRaw = toWhoSaying[1].trim();
      const resolved = isGenericRecipient(whoRaw)
        ? { recipientName: '', handleOrPhone: '' }
        : resolveMessagingRecipient(appId, whoRaw, contacts);
      return {
        action: 'complete',
        recipientName: resolved.recipientName || (isGenericRecipient(whoRaw) ? '' : whoRaw),
        handleOrPhone: resolved.handleOrPhone,
        text: resolveTemplateOrText(toWhoSaying[2]) || prefilledText,
      };
    }

    const whoCandidate = cleaned
      .replace(/^(?:to|for|tell|text|message|dm|open|send\s+(?:it\s+)?to)\s+/i, '')
      .replace(/[.!?]+$/, '')
      .trim();
    if (whoCandidate && !isGenericRecipient(whoCandidate)) {
      const resolved = resolveMessagingRecipient(appId, whoCandidate, contacts);
      return {
        action: 'complete',
        recipientName: resolved.recipientName || whoCandidate,
        handleOrPhone: resolved.handleOrPhone,
        text: prefilledText,
      };
    }

    return {
      action: 'complete',
      recipientName: currentRecipientName,
      handleOrPhone: currentHandleOrPhone,
      text: resolveTemplateOrText(cleaned) || prefilledText,
    };
  }

  if (stage === 'need-recipient-and-text') {
    // Pattern R1: "send hi to Alex"
    const sendToWho = cleaned.match(/^send\s+(.+?)\s+to\s+(@?[a-zA-Z0-9._+ -]{1,32})$/i);
    if (sendToWho) {
      const resolved = resolveMessagingRecipient(appId, sendToWho[2], contacts);
      return {
        action: 'complete',
        recipientName: resolved.recipientName || sendToWho[2].trim(),
        handleOrPhone: resolved.handleOrPhone,
        text: resolveTemplateOrText(sendToWho[1]),
      };
    }

    // Pattern R2: "tell Alex like hello" / "to Alex saying hi" / "text him like hello"
    const toWhoSaying = cleaned.match(
      /^(?:to\s+|for\s+|tell\s+|text\s+|message\s+|dm\s+|send\s+to\s+)?(@?[a-zA-Z0-9._+ -]{1,32}?)\s+(?:saying|that|like|:|,)\s+(.+)$/i
    );
    if (toWhoSaying) {
      const whoRaw = toWhoSaying[1].trim();
      const generic = isGenericRecipient(whoRaw);
      const isSingleTargetOrExplicitLead =
        /^(?:to|for|tell|text|message|dm|send\s+to)\s+/i.test(cleaned) ||
        !whoRaw.includes(' ') ||
        generic;
      if (isSingleTargetOrExplicitLead) {
        const resolved = generic
          ? { recipientName: '', handleOrPhone: '' }
          : resolveMessagingRecipient(appId, whoRaw, contacts);
        return {
          action: 'complete',
          recipientName: resolved.recipientName || (generic ? '' : whoRaw),
          handleOrPhone: resolved.handleOrPhone,
          text: resolveTemplateOrText(toWhoSaying[2]),
        };
      }
    }

    const sortedContacts = [...contacts].sort((a, b) => b.name.length - a.name.length);
    const matchedContact = sortedContacts.find((c) => {
      const n = c.name.toLowerCase();
      return (
        lower === n ||
        lower === `to ${n}` ||
        lower === `for ${n}` ||
        lower === `text ${n}` ||
        lower === `message ${n}` ||
        lower.startsWith(`${n} `) ||
        lower.startsWith(`tell ${n} `) ||
        lower.startsWith(`text ${n} `) ||
        lower.startsWith(`message ${n} `)
      );
    });
    if (matchedContact) {
      const handle = resolveMessagingRecipient(appId, matchedContact.name, contacts).handleOrPhone;
      const strippedLead = cleaned
        .replace(/^(?:to|for|tell|text|message|dm)\s+/i, '')
        .trim();
      const remainder = strippedLead.slice(matchedContact.name.length).trim();
      if (!remainder) {
        return {
          action: 'set-recipient',
          recipientName: matchedContact.name,
          handleOrPhone: handle,
          text: '',
        };
      }
      return {
        action: 'complete',
        recipientName: matchedContact.name,
        handleOrPhone: handle,
        text: resolveTemplateOrText(remainder),
      };
    }

    // Explicit "to Name / text Name / message Name / @handle" alone
    const onlyWhoMatch = cleaned.match(
      /^(?:to|for|text|message|dm|open)\s+(@?[a-zA-Z0-9._-]{2,32})$|^(@[a-zA-Z0-9._-]{2,32})$/i
    );
    if (onlyWhoMatch) {
      const who = (onlyWhoMatch[1] || onlyWhoMatch[2] || '').trim();
      if (!isGenericRecipient(who)) {
        const resolved = resolveMessagingRecipient(appId, who, contacts);
        return {
          action: 'set-recipient',
          recipientName: resolved.recipientName || who,
          handleOrPhone: resolved.handleOrPhone,
          text: '',
        };
      }
    }

    // Otherwise treat directly as the message text to send in the open Instagram/App inbox
    return {
      action: 'complete',
      recipientName: currentRecipientName,
      handleOrPhone: currentHandleOrPhone,
      text: resolveTemplateOrText(cleaned),
    };
  }

  // stage === 'need-text'
  return {
    action: 'complete',
    recipientName: currentRecipientName,
    handleOrPhone: currentHandleOrPhone,
    text: resolveTemplateOrText(cleaned),
  };
}
