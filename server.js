require('dotenv').config();

const express = require('express');
const path    = require('path');
const { sendMessage, getStatus, getQr } = require('./whatsapp');
const { verifyHmac, handleShopifyWebhook } = require('./webhooks');

const app  = express();
const PORT = process.env.PORT || 3000;

// ─── Basic auth for admin panel (optional) ───────────────────────────────────

if (process.env.ADMIN_USER && process.env.ADMIN_PASS) {
  app.use((req, res, next) => {
    // Allow Shopify webhooks without auth
    if (req.path.startsWith('/webhooks/')) return next();

    const auth = req.headers.authorization || '';
    const [type, credentials] = auth.split(' ');
    if (type !== 'Basic' || !credentials) {
      res.set('WWW-Authenticate', 'Basic realm="Admin"');
      return res.status(401).send('Authentication required');
    }
    const [user, pass] = Buffer.from(credentials, 'base64').toString().split(':');
    if (user !== process.env.ADMIN_USER || pass !== process.env.ADMIN_PASS) {
      res.set('WWW-Authenticate', 'Basic realm="Admin"');
      return res.status(401).send('Invalid credentials');
    }
    next();
  });
}

// ─── Static admin UI ─────────────────────────────────────────────────────────

app.use(express.static(path.join(__dirname, 'public')));

// ─── Shopify webhooks (raw body for HMAC verification) ───────────────────────

app.post(
  '/webhooks/shopify',
  express.raw({ type: 'application/json' }),
  verifyHmac,
  handleShopifyWebhook
);

// ─── Admin REST API ───────────────────────────────────────────────────────────

app.use(express.json());

// GET /api/status — WhatsApp connection status
app.get('/api/status', (_req, res) => {
  res.json(getStatus());
});

// GET /api/qr — current QR code as base64 data URL
app.get('/api/qr', (_req, res) => {
  const qr = getQr();
  if (!qr) return res.status(404).json({ error: 'No QR available' });
  res.json({ qr });
});

// POST /api/send — send a single message
// Body: { phone: "+61412345678", message: "Hello!" }
app.post('/api/send', async (req, res) => {
  const { phone, message } = req.body || {};
  if (!phone || !message) {
    return res.status(400).json({ error: '"phone" and "message" are required' });
  }
  try {
    await sendMessage(phone, message);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/broadcast — send to multiple numbers with a delay between each
// Body: { phones: ["+61412...", "+91987..."], message: "Big sale!", delayMs: 3000 }
app.post('/api/broadcast', async (req, res) => {
  const { phones, message, delayMs = 3000 } = req.body || {};
  if (!Array.isArray(phones) || !phones.length || !message) {
    return res.status(400).json({ error: '"phones" array and "message" are required' });
  }

  const results = [];
  for (const phone of phones) {
    try {
      await sendMessage(phone, message);
      results.push({ phone, success: true });
    } catch (err) {
      results.push({ phone, success: false, error: err.message });
    }
    // Rate-limit: wait between messages to avoid WA spam detection
    if (phones.indexOf(phone) < phones.length - 1) {
      await new Promise(r => setTimeout(r, delayMs));
    }
  }

  res.json({ sent: results.filter(r => r.success).length, failed: results.filter(r => !r.success).length, results });
});

// ─── Start ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`[Server] Admin panel: http://localhost:${PORT}`);
  console.log(`[Server] Webhook URL: http://YOUR_SERVER:${PORT}/webhooks/shopify`);
});
