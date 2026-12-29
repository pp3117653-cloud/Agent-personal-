export type PairedProviderId =
  | 'github'
  | 'linkedin'
  | 'meta'
  | 'slack'
  | 'discord'
  | 'notion'
  | 'whatsapp-bridge'
  | 'google-workspace';

export interface PairedProviderStatus {
  id: Exclude<PairedProviderId, 'whatsapp-bridge' | 'google-workspace'>;
  name: string;
  description: string;
  dashboardUrl: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  configured: boolean;
  connected: boolean;
  accountLabel: string | null;
  connectedAt: string | null;
  capabilities: Array<{ id: string; label: string; approvalRequired: boolean }>;
}

export interface ParsedToolAction {
  id: string;
  provider: PairedProviderId;
  action: string;
  title: string;
  params: Record<string, unknown>;
}

const VALID_PROVIDERS = new Set<string>([
  'github',
  'linkedin',
  'meta',
  'slack',
  'discord',
  'notion',
  'whatsapp-bridge',
  'google-workspace',
]);

export function parseToolActions(rawText: string): {
  cleanedText: string;
  actions: ParsedToolAction[];
} {
  const actions: ParsedToolAction[] = [];
  const pattern = /<tool_action\s+([^>]+)>([\s\S]*?)<\/tool_action>/gi;

  const cleanedText = rawText.replace(pattern, (_full, attrStr: string, body: string) => {
    const getAttr = (name: string) => {
      const m = attrStr.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i'));
      return m ? m[1].trim() : '';
    };
    const providerRaw = getAttr('provider').toLowerCase();
    const action = getAttr('action');
    const title = getAttr('title') || action || 'Run paired app action';
    if (!VALID_PROVIDERS.has(providerRaw) || !action) {
      return '';
    }
    let params: Record<string, unknown> = {};
    const trimmed = body.trim();
    if (trimmed) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          params = parsed as Record<string, unknown>;
        }
      } catch {
        return '';
      }
    }
    actions.push({
      id: `action-${actions.length + 1}-${action.replace(/[^a-z0-9]/gi, '')}`,
      provider: providerRaw as PairedProviderId,
      action,
      title,
      params,
    });
    return '';
  });

  return { cleanedText: cleanedText.trim(), actions };
}

export function buildPairedAppsPromptSection(
  providers: PairedProviderStatus[],
  localBridgeConnected: boolean
): string {
  const connected = providers.filter((p) => p.connected);
  const lines: string[] = [];

  for (const p of connected) {
    const caps = p.capabilities.map((c) => c.id).join(', ');
    lines.push(
      `- ${p.name} (provider="${p.id}", account: ${p.accountLabel || 'paired'}) — allowed actions: ${caps}`
    );
  }
  if (localBridgeConnected) {
    lines.push(
      '- WhatsApp Local QR Bridge (provider="whatsapp-bridge") — allowed actions: whatsapp.send_message (params: { "to": "94771234567", "text": "..." }), whatsapp.list_messages'
    );
  }

  if (lines.length === 0) {
    return `\n\nPAIRED APPS STATUS: No external OAuth apps or local WhatsApp QR bridge are currently paired in this session. Never claim you read or sent messages on LinkedIn, Instagram, WhatsApp, Slack, Discord, GitHub, or Notion. Instead, draft the message/content cleanly and direct the user to Extensions → Paired Apps (or Direct Apps & QR for instant zero-API QR hand-off).`;
  }

  return `\n\nCURRENTLY PAIRED APPS (execute ONLY via user-approved <tool_action> blocks — never claim an action already ran):\n${lines.join('\n')}\n\nWhen the user asks you to perform a real action on one of the paired apps above, emit a <tool_action> block so Atelier Agent displays an Approve & Run button:\n<tool_action provider="linkedin" action="linkedin.create_post" title="Publish LinkedIn Post">\n{"text":"Your drafted post text here"}\n</tool_action>\nAvailable param shapes: github.create_issue {"repo":"owner/repo","title":"...","body":"..."}, slack.post_message {"channel":"C123...","text":"..."}, notion.search_pages {"query":"..."}, linkedin.create_post {"text":"..."}, whatsapp.send_message {"to":"94771234567","text":"..."}.`;
}

export function generateLocalWhatsAppBridgeScript(): string {
  return `/**
 * Atelier Agent — Local WhatsApp QR Companion Bridge (Zero API Key)
 *
 * Runs strictly on YOUR computer (http://127.0.0.1:3001).
 * Uses WhiskeySockets/Baileys to display a real WhatsApp Web QR code in
 * Extensions -> Paired Apps so your AI can draft & send approved messages.
 *
 * Setup (once):
 *   mkdir atelier-wa-bridge && cd atelier-wa-bridge
 *   npm init -y
 *   npm pkg set type=module
 *   npm install @whiskeysockets/baileys qrcode pino
 *   node atelier-whatsapp-bridge.mjs
 *
 * Safety note: Unofficial automation may violate WhatsApp ToS.
 * Keep auth_info/ private and never expose port 3001 to the public internet.
 */
import http from 'node:http';
import makeWASocket, { DisconnectReason, useMultiFileAuthState } from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import pino from 'pino';

const PORT = 3001;
const HOST = '127.0.0.1';
const state = {
  connected: false,
  qrDataUrl: null,
  user: null,
  messages: [],
};
let sock = null;

async function startWhatsApp() {
  const { state: authState, saveCreds } = await useMultiFileAuthState('./auth_info');
  sock = makeWASocket({
    auth: authState,
    logger: pino({ level: 'silent' }),
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      state.qrDataUrl = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
      state.connected = false;
      console.log('Scan the QR code inside Atelier Agent -> Extensions -> Paired Apps.');
    }
    if (connection === 'open') {
      state.connected = true;
      state.qrDataUrl = null;
      state.user = sock.user?.name || sock.user?.id || 'WhatsApp Connected';
      console.log('WhatsApp paired:', state.user);
    }
    if (connection === 'close') {
      state.connected = false;
      const shouldReconnect =
        lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) {
        setTimeout(startWhatsApp, 2000);
      } else {
        console.log('Logged out. Delete ./auth_info and restart to pair again.');
      }
    }
  });

  sock.ev.on('messages.upsert', ({ messages }) => {
    for (const m of messages) {
      if (!m.message || m.key.fromMe) continue;
      const text =
        m.message.conversation ||
        m.message.extendedTextMessage?.text ||
        '';
      if (!text) continue;
      state.messages.unshift({
        id: m.key.id,
        from: m.key.remoteJid,
        pushName: m.pushName || 'Contact',
        text,
        timestamp: new Date().toISOString(),
      });
      state.messages = state.messages.slice(0, 20);
    }
  });
}

function sendJson(res, status, data, origin) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {}, origin);
    return;
  }

  if (req.url === '/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, connected: state.connected, user: state.user }, origin);
    return;
  }

  if (req.url === '/qr' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, connected: state.connected, user: state.user, qrDataUrl: state.qrDataUrl }, origin);
    return;
  }

  if (req.url === '/messages' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, messages: state.messages }, origin);
    return;
  }

  if (req.url === '/send' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', async () => {
      try {
        if (!state.connected || !sock) {
          sendJson(res, 400, { ok: false, error: 'WhatsApp is not paired yet. Scan the QR first.' }, origin);
          return;
        }
        const { to, text } = JSON.parse(body || '{}');
        const digits = String(to || '').replace(/[^\\d]/g, '');
        if (!digits || !String(text || '').trim()) {
          sendJson(res, 400, { ok: false, error: 'Provide recipient phone digits and message text.' }, origin);
          return;
        }
        const jid = digits + '@s.whatsapp.net';
        await sock.sendMessage(jid, { text: String(text).trim() });
        sendJson(res, 200, { ok: true, summary: 'Sent WhatsApp message to ' + digits + '.' }, origin);
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err?.message || 'Send failed.' }, origin);
      }
    });
    return;
  }

  sendJson(res, 404, { ok: false, error: 'Not found' }, origin);
});

server.listen(PORT, HOST, () => {
  console.log(\`Atelier WhatsApp QR bridge listening on http://\${HOST}:\${PORT}\`);
  startWhatsApp().catch((err) => console.error('Bridge error:', err));
});
`;
}
