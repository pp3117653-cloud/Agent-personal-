export type DirectAppId =
  | 'whatsapp'
  | 'instagram'
  | 'telegram'
  | 'gmail'
  | 'discord'
  | 'slack'
  | 'x'
  | 'linkedin'
  | 'messenger'
  | 'sms';

export interface DirectAppDefinition {
  id: DirectAppId;
  name: string;
  category: 'Messaging' | 'Social' | 'Email & Work';
  description: string;
  targetLabel: string;
  targetPlaceholder: string;
  supportsPrefillText: boolean;
  prefillNote: string;
  defaultWebUrl: string;
  qrHint: string;
  exampleTarget: string;
}

export interface SavedDirectApp {
  id: string;
  appId: DirectAppId | 'custom';
  name: string;
  target: string;
  customUrl?: string;
  saved: boolean;
  lastMessage?: string;
}

export const DIRECT_APPS: DirectAppDefinition[] = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    category: 'Messaging',
    description: 'Open a direct chat with your drafted message pre-filled, or scan a QR code straight from your phone.',
    targetLabel: 'Phone number with country code (optional)',
    targetPlaceholder: 'e.g., 94771234567 or leave blank for WhatsApp Web',
    supportsPrefillText: true,
    prefillNote: 'Message is pre-filled directly in the WhatsApp composer.',
    defaultWebUrl: 'https://web.whatsapp.com/',
    qrHint: 'Scan with your phone camera to open WhatsApp with the message ready to send.',
    exampleTarget: '',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    category: 'Social',
    description: 'Jump directly to your Instagram DM inbox or any profile/creator handle — with one-tap draft copy & phone QR.',
    targetLabel: 'Username handle (optional)',
    targetPlaceholder: 'e.g., yourbrand (leave blank for DM inbox)',
    supportsPrefillText: false,
    prefillNote: 'Instagram does not allow web pre-fill in DMs — message is copied automatically so you can paste in one tap.',
    defaultWebUrl: 'https://www.instagram.com/direct/inbox/',
    qrHint: 'Scan with your phone camera to open the Instagram profile or DM inbox.',
    exampleTarget: '',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    category: 'Messaging',
    description: 'Open a Telegram chat or share composer directly via username link and scannable QR code.',
    targetLabel: 'Username or channel (optional)',
    targetPlaceholder: 'e.g., mychannel (leave blank to pick a chat)',
    supportsPrefillText: true,
    prefillNote: 'Message text is pre-filled when using Share or direct link.',
    defaultWebUrl: 'https://web.telegram.org/',
    qrHint: 'Scan to open Telegram directly on your phone with the draft ready.',
    exampleTarget: '',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    category: 'Email & Work',
    description: 'Open Gmail Compose directly with recipient, subject, and AI-drafted email body already filled in.',
    targetLabel: 'Recipient email (optional)',
    targetPlaceholder: 'e.g., hello@example.com',
    supportsPrefillText: true,
    prefillNote: 'Recipient and message body are pre-filled in Gmail Compose.',
    defaultWebUrl: 'https://mail.google.com/mail/?view=cm',
    qrHint: 'Scan to open Gmail Compose on your device with your drafted email.',
    exampleTarget: '',
  },
  {
    id: 'messenger',
    name: 'Messenger',
    category: 'Messaging',
    description: 'Launch Facebook Messenger directly to any page or username handle via m.me short link or QR.',
    targetLabel: 'Page or username (optional)',
    targetPlaceholder: 'e.g., yourpage',
    supportsPrefillText: true,
    prefillNote: 'Passes text parameter when supported by the Messenger app.',
    defaultWebUrl: 'https://www.messenger.com/',
    qrHint: 'Scan to open the conversation directly inside Messenger.',
    exampleTarget: '',
  },
  {
    id: 'discord',
    name: 'Discord',
    category: 'Messaging',
    description: 'Jump directly into Discord or a specific server invite link with your drafted reply copied and ready.',
    targetLabel: 'Server invite or channel URL (optional)',
    targetPlaceholder: 'e.g., https://discord.gg/yourinvite',
    supportsPrefillText: false,
    prefillNote: 'Message draft is copied to your clipboard before opening Discord.',
    defaultWebUrl: 'https://discord.com/app',
    qrHint: 'Scan to jump straight to Discord or the invite link on your phone.',
    exampleTarget: '',
  },
  {
    id: 'slack',
    name: 'Slack',
    category: 'Email & Work',
    description: 'Open your Slack workspace or channel URL directly — copy drafted updates in one click.',
    targetLabel: 'Workspace or channel HTTPS URL (optional)',
    targetPlaceholder: 'e.g., https://app.slack.com/client/...',
    supportsPrefillText: false,
    prefillNote: 'Message draft is copied to your clipboard before opening Slack.',
    defaultWebUrl: 'https://app.slack.com/client',
    qrHint: 'Scan to open your Slack workspace on mobile.',
    exampleTarget: '',
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    category: 'Social',
    description: 'Open the X post composer with your drafted post pre-filled, or generate a quick hand-off QR.',
    targetLabel: 'Username handle (optional)',
    targetPlaceholder: 'e.g., yourhandle (leave blank to compose a post)',
    supportsPrefillText: true,
    prefillNote: 'Draft text is pre-filled straight into the X post composer.',
    defaultWebUrl: 'https://x.com/compose/post',
    qrHint: 'Scan to open the pre-filled post composer in the X app.',
    exampleTarget: '',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    category: 'Social',
    description: 'Jump straight to LinkedIn Messaging or any profile page with your polished draft copied.',
    targetLabel: 'Profile slug or HTTPS URL (optional)',
    targetPlaceholder: 'e.g., in/yourname (leave blank for Messaging)',
    supportsPrefillText: false,
    prefillNote: 'LinkedIn draft is copied automatically for quick pasting.',
    defaultWebUrl: 'https://www.linkedin.com/messaging/',
    qrHint: 'Scan to open LinkedIn Messaging or the target profile.',
    exampleTarget: '',
  },
  {
    id: 'sms',
    name: 'SMS Text',
    category: 'Messaging',
    description: 'Generate a universal sms: QR code so any iPhone or Android opens Messages with text ready.',
    targetLabel: 'Phone number (optional)',
    targetPlaceholder: 'e.g., +94771234567',
    supportsPrefillText: true,
    prefillNote: 'Phone number and message body are encoded inside the SMS URI.',
    defaultWebUrl: 'sms:',
    qrHint: 'Scan with your phone camera to open your native SMS app pre-filled.',
    exampleTarget: '',
  },
];

export const OPTIONAL_SELF_HOSTED_BRIDGES = [
  {
    id: 'baileys',
    name: 'WhiskeySockets/Baileys',
    app: 'WhatsApp (WebSocket QR)',
    url: 'https://github.com/WhiskeySockets/Baileys',
    note: 'Lightweight Node.js WebSocket client (no Chromium needed) that prints a real WhatsApp Web QR code in your own terminal.',
  },
  {
    id: 'wwebjs',
    name: 'wwebjs/whatsapp-web.js',
    app: 'WhatsApp (Browser QR)',
    url: 'https://github.com/wwebjs/whatsapp-web.js',
    note: 'Node.js Puppeteer wrapper for WhatsApp Web running locally on your computer with QR pairing.',
  },
];

export function sanitizePhoneDigits(input: string): string {
  return input.replace(/[^\d]/g, '').slice(0, 15);
}

export function sanitizeHandle(input: string): string {
  return input
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 64);
}

export function isSafeLaunchUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  if (value.startsWith('sms:') || value.startsWith('mailto:')) {
    return !/[\r\n]/.test(value);
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function buildDirectAppUrl(
  appId: DirectAppId,
  rawTarget: string,
  rawMessage: string,
  rawSubject?: string
): string {
  const target = rawTarget.trim();
  const message = rawMessage.trim().slice(0, 1500);
  const encodedMsg = encodeURIComponent(message);

  switch (appId) {
    case 'whatsapp': {
      const digits = sanitizePhoneDigits(target);
      if (digits) {
        return message
          ? `https://wa.me/${digits}?text=${encodedMsg}`
          : `https://wa.me/${digits}`;
      }
      if (message) {
        return `https://api.whatsapp.com/send?text=${encodedMsg}`;
      }
      return 'https://web.whatsapp.com/';
    }

    case 'instagram': {
      const handle = sanitizeHandle(target);
      return handle
        ? `https://www.instagram.com/${handle}/`
        : 'https://www.instagram.com/direct/inbox/';
    }

    case 'telegram': {
      const handle = sanitizeHandle(target);
      if (handle) {
        return message
          ? `https://t.me/${handle}?text=${encodedMsg}`
          : `https://t.me/${handle}`;
      }
      if (message) {
        return `https://t.me/share/url?url=${encodeURIComponent('https://t.me')}&text=${encodedMsg}`;
      }
      return 'https://web.telegram.org/';
    }

    case 'gmail': {
      const params = new URLSearchParams();
      params.set('view', 'cm');
      if (target && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
        params.set('to', target);
      }
      if (rawSubject?.trim()) {
        params.set('su', rawSubject.trim().slice(0, 200));
      }
      if (message) {
        params.set('body', message);
      }
      return `https://mail.google.com/mail/?${params.toString()}`;
    }

    case 'messenger': {
      const handle = sanitizeHandle(target);
      if (handle) {
        return message
          ? `https://m.me/${handle}?text=${encodedMsg}`
          : `https://m.me/${handle}`;
      }
      return 'https://www.messenger.com/';
    }

    case 'discord': {
      if (target && isSafeLaunchUrl(target) && target.startsWith('https://')) {
        try {
          const parsed = new URL(target);
          if (
            parsed.hostname === 'discord.com' ||
            parsed.hostname === 'discord.gg' ||
            parsed.hostname === 'www.discord.com'
          ) {
            return parsed.toString();
          }
        } catch {
          // fallback below
        }
      }
      return 'https://discord.com/app';
    }

    case 'slack': {
      if (target && target.startsWith('https://')) {
        try {
          const parsed = new URL(target);
          if (
            parsed.hostname === 'app.slack.com' ||
            parsed.hostname.endsWith('.slack.com')
          ) {
            return parsed.toString();
          }
        } catch {
          // fallback below
        }
      }
      return 'https://app.slack.com/client';
    }

    case 'x': {
      if (message) {
        return `https://x.com/intent/tweet?text=${encodedMsg}`;
      }
      const handle = sanitizeHandle(target);
      return handle ? `https://x.com/${handle}` : 'https://x.com/compose/post';
    }

    case 'linkedin': {
      if (target && /:\/\/|^www\./i.test(target)) {
        try {
          const parsed = new URL(target.startsWith('http') ? target : `https://${target}`);
          if (
            parsed.protocol === 'https:' &&
            (parsed.hostname === 'linkedin.com' || parsed.hostname === 'www.linkedin.com')
          ) {
            return parsed.toString();
          }
        } catch {
          // fallback below
        }
        return 'https://www.linkedin.com/messaging/';
      }
      const cleanSlug = target.replace(/^\/+/, '').replace(/[^a-zA-Z0-9/_-]/g, '');
      if (cleanSlug) {
        return `https://www.linkedin.com/${cleanSlug}`;
      }
      return 'https://www.linkedin.com/messaging/';
    }

    case 'sms': {
      const digits = sanitizePhoneDigits(target);
      const base = digits ? `sms:+${digits}` : 'sms:';
      return message ? `${base}?body=${encodedMsg}` : base;
    }
  }
}

export function isValidDirectBridgeUrl(raw: string): {
  ok: boolean;
  normalized?: string;
  error?: string;
} {
  const value = raw.trim();
  if (!value) {
    return { ok: false, error: 'Enter your local companion URL (e.g., http://localhost:3001).' };
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { ok: false, error: 'Invalid URL format. Include http:// or https://.' };
  }
  const isLoopback =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '::1';
  if (parsed.protocol === 'http:' && !isLoopback) {
    return {
      ok: false,
      error: 'Plain HTTP is only allowed for localhost / 127.0.0.1. Use HTTPS for remote hosts.',
    };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// (localhost) or https:// URLs are supported.' };
  }
  return { ok: true, normalized: parsed.toString().replace(/\/+$/, '') };
}

export function buildPromptDirectAppsSection(savedApps: SavedDirectApp[]): string {
  const active = savedApps.filter((a) => a.saved);
  if (active.length === 0) return '';
  const lines = active.map((app) => {
    const targetInfo = app.target.trim() ? ` (target: ${app.target.trim().slice(0, 80)})` : '';
    return `- ${app.name}${targetInfo}`;
  });
  return `\n\nDIRECT APP SHORTCUTS (no API — user sends drafts via direct link or QR hand-off):\n${lines.join('\n')}\nWhen drafting messages for these apps, keep formatting crisp and ready to paste or send (never claim you automatically sent a message or read private DMs).`;
}

export function buildLocalQrBridgeGuide(): string {
  return `# Optional Self-Hosted QR Companion Bridge Guide

Atelier Agent does **not** store your Instagram or WhatsApp password, run headless scrapers inside the cloud app, or fake QR logins.

If you want true two-way WhatsApp automation on your **own computer**, you can run an open-source QR-paired bridge locally and test its health URL in **Extensions → Direct Apps & QR**.

## Open-source options (verify account ToS before using)
- **WhiskeySockets/Baileys** (WhatsApp WebSocket QR, no Chromium): https://github.com/WhiskeySockets/Baileys
- **wwebjs/whatsapp-web.js** (WhatsApp Web Puppeteer QR): https://github.com/wwebjs/whatsapp-web.js

## Minimal safety checklist
1. Run the bridge **only on localhost** (\`http://127.0.0.1:3001\`). Never expose an unauthenticated bridge to the public internet.
2. Expose a lightweight \`GET /health\` endpoint returning \`{ "ok": true, "status": "qr-ready" }\` with CORS allowed for your local browser tab.
3. Keep session auth folders out of Git (\`.gitignore\`).
4. Require manual approval before sending bulk or automated messages — unofficial automation can trigger account bans on WhatsApp or Instagram.
5. Prefer **Direct Link & Phone QR Hand-off** for daily replies: zero ban risk, zero API keys, and instant mobile opening.
`;
}
