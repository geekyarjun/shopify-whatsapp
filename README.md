# shopify-whatsapp

Send WhatsApp order notifications from your Shopify store using whatsapp-web.js (free, no Meta Business API needed).

## What it does

- **Auto-notifies customers** on: order created, order paid, order shipped, order cancelled
- **Admin panel** at `localhost:3000` to send manual messages and offer broadcasts
- **Shopify webhook** receiver with HMAC signature verification

## Stack

- Node.js + Express
- [whatsapp-web.js](https://wwebjs.dev/) (Puppeteer-based WA automation)
- Shopify Webhooks

---

## Setup

### 1. Install dependencies

```bash
cd shopify-whatsapp
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:
```
SHOPIFY_WEBHOOK_SECRET=your_secret_from_shopify
SHOP_NAME=Your Store Name
ADMIN_USER=admin
ADMIN_PASS=yourpassword
```

### 3. Start the server

```bash
npm start
```

Open **http://localhost:3000** and scan the QR code with your phone (WhatsApp → Linked Devices → Link a Device).

### 4. Expose to the internet (for Shopify webhooks)

**Option A — Cheap VPS ($5/mo)**
Deploy to a DigitalOcean or Hetzner droplet. Your webhook URL will be:
`http://YOUR_SERVER_IP:3000/webhooks/shopify`

**Option B — ngrok (for local testing)**
```bash
npx ngrok http 3000
```
Use the `https://xxxx.ngrok.io` URL as your webhook URL.

### 5. Register webhooks in Shopify

1. Shopify Admin → **Settings → Notifications → Webhooks**
2. Create a webhook for each event, pointing to `YOUR_URL/webhooks/shopify`:
   - `Order creation`
   - `Order payment`
   - `Order fulfillment`
   - `Order cancellation`
3. Copy the **Signing secret** (same for all webhooks) → paste into `.env` as `SHOPIFY_WEBHOOK_SECRET`
4. Click **Send test notification** to verify

---

## Project structure

```
shopify-whatsapp/
├── server.js        Main Express app + API routes
├── whatsapp.js      WhatsApp client (session persistence + message sending)
├── webhooks.js      Shopify HMAC verification + order event handling
├── templates.js     Message templates for each order event
├── public/
│   └── index.html   Admin panel
├── .env.example     Config template
└── package.json
```

## Customising message templates

Edit `templates.js`. Each function receives the full Shopify order object and returns a string.
WhatsApp supports: `*bold*`, `_italic_`, `~strikethrough~`, `` `code` ``

```js
// templates.js
function orderCreated(order) {
  return `Hi ${firstName(order)}! Your order #${orderNumber(order)} is confirmed! 🎉`;
}
```

## Production notes

- **Session persistence**: Auth is saved in `.wwebjs_auth/`. Back this up — you won't need to re-scan the QR unless the session expires.
- **WhatsApp ban risk**: Keep broadcasts small (< 200/day), space messages 3+ seconds apart, and ensure content is genuinely useful. This library is not officially supported by Meta.
- **Scale**: When you grow past ~500 orders/month, consider migrating the sending layer to the [Meta Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api/) — the rest of this codebase stays the same.
- **Customer phone numbers**: Shopify only stores a phone number if the customer provides one at checkout. Enable "Phone number" in checkout settings to maximise coverage.
