const find = (selector) => document.querySelector(selector);
const form = find('#check-form');
const codeEntry = find('#code-entry');
const requirements = find('#requirements');
const requirementsUse = find('#requirements-use');
const input = find('#customer-code');
const submit = find('#submit');
const result = find('#result');
const confirmation = find('#confirmation');
const demoSession = find('#demo-session');
const demoSessionToggle = find('#demo-session-toggle');
const demoSessionName = find('#demo-session-name');
const demoSessionPreview = find('#demo-session-preview');
const sessionSampleText = find('#session-sample-text');
const sessionCopySample = find('#session-copy-sample');
const sessionPasteInput = find('#session-paste-input');
const sessionPasteStatus = find('#session-paste-status');
const redeem = find('#redeem');
const refresh = find('#refresh');
const startOver = find('#start-over');
const restartDemo = find('#restart-demo');
const followup = find('#followup');
const referenceValue = find('#reference-value');
const copyReference = find('#copy-reference');
const copyNotice = find('#copy-notice');
const configuredOrigin = find('meta[name="api-origin"]').content.trim();
const origin = configuredOrigin || location.origin;
const useBrowserDemo = !configuredOrigin && location.hostname.endsWith('.github.io');
const codeFormat = /^[A-Z0-9][A-Z0-9-]{2,63}$/;
const number = new Intl.NumberFormat('en');
const logos = new Map([
  ['ChatGPT', './logos/chatgpt.svg'],
  ['Grok', './logos/grok.svg'],
  ['Gemini', './logos/gemini.png'],
]);

const demoProducts = Object.freeze([
  { id: 'chatgpt-plus', category: 'ChatGPT', name: 'ChatGPT Plus', durationMonths: 1 },
  { id: 'grok-plus', category: 'Grok', name: 'Grok Plus', durationMonths: 1 },
  { id: 'gemini-ai-pro', category: 'Gemini', name: 'Google AI Pro', durationMonths: 1 },
]);

const demoCodes = new Map([
  ['DEMO-1234', { productId: 'chatgpt-plus', name: 'Demo Plus' }],
  ['DEMO-USED', { productId: 'chatgpt-plus', used: true }],
  ['DEMO-GROK', { productId: 'grok-plus' }],
  ['DEMO-REJECT', { productId: 'grok-plus', outcome: 'rejected' }],
  ['DEMO-GEMINI', { productId: 'gemini-ai-pro' }],
]);
const productRequirements = new Map([
  ['chatgpt-plus', {
    code: 'DEMO-1234',
    sampleSession: 'chatgpt-session.demo.json',
    sampleText: 'GAMEPAY-DEMO-CHATGPT',
    note: 'This demo covers ChatGPT Plus. iOS plans and Codex credits use separate codes.',
  }],
  ['grok-plus', {
    code: 'DEMO-GROK',
    sampleSession: 'grok-session.demo.json',
    sampleText: 'GAMEPAY-DEMO-GROK',
    note: 'Use a code for Grok Plus. Premium, Super, and Ultra use separate codes.',
  }],
  ['gemini-ai-pro', {
    code: 'DEMO-GEMINI',
    sampleSession: 'gemini-session.demo.json',
    sampleText: 'GAMEPAY-DEMO-GEMINI',
    note: 'This demo covers Google AI Pro. Live plans can have regional eligibility requirements.',
  }],
]);
const demoRecords = new Map();
const storagePrefix = `gamepay-vol2-demo:v1:${location.pathname}:`;
const demoDelay = 2500;

function readRecord(key) {
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    if (typeof stored?.reference === 'string' && Number.isFinite(stored.completeAt)) return stored;
  } catch {
    // Private browsing and storage restrictions can limit the demo to this page.
  }
  return demoRecords.get(key);
}

function createRecord(key) {
  const reference = globalThis.crypto?.randomUUID?.()
    ?? `DEMO-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const record = { reference, completeAt: Date.now() + demoDelay };
  demoRecords.set(key, record);
  try {
    localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // The in-memory copy keeps the current page usable.
  }
  return record;
}

async function runDemoRequest(action, body, signal) {
  if (signal?.aborted) throw new Error('Request cancelled');
  if (action === 'products') return { products: demoProducts };

  const { code, productId } = body;
  const item = demoCodes.get(code);
  if (!item) return { status: 'not_found' };
  if (action !== 'status' && productId !== item.productId) return { status: 'product_mismatch' };
  if (item.used) return { status: 'already_used' };

  const product = demoProducts.find(entry => entry.id === item.productId);
  const info = { name: item.name ?? product.name, durationMonths: product.durationMonths };
  const key = storagePrefix + code;
  let record = readRecord(key);
  if (!record && action === 'redeem') {
    const getOrCreate = () => {
      if (signal?.aborted) throw new Error('Request cancelled');
      return readRecord(key) ?? createRecord(key);
    };
    record = navigator.locks
      ? await navigator.locks.request(key, getOrCreate)
      : getOrCreate();
  }
  if (!record) return { status: 'available', package: info };
  return {
    status: Date.now() < record.completeAt ? 'processing' : item.outcome ?? 'succeeded',
    package: info,
    reference: record.reference,
  };
}

let view = '';
let code = '';
let generation = 0;
let pollTimer;
let request;
let busy = false;
let selectedProduct = '';
let products = [];
let loadingCatalog = false;

function formatDuration(months) {
  return `${number.format(months)} ${months === 1 ? 'month' : 'months'}`;
}

async function requestData(action, { body, signal }) {
  if (useBrowserDemo) {
    return runDemoRequest(action, body, signal);
  }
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

async function loadProducts() {
  if (loadingCatalog) return;
  loadingCatalog = true;
  const message = find('#catalog-message');
  const retry = find('#catalog-retry');
  message.hidden = false;
  message.textContent = 'Loading products…';
  retry.hidden = true;
  syncSamples();
  try {
    const body = await requestData('products', {});
    if (!Array.isArray(body.products) || body.products.length === 0
        || !body.products.every(p => validPackage(p) && typeof p.category === 'string' && typeof p.id === 'string')) {
      throw new Error('Invalid catalog');
    }
    products = body.products;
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
      duration.textContent = `${formatDuration(product.durationMonths)}`;
      button.append(name, duration);
      button.addEventListener('click', () => pickProduct(product.id));
      return button;
    });
    find('#products').replaceChildren(...cards);
    message.hidden = true;
  } catch {
    message.textContent = 'Could not load products. Try again.';
    retry.hidden = false;
  } finally {
    loadingCatalog = false;
    syncSamples();
  }
}

function syncSamples() {
  for (const button of document.querySelectorAll('[data-code]')) {
    button.disabled = busy || (view === 'redeem' && !products.some(product => product.id === button.dataset.product));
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
  requirementsUse.disabled = value;
  demoSessionToggle.disabled = value;
  sessionCopySample.disabled = value;
  sessionPasteInput.disabled = value;
  input.readOnly = value;
  syncSamples();
}

function showActions({ canRefresh = false, canRestart = false, canReplay = false } = {}) {
  refresh.hidden = !canRefresh;
  startOver.hidden = !canRestart;
  restartDemo.hidden = !canReplay;
  followup.hidden = !canRefresh && !canRestart && !canReplay;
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

function resetDemoSession(productId = '') {
  const config = productRequirements.get(productId);
  demoSession.hidden = !config?.sampleSession;
  demoSession.dataset.attached = 'false';
  demoSessionName.textContent = '';
  demoSessionName.hidden = true;
  demoSessionPreview.textContent = '';
  demoSessionPreview.hidden = true;
  demoSessionToggle.textContent = 'Attach sample';
  sessionSampleText.textContent = config?.sampleText ?? '';
  sessionPasteInput.value = '';
  sessionPasteInput.removeAttribute('aria-invalid');
  showSessionPasteStatus('');
}

function showSessionPasteStatus(message, invalid = false) {
  sessionPasteStatus.textContent = message;
  sessionPasteStatus.hidden = !message;
  sessionPasteStatus.dataset.invalid = String(invalid);
}

function canUseDemoSession() {
  return !busy && !confirmation.hidden && !demoSession.hidden;
}

function setDemoSessionAttached(attached) {
  const sample = productRequirements.get(selectedProduct)?.sampleSession;
  if (!sample || demoSession.hidden) return;
  demoSession.dataset.attached = String(attached);
  demoSessionName.textContent = attached ? `Sample attached: ${sample}` : 'Sample removed.';
  demoSessionName.hidden = false;
  demoSessionPreview.textContent = attached
    ? JSON.stringify({ demo: true, product: selectedProduct }, null, 2)
    : '';
  demoSessionPreview.hidden = !attached;
  demoSessionToggle.textContent = attached ? 'Remove sample' : 'Attach sample';
  if (!attached) sessionPasteInput.value = '';
}

function updateRequirements(product) {
  const visible = view === 'redeem' && Boolean(product);
  const config = productRequirements.get(product?.id);
  requirements.hidden = !visible;
  codeEntry.dataset.requirements = String(visible);
  find('#code-hint').textContent = view === 'status'
    ? 'Use the same code you entered to start redemption.'
    : 'Enter the code for the product you selected.';
  input.placeholder = visible && config ? `e.g. ${config.code}` : 'Enter your code';
  find('#requirements-copy').textContent = visible ? `Have a redemption code for ${product.name} ready.` : '';
  find('#requirements-note').textContent = config
    ? `${config.note} No sign-in is required for this demo.`
    : 'Enter only a redemption code. Keep login details private.';
  find('#requirements-code').textContent = config?.code ?? '';
  find('#requirements-sample').hidden = !visible || !config;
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
  showCodeEntry(view === 'status' || (view === 'redeem' && Boolean(product)));
  find('#steps').hidden = view !== 'redeem';
  confirmation.hidden = true;
  resetDemoSession(view === 'redeem' ? product?.id : '');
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
  if (view === 'redeem' && !products.length) loadProducts();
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
  const canReplay = useBrowserDemo && view === 'redeem' && demoCodes.has(code);
  if (data.status === 'succeeded') {
    showResult('Redemption successful', packageSummary(data.package), 'success', data.reference);
    showActions({ canRestart: true, canReplay });
  } else if (data.status === 'rejected') {
    showResult('Redemption rejected', 'This demo redemption was declined. Try another demo code.', 'rejected', data.reference);
    showActions({ canRestart: true, canReplay });
  } else {
    showResult('Processing', packageSummary(data.package), 'pending', data.reference);
    showActions({ canRefresh: true, canRestart: true });
    pollTimer = setTimeout(() => run('status'), 1200);
  }
}

async function run(action) {
  if (busy || !code) return;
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
  if (busy) return;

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

for (const button of document.querySelectorAll('[data-code]')) {
  button.addEventListener('click', () => {
    if (view === 'redeem') {
      if (!pickProduct(button.dataset.product)) return;
      resetFlow();
    } else {
      resetFlow();
    }
    input.value = button.dataset.code;
    input.focus();
  });
}
requirementsUse.addEventListener('click', () => {
  const example = productRequirements.get(selectedProduct)?.code;
  if (busy || !example) return;
  input.value = example;
  input.dispatchEvent(new Event('input'));
  input.focus();
});
demoSessionToggle.addEventListener('click', () => {
  if (!canUseDemoSession()) return;
  setDemoSessionAttached(demoSession.dataset.attached !== 'true');
  sessionPasteInput.removeAttribute('aria-invalid');
  showSessionPasteStatus('');
});
sessionCopySample.addEventListener('click', async () => {
  const sample = productRequirements.get(selectedProduct)?.sampleText;
  if (!canUseDemoSession() || !sample) return;
  try {
    await navigator.clipboard.writeText(sample);
    if (canUseDemoSession() && sample === sessionSampleText.textContent) showSessionPasteStatus('Copied. Paste it in the field below.');
  } catch {
    if (canUseDemoSession() && sample === sessionSampleText.textContent) showSessionPasteStatus('Select and copy the demo text shown above.');
  }
});
sessionPasteInput.addEventListener('paste', event => {
  event.preventDefault();
  if (!canUseDemoSession()) return;
  const sample = productRequirements.get(selectedProduct)?.sampleText;
  if (!sample || event.clipboardData?.getData('text/plain').trim() !== sample) {
    sessionPasteInput.value = '';
    sessionPasteInput.setAttribute('aria-invalid', 'true');
    if (demoSession.dataset.attached === 'true') setDemoSessionAttached(false);
    showSessionPasteStatus('Paste the demo text shown above.', true);
    return;
  }
  sessionPasteInput.value = sample;
  sessionPasteInput.removeAttribute('aria-invalid');
  setDemoSessionAttached(true);
  showSessionPasteStatus('Demo text accepted.');
});
sessionPasteInput.addEventListener('beforeinput', event => event.preventDefault());
sessionPasteInput.addEventListener('drop', event => event.preventDefault());
sessionPasteInput.addEventListener('input', () => {
  sessionPasteInput.value = '';
});
restartDemo.addEventListener('click', () => {
  if (!useBrowserDemo || view !== 'redeem' || busy || restartDemo.hidden) return;
  const retryCode = code;
  const item = demoCodes.get(retryCode);
  if (!item || item.used || item.productId !== selectedProduct) return;
  const key = storagePrefix + retryCode;
  try {
    localStorage.removeItem(key);
  } catch {
    // The current page may only have an in-memory demo record.
  }
  demoRecords.delete(key);
  resetFlow();
  input.value = retryCode;
  input.focus();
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
window.addEventListener('hashchange', showView);
find('#catalog-retry').addEventListener('click', loadProducts);
showView();
