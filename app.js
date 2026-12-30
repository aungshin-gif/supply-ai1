const find = (selector) => document.querySelector(selector);
const form = find('#check-form');
const codeEntry = find('#code-entry');
const requirements = find('#requirements');
const productSelection = find('#product-selection');
const changeProduct = find('#change-product');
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
const warningAck = find('#warning-ack');
const warningContinue = find('#warning-continue');
const demoSession = find('#demo-session');
const pasteSample = find('#paste-sample');
const sessionStatus = find('#demo-session-status');
const demoSetting = new URLSearchParams(location.search).get('demo');
const backendDemo = demoSetting === 'backend' && !location.hostname.endsWith('.github.io');
let demoMode = demoSetting === '1' || demoSetting === 'backend';
const apiConfig = find('meta[name="api-origin"]');
const configuredOrigin = !apiConfig.dataset.siteOrigin || apiConfig.dataset.siteOrigin === location.origin
  ? apiConfig.content.trim() : '';
const origin = configuredOrigin || (location.hostname.endsWith('.github.io') ? '' : location.origin);
const codeFormat = /^[A-Za-z0-9][A-Za-z0-9-]{2,63}$/;
const number = new Intl.NumberFormat('en');
const logos = new Map([
  ['ChatGPT', './logos/chatgpt.svg?v=20261230-33#mark'],
  ['Grok', './logos/grok.svg'],
  ['Gemini', './logos/gemini.png'],
]);

const listedProducts = Object.freeze([
  { id: 'chatgpt-plus', category: 'ChatGPT', name: 'ChatGPT Plus', durationMonths: 1 },
  { id: 'grok-plus', category: 'Grok', name: 'Grok Plus', durationMonths: 1 },
  { id: 'gemini-ai-pro', category: 'Gemini', name: 'Google AI Pro', durationMonths: 1 },
]);

const demoCodes = new Map([
  ['DEMO-1234', { productId: 'chatgpt-plus', outcome: 'succeeded' }],
  ['DEMO-REJECT', { productId: 'grok-plus', outcome: 'rejected' }],
]);
const demoRuns = new Map();
const sampleId = 'demo-session-v1';
const sampleAccount = { mode: 'demo', account: 'sample-account' };
const sampleSession = JSON.stringify(sampleAccount, null, 2);
let demoRunCount = 0;

function accountGuidance(product) {
  if (demoMode) return 'Use the built-in sample account. No real account is needed.';
  const guidance = product?.accountRequirements;
  return typeof guidance === 'string' && guidance.trim()
    ? guidance.trim() : 'Check the account requirements on your order.';
}

let view = '';
let warningAccepted = false;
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
let verificationOnly = false;
let mockMode = false;
let credentialKind = '';
let credential = null;
let submitted = false;
const localPage = ['127.0.0.1', 'localhost'].includes(location.hostname) && origin === location.origin;
const accountEntry = find('#account-entry');
const credentialMethods = find('#credential-methods');
const credentialInput = find('#credential-input');
const credentialStatus = find('#credential-status');
const loadMockSample = find('#load-mock-sample');
const credentialCopy = new Map([
  ['session', ['ChatGPT session JSON', 'The full JSON from chatgpt.com/api/auth/session.']],
  ['account_id', ['ChatGPT account ID', 'The 36-character account.id from your ChatGPT session.']],
  ['grok_sso', ['Grok SSO', 'The sso cookie value from grok.com. It starts with eyJ.']],
  ['google_session', ['Google session', 'The exported Google session for the one account you want to use.']],
]);

function clearCredential() {
  credential = null;
  credentialInput.value = '';
  credentialStatus.textContent = '';
}

function selectCredential(kind) {
  clearCredential();
  credentialKind = kind;
  const [label, hint] = credentialCopy.get(kind);
  find('#credential-label').textContent = label;
  find('#credential-hint').textContent = `${hint} This local test accepts the sample only.`;
  credentialInput.rows = kind === 'account_id' || kind === 'grok_sso' ? 2 : 6;
  credentialInput.readOnly = true;
  setBusy(busy);
}

function showCredentialFields(kinds) {
  credentialMethods.querySelectorAll('label').forEach(label => label.remove());
  credentialMethods.hidden = kinds.length < 2;
  if (kinds.length > 1) {
    for (const kind of kinds) {
      const label = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'credential-kind';
      radio.value = kind;
      radio.checked = kind === kinds[0];
      label.append(radio, credentialCopy.get(kind)[0].replace('ChatGPT ', ''));
      credentialMethods.append(label);
    }
  }
  accountEntry.hidden = false;
  selectCredential(kinds[0]);
}

function showMockExamples(examples) {
  find('#mock-notice').hidden = false;
  find('#mock-examples').replaceChildren(...examples.map(example => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = example.label;
    button.addEventListener('click', () => {
      if (busy) return;
      pickProduct(example.productId);
      input.value = example.code;
      form.requestSubmit();
    });
    return button;
  }));
}

function formatDuration(months) {
  return `${number.format(months)} ${months === 1 ? 'month' : 'months'}`;
}

function demoResponse(action, body) {
  if (action === 'products') {
    const productIds = new Set([...demoCodes.values()].map(({ productId }) => productId));
    return { mode: 'demo', products: listedProducts.filter(({ id }) => productIds.has(id)) };
  }

  const fixture = demoCodes.get(body.code);
  if (!fixture) return { status: 'not_found' };
  if (action !== 'status' && body.productId !== fixture.productId) return { status: 'product_mismatch' };

  const product = listedProducts.find(({ id }) => id === fixture.productId);
  if (action === 'redeem' && !demoRuns.has(body.code)) {
    demoRuns.set(body.code, { reference: `DEMO-${++demoRunCount}`, completeAt: Date.now() + 2000 });
  }
  const run = demoRuns.get(body.code);
  if (!run) return { status: 'available', package: product };
  return {
    status: Date.now() < run.completeAt ? 'processing' : fixture.outcome,
    package: product,
    reference: run.reference,
  };
}

async function requestJson(url, { body, signal }) {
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
    const response = await fetch(url, options);
    if (!response.ok) throw new Error('Request failed');
    return await response.json();
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}

async function requestData(action, options) {
  if (demoMode) return demoResponse(action, options.body);
  return requestJson(new URL(`/api/v1/${action}`, origin), options);
}

function pickProduct(id) {
  if (busy || !serviceAvailable || (id && !products.some(product => product.id === id))) return;
  selectedProduct = id;
  for (const button of find('#products').children) {
    button.setAttribute('aria-pressed', String(button.dataset.product === id));
  }
  resetFlow(true);
  if (id) input.focus();
  else find('#catalog-title').focus();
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
      icon.src = source;
      icon.alt = '';
      icon.width = 32;
      icon.height = 32;
      button.append(icon);
    }
    const meta = document.createElement('span');
    meta.className = 'product-meta';
    const name = document.createElement('strong');
    name.textContent = verificationOnly || mockMode ? product.category : product.name;
    const duration = document.createElement('span');
    duration.textContent = formatDuration(product.durationMonths);
    meta.append(name);
    if (!verificationOnly && !mockMode) meta.append(duration);
    button.append(meta);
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
  if (loadingCatalog || serviceAvailable || (!demoMode && !origin)) return;
  loadingCatalog = true;
  catalogFailed = false;
  showAvailability();
  try {
    const body = await requestData('products', {});
    const mock = !demoMode && localPage && body.mode === 'mock' && body.redemptionEnabled === true && Array.isArray(body.examples);
    if (!mock && body.mode !== (demoMode ? 'demo' : 'live')) throw new Error('Unexpected catalog mode');
    if (!Array.isArray(body.products) || body.products.length === 0
        || !body.products.every(p => validPackage(p) && typeof p.category === 'string' && typeof p.id === 'string')) {
      throw new Error('Invalid catalog');
    }
    products = body.products;
    verificationOnly = body.verificationOnly === true;
    mockMode = mock;
    if (mock) showMockExamples(body.examples);
    else find('#mock-notice').hidden = true;
    input.autocapitalize = verificationOnly ? 'off' : 'characters';
    redeem.hidden = !demoMode && !mockMode;
    find('#verification-only-note').hidden = !verificationOnly;
    find('#track-verified-code').hidden = !verificationOnly;
    find('#confirm-title').textContent = verificationOnly ? 'Review your code' : 'Review your redemption';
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
  find('#catalog').hidden = view !== 'redeem' || (serviceAvailable && step !== 1);
  document.querySelectorAll('#steps li').forEach((item, index) => {
    item.classList.toggle('complete', index < step - 1);
    if (index === step - 1) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}

function setBusy(value) {
  busy = value;
  for (const control of [submit, refresh, changeProduct, pasteSample]) control.disabled = value;
  for (const button of document.querySelectorAll('[data-demo-code]')) button.disabled = value || !serviceAvailable;
  redeem.disabled = value || (mockMode ? credential === null : !demoMode || demoSession.value !== sampleSession);
  loadMockSample.disabled = value;
  credentialMethods.disabled = value;
  for (const button of find('#mock-examples').children) button.disabled = value;
  for (const control of find('#products').children) control.disabled = value || !serviceAvailable;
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
  find('#requirements-copy').textContent = visible
    ? `Have a redemption code for ${verificationOnly || mockMode ? product.category : product.name} ready.` : '';
  find('#requirements-note').textContent = visible ? accountGuidance(product) : '';
}

function resetFlow(keepCode = false) {
  generation++;
  clearTimeout(pollTimer);
  request?.abort();
  if (!keepCode) input.value = '';
  code = '';
  input.removeAttribute('aria-invalid');
  const product = products.find(item => item.id === selectedProduct);
  productSelection.hidden = view !== 'redeem' || !product;
  find('#selected-product').textContent = (verificationOnly || mockMode ? product?.category : product?.name) ?? '';
  updateRequirements(product);
  form.hidden = !serviceAvailable;
  showCodeEntry((view === 'status' && serviceAvailable) || (view === 'redeem' && Boolean(product)));
  find('#steps').hidden = view !== 'redeem' || !serviceAvailable;
  confirmation.hidden = true;
  demoSession.value = '';
  sessionStatus.textContent = '';
  clearCredential();
  accountEntry.hidden = true;
  submitted = false;
  find('#mock-examples').hidden = view !== 'redeem';
  clearResult();
  setStep(product ? 2 : 1);
  setBusy(false);
}

function showView() {
  const hash = location.hash;
  let nextView = 'home';
  if (hash === '#status') nextView = 'status';
  if (hash === '#warning') nextView = 'warning';
  if (hash === '#redeem') {
    nextView = warningAccepted ? 'redeem' : 'warning';
    if (!warningAccepted) history.replaceState(history.state, '', '#warning');
  }
  const policy = hash === '#policy' ? '#terms' : hash;
  const isPolicy = ['#terms', '#privacy', '#refund'].includes(policy);
  if (isPolicy) nextView = policy.slice(1);
  const landingAnchor = ['#about', '#faq', '#help'].includes(hash) ? hash : '';
  for (const link of document.querySelectorAll('.site-footer nav a, .policy-tabs a')) {
    if (link.hash === policy) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (nextView === view) {
    if (hash === '#home') window.scrollTo(0, 0);
    return;
  }
  const previous = view;
  view = nextView;
  const isHome = view === 'home';
  const isWarning = view === 'warning';
  const statusView = view === 'status';
  find('#demo-examples').hidden = view !== 'redeem';
  find('#landing').hidden = !isHome;
  find('#warning').hidden = !isWarning;
  find('#workspace').hidden = isHome || isWarning || isPolicy;
  find('#help').hidden = !isHome;
  find('#policies').hidden = !isPolicy;
  for (const article of document.querySelectorAll('#policies article')) {
    article.hidden = article.dataset.policy !== view;
  }
  const heading = isPolicy ? find('#policies article:not([hidden]) h1') : null;
  document.title = heading ? heading.textContent + ' | Gamepay VOL2' : 'Gamepay VOL2 Redemption Site';
  if (isWarning) {
    warningAccepted = false;
    warningAck.checked = false;
    warningContinue.disabled = true;
  }
  if (isHome) find('#home-link').setAttribute('aria-current', 'page');
  else find('#home-link').removeAttribute('aria-current');
  if (statusView) find('#status-link').setAttribute('aria-current', 'page');
  else find('#status-link').removeAttribute('aria-current');
  find('#workspace-back').href = statusView ? '#home' : '#warning';
  find('#page-title').textContent = statusView ? 'Track your redemption' : 'Redeem your code';
  find('#page-description').textContent = statusView
    ? 'Enter your redemption code to see the latest status and reference.'
    : demoMode ? 'Choose a product and try a sample code.' : 'Choose your product and check your code with the supplier.';
  submit.textContent = statusView ? 'Check status' : 'Check code';
  resetFlow(Boolean(previous));
  showAvailability();
  if (view === 'redeem' || statusView) loadProducts();
  if (landingAnchor) {
    requestAnimationFrame(() => find(landingAnchor).scrollIntoView());
  } else if (heading) {
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } else if (previous) {
    const title = isHome ? '#home-title' : isWarning ? '#warning-title' : '#page-title';
    find(title).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function validPackage(info) {
  return typeof info?.name === 'string'
    && Number.isInteger(info.durationMonths)
    && info.durationMonths > 0;
}

function packageSummary(info) {
  return info.durationMonths ? `${info.name} · ${formatDuration(info.durationMonths)}` : info.name;
}

function showCodeIssue(heading, detail) {
  confirmation.hidden = true;
  clearCredential();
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
  if (mockMode && action === 'redeem' && ['credential_invalid', 'account_rejected', 'try_later'].includes(data.status)) {
    submitted = false;
    confirmation.hidden = false;
    setStep(3);
    if (data.status === 'try_later') showResult('Redemption was not started', 'Wait a moment, then confirm again.', 'notice');
    else showResult('Account details were not accepted', 'Your code was not used. Check the account details and try again.', 'notice');
    return;
  }
  if (data.status === 'supplier_unavailable') throw new Error('Supplier unavailable');
  if (data.status === 'unavailable') {
    showCodeIssue('Code unavailable', 'The supplier could not confirm that this code is available.');
    return;
  }
  if (verificationOnly || mockMode ? typeof data.package?.name !== 'string' : !validPackage(data.package)) throw new Error('Invalid package');

  if (data.status === 'available' && action === 'check') {
    if (mockMode) {
      const kinds = data.credentialKinds;
      if (!Array.isArray(kinds) || !kinds.length || !kinds.every(kind => credentialCopy.has(kind))) throw new Error('Invalid requirements');
      showCredentialFields(kinds);
    }
    find('#package-name').textContent = data.package.name;
    const icon = find('#package-logo');
    const category = products.find(p => p.id === selectedProduct)?.category;
    const logo = logos.get(category);
    icon.hidden = !logo;
    if (logo) icon.src = logo;
    else icon.removeAttribute('src');
    find('#confirmed-duration').hidden = !data.package.durationMonths;
    find('#package-duration').textContent = data.package.durationMonths ? formatDuration(data.package.durationMonths) : '';
    showCodeEntry(false);
    const review = find('#account-review');
    if (review) review.textContent = accountGuidance(products.find(item => item.id === selectedProduct));
    confirmation.hidden = false;
    clearResult();
    setStep(3);
    find('#confirm-title').focus();
    return;
  }
  if (mockMode && data.status === 'available' && action === 'status' && submitted) {
    showResult('Redemption status is uncertain', 'Do not submit again. Refresh status or contact support.', 'notice');
    showActions({ canRefresh: true, canRestart: true });
    return;
  }
  if (data.status === 'available' && action === 'status') {
    showResult('Not redeemed yet', packageSummary(data.package));
    showActions({ canRestart: codeEntry.hidden });
    return;
  }
  if (data.status === 'action_required') {
    showCodeIssue('Supplier action required', 'Contact support for help with this redemption.');
    return;
  }
  if (mockMode) clearCredential();
  if (mockMode && data.status === 'uncertain') {
    confirmation.hidden = true;
    showCodeEntry(false);
    setStep(4);
    showResult('Redemption status is uncertain', 'Do not submit again. Refresh status or contact support with this reference.', 'notice', data.reference);
    showActions({ canRefresh: true, canRestart: true });
    return;
  }
  if (!['processing', 'succeeded', 'rejected'].includes(data.status) || (!verificationOnly && !mockMode && typeof data.reference !== 'string')) {
    throw new Error('Unexpected status');
  }

  confirmation.hidden = true;
  showCodeEntry(false);
  setStep(4);
  if (data.status === 'succeeded') {
    showResult('Redemption successful', packageSummary(data.package), 'success', data.reference);
    showActions({ canRestart: true });
  } else if (data.status === 'rejected') {
    showResult('Redemption rejected', demoMode || mockMode ? 'This sample code simulates a rejected redemption.'
      : 'The provider declined this redemption. Check the details before trying again.', 'rejected', data.reference);
    showActions({ canRestart: true });
  } else {
    showResult('Processing', packageSummary(data.package), 'pending', data.reference);
    showActions({ canRefresh: true, canRestart: true });
    if (!verificationOnly) pollTimer = setTimeout(() => run('status'), mockMode ? 3000 : 1200);
  }
}

async function run(action) {
  if (!serviceAvailable || busy || !code) return;
  if (action === 'redeem' && (confirmation.hidden || (mockMode ? credential === null : !demoMode || demoSession.value !== sampleSession))) return;
  const body = action === 'status' ? { code } : { code, productId: selectedProduct };
  if (mockMode && action === 'redeem') {
    Object.assign(body, { credentialKind, credential });
    clearCredential();
    submitted = true;
  }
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
      body,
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
      if (mockMode) showResult('Redemption status is uncertain', 'Do not submit again. Refresh status to see whether the request went through.', 'notice');
      else showResult('Redemption status is unavailable', 'Refresh status to see whether the request went through.', 'notice');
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

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!serviceAvailable || busy) return;

  const entered = input.value.trim();
  const example = entered.toUpperCase();
  if (!demoMode && !mockMode && demoCodes.has(example)) {
    const url = new URL(location.href);
    url.searchParams.set('demo', '1');
    history.replaceState(history.state, '', url);
    demoMode = true;
    showDemoControls();
    serviceAvailable = false;
    await loadProducts();
    if (view === 'redeem') pickProduct(demoCodes.get(example).productId);
  }
  const value = verificationOnly ? entered : example;
  if (!codeFormat.test(value)) {
    input.setAttribute('aria-invalid', 'true');
    showResult('Enter a valid code', 'Use 3 to 64 letters, numbers, or hyphens. Start with a letter or number.', 'notice');
    input.focus();
    return;
  }

  if (demoMode && view === 'redeem' && demoCodes.get(value)?.productId === selectedProduct) {
    demoRuns.delete(value);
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
changeProduct.addEventListener('click', () => pickProduct(''));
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
pasteSample.addEventListener('click', async () => {
  if (!demoMode || busy || confirmation.hidden) return;
  const current = generation;
  request = new AbortController();
  setBusy(true);
  sessionStatus.textContent = backendDemo ? 'Loading sample…' : '';
  try {
    const sample = backendDemo
      ? await requestJson(new URL('./api/v1/demo/sample', location.href), { body: { sampleId }, signal: request.signal })
      : sampleAccount;
    if (current !== generation) return;
    if (sample?.mode !== sampleAccount.mode || sample?.account !== sampleAccount.account) throw new Error('Invalid demo sample');
    demoSession.value = sampleSession;
    sessionStatus.textContent = backendDemo ? 'Backend sample confirmed.' : 'Sample session confirmed.';
  } catch {
    if (current !== generation) return;
    demoSession.value = '';
    sessionStatus.textContent = 'Could not load the sample. Try again.';
  } finally {
    if (current === generation) {
      request = undefined;
      setBusy(false);
    }
  }
});
credentialMethods.addEventListener('change', event => selectCredential(event.target.value));
loadMockSample.addEventListener('click', async () => {
  if (!mockMode || busy || confirmation.hidden) return;
  const current = generation;
  request = new AbortController();
  setBusy(true);
  try {
    const sample = await requestJson(new URL('/api/v1/demo/sample', origin), { body: { credentialKind }, signal: request.signal });
    if (current !== generation) return;
    if (sample?.mode !== 'mock' || sample.credentialKind !== credentialKind || !sample.credential) throw new Error('Invalid sample');
    credential = sample.credential;
    credentialInput.value = typeof credential === 'string' ? credential : JSON.stringify(credential, null, 2);
    credentialStatus.textContent = 'Sample loaded.';
  } catch {
    if (current !== generation) return;
    clearCredential();
    credentialStatus.textContent = 'Could not load the sample. Try again.';
  } finally {
    if (current === generation) {
      request = undefined;
      setBusy(false);
    }
  }
});
redeem.addEventListener('click', () => run('redeem'));
refresh.addEventListener('click', () => run('status'));
startOver.addEventListener('click', () => {
  resetFlow();
  input.focus();
});
for (const button of document.querySelectorAll('[data-demo-code]')) {
  button.addEventListener('click', () => {
    if (!demoMode || view !== 'redeem' || busy || !serviceAvailable) return;
    const key = button.dataset.demoCode;
    pickProduct(demoCodes.get(key).productId);
    input.value = key;
    form.requestSubmit();
  });
}
warningAck.addEventListener('change', () => { warningContinue.disabled = !warningAck.checked; });
find('#warning-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (view !== 'warning' || !warningAck.checked) return;
  warningAccepted = true;
  location.hash = '#redeem';
});
window.addEventListener('hashchange', showView);
find('#catalog-retry').addEventListener('click', loadProducts);
function showDemoControls() {
  for (const element of document.querySelectorAll('[data-demo-only]')) element.hidden = false;
  if (view === 'redeem') find('#page-description').textContent = 'Choose a product and try a sample code.';
  find('#warning-description').textContent = 'Demo mode uses sample codes and simulates the redemption result.';
}
if (demoMode) {
  showDemoControls();
  if (!location.hash || location.hash === '#home') history.replaceState(history.state, '', '#warning');
}
renderProducts();
showView();
