const find = (selector) => document.querySelector(selector);
const form = find('#check-form');
const codeEntry = find('#code-entry');
const requirements = find('#requirements');
const input = find('#customer-code');
const submit = find('#submit');
const result = find('#result');
const confirmation = find('#confirmation');
const redeem = find('#redeem');
const refresh = find('#refresh');
const startOver = find('#start-over');
const followup = find('#followup');
const referenceValue = find('#reference-value');
const copyReference = find('#copy-reference');
const copyNotice = find('#copy-notice');
const configuredOrigin = find('meta[name="api-origin"]').content.trim();
const origin = configuredOrigin || (location.hostname.endsWith('.github.io') ? '' : location.origin);
const codeFormat = /^[A-Z0-9][A-Z0-9-]{2,63}$/;
const number = new Intl.NumberFormat('en');
const logos = new Map([
  ['ChatGPT', './logos/chatgpt.svg'],
  ['Grok', './logos/grok.svg'],
  ['Gemini', './logos/gemini.png'],
]);

const listedProducts = Object.freeze([
  { id: 'chatgpt-plus', category: 'ChatGPT', name: 'ChatGPT Plus', durationMonths: 1 },
  { id: 'grok-plus', category: 'Grok', name: 'Grok Plus', durationMonths: 1 },
  { id: 'gemini-ai-pro', category: 'Gemini', name: 'Google AI Pro', durationMonths: 1 },
]);

const productRequirements = new Map([
  ['chatgpt-plus', 'Use the code issued for ChatGPT Plus on an eligible personal ChatGPT account.'],
  ['grok-plus', 'Use a Grok Plus code with your own eligible Grok account.'],
  ['gemini-ai-pro', 'Use a Google AI Pro code with an eligible Google account for the product region.'],
]);

let view = '';
let code = '';
let generation = 0;
let pollTimer;
let request;
let busy = false;
let selectedProduct = '';
let products = listedProducts;
let loadingCatalog = false;
let serviceAvailable = false;
let catalogFailed = false;

function formatDuration(months) {
  return `${number.format(months)} ${months === 1 ? 'month' : 'months'}`;
}

async function requestData(action, { body, signal }) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(cancel, 8000);
  const options = { signal: controller.signal };
  if (body) {
    options.method = 'POST';
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
    options.cache = 'no-store';
  }
  try {
    const response = await fetch(new URL(`/api/v1/${action}`, origin), options);
    if (!response.ok) throw new Error('Request failed');
    return await response.json();
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}

function pickProduct(id) {
  if (busy || !products.some(product => product.id === id)) return false;
  if (selectedProduct === id) return true;
  selectedProduct = id;
  for (const button of find('#products').children) {
    button.setAttribute('aria-pressed', String(button.dataset.product === id));
  }
  resetFlow(true);
  return true;
}

function renderProducts() {
  const cards = products.map(product => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'product';
    button.dataset.product = product.id;
    button.setAttribute('aria-pressed', String(product.id === selectedProduct));
    const source = logos.get(product.category);
    if (source) {
      const icon = document.createElement('img');
      icon.className = 'product-logo';
      icon.classList.toggle('brand-lockup', product.category === 'ChatGPT');
      icon.src = source;
      icon.alt = '';
      icon.width = 32;
      icon.height = 32;
      button.append(icon);
    }
    const name = document.createElement('strong');
    name.textContent = product.name;
    const duration = document.createElement('span');
    duration.textContent = formatDuration(product.durationMonths);
    button.append(name, duration);
    button.addEventListener('click', () => pickProduct(product.id));
    return button;
  });
  find('#products').replaceChildren(...cards);
}

function showAvailability() {
  const notice = find('#service-notice');
  notice.hidden = serviceAvailable;
  notice.textContent = loadingCatalog ? 'Checking service availability…'
    : view === 'status' ? 'Status tracking is currently unavailable.' : 'Online redemption is currently unavailable.';
  find('#catalog-retry').hidden = !catalogFailed || loadingCatalog;
}

async function loadProducts() {
  if (loadingCatalog || serviceAvailable || !origin) return;
  loadingCatalog = true;
  catalogFailed = false;
  showAvailability();
  try {
    const body = await requestData('products', {});
    if (body.mode !== 'live') return;
    if (!Array.isArray(body.products) || body.products.length === 0
        || !body.products.every(p => validPackage(p) && typeof p.category === 'string' && typeof p.id === 'string')) {
      throw new Error('Invalid catalog');
    }
    products = body.products;
    if (!products.some(product => product.id === selectedProduct)) selectedProduct = '';
    serviceAvailable = true;
    renderProducts();
    resetFlow(true);
  } catch {
    catalogFailed = true;
  } finally {
    loadingCatalog = false;
    showAvailability();
  }
}

function setStep(step) {
  document.querySelectorAll('#steps li').forEach((item, index) => {
    item.classList.toggle('complete', index < step - 1);
    if (index === step - 1) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}

function setBusy(value) {
  busy = value;
  for (const control of [submit, redeem, refresh]) control.disabled = value;
  for (const control of find('#products').children) control.disabled = value;
  input.readOnly = value;
}

function showActions({ canRefresh = false, canRestart = false } = {}) {
  refresh.hidden = !canRefresh;
  startOver.hidden = !canRestart;
  followup.hidden = !canRefresh && !canRestart;
}

function clearResult() {
  result.hidden = true;
  showActions();
}

function showResult(heading, detail, tone = '', reference = '') {
  find('#result-title').textContent = heading;
  find('#result-copy').textContent = detail;
  const receipt = find('#reference');
  if (referenceValue.textContent !== reference) {
    referenceValue.textContent = reference;
    copyReference.textContent = 'Copy';
    copyNotice.textContent = '';
  }
  receipt.hidden = !reference;
  result.dataset.tone = tone;
  result.hidden = false;
}

function showCodeEntry(visible) {
  codeEntry.hidden = !visible;
}

function updateRequirements(product) {
  const visible = view === 'redeem' && Boolean(product);
  requirements.hidden = !visible;
  codeEntry.dataset.requirements = String(visible && serviceAvailable);
  find('#code-hint').textContent = view === 'status'
    ? 'Use the same code you entered to start redemption.'
    : 'Enter the code for the product you selected.';
  find('#requirements-copy').textContent = visible ? `Have a redemption code for ${product.name} ready.` : '';
  find('#requirements-note').textContent = productRequirements.get(product?.id) ?? 'Check account eligibility for your package.';
}

function resetFlow(keepCode = false) {
  generation++;
  clearTimeout(pollTimer);
  request?.abort();
  if (!keepCode) input.value = '';
  code = '';
  input.removeAttribute('aria-invalid');
  const selection = find('#selected-product');
  const product = products.find(item => item.id === selectedProduct);
  selection.hidden = view !== 'redeem' || !product;
  selection.textContent = product?.name ?? '';
  updateRequirements(product);
  form.hidden = !serviceAvailable;
  showCodeEntry((view === 'status' && serviceAvailable) || (view === 'redeem' && Boolean(product)));
  find('#steps').hidden = view !== 'redeem' || !serviceAvailable;
  confirmation.hidden = true;
  clearResult();
  setStep(product ? 2 : 1);
  setBusy(false);
}

function showView() {
  const hash = location.hash;
  const nextView = hash === '#status' ? 'status' : hash === '#redeem' ? 'redeem' : 'home';
  const landingAnchor = ['#about', '#faq', '#policy'].includes(hash) ? hash : '';
  if (nextView === view) return;
  const previous = view;
  view = nextView;
  const isHome = view === 'home';
  find('#landing').hidden = !isHome;
  find('#workspace').hidden = isHome;
  if (isHome) find('#home-link').setAttribute('aria-current', 'page');
  else find('#home-link').removeAttribute('aria-current');
  const statusView = view === 'status';
  if (statusView) find('#status-link').setAttribute('aria-current', 'page');
  else find('#status-link').removeAttribute('aria-current');
  find('#page-title').textContent = statusView ? 'Track your redemption' : 'Redeem your code';
  find('#page-description').textContent = statusView
    ? 'Enter your redemption code to see the latest status and reference.'
    : 'Choose your product and check your code before confirming.';
  submit.textContent = statusView ? 'Check status' : 'Check code';
  find('#catalog').hidden = statusView;
  resetFlow(Boolean(previous));
  showAvailability();
  if (!isHome) loadProducts();
  if (landingAnchor) {
    requestAnimationFrame(() => find(landingAnchor).scrollIntoView());
  } else if (previous) {
    find(isHome ? '#home-title' : '#page-title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function validPackage(info) {
  return typeof info?.name === 'string'
    && Number.isInteger(info.durationMonths)
    && info.durationMonths > 0;
}

function packageSummary(info) {
  return `${info.name} · ${formatDuration(info.durationMonths)}`;
}

function showCodeIssue(heading, detail) {
  confirmation.hidden = true;
  showCodeEntry(true);
  setStep(2);
  showResult(heading, detail, 'notice');
}

function renderResponse(data, action) {
  if (data.status === 'not_found') {
    showCodeIssue('Code not found', 'Check the letters and numbers, then try again.');
    return;
  }
  if (data.status === 'already_used') {
    showCodeIssue('This code has already been used', 'You can check a different code.');
    return;
  }
  if (data.status === 'product_mismatch') {
    showCodeIssue('This code belongs to a different product', 'Choose the matching product and check the code again.');
    return;
  }
  if (!validPackage(data.package)) throw new Error('Invalid package');

  if (data.status === 'available' && action === 'check') {
    find('#package-name').textContent = data.package.name;
    const icon = find('#package-logo');
    const category = products.find(p => p.id === selectedProduct)?.category;
    const logo = logos.get(category);
    icon.classList.toggle('brand-lockup', category === 'ChatGPT');
    icon.hidden = !logo;
    if (logo) icon.src = logo;
    else icon.removeAttribute('src');
    find('#package-duration').textContent = `${formatDuration(data.package.durationMonths)}`;
    showCodeEntry(false);
    confirmation.hidden = false;
    clearResult();
    setStep(3);
    find('#confirm-title').focus();
    return;
  }
  if (data.status === 'available' && action === 'status') {
    showResult('Not redeemed yet', packageSummary(data.package));
    showActions({ canRestart: codeEntry.hidden });
    return;
  }
  if (!['processing', 'succeeded', 'rejected'].includes(data.status) || typeof data.reference !== 'string') {
    throw new Error('Unexpected status');
  }

  confirmation.hidden = true;
  showCodeEntry(false);
  setStep(4);
  if (data.status === 'succeeded') {
    showResult('Redemption successful', packageSummary(data.package), 'success', data.reference);
    showActions({ canRestart: true });
  } else if (data.status === 'rejected') {
    showResult('Redemption rejected', 'The provider declined this redemption. Check the details before trying again.', 'rejected', data.reference);
    showActions({ canRestart: true });
  } else {
    showResult('Processing', packageSummary(data.package), 'pending', data.reference);
    showActions({ canRefresh: true, canRestart: true });
    pollTimer = setTimeout(() => run('status'), 1200);
  }
}

async function run(action) {
  if (!serviceAvailable || busy || !code) return;
  clearTimeout(pollTimer);
  const current = generation;
  request = new AbortController();
  setBusy(true);
  if (action === 'redeem') {
    confirmation.hidden = true;
    setStep(4);
    showResult('Processing', 'Please wait while the redemption is processed.', 'pending');
    result.focus({ preventScroll: true });
    result.scrollIntoView({ block: 'nearest' });
  } else if (action !== 'status' || result.hidden) {
    showResult('Checking code', 'Please wait.', 'pending');
  }
  try {
    const data = await requestData(action, {
      body: action === 'status' ? { code } : { code, productId: selectedProduct },
      signal: request.signal,
    });
    if (current !== generation) return;
    showActions();
    renderResponse(data, action);
    if (!result.hidden && (action === 'redeem' || (action === 'check' && codeEntry.hidden))) {
      result.focus({ preventScroll: true });
      result.scrollIntoView({ block: 'nearest' });
    }
  } catch {
    if (current !== generation) return;
    if (action === 'redeem' || (action === 'status' && codeEntry.hidden)) {
      confirmation.hidden = true;
      setStep(4);
      showResult('Redemption status is unavailable', 'Refresh status to see whether the request went through.', 'notice');
      showActions({ canRefresh: true, canRestart: true });
    } else {
      showResult('Could not check the code', 'Wait a moment and try again.', 'notice');
    }
  } finally {
    if (current === generation) {
      request = undefined;
      setBusy(false);
    }
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!serviceAvailable || busy) return;

  const value = input.value.trim().toUpperCase();
  if (!codeFormat.test(value)) {
    input.setAttribute('aria-invalid', 'true');
    showResult('Enter a valid code', 'Use 3 to 64 letters, numbers, or hyphens. Start with a letter or number.', 'notice');
    input.focus();
    return;
  }

  code = value;
  input.removeAttribute('aria-invalid');
  clearResult();
  run(view === 'redeem' ? 'check' : 'status');
});

find('#back').addEventListener('click', () => {
  resetFlow(true);
  input.focus();
});
input.addEventListener('input', () => {
  input.removeAttribute('aria-invalid');
  clearResult();
});
copyReference.addEventListener('click', async () => {
  const reference = referenceValue.textContent;
  if (!reference) return;
  try {
    await navigator.clipboard.writeText(reference);
    if (referenceValue.textContent !== reference || result.hidden) return;
    copyReference.textContent = 'Copied';
    copyNotice.textContent = 'Reference copied.';
  } catch {
    if (referenceValue.textContent !== reference || result.hidden) return;
    const range = document.createRange();
    range.selectNodeContents(referenceValue);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    copyReference.textContent = 'Selected';
    copyNotice.textContent = 'Reference selected. Copy it using your device.';
  }
});
redeem.addEventListener('click', () => run('redeem'));
refresh.addEventListener('click', () => run('status'));
startOver.addEventListener('click', () => {
  resetFlow();
  input.focus();
});
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const starDirections = [[-56, -33], [-33, -51], [0, -58], [35, -44], [58, -20], [48, 28], [13, 44], [-38, 33], [-62, 5]];
let heroNavigationTimer;

for (const link of document.querySelectorAll('.hero-actions a')) {
  link.addEventListener('click', (event) => {
    if (event.defaultPrevented || reducedMotion.matches || event.button !== 0
        || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (heroNavigationTimer) return;

    const previousUrl = location.href;
    const bounds = link.getBoundingClientRect();
    const burst = document.createElement('span');
    burst.className = 'hero-sparks';
    burst.setAttribute('aria-hidden', 'true');
    burst.style.left = `${event.detail ? event.clientX - bounds.left : bounds.width / 2}px`;
    burst.style.top = `${event.detail ? event.clientY - bounds.top : bounds.height / 2}px`;
    for (const [x, y] of starDirections) {
      const star = document.createElement('span');
      star.textContent = '✦';
      star.style.setProperty('--spark-x', `${x}px`);
      star.style.setProperty('--spark-y', `${y}px`);
      burst.append(star);
    }
    link.append(burst);
    link.classList.add('is-bursting');

    heroNavigationTimer = window.setTimeout(() => {
      heroNavigationTimer = undefined;
      link.classList.remove('is-bursting');
      burst.remove();
      if (location.href === previousUrl) location.assign(link.href);
    }, 300);
  });
}
window.addEventListener('hashchange', showView);
find('#catalog-retry').addEventListener('click', loadProducts);
renderProducts();
showView();
