const crypto  = require('crypto');
const { sendMessage } = require('./whatsapp');
const { buildMessage } = require('./templates');

// ─── HMAC verification middleware ─────────────────────────────────────────────

/**
 * Verifies the X-Shopify-Hmac-Sha256 header against the raw request body.
 * Must be used AFTER express.raw() so req.body is still a Buffer.
 */
function verifyHmac(req, res, next) {
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET;

  if (!secret) {
    console.warn('[Webhook] SHOPIFY_WEBHOOK_SECRET not set — skipping HMAC check (unsafe!)');
    return next();
  }

  const header = req.headers['x-shopify-hmac-sha256'];
  if (!header) {
    return res.status(401).json({ error: 'Missing HMAC header' });
  }

  const computed = crypto
    .createHmac('sha256', secret)
    .update(req.body) // req.body is a raw Buffer here (express.raw)
    .digest('base64');

  const valid = crypto.timingSafeEqual(
    Buffer.from(header),
    Buffer.from(computed)
  );

  if (!valid) {
    console.warn('[Webhook] HMAC mismatch — request rejected');
    return res.status(401).json({ error: 'Invalid HMAC signature' });
  }

  next();
}

// ─── Webhook handler ──────────────────────────────────────────────────────────

async function handleShopifyWebhook(req, res) {
  const topic = req.headers['x-shopify-topic'];
  let order;

  try {
    order = JSON.parse(req.body.toString());
    console.log("[Webhook] Parsed order data:", JSON.stringify(order, null, 2))
  } catch {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  // Respond to Shopify immediately — they expect a 200 within 5 seconds
  res.status(200).json({ received: true });

  console.log(`[Webhook] Received: ${topic} — order #${order.order_number || order.id}`);

  // Build the message for this event
  const message = buildMessage(topic, order);
  if (!message) {
    console.log(`[Webhook] No template for topic "${topic}" — skipping`);
    return;
  }

  // Get the customer phone number
  const phone = getOrderPhone(order);
  if (!phone) {
    console.warn(`[Webhook] Order #${order.order_number} has no phone number — skipping`);
    return;
  }
console.log("[Webhook] Sending message to", phone, ":", message);
  // Fire and forget — errors are logged but don't affect the 200 response already sent
  sendMessage(phone, message)
    .then(() => console.log(`[Webhook] ✓ WhatsApp sent for order #${order.order_number}`))
    .catch(err => console.error(`[Webhook] ✗ WhatsApp send failed: ${err.message}`));
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Country code to international dialing code mapping
 */
const COUNTRY_CODE_MAP = {
  'IN': '91',   // India
  'US': '1',    // United States
  'GB': '44',   // United Kingdom
  'AU': '61',   // Australia
  'CA': '1',    // Canada
  'DE': '49',   // Germany
  'FR': '33',   // France
  'IT': '39',   // Italy
  'ES': '34',   // Spain
  'BR': '55',   // Brazil
  'MX': '52',   // Mexico
  'SG': '65',   // Singapore
  'NZ': '64',   // New Zealand
  'JP': '81',   // Japan
  'CN': '86',   // China
  'KR': '82',   // South Korea
  'TH': '66',   // Thailand
  'AE': '971',  // UAE
  'NL': '31',   // Netherlands
  'SE': '46',   // Sweden
};

/**
 * Normalize phone number to E.164 format with country code.
 * If phone doesn't start with +, prepend the country code.
 */
function normalizePhone(phone, countryCode) {
  if (!phone) return null;
  
  phone = phone.trim();
  
  // Already in E.164 format (+...)
  if (phone.startsWith('+')) {
    return phone;
  }
  
  // Get the dialing code for this country
  const dialingCode = COUNTRY_CODE_MAP[countryCode];
  if (!dialingCode) {
    console.warn(`[Phone] Unknown country code: ${countryCode}, returning phone as-is`);
    return phone;
  }
  
  // Prepend + and dialing code
  return `+${dialingCode}${phone}`;
}

/**
 * Extract the best available phone number from a Shopify order.
 * Priority: shipping address > billing address > customer > customer default address
 * Ensures country code is included in E.164 format.
 */
function getOrderPhone(order) {
  // Try shipping address first
  if (order.shipping_address?.phone) {
    return normalizePhone(order.shipping_address.phone, order.shipping_address.country_code);
  }
  
  // Try billing address
  if (order.billing_address?.phone) {
    return normalizePhone(order.billing_address.phone, order.billing_address.country_code);
  }
  
  // Try customer phone (usually already formatted)
  if (order.customer?.phone) {
    return normalizePhone(order.customer.phone, order.billing_address?.country_code);
  }
  
  // Try customer default address
  if (order.customer?.default_address?.phone) {
    return normalizePhone(order.customer.default_address.phone, order.customer.default_address.country_code);
  }
  
  return null;
}

module.exports = { verifyHmac, handleShopifyWebhook };
