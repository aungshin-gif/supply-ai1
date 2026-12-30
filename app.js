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

function accountGuidance(product, withNeeds = true) {
  if (demoMode) return 'Use the built-in sample account. No real account is needed.';
  const guidance = product?.accountRequirements;
  const text = typeof guidance === 'string' && guidance.trim()
    ? guidance.trim() : 'Check the account requirements on your order.';
  return withNeeds && redeemMode && productNeeds.has(product?.category) ? `${text} ${productNeeds.get(product.category)}` : text;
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
let testSample = null;
const sampleOnly = () => mockMode || testSample !== null;
let redeemMode = false;
let credentialKind = '';
let credential = null;
let submitted = false;
let pollStarted = 0;
const localPage = ['127.0.0.1', 'localhost'].includes(location.hostname) && origin === location.origin;
const accountEntry = find('#account-entry');
const credentialMethods = find('#credential-methods');
const credentialInput = find('#credential-input');
const credentialStatus = find('#credential-status');
const loadMockSample = find('#load-mock-sample');
const consent = find('#consent');
const uuidFormat = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const googleCookie = /(?:^|[;\s])__Secure-[13]PSID=[^;\s]+/;
const sessionUrl = 'https://chatgpt.com/api/auth/session';
const accessRisk = brand => `This ${brand} session gives access to your account. Share it only if you trust this service. After redemption finishes, sign out of all sessions in your ${brand} settings.`;
const productNeeds = new Map([
  ['ChatGPT', 'After your code is checked, you will need your ChatGPT session JSON or your account ID. The page shows which one your code uses.'],
  ['Grok', 'After your code is checked, you will need the sso cookie value from grok.com. A computer browser is easiest.'],
  ['Gemini', 'After your code is checked, you will need your exported Google session or Google cookies. Ask your seller how to export them if you are unsure.'],
]);
const credentialCopy = new Map([
  ['session', {
    label: 'ChatGPT session JSON', short: 'Session JSON', rows: 6, placeholder: '{"user": {...}, "accessToken": "..."}',
    hint: 'This code needs the session text from the ChatGPT account that will receive the plan.',
    steps: ['Sign in at chatgpt.com with that account.', `In the same browser, open ${sessionUrl}.`, 'Copy all of the text on that page and paste it below.'],
    caution: accessRisk('ChatGPT'),
    consent: 'I allow Gamepay to send my ChatGPT session to the activation supplier to redeem this code on my account.',
  }],
  ['account_id', {
    label: 'ChatGPT account ID', short: 'Account ID', rows: 2, placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
    hint: 'This code can use your 36-character ChatGPT account ID. This is the option that shares the least.',
    steps: ['Sign in at chatgpt.com with the account that will receive the plan.', `In the same browser, open ${sessionUrl}.`, 'Find the "account" section and copy only the value of its "id", without the quotes.'],
    caution: 'Use the id inside "account". The "user" id that starts with user- will not work. This method does not check your current plan and replaces it.',
    consent: 'I allow Gamepay to send my ChatGPT account ID to the activation supplier to redeem this code on my account.',
  }],
  ['grok_sso', {
    label: 'Grok SSO value', short: 'Grok SSO', rows: 3, placeholder: 'eyJ...',
    hint: 'This code needs the sso cookie value from the Grok account that will receive the plan.',
    steps: ['Sign in at grok.com in a computer browser.', 'Open developer tools (F12), then Application in Chrome or Edge, or Storage in Firefox.', 'Open Cookies for grok.com, select "sso", and copy only its value. It starts with eyJ.'],
    caution: accessRisk('Grok'),
    consent: 'I allow Gamepay to send my Grok session to the activation supplier to redeem this code on my account.',
  }],
  ['google_session', {
    label: 'Google session', short: 'Google session', rows: 6, placeholder: 'Paste your exported Google session or cookies',
    hint: 'This code needs the Google session for the account that will receive the plan.',
    steps: ['Open a private window and sign in to only that Google account.', 'Open one.google.com or play.google.com.', 'Export the google-session/v1 JSON, or copy the cookie text that includes __Secure-1PSID or __Secure-3PSID. Ask your seller if you need help exporting.'],
    caution: 'These cookies give access to your whole Google account, including Gmail and Drive. Continue only if you accept that risk. If you paste only google.com cookies, turn off auto-renewal in Google Play yourself afterwards.',
    consent: 'I understand the risk and allow Gamepay to send my Google session to the activation supplier to redeem this code on my account.',
  }],
]);

function setCredentialStatus(text, error = false) {
  credentialStatus.textContent = text;
  credentialStatus.toggleAttribute('data-error', error);
  if (error) credentialInput.setAttribute('aria-invalid', 'true');
  else credentialInput.removeAttribute('aria-invalid');
}

function clearCredential() {
  credential = null;
  credentialInput.value = '';
  consent.checked = false;
  setCredentialStatus('');
}

// Mirrors the relay's format checks so typing mistakes are caught before sending.
function readCredential(kind, raw) {
  const text = raw.trim();
  if (!text) return {};
  if (kind === 'account_id') {
    return uuidFormat.test(text) ? { value: text, note: 'Account ID format looks right.' }
      : { error: 'Enter the 36-character id from the "account" section.' };
  }
  if (kind === 'grok_sso') {
    return /^eyJ[A-Za-z0-9._-]+$/.test(text) && text.length <= 8192 ? { value: text, note: 'SSO format looks right.' }
      : { error: 'Paste only the sso value. It starts with eyJ.' };
  }
  if (kind === 'google_session' && !text.startsWith('{')) {
    return googleCookie.test(text) ? { value: text, note: 'Cookie format looks right.' }
      : { error: 'Include the __Secure-1PSID or __Secure-3PSID cookie.' };
  }
  let data;
  try { data = JSON.parse(text); } catch { return { error: 'This text is incomplete. Copy all of it again.' }; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { error: 'Paste the full session text.' };
  const filled = value => typeof value === 'string' && value.trim() !== '';
  if (kind === 'google_session') {
    if (data.account_mismatch === true || (filled(data.email) && filled(data.session_email)
        && data.email.toLowerCase() !== data.session_email.toLowerCase())) {
      return { error: 'This session belongs to a different Google account. Export it again with one account signed in.' };
    }
    const usable = (typeof data.cookie === 'string' && googleCookie.test(data.cookie)) || (Array.isArray(data.cookies) && data.cookies.length > 0);
    if (!usable) return { error: 'Google cookies are missing from this session.' };
  } else {
    const idCard = !credentialMethods.hidden;
    const usable = idCard ? typeof data.account?.id === 'string' && uuidFormat.test(data.account.id) && filled(data.user?.email)
      : filled(data.accessToken);
    if (!usable) return { error: 'Session details are missing. Sign in to ChatGPT and copy the full text again.' };
  }
  const email = kind === 'session' ? data.user?.email : data.session_email || data.email;
  return { value: data, note: filled(email) ? `Account: ${email}` : 'Session format looks right.' };
}

function selectCredential(kind) {
  clearCredential();
  credentialKind = kind;
  const copy = credentialCopy.get(kind);
  find('#credential-label').textContent = copy.label;
  find('#credential-hint').textContent = testSample ? 'This is a test code. Load the sample below. No real account is used and nothing is sent to the supplier.'
    : mockMode ? `${copy.hint} This local test accepts the sample only.` : copy.hint;
  find('#credential-steps').hidden = testSample !== null;
  find('#credential-caution').hidden = testSample !== null;
  find('#credential-steps').replaceChildren(...copy.steps.map(step => {
    const item = document.createElement('li');
    item.textContent = step;
    return item;
  }));
  find('#credential-caution').textContent = copy.caution;
  find('#consent-copy').textContent = testSample ? 'I understand this is a simulated test redemption.' : copy.consent;
  credentialInput.rows = copy.rows;
  credentialInput.placeholder = sampleOnly() ? 'Sample appears here' : copy.placeholder;
  credentialInput.readOnly = sampleOnly();
  loadMockSample.hidden = !sampleOnly();
  setBusy(busy);
}

function showCredentialFields(kinds, previousFailed) {
  find('#previous-failed').hidden = !previousFailed;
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
      label.append(radio, credentialCopy.get(kind).short);
      credentialMethods.append(label);
    }
  }
  accountEntry.hidden = false;
  selectCredential(kinds[0]);
}

function showRedemptionWarning(enabled) {
  find('#warning-description').textContent = enabled
    ? 'Check these points before you redeem your code.' : 'Verify your activation code and track its supplier status.';
  find('#warning-credentials-title').textContent = enabled ? 'You choose whether to share account access' : 'Keep account credentials private';
  find('#warning-credentials-copy').textContent = enabled
    ? 'Redemption sends your account session or ID to the activation supplier. A session gives access to your account. Nothing is sent until you give permission. Never enter your password or payment details.'
    : 'Enter your activation code only. Keep passwords, account sessions, and payment details private.';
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

async function requestJson(url, { body, signal, wait = 8000 }) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(cancel, wait);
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
    name.textContent = verificationOnly || redeemMode ? product.category : product.name;
    const duration = document.createElement('span');
    duration.textContent = formatDuration(product.durationMonths);
    meta.append(name);
    if (!verificationOnly && !redeemMode) meta.append(duration);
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
    redeemMode = mock || (!demoMode && body.mode === 'live' && body.redemptionEnabled === true);
    verificationOnly = !redeemMode && body.verificationOnly === true;
    mockMode = mock;
    if (!demoMode) showRedemptionWarning(redeemMode);
    if (mock) showMockExamples(body.examples);
    else find('#mock-notice').hidden = true;
    input.autocapitalize = verificationOnly || (redeemMode && !mockMode) ? 'off' : 'characters';
    redeem.hidden = !demoMode && !redeemMode;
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
  redeem.disabled = value || (redeemMode ? credential === null || !consent.checked : !demoMode || demoSession.value !== sampleSession);
  loadMockSample.disabled = value;
  consent.disabled = value;
  credentialInput.readOnly = value || sampleOnly();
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
    ? `Have a redemption code for ${verificationOnly || redeemMode ? product.category : product.name} ready.` : '';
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
  find('#selected-product').textContent = (verificationOnly || redeemMode ? product?.category : product?.name) ?? '';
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
  pollStarted = 0;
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
  if (view === 'redeem' || statusView || (isWarning && !demoMode)) loadProducts();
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
  if (redeemMode && action === 'redeem' && ['credential_invalid', 'account_rejected', 'try_later', 'consent_required'].includes(data.status)) {
    submitted = false;
    confirmation.hidden = false;
    setStep(3);
    if (data.status === 'consent_required') showResult('Permission needed', 'Enter your account details and tick the permission box to continue.', 'notice');
    else if (data.status === 'try_later') showResult('Redemption was not started', 'Wait a moment, then confirm again.', 'notice');
    else showResult('Account details were not accepted', 'Your code was not used. Check the account details and try again.', 'notice');
    return;
  }
  if (data.status === 'supplier_unavailable') throw new Error('Supplier unavailable');
  if (data.status === 'unavailable') {
    showCodeIssue('Code unavailable', 'The supplier could not confirm that this code is available.');
    return;
  }
  if (verificationOnly || redeemMode ? typeof data.package?.name !== 'string' : !validPackage(data.package)) throw new Error('Invalid package');

  if (data.status === 'available' && action === 'check') {
    if (redeemMode) {
      const kinds = data.credentialKinds;
      if (!Array.isArray(kinds) || !kinds.length || !kinds.every(kind => credentialCopy.has(kind))) throw new Error('Invalid requirements');
      testSample = data.test === true ? data.sample ?? null : null;
      if (data.test === true && !testSample) throw new Error('Invalid sample');
      showCredentialFields(kinds, data.previousFailed === true);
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
    if (review) review.textContent = accountGuidance(products.find(item => item.id === selectedProduct), false);
    confirmation.hidden = false;
    clearResult();
    setStep(3);
    find('#confirm-title').focus();
    return;
  }
  if (redeemMode && data.status === 'available' && action === 'status' && submitted) {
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
  if (redeemMode) clearCredential();
  if (redeemMode && data.status === 'uncertain') {
    confirmation.hidden = true;
    showCodeEntry(false);
    setStep(4);
    showResult('Redemption status is uncertain', 'Do not submit again. Refresh status or contact support with this reference.', 'notice', data.reference);
    showActions({ canRefresh: true, canRestart: true });
    return;
  }
  if (!['processing', 'succeeded', 'rejected'].includes(data.status) || (!verificationOnly && !redeemMode && typeof data.reference !== 'string')) {
    throw new Error('Unexpected status');
  }

  confirmation.hidden = true;
  showCodeEntry(false);
  setStep(4);
  if (data.status === 'succeeded') {
    if (data.test === true) showResult('Test redemption successful', `${packageSummary(data.package)}. This was a simulation and no account was changed.`, 'success', data.reference);
    else showResult('Redemption successful', packageSummary(data.package), 'success', data.reference);
    showActions({ canRestart: true });
  } else if (data.status === 'rejected') {
    showResult('Redemption rejected', demoMode || mockMode ? 'This sample code simulates a rejected redemption.'
      : redeemMode ? 'The provider could not complete this redemption. Check the code again to see if you can retry, or contact support.'
      : 'The provider declined this redemption. Check the details before trying again.', 'rejected', data.reference);
    showActions({ canRestart: true });
  } else {
    showResult('Processing', packageSummary(data.package), 'pending', data.reference);
    showActions({ canRefresh: true, canRestart: true });
    if (redeemMode) {
      pollStarted ||= Date.now();
      pollTimer = setTimeout(() => run('status'), Date.now() - pollStarted < 600000 ? 5000 : 30000);
    } else if (!verificationOnly) pollTimer = setTimeout(() => run('status'), 1200);
  }
}

async function run(action) {
  if (!serviceAvailable || busy || !code) return;
  if (action === 'redeem' && (confirmation.hidden || (redeemMode ? credential === null || !consent.checked : !demoMode || demoSession.value !== sampleSession))) return;
  const body = action === 'status' ? { code } : { code, productId: selectedProduct };
  if (redeemMode && action === 'redeem') {
    Object.assign(body, { credentialKind, credential, consent: true });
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
      wait: redeemMode && action === 'redeem' ? 45000 : 8000,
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
      if (redeemMode) showResult('Redemption status is uncertain', 'Do not submit again. Refresh status to see whether the request went through.', 'notice');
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
  if (!demoMode && !redeemMode && demoCodes.has(example)) {
    const url = new URL(location.href);
    url.searchParams.set('demo', '1');
    history.replaceState(history.state, '', url);
    demoMode = true;
    showDemoControls();
    serviceAvailable = false;
    await loadProducts();
    if (view === 'redeem') pickProduct(demoCodes.get(example).productId);
  }
  const value = verificationOnly || (redeemMode && !mockMode) ? entered : example;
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
credentialInput.addEventListener('input', () => {
  if (sampleOnly()) return;
  const { value = null, note = '', error } = readCredential(credentialKind, credentialInput.value);
  credential = value;
  consent.checked = false;
  setCredentialStatus(error ?? note, Boolean(error));
  setBusy(busy);
});
consent.addEventListener('change', () => setBusy(busy));
loadMockSample.addEventListener('click', async () => {
  if (!sampleOnly() || busy || confirmation.hidden) return;
  if (testSample) {
    credential = testSample;
    credentialInput.value = JSON.stringify(credential, null, 2);
    credentialStatus.textContent = 'Sample loaded.';
    setBusy(false);
    return;
  }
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
