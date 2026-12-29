import type {
  CustomInstalledApp,
  LocalContact,
  MessagingAppId,
  SocialMessageDraft,
} from '../types/studio';

export type MessagingAppCategory = 'social' | 'chat' | 'work' | 'custom';

export interface MessagingAppSpec {
  id: MessagingAppId;
  label: string;
  shortLabel: string;
  category: MessagingAppCategory;
  aliases: string[];
  targetHint: string;
  supportsPrefillText: boolean;
  installHint: string;
  isCustom?: boolean;
  buildLinks: (handleOrPhone: string, text: string) => {
    appUri: string;
    webUrl: string;
  };
}

function cleanHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '');
}

function cleanPhone(raw: string): string {
  return raw.replace(/[^\d+]/g, '');
}

export const MESSAGING_APPS: MessagingAppSpec[] = [
  {
    id: 'instagram',
    label: 'Instagram',
    shortLabel: 'Instagram',
    category: 'social',
    aliases: [
      'instagram',
      'istagram',
      'instgram',
      'instagam',
      'insta gram',
      'insta',
      'ig',
      'instagram dm',
      'insta dm',
      'instagram messages',
      'insta messages',
    ],
    targetHint: '@username (optional)',
    supportsPrefillText: false,
    installHint: 'Opens Instagram app directly (text is copied to clipboard — just paste & send).',
    buildLinks: (raw) => {
      const handle = cleanHandle(raw);
      return {
        appUri: handle
          ? `instagram://user?username=${encodeURIComponent(handle)}`
          : 'instagram://direct-inbox',
        webUrl: handle
          ? `https://ig.me/m/${encodeURIComponent(handle)}`
          : 'https://www.instagram.com/direct/inbox/',
      };
    },
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    shortLabel: 'WhatsApp',
    category: 'chat',
    aliases: ['whatsapp', 'whatapp', 'watsapp', 'whats app', 'wa', 'whatsapp web'],
    targetHint: 'Phone with country code (e.g. +919876543210)',
    supportsPrefillText: true,
    installHint: 'Opens WhatsApp app with your message pre-filled and ready to send.',
    buildLinks: (raw, text) => {
      const phone = cleanPhone(raw).replace(/^\+/, '');
      const encoded = encodeURIComponent(text);
      return {
        appUri: phone
          ? `whatsapp://send?phone=${encodeURIComponent(phone)}&text=${encoded}`
          : text
          ? `whatsapp://send?text=${encoded}`
          : 'whatsapp://',
        webUrl: phone
          ? `https://wa.me/${encodeURIComponent(phone)}${text ? `?text=${encoded}` : ''}`
          : text
          ? `https://wa.me/?text=${encoded}`
          : 'https://web.whatsapp.com/',
      };
    },
  },
  {
    id: 'telegram',
    label: 'Telegram',
    shortLabel: 'Telegram',
    category: 'chat',
    aliases: ['telegram', 'telegran', 'tg'],
    targetHint: '@username or phone',
    supportsPrefillText: true,
    installHint: 'Opens Telegram app directly with your chat/message ready.',
    buildLinks: (raw, text) => {
      const handle = cleanHandle(raw);
      const encoded = encodeURIComponent(text);
      return {
        appUri: handle
          ? `tg://resolve?domain=${encodeURIComponent(handle)}&text=${encoded}`
          : `tg://msg_url?url=&text=${encoded}`,
        webUrl: handle
          ? `https://t.me/${encodeURIComponent(handle)}?text=${encoded}`
          : 'https://web.telegram.org/',
      };
    },
  },
  {
    id: 'sms',
    label: 'SMS / Messages',
    shortLabel: 'SMS',
    category: 'chat',
    aliases: ['sms', 'messages', 'imessage', 'text app', 'phone message'],
    targetHint: 'Phone number',
    supportsPrefillText: true,
    installHint: 'Opens your default Messages/SMS app with the text pre-filled.',
    buildLinks: (raw, text) => {
      const phone = cleanPhone(raw);
      const encoded = encodeURIComponent(text);
      return {
        appUri: phone ? `sms:${phone}?body=${encoded}` : `sms:?body=${encoded}`,
        webUrl: phone ? `sms:${phone}?body=${encoded}` : `sms:?body=${encoded}`,
      };
    },
  },
  {
    id: 'snapchat',
    label: 'Snapchat',
    shortLabel: 'Snapchat',
    category: 'social',
    aliases: ['snapchat', 'snap chat', 'snap', 'sc'],
    targetHint: '@username (optional)',
    supportsPrefillText: false,
    installHint: 'Opens Snapchat directly (message copied to clipboard — paste & send).',
    buildLinks: (raw) => {
      const handle = cleanHandle(raw);
      return {
        appUri: handle
          ? `snapchat://add/${encodeURIComponent(handle)}`
          : 'snapchat://',
        webUrl: handle
          ? `https://www.snapchat.com/add/${encodeURIComponent(handle)}`
          : 'https://web.snapchat.com/',
      };
    },
  },
  {
    id: 'messenger',
    label: 'Messenger',
    shortLabel: 'Messenger',
    category: 'social',
    aliases: ['messenger', 'mesenger', 'facebook messenger', 'fb messenger', 'facebook'],
    targetHint: '@username (optional)',
    supportsPrefillText: false,
    installHint: 'Opens Messenger app directly (message copied to clipboard).',
    buildLinks: (raw) => {
      const handle = cleanHandle(raw);
      return {
        appUri: handle ? `fb-messenger://user-thread/${encodeURIComponent(handle)}` : 'fb-messenger://',
        webUrl: handle ? `https://m.me/${encodeURIComponent(handle)}` : 'https://www.messenger.com/',
      };
    },
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    shortLabel: 'LinkedIn',
    category: 'work',
    aliases: ['linkedin', 'linked in'],
    targetHint: 'Profile slug (optional)',
    supportsPrefillText: false,
    installHint: 'Opens LinkedIn Messaging (text copied to clipboard for instant paste).',
    buildLinks: (raw) => {
      const handle = cleanHandle(raw);
      return {
        appUri: handle
          ? `linkedin://in/${encodeURIComponent(handle)}`
          : 'linkedin://messaging',
        webUrl: handle
          ? `https://www.linkedin.com/in/${encodeURIComponent(handle)}/`
          : 'https://www.linkedin.com/messaging/',
      };
    },
  },
  {
    id: 'discord',
    label: 'Discord',
    shortLabel: 'Discord',
    category: 'chat',
    aliases: ['discord'],
    targetHint: 'Username (optional)',
    supportsPrefillText: false,
    installHint: 'Opens installed Discord app (message copied to clipboard).',
    buildLinks: () => ({
      appUri: 'discord://discord.com/channels/@me',
      webUrl: 'https://discord.com/channels/@me',
    }),
  },
  {
    id: 'signal',
    label: 'Signal',
    shortLabel: 'Signal',
    category: 'chat',
    aliases: ['signal'],
    targetHint: 'Phone number (optional)',
    supportsPrefillText: false,
    installHint: 'Opens installed Signal app (message copied to clipboard).',
    buildLinks: (raw) => {
      const phone = cleanPhone(raw);
      return {
        appUri: phone ? `sgnl://signal.me/#p/${encodeURIComponent(phone)}` : 'sgnl://',
        webUrl: phone ? `https://signal.me/#p/${encodeURIComponent(phone)}` : 'https://signal.org/',
      };
    },
  },
  {
    id: 'viber',
    label: 'Viber',
    shortLabel: 'Viber',
    category: 'chat',
    aliases: ['viber'],
    targetHint: 'Phone number (optional)',
    supportsPrefillText: true,
    installHint: 'Opens Viber app with your message copied/ready.',
    buildLinks: (raw, text) => {
      const phone = cleanPhone(raw).replace(/^\+/, '');
      const encoded = encodeURIComponent(text);
      return {
        appUri: phone
          ? `viber://chat?number=%2B${encodeURIComponent(phone)}&draft=${encoded}`
          : `viber://forward?text=${encoded}`,
        webUrl: phone
          ? `https://chats.viber.com/`
          : 'https://www.viber.com/',
      };
    },
  },
  {
    id: 'line',
    label: 'LINE',
    shortLabel: 'LINE',
    category: 'chat',
    aliases: ['line', 'line app'],
    targetHint: 'LINE ID (optional)',
    supportsPrefillText: true,
    installHint: 'Opens LINE app with your message ready.',
    buildLinks: (raw, text) => {
      const handle = cleanHandle(raw);
      const encoded = encodeURIComponent(text);
      return {
        appUri: text
          ? `line://msg/text/${encoded}`
          : handle
          ? `line://ti/p/~${encodeURIComponent(handle)}`
          : 'line://',
        webUrl: handle
          ? `https://line.me/ti/p/~${encodeURIComponent(handle)}`
          : 'https://line.me/',
      };
    },
  },
  {
    id: 'skype',
    label: 'Skype',
    shortLabel: 'Skype',
    category: 'work',
    aliases: ['skype'],
    targetHint: 'Skype ID (optional)',
    supportsPrefillText: false,
    installHint: 'Opens installed Skype chat (message copied to clipboard).',
    buildLinks: (raw) => {
      const handle = cleanHandle(raw);
      return {
        appUri: handle ? `skype:${encodeURIComponent(handle)}?chat` : 'skype:',
        webUrl: 'https://web.skype.com/',
      };
    },
  },
  {
    id: 'facetime',
    label: 'FaceTime',
    shortLabel: 'FaceTime',
    category: 'chat',
    aliases: ['facetime', 'face time'],
    targetHint: 'Phone or Apple ID email',
    supportsPrefillText: false,
    installHint: 'Opens FaceTime app directly for the selected contact.',
    buildLinks: (raw) => {
      const target = raw.trim();
      return {
        appUri: target ? `facetime:${encodeURIComponent(target)}` : 'facetime:',
        webUrl: target ? `facetime:${encodeURIComponent(target)}` : 'facetime:',
      };
    },
  },
  {
    id: 'zoom',
    label: 'Zoom',
    shortLabel: 'Zoom',
    category: 'work',
    aliases: ['zoom', 'zoom chat', 'zoom app'],
    targetHint: 'Meeting ID or contact (optional)',
    supportsPrefillText: false,
    installHint: 'Opens installed Zoom app (message copied to clipboard).',
    buildLinks: () => ({
      appUri: 'zoommtg://zoom.us/start',
      webUrl: 'https://app.zoom.us/wc',
    }),
  },
  {
    id: 'googlechat',
    label: 'Google Chat',
    shortLabel: 'Google Chat',
    category: 'work',
    aliases: ['google chat', 'gchat', 'chat google'],
    targetHint: 'Name or email (optional)',
    supportsPrefillText: false,
    installHint: 'Opens Google Chat (message copied to clipboard for instant paste).',
    buildLinks: () => ({
      appUri: 'https://chat.google.com/',
      webUrl: 'https://chat.google.com/',
    }),
  },
  {
    id: 'slack',
    label: 'Slack',
    shortLabel: 'Slack',
    category: 'work',
    aliases: ['slack'],
    targetHint: 'Channel or name (optional)',
    supportsPrefillText: false,
    installHint: 'Opens installed Slack app (message copied to clipboard).',
    buildLinks: () => ({
      appUri: 'slack://open',
      webUrl: 'https://app.slack.com/client',
    }),
  },
  {
    id: 'teams',
    label: 'Microsoft Teams',
    shortLabel: 'Teams',
    category: 'work',
    aliases: ['teams', 'microsoft teams', 'ms teams'],
    targetHint: 'Email (optional)',
    supportsPrefillText: true,
    installHint: 'Opens installed Microsoft Teams chat.',
    buildLinks: (raw, text) => {
      const target = raw.trim();
      const encoded = encodeURIComponent(text);
      return {
        appUri: target
          ? `msteams:/l/chat/0/0?users=${encodeURIComponent(target)}&message=${encoded}`
          : 'msteams:/l/chat/0/0',
        webUrl: target
          ? `https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(target)}&message=${encoded}`
          : 'https://teams.microsoft.com/',
      };
    },
  },
  {
    id: 'x',
    label: 'X / Twitter DM',
    shortLabel: 'X DM',
    category: 'social',
    aliases: ['x', 'twitter', 'x dm', 'twitter dm'],
    targetHint: '@username (optional)',
    supportsPrefillText: false,
    installHint: 'Opens X Messages directly (message copied to clipboard).',
    buildLinks: (raw) => {
      const handle = cleanHandle(raw);
      return {
        appUri: 'twitter://messages',
        webUrl: handle
          ? `https://x.com/${encodeURIComponent(handle)}`
          : 'https://x.com/messages',
      };
    },
  },
  {
    id: 'reddit',
    label: 'Reddit Chat',
    shortLabel: 'Reddit',
    category: 'social',
    aliases: ['reddit', 'reddit chat', 'reddit dm'],
    targetHint: 'u/username (optional)',
    supportsPrefillText: false,
    installHint: 'Opens Reddit Chat/DM (message copied to clipboard).',
    buildLinks: (raw) => {
      const handle = cleanHandle(raw).replace(/^u\//i, '');
      return {
        appUri: handle
          ? `reddit://www.reddit.com/user/${encodeURIComponent(handle)}`
          : 'reddit://www.reddit.com/chat',
        webUrl: handle
          ? `https://www.reddit.com/message/compose/?to=${encodeURIComponent(handle)}`
          : 'https://chat.reddit.com/',
      };
    },
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    shortLabel: 'TikTok',
    category: 'social',
    aliases: ['tiktok', 'tik tok'],
    targetHint: '@username (optional)',
    supportsPrefillText: false,
    installHint: 'Opens TikTok directly (message copied to clipboard — paste & send).',
    buildLinks: (raw) => {
      const handle = cleanHandle(raw);
      return {
        appUri: handle
          ? `snssdk1233://user/profile/${encodeURIComponent(handle)}`
          : 'snssdk1233://inbox',
        webUrl: handle
          ? `https://www.tiktok.com/@${encodeURIComponent(handle)}`
          : 'https://www.tiktok.com/messages',
      };
    },
  },
  {
    id: 'threads',
    label: 'Threads',
    shortLabel: 'Threads',
    category: 'social',
    aliases: ['threads', 'threads app'],
    targetHint: '@username (optional)',
    supportsPrefillText: false,
    installHint: 'Opens Threads app/web directly (message copied to clipboard).',
    buildLinks: (raw) => {
      const handle = cleanHandle(raw);
      return {
        appUri: handle
          ? `barcelona://user?username=${encodeURIComponent(handle)}`
          : 'barcelona://',
        webUrl: handle
          ? `https://www.threads.net/@${encodeURIComponent(handle)}`
          : 'https://www.threads.net/',
      };
    },
  },
  {
    id: 'bluesky',
    label: 'Bluesky',
    shortLabel: 'Bluesky',
    category: 'social',
    aliases: ['bluesky', 'bsky', 'blue sky'],
    targetHint: 'handle.bsky.social (optional)',
    supportsPrefillText: false,
    installHint: 'Opens Bluesky messages (message copied to clipboard).',
    buildLinks: (raw) => {
      const handle = cleanHandle(raw);
      return {
        appUri: handle
          ? `bluesky://profile/${encodeURIComponent(handle)}`
          : 'bluesky://messages',
        webUrl: handle
          ? `https://bsky.app/profile/${encodeURIComponent(handle)}`
          : 'https://bsky.app/messages',
      };
    },
  },
  {
    id: 'wechat',
    label: 'WeChat',
    shortLabel: 'WeChat',
    category: 'chat',
    aliases: ['wechat', 'we chat', 'weixin'],
    targetHint: 'WeChat ID (optional)',
    supportsPrefillText: false,
    installHint: 'Opens installed WeChat app (message copied to clipboard).',
    buildLinks: () => ({
      appUri: 'weixin://',
      webUrl: 'https://web.wechat.com/',
    }),
  },
  {
    id: 'kakaotalk',
    label: 'KakaoTalk',
    shortLabel: 'KakaoTalk',
    category: 'chat',
    aliases: ['kakaotalk', 'kakao talk', 'kakao'],
    targetHint: 'Kakao ID (optional)',
    supportsPrefillText: false,
    installHint: 'Opens installed KakaoTalk app (message copied to clipboard).',
    buildLinks: () => ({
      appUri: 'kakaotalk://',
      webUrl: 'https://www.kakaocorp.com/page/service/service/KakaoTalk',
    }),
  },
];

export function customAppToSpec(app: CustomInstalledApp): MessagingAppSpec {
  const id = `custom-${app.id}` as MessagingAppId;
  const lowLabel = app.label.toLowerCase().trim();
  const supportsPrefillText =
    app.uriTemplate.includes('{text}') || Boolean(app.webUrlTemplate?.includes('{text}'));
  return {
    id,
    label: app.label,
    shortLabel: app.label.slice(0, 14),
    category: 'custom',
    aliases: [lowLabel],
    targetHint: app.targetHint || 'Username, ID, or phone (optional)',
    supportsPrefillText,
    installHint: supportsPrefillText
      ? `Launches ${app.label} with your handle & message filled in.`
      : `Launches ${app.label} directly (message copied to clipboard — press Paste & Send).`,
    isCustom: true,
    buildLinks: (raw, text) => {
      const h = encodeURIComponent(raw.trim().replace(/^@+/, ''));
      const t = encodeURIComponent(text);
      const fill = (tpl: string) =>
        tpl.replace(/\{handle\}/g, h).replace(/\{text\}/g, t);
      const appUri = fill(app.uriTemplate);
      const webUrl = app.webUrlTemplate ? fill(app.webUrlTemplate) : appUri;
      return { appUri, webUrl };
    },
  };
}

export function getAllMessagingApps(customApps: CustomInstalledApp[] = []): MessagingAppSpec[] {
  return [...MESSAGING_APPS, ...customApps.map(customAppToSpec)];
}

export function getMessagingApp(
  id: MessagingAppId,
  customApps: CustomInstalledApp[] = []
): MessagingAppSpec {
  return getAllMessagingApps(customApps).find((a) => a.id === id) ?? MESSAGING_APPS[0];
}

export function matchMessagingApp(
  raw: string,
  customApps: CustomInstalledApp[] = []
): MessagingAppSpec | undefined {
  const norm = raw.toLowerCase().trim().replace(/\s+/g, ' ');
  if (!norm) return undefined;
  const all = getAllMessagingApps(customApps);
  // Exact alias match first
  const exact = all.find((app) => app.aliases.some((alias) => norm === alias));
  if (exact) return exact;
  // Longest alias substring match next (avoids "x" matching inside longer names)
  const sorted = [...all].sort((a, b) => {
    const maxA = Math.max(...a.aliases.map((x) => x.length));
    const maxB = Math.max(...b.aliases.map((x) => x.length));
    return maxB - maxA;
  });
  return sorted.find((app) =>
    app.aliases.some((alias) => alias.length >= 2 && new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(norm))
  );
}

export function getContactHandleForApp(contact: LocalContact, appId: MessagingAppId): string {
  if (contact.handles?.[appId]) return contact.handles[appId];
  if (appId === 'instagram' && contact.instagram) return contact.instagram;
  if ((appId === 'whatsapp' || appId === 'sms' || appId === 'signal' || appId === 'viber' || appId === 'facetime') && contact.phone) {
    return contact.phone;
  }
  if (appId === 'telegram' && (contact.telegram || contact.phone)) {
    return contact.telegram || contact.phone || '';
  }
  if (appId === 'messenger' && contact.messenger) return contact.messenger;
  if (appId === 'discord' && contact.discord) return contact.discord;
  if ((appId === 'teams' || appId === 'googlechat' || appId === 'facetime') && contact.email) {
    return contact.email;
  }
  return '';
}

export function resolveMessagingRecipient(
  appId: MessagingAppId,
  rawRecipient: string,
  contacts: LocalContact[]
): { recipientName: string; handleOrPhone: string } {
  const cleaned = rawRecipient.trim();
  if (!cleaned) return { recipientName: '', handleOrPhone: '' };

  if (cleaned.startsWith('@') || /^\+?[\d\s()-]{6,}$/.test(cleaned)) {
    return { recipientName: cleaned, handleOrPhone: cleaned };
  }

  const low = cleaned.toLowerCase();
  const contact = contacts.find(
    (c) =>
      c.name.toLowerCase() === low ||
      c.name.toLowerCase().includes(low) ||
      low.includes(c.name.toLowerCase())
  );

  if (contact) {
    return {
      recipientName: contact.name,
      handleOrPhone: getContactHandleForApp(contact, appId),
    };
  }

  const handleApps = new Set([
    'instagram',
    'snapchat',
    'telegram',
    'messenger',
    'linkedin',
    'line',
    'skype',
    'x',
    'reddit',
    'tiktok',
    'threads',
    'bluesky',
    'wechat',
    'kakaotalk',
  ]);
  if (!cleaned.includes(' ') && (handleApps.has(appId) || appId.startsWith('custom-'))) {
    return { recipientName: cleaned, handleOrPhone: cleaned };
  }

  return { recipientName: cleaned, handleOrPhone: '' };
}

export function createSocialMessageDraft(
  params: {
    app: MessagingAppId;
    recipientName: string;
    handleOrPhone: string;
    text: string;
  },
  customApps: CustomInstalledApp[] = []
): SocialMessageDraft {
  const spec = getMessagingApp(params.app, customApps);
  const { appUri, webUrl } = spec.buildLinks(params.handleOrPhone, params.text);
  return {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    app: params.app,
    recipientName: params.recipientName.trim() || params.handleOrPhone.trim() || 'Recipient',
    handleOrPhone: params.handleOrPhone.trim(),
    text: params.text.trim(),
    appUri,
    webUrl,
    createdAt: new Date().toISOString(),
    status: 'pending',
  };
}

const BLOCKED_SCHEMES = new Set(['javascript:', 'data:', 'vbscript:', 'file:']);

export function launchAppOrWebUri(uri: string, _openInNewTab = false): boolean {
  try {
    const parsed = new URL(uri);
    if (BLOCKED_SCHEMES.has(parsed.protocol)) return false;
    const a = document.createElement('a');
    a.href = parsed.href;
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

function escapePy(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');
}

function escapeSh(str: string): string {
  return str.replace(/'/g, "'\\''");
}

function escapePs(str: string): string {
  return str.replace(/`/g, '``').replace(/"/g, '`"').replace(/\$/g, '`$');
}

export function buildSingleMessageScript(
  draft: SocialMessageDraft,
  format: 'py' | 'ps1' | 'sh',
  customApps: CustomInstalledApp[] = []
): { filename: string; content: string; mime: string } {
  const spec = getMessagingApp(draft.app, customApps);
  const slug = draft.app.replace(/[^a-z0-9_-]/gi, '_');

  if (format === 'py') {
    return {
      filename: `send_${slug}_message.py`,
      mime: 'text/x-python',
      content: `#!/usr/bin/env python3
"""
Skynoca — Local ${spec.label} Message Helper
Zero API keys · Zero local LLMs · Zero cloud servers
Supports --web, --app, --autopaste, and --autosend (paste + Enter).
"""
import argparse
import platform
import shutil
import subprocess
import time
import webbrowser

APP_URI = "${escapePy(draft.appUri)}"
WEB_URL = "${escapePy(draft.webUrl)}"
RECIPIENT = "${escapePy(draft.recipientName)}"
MESSAGE = "${escapePy(draft.text)}"


def copy_to_clipboard(text: str) -> bool:
    system = platform.system()
    try:
        if system == "Windows":
            subprocess.run(["clip"], input=text.encode("utf-16le"), check=True)
            return True
        if system == "Darwin" and shutil.which("pbcopy"):
            subprocess.run(["pbcopy"], input=text.encode("utf-8"), check=True)
            return True
        for cmd in (["xclip", "-selection", "clipboard"], ["xsel", "--clipboard", "--input"], ["wl-copy"]):
            if shutil.which(cmd[0]):
                subprocess.run(cmd, input=text.encode("utf-8"), check=True)
                return True
    except Exception:
        pass
    return False


def paste_and_optionally_send(delay: float = 2.0, send_enter: bool = False) -> bool:
    if delay > 0:
        time.sleep(delay)
    system = platform.system()
    try:
        if system == "Windows":
            ps_cmd = (
                "$ws = New-Object -ComObject WScript.Shell; "
                "$ws.SendKeys('^v'); "
                + ("Start-Sleep -Milliseconds 180; $ws.SendKeys('{ENTER}');" if send_enter else "")
            )
            subprocess.run(["powershell", "-NoProfile", "-Command", ps_cmd], check=True)
            return True
        if system == "Darwin" and shutil.which("osascript"):
            cmd = [
                "osascript",
                "-e",
                'tell application "System Events" to keystroke "v" using command down',
            ]
            if send_enter:
                cmd.extend(["-e", "delay 0.18", "-e", 'tell application "System Events" to key code 36'])
            subprocess.run(cmd, check=True)
            return True
        if shutil.which("xdotool"):
            subprocess.run(["xdotool", "key", "--clearmodifiers", "ctrl+v"], check=True)
            if send_enter:
                time.sleep(0.18)
                subprocess.run(["xdotool", "key", "--clearmodifiers", "Return"], check=True)
            return True
        if shutil.which("wtype"):
            subprocess.run(["wtype", "-M", "ctrl", "v", "-m", "ctrl"], check=True)
            if send_enter:
                time.sleep(0.18)
                subprocess.run(["wtype", "-k", "Return"], check=True)
            return True
    except Exception:
        pass
    return False


def main() -> None:
    parser = argparse.ArgumentParser(description="Skynoca ${spec.label} direct sender")
    parser.add_argument("--web", action="store_true", help="Open web chat URL instead of installed app URI")
    parser.add_argument("--app", action="store_true", help="Open installed app URI")
    parser.add_argument("--autopaste", action="store_true", help="Paste clipboard text after opening")
    parser.add_argument("--autosend", action="store_true", help="Paste clipboard text and press Enter to send")
    parser.add_argument("--delay", type=float, default=2.2, help="Wait seconds before paste/send (default 2.2)")
    args = parser.parse_args()

    copied = copy_to_clipboard(MESSAGE) if MESSAGE else False
    print(f"Prepared ${spec.label} message for: {RECIPIENT}")
    print(f"Message: {MESSAGE}")
    print("Clipboard:", "Copied — ready to paste/send." if copied else "Copy the message above manually.")

    if args.web:
        target = WEB_URL
    elif args.app:
        target = APP_URI
    else:
        choice = input("\\nOpen [W] web chat, [A] installed app, or [S] web + auto-send? (default W): ").strip().lower()
        if choice == "a":
            target = APP_URI
        elif choice == "s":
            target = WEB_URL
            args.autosend = True
        else:
            target = WEB_URL

    print(f"Opening: {target}")
    webbrowser.open(target, new=2)
    if (args.autosend or args.autopaste) and MESSAGE:
        ok = paste_and_optionally_send(args.delay, send_enter=args.autosend)
        mode_label = "Auto-send (paste + Enter)" if args.autosend else "Auto-paste"
        print(f"{mode_label}:", "Dispatched." if ok else "Skipped (install xdotool/wtype or allow accessibility).")


if __name__ == "__main__":
    main()
`,
    };
  }

  if (format === 'ps1') {
    return {
      filename: `send_${slug}_message.ps1`,
      mime: 'text/plain',
      content: `# Skynoca — Windows ${spec.label} Message Helper (zero API keys, zero LLMs)
$Message = "${escapePs(draft.text)}"
$AppUri = "${escapePs(draft.appUri)}"
$WebUrl = "${escapePs(draft.webUrl)}"

Set-Clipboard -Value $Message
Write-Host "Copied message for ${escapePs(draft.recipientName)} to clipboard:"
Write-Host "  $Message"
$Choice = Read-Host "Open [A] installed ${spec.label} app or [W] web chat? (default A)"
if ($Choice -eq "w" -or $Choice -eq "W") {
  Start-Process $WebUrl
} else {
  try {
    Start-Process $AppUri
  } catch {
    Start-Process $WebUrl
  }
}
Write-Host "Done — press Ctrl+V and Enter in ${spec.label} to send."
`,
    };
  }

  return {
    filename: `send_${slug}_message.sh`,
    mime: 'text/x-shellscript',
    content: `#!/usr/bin/env bash
# Skynoca — macOS/Linux ${spec.label} Message Helper (zero API keys, zero LLMs)
set -euo pipefail

MESSAGE='${escapeSh(draft.text)}'
APP_URI='${escapeSh(draft.appUri)}'
WEB_URL='${escapeSh(draft.webUrl)}'

if command -v pbcopy >/dev/null 2>&1; then
  printf '%s' "$MESSAGE" | pbcopy
elif command -v wl-copy >/dev/null 2>&1; then
  printf '%s' "$MESSAGE" | wl-copy
elif command -v xclip >/dev/null 2>&1; then
  printf '%s' "$MESSAGE" | xclip -selection clipboard
fi

echo "Copied message for ${escapeSh(draft.recipientName)}:"
echo "  $MESSAGE"
read -r -p "Open [A] installed ${spec.label} app or [W] web chat? (default A): " CHOICE
TARGET="$APP_URI"
if [[ "$CHOICE" == "w" || "$CHOICE" == "W" ]]; then
  TARGET="$WEB_URL"
fi

if command -v open >/dev/null 2>&1; then
  open "$TARGET" || open "$WEB_URL"
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$TARGET" || xdg-open "$WEB_URL"
else
  echo "Open: $TARGET"
fi
echo "Paste (Cmd/Ctrl+V) and press Enter inside ${spec.label} to send."
`,
  };
}
