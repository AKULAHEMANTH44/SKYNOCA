import type { LocalContact } from '../types/studio';

export interface ImportedContactDraft {
  name: string;
  email: string;
  phone?: string;
  instagram?: string;
  telegram?: string;
  messenger?: string;
  discord?: string;
  handles?: Record<string, string>;
}

export interface ContactMergeResult {
  merged: LocalContact[];
  added: number;
  updated: number;
  skipped: number;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '');
}

function csvEscape(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function vCardUnescape(val: string): string {
  return val
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

export function parseCsvContacts(content: string): ImportedContactDraft[] {
  const lines = content
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findIdx = (aliases: string[]) => headers.findIndex((h) => aliases.includes(h));

  const idxName = findIdx(['name', 'fullname', 'displayname', 'contact', 'fn']);
  const idxFirst = findIdx(['firstname', 'givenname', 'first']);
  const idxLast = findIdx(['lastname', 'familyname', 'last']);
  const idxEmail = findIdx(['email', 'emailaddress', 'mail', 'email1', 'primaryemail']);
  const idxPhone = findIdx(['phone', 'phonenumber', 'mobile', 'tel', 'telephone', 'phone1', 'whatsapp']);
  const idxIg = findIdx(['instagram', 'ig', 'instahandle']);
  const idxTg = findIdx(['telegram', 'tg']);
  const idxMsgr = findIdx(['messenger', 'fbmessenger', 'facebook']);
  const idxDiscord = findIdx(['discord']);
  const idxSnap = findIdx(['snapchat', 'snap']);
  const idxLinkedin = findIdx(['linkedin']);
  const idxX = findIdx(['x', 'twitter']);
  const idxSlack = findIdx(['slack']);
  const idxSignal = findIdx(['signal']);
  const idxReddit = findIdx(['reddit']);
  const idxTiktok = findIdx(['tiktok']);
  const idxThreads = findIdx(['threads']);
  const idxBluesky = findIdx(['bluesky', 'bsky']);

  const results: ImportedContactDraft[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const get = (idx: number) => (idx >= 0 && idx < cols.length ? cols[idx].trim() : '');

    let name = get(idxName);
    if (!name && (idxFirst >= 0 || idxLast >= 0)) {
      name = `${get(idxFirst)} ${get(idxLast)}`.trim();
    }
    const email = get(idxEmail);
    const phone = get(idxPhone);
    const ig = normalizeHandle(get(idxIg));
    const tg = normalizeHandle(get(idxTg));
    const msgr = normalizeHandle(get(idxMsgr));
    const discord = normalizeHandle(get(idxDiscord));

    const handles: Record<string, string> = {};
    if (ig) handles.instagram = ig;
    if (tg) handles.telegram = tg;
    if (msgr) handles.messenger = msgr;
    if (discord) handles.discord = discord;
    const extraPairs: Array<[string, number]> = [
      ['snapchat', idxSnap],
      ['linkedin', idxLinkedin],
      ['x', idxX],
      ['slack', idxSlack],
      ['signal', idxSignal],
      ['reddit', idxReddit],
      ['tiktok', idxTiktok],
      ['threads', idxThreads],
      ['bluesky', idxBluesky],
    ];
    for (const [key, idx] of extraPairs) {
      const val = normalizeHandle(get(idx));
      if (val) handles[key] = val;
    }

    if (!name && email) name = email.split('@')[0];
    if (!name && phone) name = phone;
    if (!name) continue;

    results.push({
      name,
      email,
      phone: phone || undefined,
      instagram: ig || undefined,
      telegram: tg || undefined,
      messenger: msgr || undefined,
      discord: discord || undefined,
      handles: Object.keys(handles).length > 0 ? handles : undefined,
    });
  }

  return results;
}

export function parseVCardContacts(content: string): ImportedContactDraft[] {
  // Unfold folded vCard lines (CRLF/LF followed by space or tab)
  const unfolded = content
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n[ \t]/g, '');

  const blocks = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const results: ImportedContactDraft[] = [];

  for (const rawBlock of blocks) {
    const endIdx = rawBlock.search(/END:VCARD/i);
    const block = endIdx >= 0 ? rawBlock.slice(0, endIdx) : rawBlock;
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);

    let fn = '';
    let nFallback = '';
    let email = '';
    let phone = '';
    const handles: Record<string, string> = {};

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx < 0) continue;
      const keyPart = line.slice(0, colonIdx).toUpperCase();
      const valRaw = line.slice(colonIdx + 1);
      const val = vCardUnescape(valRaw);
      if (!val) continue;

      const baseKey = keyPart.split(';')[0];
      if (baseKey === 'FN' && !fn) {
        fn = val;
      } else if (baseKey === 'N' && !nFallback) {
        const parts = valRaw.split(';').map((p) => vCardUnescape(p));
        const given = parts[1] ?? '';
        const family = parts[0] ?? '';
        nFallback = `${given} ${family}`.trim();
      } else if (baseKey === 'EMAIL' && !email) {
        email = val;
      } else if (baseKey === 'TEL' && !phone) {
        phone = val;
      } else if (baseKey === 'X-SOCIALPROFILE' || baseKey === 'IMPP') {
        const typeMatch = keyPart.match(/TYPE=([A-Z0-9_-]+)/);
        const rawType = (typeMatch?.[1] ?? '').toLowerCase();
        const cleaned = normalizeHandle(val.replace(/^[a-z0-9+.-]+:(\/\/)?/i, '').replace(/\/$/, ''));
        if (!cleaned) continue;
        if (rawType.includes('insta') || /instagram\.com/i.test(val)) {
          handles.instagram = cleaned.split('/').pop() ?? cleaned;
        } else if (rawType.includes('tele') || /t\.me/i.test(val)) {
          handles.telegram = cleaned.split('/').pop() ?? cleaned;
        } else if (rawType.includes('discord')) {
          handles.discord = cleaned;
        } else if (rawType.includes('twitter') || rawType === 'x') {
          handles.x = cleaned.split('/').pop() ?? cleaned;
        } else if (rawType.includes('snap')) {
          handles.snapchat = cleaned.split('/').pop() ?? cleaned;
        } else if (rawType.includes('linkedin')) {
          handles.linkedin = cleaned.split('/').pop() ?? cleaned;
        } else if (rawType.includes('whatsapp')) {
          if (!phone) phone = cleaned;
          handles.whatsapp = cleaned;
        }
      }
    }

    const name = fn || nFallback || (email ? email.split('@')[0] : phone);
    if (!name) continue;

    results.push({
      name,
      email,
      phone: phone || undefined,
      instagram: handles.instagram,
      telegram: handles.telegram,
      messenger: handles.messenger,
      discord: handles.discord,
      handles: Object.keys(handles).length > 0 ? handles : undefined,
    });
  }

  return results;
}

export function parseContactsFile(filename: string, content: string): ImportedContactDraft[] {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.vcf') || lower.endsWith('.vcard') || /BEGIN:VCARD/i.test(content)) {
    return parseVCardContacts(content);
  }
  return parseCsvContacts(content);
}

export function mergeImportedContacts(
  existing: LocalContact[],
  incoming: ImportedContactDraft[]
): ContactMergeResult {
  const next = existing.map((c) => ({
    ...c,
    handles: c.handles ? { ...c.handles } : undefined,
  }));
  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const draft of incoming) {
    const cleanName = draft.name.trim();
    const cleanEmail = draft.email.trim();
    if (!cleanName && !cleanEmail && !draft.phone) {
      skipped++;
      continue;
    }

    const matchIdx = next.findIndex(
      (c) =>
        (cleanEmail && c.email && c.email.toLowerCase() === cleanEmail.toLowerCase()) ||
        (cleanName && c.name.toLowerCase() === cleanName.toLowerCase())
    );

    if (matchIdx >= 0) {
      const cur = next[matchIdx];
      const mergedHandles: Record<string, string> = {
        ...(cur.handles ?? {}),
        ...(draft.handles ?? {}),
      };
      next[matchIdx] = {
        ...cur,
        name: cur.name || cleanName,
        email: cleanEmail || cur.email,
        phone: draft.phone || cur.phone,
        instagram: draft.instagram || cur.instagram,
        telegram: draft.telegram || cur.telegram,
        messenger: draft.messenger || cur.messenger,
        discord: draft.discord || cur.discord,
        handles: Object.keys(mergedHandles).length > 0 ? mergedHandles : undefined,
      };
      updated++;
    } else {
      next.push({
        id: `contact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName || cleanEmail,
        email: cleanEmail,
        phone: draft.phone,
        instagram: draft.instagram,
        telegram: draft.telegram,
        messenger: draft.messenger,
        discord: draft.discord,
        handles: draft.handles,
      });
      added++;
    }
  }

  return { merged: next, added, updated, skipped };
}

export function exportContactsCsv(contacts: LocalContact[]): string {
  const headers = ['name', 'email', 'phone', 'instagram', 'telegram', 'messenger', 'discord', 'snapchat', 'linkedin', 'x', 'slack', 'signal'];
  const rows = contacts.map((c) => {
    const h = c.handles ?? {};
    return [
      c.name,
      c.email,
      c.phone ?? '',
      c.instagram ?? h.instagram ?? '',
      c.telegram ?? h.telegram ?? '',
      c.messenger ?? h.messenger ?? '',
      c.discord ?? h.discord ?? '',
      h.snapchat ?? '',
      h.linkedin ?? '',
      h.x ?? '',
      h.slack ?? '',
      h.signal ?? '',
    ]
      .map(csvEscape)
      .join(',');
  });
  return [headers.join(','), ...rows].join('\n');
}

export function exportContactsVCard(contacts: LocalContact[]): string {
  return contacts
    .map((c) => {
      const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${c.name}`];
      if (c.email) lines.push(`EMAIL:${c.email}`);
      if (c.phone) lines.push(`TEL;TYPE=CELL:${c.phone}`);
      const ig = c.instagram ?? c.handles?.instagram;
      const tg = c.telegram ?? c.handles?.telegram;
      const dc = c.discord ?? c.handles?.discord;
      const xh = c.handles?.x;
      if (ig) lines.push(`X-SOCIALPROFILE;TYPE=instagram:https://instagram.com/${ig}`);
      if (tg) lines.push(`X-SOCIALPROFILE;TYPE=telegram:https://t.me/${tg}`);
      if (dc) lines.push(`X-SOCIALPROFILE;TYPE=discord:${dc}`);
      if (xh) lines.push(`X-SOCIALPROFILE;TYPE=x:https://x.com/${xh}`);
      lines.push('END:VCARD');
      return lines.join('\r\n');
    })
    .join('\r\n');
}
