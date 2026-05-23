const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode');

// ─── State ────────────────────────────────────────────────────────────────────

let qrDataUrl  = null;   // Base64 PNG of the current QR code
let isReady    = false;  // True once WA is authenticated and connected
let clientInfo = null;   // Phone number / name once connected

// ─── Client ───────────────────────────────────────────────────────────────────

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: './.wwebjs_auth' }),
  puppeteer: {
    headless: true,
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
    ],
  },
});

client.on('qr', async (qr) => {
  console.log('[WA] New QR code — open http://localhost:' + (process.env.PORT || 3000) + ' to scan');
  qrDataUrl  = await qrcode.toDataURL(qr);
  isReady    = false;
  clientInfo = null;
});

client.on('ready', () => {
  isReady    = true;
  qrDataUrl  = null;
  clientInfo = client.info;
  console.log(`[WA] Connected as ${clientInfo?.pushname} (${clientInfo?.wid?.user})`);
});

client.on('authenticated', () => {
  console.log('[WA] Authenticated — loading session...');
});

client.on('auth_failure', (msg) => {
  console.error('[WA] Auth failure:', msg);
  isReady = false;
});

client.on('disconnected', (reason) => {
  console.warn('[WA] Disconnected:', reason);
  isReady    = false;
  clientInfo = null;
  // Auto-reinitialise after a brief pause
  setTimeout(() => client.initialize(), 5000);
});

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Send a WhatsApp message to a phone number.
 * @param {string} phone  International format, e.g. "+61412345678" or "61412345678"
 * @param {string} text   Message body (supports *bold*, _italic_, ~strikethrough~)
 */
async function sendMessage(phone, text) {
  if (!isReady) {
    throw new Error('WhatsApp is not connected. Scan the QR code first.');
  }
  const chatId = formatPhone(phone);
  await client.sendMessage(chatId, text);
  console.log(`[WA] ✓ Sent to ${chatId}`);
  return chatId;
}

/**
 * Get current connection status.
 */
function getStatus() {
  return {
    ready: isReady,
    hasQr: !!qrDataUrl,
    phone: clientInfo?.wid?.user  ?? null,
    name:  clientInfo?.pushname   ?? null,
  };
}

/**
 * Get the current QR code as a base64 data URL (or null if not available).
 */
function getQr() {
  return qrDataUrl;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Normalise any phone format to the whatsapp-web.js chatId format: digits@c.us
 * Handles: +61 412 345 678 / 0412345678 (Australian) / +91 98765 43210, etc.
 */
function formatPhone(phone) {
  const digits = String(phone).replace(/\D/g, '');
  if (!digits) throw new Error(`Invalid phone number: "${phone}"`);
  return `${digits}@c.us`;
}

// ─── Boot ─────────────────────────────────────────────────────────────────────

console.log('[WA] Initialising WhatsApp client...');
client.initialize();

module.exports = { sendMessage, getStatus, getQr };
