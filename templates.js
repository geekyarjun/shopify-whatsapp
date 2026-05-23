/**
 * Message templates for Shopify order events.
 *
 * Each function receives the Shopify order object and returns a plain string.
 * WhatsApp supports basic markdown: *bold*, _italic_, ~strikethrough~, ```code```
 *
 * Shopify order object reference:
 *   https://shopify.dev/docs/api/admin-rest/2024-04/resources/order
 */

const SHOP_NAME = process.env.SHOP_NAME || 'Our Store';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function firstName(order) {
  return order.billing_address?.first_name
    || order.shipping_address?.first_name
    || order.customer?.first_name
    || 'there';
}

function orderNumber(order) {
  return order.order_number || order.name || order.id;
}

function currency(amount, currencyCode) {
  return `${currencyCode || ''} ${parseFloat(amount).toFixed(2)}`.trim();
}

function itemsSummary(order) {
  const items = order.line_items || [];
  if (!items.length) return '';
  if (items.length === 1) return `*${items[0].title}* (x${items[0].quantity})`;
  const first = `*${items[0].title}* (x${items[0].quantity})`;
  const more  = items.length - 1;
  return `${first} and ${more} other item${more > 1 ? 's' : ''}`;
}

// ─── Templates ────────────────────────────────────────────────────────────────

/**
 * Sent when a new order is placed (orders/create webhook).
 */
function orderCreated(order) {
  const name   = firstName(order);
  const num    = orderNumber(order);
  const total  = currency(order.total_price, order.currency);
  const items  = itemsSummary(order);

  return (
    `Hi ${name}! 🎉\n\n` +
    `Thanks for your order from *${SHOP_NAME}*!\n\n` +
    `📦 *Order #${num}*\n` +
    (items ? `   ${items}\n` : '') +
    `💰 Total: *${total}*\n\n` +
    `We'll send you another message as soon as your order ships. ` +
    `If you have any questions, just reply here!`
  );
}

/**
 * Sent when an order is paid (orders/paid webhook).
 * Useful if you use manual payment methods (bank transfer, etc.).
 */
function orderPaid(order) {
  const name  = firstName(order);
  const num   = orderNumber(order);
  const total = currency(order.total_price, order.currency);

  return (
    `Hi ${name}! ✅\n\n` +
    `We've received your payment of *${total}* for order *#${num}*.\n\n` +
    `Your order is now being prepared. We'll update you once it ships! 🚚`
  );
}

/**
 * Sent when an order is fulfilled / shipped (orders/fulfilled webhook).
 */
function orderFulfilled(order) {
  const name = firstName(order);
  const num  = orderNumber(order);

  // Grab tracking from the first fulfilment
  const fulfillment = (order.fulfillments || [])[0];
  const tracking    = fulfillment?.tracking_number;
  const carrier     = fulfillment?.tracking_company;
  const trackingUrl = fulfillment?.tracking_url;

  let trackingLine = '';
  if (tracking) {
    trackingLine = `\n🔍 Tracking: *${tracking}*` + (carrier ? ` (${carrier})` : '');
    if (trackingUrl) trackingLine += `\n${trackingUrl}`;
  }

  return (
    `Hi ${name}! 📦\n\n` +
    `Great news — your *${SHOP_NAME}* order *#${num}* is on its way!\n` +
    trackingLine + '\n\n' +
    `Sit tight, it'll be with you soon. Reply here if you need anything! 😊`
  );
}

/**
 * Sent when an order is cancelled (orders/cancelled webhook).
 */
function orderCancelled(order) {
  const name   = firstName(order);
  const num    = orderNumber(order);
  const reason = order.cancel_reason ? ` (${order.cancel_reason})` : '';

  return (
    `Hi ${name},\n\n` +
    `Your order *#${num}* from *${SHOP_NAME}* has been cancelled${reason}.\n\n` +
    `If you weren't expecting this or have questions, please reply here and we'll sort it out right away.`
  );
}

// ─── Router ───────────────────────────────────────────────────────────────────

/**
 * Given a Shopify webhook topic, return the right message (or null to skip).
 * @param {string} topic   e.g. "orders/create"
 * @param {object} order   Shopify order payload
 * @returns {string|null}
 */
function buildMessage(topic, order) {
  switch (topic) {
    case 'orders/create':    return orderCreated(order);
    case 'orders/paid':      return orderPaid(order);
    case 'orders/fulfilled': return orderFulfilled(order);
    case 'orders/cancelled': return orderCancelled(order);
    default:                 return null;
  }
}

module.exports = { buildMessage };
