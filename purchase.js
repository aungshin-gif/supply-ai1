const brands = new Map([
  ['chatgpt', { name: 'ChatGPT', logo: 'chatgpt.svg' }],
  ['codex', { name: 'Codex', logo: 'codex.svg' }],
  ['grok', { name: 'Grok', logo: 'grok.svg' }],
  ['gemini', { name: 'Gemini', logo: 'gemini.png' }],
]);
const stockLabels = new Map([
  ['in-stock', 'In stock'], ['low-stock', 'Low stock'], ['sold-out', 'Sold out'], ['unavailable', 'Stock unavailable'],
]);
const mmkPerUsd = 5500;
const referenceUrl = 'https://api.frankfurter.dev/v1/latest?base=CNY&symbols=USD,THB,EUR';
const currencies = new Set(['USD', 'MMK', 'THB', 'EUR', 'CNY']);
const params = new URLSearchParams(location.search);
const planId = params.get('plan');
const selectedCurrency = currencies.has(params.get('currency')) ? params.get('currency') : 'USD';
const money = new Intl.NumberFormat('en', {
  style: 'currency', currency: selectedCurrency, currencyDisplay: 'code',
  maximumFractionDigits: selectedCurrency === 'MMK' ? 0 : 2,
});
const title = document.querySelector('#purchase-title');
const badge = document.querySelector('#purchase-badge');
const priceNode = document.querySelector('#purchase-price');
const planNode = document.querySelector('#purchase-plan');
const stockNode = document.querySelector('#purchase-stock');
const logo = document.querySelector('#purchase-logo');
const choices = document.querySelector('#pay-choices');
const orderButton = document.querySelector('#order-button');
const orderNote = document.querySelector('#order-note');

let exchange;
let order;

function usableExchange(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value?.date)
    && ['USD', 'THB', 'EUR'].every(code => Number.isFinite(value.rates?.[code]) && value.rates[code] > 0);
}

function priceText(yuan) {
  const rate = { ...exchange?.rates, CNY: 1, MMK: exchange?.rates.USD * mmkPerUsd }[selectedCurrency];
  if (!Number.isFinite(yuan) || yuan < 0) return 'Retail price pending';
  if (!Number.isFinite(rate)) return 'Exchange rate unavailable';
  return money.format(yuan * rate);
}

function selectedPayment() {
  return document.querySelector('input[name="payment"]:checked')?.value ?? '';
}

function updateOrderButton() {
  const ready = Boolean(order) && Boolean(selectedPayment());
  orderButton.disabled = !ready;
  orderNote.textContent = ready
    ? 'Telegram will open with your order. Press Send so it reaches @angsthtun.'
    : 'Choose a payment method first. Telegram will open with your order. Press Send so it reaches @angsthtun.';
}

function render(product, sku) {
  const brand = brands.get(product.brand);
  document.body.dataset.brand = product.brand;
  logo.src = `./logos/${brand.logo}`;
  logo.hidden = false;
  title.textContent = product.name;
  badge.hidden = !product.tier;
  badge.textContent = product.tier ?? '';
  planNode.textContent = sku.label ? `${sku.label} · ${product.detail}` : product.detail;
  stockNode.hidden = false;
  stockNode.dataset.stock = sku.stock;
  stockNode.textContent = stockLabels.get(sku.stock) ?? 'Stock unavailable';
  const price = priceText(order?.yuan);
  priceNode.textContent = price;
  priceNode.classList.toggle('has-price', price !== 'Retail price pending' && price !== 'Exchange rate unavailable');
  order = { ...order, product: product.name, plan: planNode.textContent, price, stock: stockNode.textContent };
  choices.hidden = false;
  choices.disabled = false;
  orderButton.hidden = false;
  orderNote.hidden = false;
  updateOrderButton();
}

async function refreshExchange() {
  try {
    const response = await fetch(referenceUrl, { signal: AbortSignal.timeout(6000), credentials: 'omit' });
    if (!response.ok) return;
    const updated = await response.json();
    if (updated.base !== 'CNY' || !usableExchange(updated)) return;
    exchange = updated;
  } catch {
    // The saved reference rates stay on the page when a refresh fails.
  }
}

async function loadPurchase() {
  try {
    const response = await fetch('./pricing-catalog.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('Catalog request failed');
    const data = await response.json();
    exchange = usableExchange(data.exchange) ? data.exchange : null;
    const product = data.products.find(item => item.skus.some(sku => String(sku.sku) === planId));
    const sku = product?.skus.find(item => String(item.sku) === planId);
    if (!product || !sku || !brands.has(product.brand)) throw new Error('Plan not found');
    order = { yuan: data.retailCnyBySku[sku.sku] };
    await refreshExchange();
    render(product, sku);
  } catch {
    title.textContent = 'This plan is unavailable';
    planNode.textContent = 'Go back to stocks and pricing and choose a plan again.';
    logo.closest('.pricing-logo').hidden = true;
    badge.hidden = true;
    priceNode.textContent = '';
    stockNode.hidden = true;
    choices.hidden = true;
    orderButton.hidden = true;
    orderNote.hidden = true;
    orderButton.disabled = true;
  }
}

choices.addEventListener('change', updateOrderButton);
orderButton.addEventListener('click', () => {
  const payment = selectedPayment();
  if (!order || !payment) return;
  const message = [
    'Hello, I want to buy:',
    `Product: ${order.product}`,
    `Plan: ${order.plan}`,
    `Price: ${order.price}`,
    `Payment: ${payment}`,
    `Stock: ${order.stock}`,
    '',
    'Please confirm this order.',
  ].join('\n');
  window.open(`https://t.me/angsthtun?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
});
loadPurchase();
