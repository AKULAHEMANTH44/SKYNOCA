import type {
  CustomInstalledApp,
  CustomVoiceMacro,
  LaunchedWebAction,
  LocalContact,
  ScreenAnnotation,
} from '../types/studio';
import {
  DEFAULT_SITE_SHORTCUTS,
  parseSiteSearchCommentValue,
  resolveSiteSearchUrl,
} from './voiceEngine';

function escapePy(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

function escapeSh(str: string): string {
  return str.replace(/'/g, "'\\''");
}

function escapePs(str: string): string {
  return str.replace(/`/g, '``').replace(/"/g, '`"').replace(/\$/g, '`$');
}

export interface CompanionScriptPayload {
  macros: CustomVoiceMacro[];
  launchedSites: LaunchedWebAction[];
  annotations: ScreenAnnotation[];
  contacts?: LocalContact[];
  customApps?: CustomInstalledApp[];
}

export function buildPythonCompanionScript(params: CompanionScriptPayload): string {
  const macroDictEntries = params.macros.map((m) => {
    const actionsPy = m.actions
      .map((a) => {
        if (a.kind === 'open-url') {
          return `        {"kind": "open-url", "label": "${escapePy(a.label)}", "value": "${escapePy(a.value)}"},`;
        }
        if (a.kind === 'search-web') {
          const url = `https://www.google.com/search?q=${encodeURIComponent(a.value)}`;
          return `        {"kind": "open-url", "label": "${escapePy(a.label)}", "value": "${escapePy(url)}"},`;
        }
        if (a.kind === 'site-search-comment') {
          const parsed = parseSiteSearchCommentValue(a.value);
          return `        {"kind": "site-search-comment", "label": "${escapePy(a.label)}", "value": "", "site": "${escapePy(parsed.site)}", "query": "${escapePy(parsed.query)}", "comment": "${escapePy(parsed.comment)}"},`;
        }
        return `        {"kind": "${escapePy(a.kind)}", "label": "${escapePy(a.label)}", "value": "${escapePy(a.value)}"},`;
      })
      .join('\n');
    return `    "${escapePy(m.triggerPhrase.toLowerCase())}": {\n        "name": "${escapePy(m.name)}",\n        "actions": [\n${actionsPy}\n        ],\n    },`;
  });

  const coordLines = params.annotations.map(
    (a, i) => `    {"index": ${i + 1}, "label": "${escapePy(a.label)}", "x": ${a.x}, "y": ${a.y}, "hex": "${a.hex}"},`
  );

  const recentUrls = params.launchedSites
    .slice(0, 12)
    .map((s) => `    "${escapePy(s.url)}",`);

  const contactEntries = (params.contacts ?? []).map(
    (c) => `    "${escapePy(c.name.toLowerCase())}": "${escapePy(c.email)}",`
  );

  const handleEntries = (params.contacts ?? []).map((c) => {
    const combined: Record<string, string> = {
      ...(c.handles ?? {}),
      ...(c.instagram ? { instagram: c.instagram } : {}),
      ...(c.phone ? { phone: c.phone } : {}),
      ...(c.telegram ? { telegram: c.telegram } : {}),
      ...(c.messenger ? { messenger: c.messenger } : {}),
      ...(c.discord ? { discord: c.discord } : {}),
      ...(c.email ? { email: c.email } : {}),
    };
    const inner = Object.entries(combined)
      .map(([k, v]) => `"${escapePy(k)}": "${escapePy(v)}"`)
      .join(', ');
    return `    "${escapePy(c.name.toLowerCase())}": {${inner}},`;
  });

  const customAppEntries = (params.customApps ?? []).flatMap((app) => {
    const safeUri = app.uriTemplate.replace(/{handle}/g, '{h}').replace(/{text}/g, '{m}');
    const fallbackUri = app.uriTemplate.replace(/{handle}/g, '').replace(/{text}/g, '{m}');
    const entries = [
      `    "${escapePy(app.id.toLowerCase())}": ("${escapePy(safeUri)}", "${escapePy(fallbackUri)}"),`,
    ];
    const lowLabel = app.label.toLowerCase();
    if (lowLabel && lowLabel !== app.id.toLowerCase()) {
      entries.push(
        `    "${escapePy(lowLabel)}": ("${escapePy(safeUri)}", "${escapePy(fallbackUri)}"),`
      );
    }
    return entries;
  });

  return `#!/usr/bin/env python3
"""
Skynoca — Local Laptop Companion Script
Zero API keys · Zero local LLMs · Zero cloud dependencies · Pure Python stdlib

Usage:
  python3 skynoca_helper.py
  python3 skynoca_helper.py --run "morning desk"
  python3 skynoca_helper.py --recent
  python3 skynoca_helper.py --mail "myself" --subject "Quick update"
  python3 skynoca_helper.py --app instagram --to "alex" --message "hi"
  python3 skynoca_helper.py --site youtube --query "new folk songs" --comment "Amazing voice!"
  python3 skynoca_helper.py --site youtube --query "new folk songs" --comment "Amazing voice!" --autopaste
"""

import argparse
import platform
import shutil
import subprocess
import sys
import time
import urllib.parse
import webbrowser
from datetime import datetime

MACROS = {
${macroDictEntries.join('\n')}
}

RECENT_URLS = [
${recentUrls.join('\n')}
]

RECORDED_COORDINATES = [
${coordLines.join('\n')}
]

CONTACTS = {
${contactEntries.join('\n')}
}

APP_HANDLES = {
${handleEntries.join('\n')}
}

APP_TEMPLATES = {
    "instagram": ("instagram://user?username={h}", "instagram://direct-inbox"),
    "whatsapp": ("whatsapp://send?phone={p}&text={m}", "whatsapp://send?text={m}"),
    "telegram": ("tg://resolve?domain={h}&text={m}", "tg://msg_url?url=&text={m}"),
    "sms": ("sms:{p}?body={m}", "sms:?body={m}"),
    "snapchat": ("snapchat://add/{h}", "snapchat://"),
    "messenger": ("fb-messenger://user-thread/{h}", "fb-messenger://"),
    "linkedin": ("linkedin://in/{h}", "linkedin://messaging"),
    "discord": ("discord://discord.com/channels/@me", "discord://discord.com/channels/@me"),
    "signal": ("sgnl://signal.me/#p/{p}", "sgnl://"),
    "viber": ("viber://chat?number=%2B{p}&draft={m}", "viber://forward?text={m}"),
    "line": ("line://msg/text/{m}", "line://"),
    "skype": ("skype:{h}?chat", "skype:"),
    "facetime": ("facetime:{h}", "facetime:"),
    "zoom": ("zoommtg://zoom.us/start", "zoommtg://zoom.us/start"),
    "googlechat": ("https://chat.google.com/", "https://chat.google.com/"),
    "slack": ("slack://open", "slack://open"),
    "teams": ("msteams:/l/chat/0/0?users={h}&message={m}", "msteams:/l/chat/0/0"),
    "x": ("twitter://messages", "twitter://messages"),
    "reddit": ("reddit://www.reddit.com/user/{h}", "reddit://www.reddit.com/chat"),
    "tiktok": ("snssdk1233://user/profile/{h}", "snssdk1233://inbox"),
    "threads": ("barcelona://user?username={h}", "barcelona://"),
    "bluesky": ("bluesky://profile/{h}", "bluesky://messages"),
    "wechat": ("weixin://", "weixin://"),
    "kakaotalk": ("kakaotalk://", "kakaotalk://"),
${customAppEntries.join('\n')}
}

SITE_TEMPLATES = {
    "youtube": ("https://www.youtube.com/results?search_query={q}", "https://www.youtube.com"),
    "instagram": ("https://www.instagram.com/explore/search/keyword/?q={q}", "https://www.instagram.com"),
    "reddit": ("https://www.reddit.com/search/?q={q}", "https://www.reddit.com"),
    "tiktok": ("https://www.tiktok.com/search?q={q}", "https://www.tiktok.com"),
    "x": ("https://x.com/search?q={q}", "https://x.com"),
    "twitter": ("https://x.com/search?q={q}", "https://x.com"),
    "github": ("https://github.com/search?q={q}", "https://github.com"),
    "linkedin": ("https://www.linkedin.com/search/results/all/?keywords={q}", "https://www.linkedin.com"),
    "google": ("https://www.google.com/search?q={q}", "https://www.google.com"),
    "wikipedia": ("https://en.wikipedia.org/wiki/Special:Search?search={q}", "https://en.wikipedia.org"),
}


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


def paste_from_clipboard(delay: float = 1.2, send_enter: bool = False) -> bool:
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


def open_app_message(
    app: str,
    recipient: str,
    message: str,
    autopaste: bool = False,
    autosend: bool = False,
    delay: float = 1.2,
    prefer_web: bool = False,
) -> None:
    app = app.lower().strip()
    contact = APP_HANDLES.get(recipient.lower().strip(), {})
    target = recipient.strip().lstrip("@")
    handle = (contact.get(app) or target).lstrip("@")
    phone = (contact.get("phone") or target).replace(" ", "").replace("-", "").lstrip("+")
    tpl_pair = APP_TEMPLATES.get(app)
    if tpl_pair:
        idx = 1 if prefer_web else (0 if (handle or (phone and phone.isdigit())) else 1)
        tpl = tpl_pair[idx]
        uri = tpl.format(
            h=urllib.parse.quote(handle),
            p=urllib.parse.quote(phone if phone.isdigit() else ""),
            m=urllib.parse.quote(message),
        )
    else:
        uri = f"{app}://"
    if message:
        copied = copy_to_clipboard(message)
        print("Clipboard:", "Copied — just paste & send." if copied else message)
    print(f"Opening {app} -> {uri}")
    webbrowser.open(uri, new=2)
    if (autopaste or autosend) and message:
        pasted = paste_from_clipboard(delay, send_enter=autosend)
        action_name = "Auto-send (paste + Enter)" if autosend else "Auto-paste"
        print(f"{action_name}:", "Dispatched." if pasted else "Skipped (no OS paste utility found; paste manually).")


def open_site_search_comment(site: str, query: str = "", comment: str = "", autopaste: bool = False, delay: float = 1.2) -> None:
    key = (site or "youtube").lower().strip()
    tpl_pair = SITE_TEMPLATES.get(key)
    if tpl_pair:
        if query:
            url = tpl_pair[0].format(q=urllib.parse.quote_plus(query))
        else:
            url = tpl_pair[1]
    else:
        combined = f"{site} {query}".strip()
        url = f"https://www.google.com/search?q={urllib.parse.quote_plus(combined)}"
    if comment:
        copied = copy_to_clipboard(comment)
        print("Comment Clipboard:", "Copied — paste on the video/post." if copied else comment)
    print(f"Opening {site or 'browser'} -> {url}")
    webbrowser.open(url, new=2)
    if autopaste and comment:
        pasted = paste_from_clipboard(delay)
        print("Auto-paste:", "Sent paste shortcut." if pasted else "Skipped (no OS paste utility found; paste manually).")


def run_macro(key: str) -> None:
    macro = MACROS.get(key.lower().strip())
    if not macro:
        print(f"No macro named '{key}'. Available: {', '.join(MACROS.keys())}")
        return
    print(f"\\nRunning macro: {macro['name']}")
    for step in macro["actions"]:
        kind = step["kind"]
        label = step["label"]
        value = step["value"]
        if kind == "open-url" and value.startswith(("http://", "https://")):
            print(f"  -> Opening {label}: {value}")
            webbrowser.open(value, new=2)
        elif kind == "open-mail":
            print("  -> Opening default mail client")
            webbrowser.open("mailto:")
        elif kind == "open-app-message":
            parts = (value or "").split("|", 2)
            app = parts[0].strip() if len(parts) > 0 else "instagram"
            who = parts[1].strip() if len(parts) > 1 else ""
            msg = parts[2].strip() if len(parts) > 2 else ""
            open_app_message(app, who, msg)
        elif kind == "site-search-comment":
            open_site_search_comment(
                step.get("site", "youtube"),
                step.get("query", ""),
                step.get("comment", ""),
            )
        elif kind == "set-timer":
            parts = (value or "300|Timer").split("|", 1)
            secs = parts[0].strip()
            tlabel = parts[1].strip() if len(parts) > 1 else label
            print(f"  -> Timer step: {tlabel} ({secs}s)")
        elif kind == "save-note":
            fname = f"skynoca_note_{datetime.now().strftime('%Y%m%d_%H%M%S')}.txt"
            with open(fname, "w", encoding="utf-8") as fh:
                fh.write(value + "\\n")
            print(f"  -> Saved local note: {fname}")
        else:
            print(f"  -> Local step logged: {label} ({kind})")


def open_mail(recipient: str, subject: str = "", body: str = "") -> None:
    email = CONTACTS.get(recipient.lower().strip(), recipient.strip())
    params = {}
    if subject:
        params["subject"] = subject
    if body:
        params["body"] = body
    query = urllib.parse.urlencode(params)
    href = f"mailto:{email}" + (f"?{query}" if query else "")
    print(f"Opening default mail app for {email}...")
    webbrowser.open(href)


def interactive_menu() -> None:
    keys = list(MACROS.keys())
    print("Skynoca Local Helper (no API keys, no LLMs)")
    print("--------------------------------------------------")
    for idx, k in enumerate(keys, 1):
        print(f"  {idx}. {MACROS[k]['name']} (say: '{k}')")
    if RECENT_URLS:
        print(f"  R. Re-open {len(RECENT_URLS)} recent voice URLs")
    if CONTACTS:
        print(f"  M. Compose email to a local contact ({len(CONTACTS)} saved)")
    print("  A. Open Instagram / WhatsApp / Telegram / SMS and copy a message")
    print("  W. Open a website (YouTube, Instagram, Reddit...), search & copy a comment")
    if RECORDED_COORDINATES:
        print(f"  C. Print {len(RECORDED_COORDINATES)} recorded screen coordinates")
    print("  Q. Quit")
    choice = input("\\nSelect option: ").strip()
    low = choice.lower()
    if low == "q":
        return
    if low == "r":
        for u in RECENT_URLS:
            webbrowser.open(u, new=2)
        return
    if low == "m":
        print("Saved contacts:", ", ".join(CONTACTS.keys()))
        who = input("To (name or email): ").strip()
        subj = input("Subject: ").strip()
        open_mail(who, subj)
        return
    if low == "a":
        app = input("App (instagram/whatsapp/telegram/sms): ").strip() or "instagram"
        who = input("Recipient (contact name, @handle, or phone): ").strip()
        msg = input("Message: ").strip()
        open_app_message(app, who, msg)
        return
    if low == "w":
        site = input("Website (youtube/instagram/reddit/x/github/google): ").strip() or "youtube"
        query = input("Search query (optional): ").strip()
        comment = input("Comment to copy to clipboard (optional): ").strip()
        open_site_search_comment(site, query, comment)
        return
    if low == "c":
        for pt in RECORDED_COORDINATES:
            print(f"  #{pt['index']} {pt['label']}: ({pt['x']}, {pt['y']}) {pt['hex']}")
        return
    if choice.isdigit() and 1 <= int(choice) <= len(keys):
        run_macro(keys[int(choice) - 1])
    else:
        run_macro(choice)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Skynoca local companion")
    parser.add_argument("--run", help="Trigger phrase of the macro to run")
    parser.add_argument("--recent", action="store_true", help="Re-open recent voice URLs")
    parser.add_argument("--mail", help="Contact name or email address")
    parser.add_argument("--subject", default="", help="Email subject")
    parser.add_argument("--body", default="", help="Email body")
    parser.add_argument("--app", help="App name (instagram, whatsapp, telegram, sms)")
    parser.add_argument("--to", default="", help="Recipient handle, phone, or contact name")
    parser.add_argument("--message", default="", help="Message text to copy/prefill")
    parser.add_argument("--site", help="Website name (youtube, instagram, reddit, x, github, google)")
    parser.add_argument("--query", default="", help="Search query for --site")
    parser.add_argument("--comment", default="", help="Comment text to copy to clipboard")
    parser.add_argument("--autopaste", action="store_true", help="Optionally trigger OS paste shortcut after delay")
    parser.add_argument("--autosend", action="store_true", help="Paste clipboard text and press Enter to send directly")
    parser.add_argument("--web", action="store_true", help="Prefer web inbox/chat URL when opening app")
    parser.add_argument("--delay", type=float, default=1.6, help="Seconds to wait before --autopaste/--autosend (default 1.6)")
    args = parser.parse_args()
    if args.app:
        open_app_message(
            args.app,
            args.to,
            args.message,
            autopaste=args.autopaste,
            autosend=args.autosend,
            delay=args.delay,
            prefer_web=args.web,
        )
    elif args.site or args.comment:
        open_site_search_comment(args.site or "youtube", args.query, args.comment, autopaste=args.autopaste, delay=args.delay)
    elif args.recent:
        for url in RECENT_URLS:
            webbrowser.open(url, new=2)
    elif args.mail:
        open_mail(args.mail, args.subject, args.body)
    elif args.run:
        run_macro(args.run)
    else:
        interactive_menu()
    sys.exit(0)
`;
}

export function buildShellCompanionScript(params: CompanionScriptPayload): string {
  const macroCaseArms = params.macros.map((m) => {
    const cmds = m.actions
      .map((a) => {
        if (a.kind === 'open-url') {
          return `    open_url '${escapeSh(a.value)}'`;
        }
        if (a.kind === 'search-web') {
          return `    open_url 'https://www.google.com/search?q=${encodeURIComponent(a.value)}'`;
        }
        if (a.kind === 'site-search-comment') {
          const parsed = parseSiteSearchCommentValue(a.value);
          const built = resolveSiteSearchUrl(parsed.site, parsed.query, DEFAULT_SITE_SHORTCUTS);
          const commentLine = parsed.comment
            ? `\n    echo 'Comment to paste: ${escapeSh(parsed.comment)}'`
            : '';
          return `    open_url '${escapeSh(built.url)}'${commentLine}`;
        }
        if (a.kind === 'open-mail') {
          return `    open_url 'mailto:'`;
        }
        if (a.kind === 'save-note') {
          return `    printf '%s\\n' '${escapeSh(a.value)}' > "skynoca_note_$(date +%H%M%S).txt"`;
        }
        return `    echo 'Step: ${escapeSh(a.label)}'`;
      })
      .join('\n');
    return `  '${escapeSh(m.triggerPhrase.toLowerCase())}')\n${cmds}\n    ;;`;
  });

  const recentCmds = params.launchedSites
    .slice(0, 12)
    .map((s) => `    open_url '${escapeSh(s.url)}'`);

  const coordComments = params.annotations.map(
    (a, i) => `# Target ${i + 1}: ${a.label} at (${a.x}, ${a.y}) [${a.xPct}%, ${a.yPct}%] color ${a.hex}`
  );

  return `#!/usr/bin/env bash
# Skynoca — macOS/Linux Shell Helper (zero API keys, zero local LLMs)
# Usage: ./skynoca_helper.sh "morning desk"   OR   ./skynoca_helper.sh --recent
set -euo pipefail

open_url() {
  if command -v open >/dev/null 2>&1; then open "$1"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$1"
  else echo "$1"; fi
}

${coordComments.join('\n')}

TRIGGER="\${1:-${escapeSh(params.macros[0]?.triggerPhrase.toLowerCase() ?? 'morning desk')}}"
case "$(echo "$TRIGGER" | tr '[:upper:]' '[:lower:]')" in
${macroCaseArms.join('\n')}
  '--recent'|'recent')
${recentCmds.length > 0 ? recentCmds.join('\n') : "    echo 'No recent URLs recorded yet.'"}
    ;;
  '--coords'|'coords')
${coordComments.length > 0 ? coordComments.map((c) => `    echo '${escapeSh(c.slice(2))}'`).join('\n') : "    echo 'No screen coordinates recorded.'"}
    ;;
  *)
    echo "Available macros: ${params.macros.map((m) => m.triggerPhrase).join(', ')}, --recent, --coords"
    ;;
esac
`;
}

export function buildPowerShellCompanionScript(params: CompanionScriptPayload): string {
  const macroCases = params.macros.map((m) => {
    const cmds = m.actions
      .map((a) => {
        if (a.kind === 'open-url') {
          return `    Start-Process "${escapePs(a.value)}"`;
        }
        if (a.kind === 'search-web') {
          return `    Start-Process "https://www.google.com/search?q=${encodeURIComponent(a.value)}"`;
        }
        if (a.kind === 'site-search-comment') {
          const parsed = parseSiteSearchCommentValue(a.value);
          const built = resolveSiteSearchUrl(parsed.site, parsed.query, DEFAULT_SITE_SHORTCUTS);
          const clipLine = parsed.comment
            ? `\r\n    Set-Clipboard -Value "${escapePs(parsed.comment)}"`
            : '';
          return `    Start-Process "${escapePs(built.url)}"${clipLine}`;
        }
        if (a.kind === 'open-mail') {
          return `    Start-Process "mailto:"`;
        }
        if (a.kind === 'save-note') {
          return `    "${escapePs(a.value)}" | Out-File -FilePath "skynoca_note_$(Get-Date -Format HHmmss).txt" -Encoding UTF8`;
        }
        return `    Write-Host "Step: ${escapePs(a.label)}"`;
      })
      .join('\r\n');
    return `  "${escapePs(m.triggerPhrase.toLowerCase())}" {\r\n${cmds}\r\n  }`;
  });

  const recentCmds = params.launchedSites
    .slice(0, 12)
    .map((s) => `    Start-Process "${escapePs(s.url)}"`);

  const coordComments = params.annotations.map(
    (a, i) => `# Target ${i + 1}: ${a.label} at (${a.x}, ${a.y}) [${a.xPct}%, ${a.yPct}%] color ${a.hex}`
  );

  return `# Skynoca — Windows PowerShell Helper (zero API keys, zero local LLMs)
# Usage: .\\skynoca_helper.ps1 -Macro "morning desk"   OR   -Macro recent
param([string]$Macro = "${escapePs(params.macros[0]?.triggerPhrase.toLowerCase() ?? 'morning desk')}")

${coordComments.join('\r\n')}

switch ($Macro.ToLower()) {
${macroCases.join('\r\n')}
  "recent" {
${recentCmds.length > 0 ? recentCmds.join('\r\n') : '    Write-Host "No recent URLs recorded yet."'}
  }
  "coords" {
${coordComments.length > 0 ? coordComments.map((c) => `    Write-Host "${escapePs(c.slice(2))}"`).join('\r\n') : '    Write-Host "No screen coordinates recorded."'}
  }
  default {
    Write-Host "Available macros: ${params.macros.map((m) => m.triggerPhrase).join(', ')}, recent, coords"
  }
}
`;
}
