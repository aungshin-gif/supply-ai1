const find = (selector) => document.querySelector(selector);
const form = find('#check-form');
const input = find('#customer-code');
const submit = find('#submit');
const result = find('#result');
const confirmation = find('#confirmation');
const redeem = find('#redeem');
const refresh = find('#refresh');
const startOver = find('#start-over');
const origin = find('meta[name="api-origin"]').content.trim() || location.origin;
const codeFormat = /^[A-Z0-9][A-Z0-9-]{2,63}$/;
const number = new Intl.NumberFormat('my');

let view = 'redeem';
let code = '';
let generation = 0;
let pollTimer;
let request;
let busy = false;

function setStep(step) {
  document.querySelectorAll('#steps li').forEach((item, index) => {
    if (index === step - 1) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}

function setBusy(value) {
  busy = value;
  for (const control of [submit, redeem, refresh]) control.disabled = value;
  input.readOnly = value;
}

function clearResult() {
  result.hidden = true;
  refresh.hidden = true;
  startOver.hidden = true;
}

function showResult(heading, detail, tone = '', reference = '') {
  find('#result-title').textContent = heading;
  find('#result-copy').textContent = detail;
  const receipt = find('#reference');
  receipt.textContent = reference ? `Reference · ${reference}` : '';
  receipt.hidden = !reference;
  result.dataset.tone = tone;
  result.hidden = false;
}

function resetFlow(keepCode = false) {
  generation++;
  clearTimeout(pollTimer);
  request?.abort();
  if (!keepCode) input.value = '';
  code = '';
  form.hidden = false;
  confirmation.hidden = true;
  clearResult();
  setStep(1);
  setBusy(false);
}

function showView() {
  const nextView = location.hash === '#status' ? 'status' : 'redeem';
  const keepCode = nextView !== view;
  view = nextView;
  const statusView = view === 'status';
  find('#page-title').textContent = statusView ? 'Redemption Status' : 'Redemption';
  find('#page-description').textContent = statusView
    ? 'သုံးခဲ့တဲ့ code ကို ပြန်ထည့်ပြီး redeem အခြေအနေကို ကြည့်ပါ။'
    : 'Code စစ်ပြီး package ကို အတည်ပြုပါ။ Redeem လုပ်ပြီးရင် အခြေအနေကို ဒီမှာပဲ ကြည့်နိုင်ပါတယ်။';
  submit.textContent = statusView ? 'Status စစ်မယ်' : 'Code စစ်မယ်';
  find('#steps').hidden = statusView;
  find(statusView ? '#status-link' : '#redeem-link').setAttribute('aria-current', 'page');
  find(statusView ? '#redeem-link' : '#status-link').removeAttribute('aria-current');
  resetFlow(keepCode);
}

function validPackage(info) {
  return typeof info?.name === 'string'
    && Number.isInteger(info.durationMonths)
    && info.durationMonths > 0;
}

function packageSummary(info) {
  return `${info.name} · ${number.format(info.durationMonths)} လ`;
}

function renderResponse(data, action) {
  if (data.status === 'not_found') {
    showResult('Code မတွေ့ပါ', 'စာလုံးနဲ့ နံပါတ်တွေ မှန်မမှန် ပြန်စစ်ပေးပါ။', 'notice');
    form.hidden = false;
    return;
  }
  if (data.status === 'already_used') {
    showResult('ဒီ code ကို သုံးပြီးပါပြီ', 'နောက် code တစ်ခု ထည့်စစ်နိုင်ပါတယ်။', 'notice');
    form.hidden = false;
    return;
  }
  if (!validPackage(data.package)) throw new Error('Invalid package');

  if (data.status === 'available' && action === 'check') {
    find('#package-name').textContent = data.package.name;
    find('#package-duration').textContent = `${number.format(data.package.durationMonths)} လ`;
    form.hidden = true;
    confirmation.hidden = false;
    clearResult();
    setStep(2);
    find('#confirm-title').focus();
    return;
  }
  if (data.status === 'available' && action === 'status') {
    showResult('Redeem မလုပ်ရသေးပါ', packageSummary(data.package));
    startOver.hidden = !form.hidden;
    return;
  }
  if (!['processing', 'succeeded'].includes(data.status) || typeof data.reference !== 'string') {
    throw new Error('Unexpected status');
  }

  confirmation.hidden = true;
  form.hidden = true;
  setStep(3);
  if (data.status === 'succeeded') {
    showResult('Demo redeem အောင်မြင်ပါတယ်', packageSummary(data.package), 'success', data.reference);
    startOver.hidden = false;
  } else {
    showResult('Redeem လုပ်ဆောင်နေပါတယ်', packageSummary(data.package), '', data.reference);
    refresh.hidden = false;
    startOver.hidden = false;
    pollTimer = setTimeout(() => run('status'), 1200);
  }
}

async function run(action) {
  if (busy || !code) return;
  clearTimeout(pollTimer);
  const current = generation;
  request = new AbortController();
  setBusy(true);
  if (action !== 'status' || result.hidden) {
    showResult(action === 'redeem' ? 'Redeem စနေပါတယ်' : 'စစ်ဆေးနေပါတယ်', 'ခဏစောင့်ပေးပါ။');
  }
  try {
    const response = await fetch(new URL(`/api/v1/${action}`, origin), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
      cache: 'no-store',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
    });
    if (!response.ok) throw new Error('Request failed');

    const data = await response.json();
    if (current !== generation) return;
    refresh.hidden = true;
    renderResponse(data, action);
  } catch {
    if (current !== generation) return;
    if (action === 'redeem' || (action === 'status' && form.hidden)) {
      confirmation.hidden = true;
      setStep(3);
      showResult('Redeem အခြေအနေကို မရသေးပါ', 'Status ပြန်စစ်ပြီး ရလဒ်ကို ကြည့်နိုင်ပါတယ်။', 'notice');
      refresh.hidden = false;
      startOver.hidden = false;
    } else {
      showResult('အခု စစ်လို့မရသေးပါ', 'ခဏစောင့်ပြီး ပြန်စစ်ပေးပါ။', 'notice');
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
    showResult('Code ကို ပြန်စစ်ပေးပါ', 'စာလုံး၊ နံပါတ်နဲ့ hyphen သုံးပြီး ၃ လုံးမှ ၆၄ လုံးအထိ ထည့်ပါ။', 'notice');
    input.focus();
    return;
  }

  code = value;
  clearResult();
  run(view === 'redeem' ? 'check' : 'status');
});

for (const button of document.querySelectorAll('[data-code]')) {
  button.addEventListener('click', () => {
    resetFlow();
    input.value = button.dataset.code;
    input.focus();
  });
}
find('#back').addEventListener('click', () => {
  resetFlow(true);
  input.focus();
});
redeem.addEventListener('click', () => run('redeem'));
refresh.addEventListener('click', () => run('status'));
startOver.addEventListener('click', () => {
  resetFlow();
  input.focus();
});
window.addEventListener('hashchange', showView);
showView();
