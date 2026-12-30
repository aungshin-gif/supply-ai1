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
const mmkPerUsd = 5700;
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
  note.textContent = exchange ? `Rates as of ${exchange.date} · ${fixedRate}` : fixedRate;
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

function renderCard(product, sku, logo) {
  const card = document.querySelector('#pricing-card').content.firstElementChild.cloneNode(true);
  card.dataset.brand = product.brand;
  card.dataset.tier = product.tier.toLowerCase();
  card.querySelector('.pricing-card-logo img').src = logo;
  card.querySelector('.pricing-tier').textContent = product.tier;
  card.querySelector('h3').textContent = product.name;
  card.querySelector('.pricing-card-detail').textContent = product.detail;
  const row = document.querySelector('#pricing-sku').content.firstElementChild.cloneNode(true);
  row.querySelector('h4').textContent = sku.label ?? `SKU ${sku.sku}`;
  const id = row.querySelector('.pricing-sku-id');
  id.hidden = !sku.label;
  id.textContent = `SKU ${sku.sku}`;
  const stock = row.querySelector('.pricing-stock');
  stock.dataset.stock = sku.stock;
  stock.textContent = isAvailable(sku) && Number.isSafeInteger(sku.quantity)
    ? `${number.format(sku.quantity)} left` : stockLabels.get(sku.stock);
  renderPrice(row.querySelector('.pricing-price'), data.retailCnyBySku[sku.sku]);
  card.querySelector('.pricing-skus').append(row);
  return card;
}

function render() {
  const sections = [];
  let total = 0;
  for (const [key, brand] of brands) {
    if (selectedBrand !== 'all' && selectedBrand !== key) continue;
    const logo = `./logos/${brand.logo}`;
    const cards = data.products.filter(product => product.brand === key).flatMap(product => product.skus
      .filter(sku => !stockToggle.checked || isAvailable(sku)).map(sku => renderCard(product, sku, logo)));
    if (!cards.length) continue;
    const group = document.querySelector('#pricing-group').content.firstElementChild.cloneNode(true);
    const title = group.querySelector('h2');
    title.id = `stock-${key}`;
    title.textContent = brand.name;
    group.setAttribute('aria-labelledby', title.id);
    group.querySelector('img').src = logo;
    group.dataset.brand = key;
    group.querySelector('.pricing-cards').append(...cards);
    total += cards.length;
    sections.push(group);
  }
  catalog.replaceChildren(...sections);
  feedback.textContent = total ? `${total} ${total === 1 ? 'SKU' : 'SKUs'} shown` : 'No SKUs match these filters.';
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
    document.querySelector('.pricing-currency-panel').hidden = false;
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
