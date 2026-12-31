const brands = new Map([
  ['chatgpt', { name: 'ChatGPT', logo: 'chatgpt.svg' }],
  ['codex', { name: 'Codex', logo: 'codex.svg' }],
  ['grok', { name: 'Grok', logo: 'grok.svg' }],
  ['gemini', { name: 'Gemini', logo: 'gemini.png' }],
]);
const stockLabels = new Map([
  ['in-stock', 'In stock'], ['low-stock', 'Low stock'], ['sold-out', 'Sold out'], ['unavailable', 'Stock unavailable'],
]);
const currencySwitch = document.querySelector('.pricing-currency-switch');
const currencyTrigger = currencySwitch.querySelector('summary');
const currencyLabel = currencyTrigger.querySelector('.pricing-currency-current');
const currencyButtons = [...document.querySelectorAll('.pricing-currencies button')];
const mmkPerUsd = 5500;
const referenceUrl = 'https://api.frankfurter.dev/v1/latest?base=CNY&symbols=USD,THB,EUR';
const number = new Intl.NumberFormat('en');
const money = new Map(currencyButtons.map(({ dataset: { currency } }) => [currency, new Intl.NumberFormat('en', {
  style: 'currency', currency, currencyDisplay: 'code',
  maximumFractionDigits: currency === 'MMK' ? 0 : 2,
})]));
const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
const feedback = document.querySelector('#pricing-feedback');
const catalog = document.querySelector('#pricing-catalog');
const stockToggle = document.querySelector('#in-stock-only');
const filters = [...document.querySelectorAll('.pricing-filters button')];

let data;
let exchange;
let selectedBrand = 'all';
let selectedCurrency = 'USD';

function isAvailable(sku) {
  return sku.stock === 'in-stock' || sku.stock === 'low-stock';
}

function usableExchange(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value?.date)
    && ['USD', 'THB', 'EUR'].every(code => Number.isFinite(value.rates?.[code]) && value.rates[code] > 0);
}

function showExchange() {
  const note = document.querySelector('#exchange-note');
  const fixedRate = `1 USD = ${number.format(mmkPerUsd)} MMK`;
  note.textContent = exchange ? `Rates as of ${exchange.date}. ${fixedRate}.` : fixedRate;
}

function renderPrice(node, yuan) {
  const rate = { ...exchange?.rates, CNY: 1, MMK: exchange?.rates.USD * mmkPerUsd }[selectedCurrency];
  if (!Number.isFinite(yuan) || yuan < 0) {
    node.textContent = 'Retail price pending';
  } else if (!Number.isFinite(rate)) {
    node.textContent = 'Exchange rate unavailable';
  } else {
    node.textContent = money.get(selectedCurrency).format(yuan * rate);
    node.classList.add('has-price');
  }
}

function renderRow(product, sku, logo) {
  const row = document.querySelector('#pricing-row').content.firstElementChild.cloneNode(true);
  row.dataset.brand = product.brand;
  row.querySelector('.pricing-logo img').src = logo;
  row.querySelector('h3').textContent = product.name;
  const variant = row.querySelector('.pricing-variant');
  variant.hidden = !sku.label;
  variant.textContent = sku.label ?? '';
  row.querySelector('.pricing-product-detail').textContent = product.detail;
  const stock = row.querySelector('.pricing-stock');
  stock.dataset.stock = sku.stock;
  stock.textContent = stockLabels.get(sku.stock) ?? 'Stock unavailable';
  renderPrice(row.querySelector('.pricing-price'), data.retailCnyBySku[sku.sku]);
  row.href = `./purchase.html?plan=${encodeURIComponent(sku.sku)}&currency=${encodeURIComponent(selectedCurrency)}`;
  row.setAttribute('aria-label', `Buy ${product.name}${sku.label ? ` ${sku.label}` : ''}`);
  return row;
}

function render() {
  const sections = [];
  let total = 0;
  for (const [key, brand] of brands) {
    if (selectedBrand !== 'all' && selectedBrand !== key) continue;
    const logo = `./logos/${brand.logo}`;
    const rows = data.products.filter(product => product.brand === key).flatMap(product => product.skus
      .filter(sku => !stockToggle.checked || isAvailable(sku)).map(sku => renderRow(product, sku, logo)));
    if (!rows.length) continue;
    const group = document.querySelector('#pricing-group').content.firstElementChild.cloneNode(true);
    const title = group.querySelector('h2');
    title.id = `stock-${key}`;
    title.textContent = brand.name;
    group.setAttribute('aria-labelledby', title.id);
    group.querySelector('.pricing-rows').append(...rows);
    total += rows.length;
    sections.push(group);
  }
  catalog.replaceChildren(...sections);
  feedback.textContent = total ? `${total} ${total === 1 ? 'plan' : 'plans'} shown` : 'No plans match these filters.';
}

async function refreshExchange() {
  try {
    const response = await fetch(referenceUrl, { signal: AbortSignal.timeout(6000), credentials: 'omit' });
    if (!response.ok) return;
    const updated = await response.json();
    if (updated.base !== 'CNY' || !usableExchange(updated)) return;
    exchange = updated;
    showExchange();
    render();
  } catch {
    // The saved reference rates are shown with their date when a refresh fails.
  }
}

async function loadPricing() {
  try {
    const response = await fetch('./pricing-catalog.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('Catalog request failed');
    data = await response.json();
    exchange = usableExchange(data.exchange) ? data.exchange : null;
    document.querySelector('#stock-date').textContent = `Supplier stock checked ${dateTime.format(new Date(data.stockCheckedAt))} UTC`;
    showExchange();
    render();
    document.querySelector('#exchange-note').hidden = false;
    document.querySelector('.pricing-toolbar').hidden = false;
    refreshExchange();
  } catch {
    feedback.textContent = 'Stocks and pricing are currently unavailable.';
  }
}

for (const currencyButton of currencyButtons) {
  currencyButton.addEventListener('click', () => {
    selectedCurrency = currencyButton.dataset.currency;
    currencyLabel.textContent = selectedCurrency;
    for (const button of currencyButtons) button.setAttribute('aria-pressed', String(button === currencyButton));
    currencySwitch.open = false;
    currencyTrigger.focus();
    render();
  });
}
currencySwitch.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !currencySwitch.open) return;
  event.preventDefault();
  currencySwitch.open = false;
  currencyTrigger.focus();
});
document.addEventListener('click', (event) => {
  if (!currencySwitch.contains(event.target)) currencySwitch.open = false;
});
for (const filter of filters) {
  filter.addEventListener('click', () => {
    selectedBrand = filter.dataset.brand;
    for (const button of filters) button.setAttribute('aria-pressed', String(button === filter));
    render();
  });
}
stockToggle.addEventListener('change', render);
loadPricing();
