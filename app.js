const form = document.querySelector('#check-form');
const input = document.querySelector('#customer-code');
const submit = document.querySelector('#submit');
const result = document.querySelector('#result');
const title = document.querySelector('#result-title');
const copy = document.querySelector('#result-copy');
const origin = document.querySelector('meta[name="api-origin"]').content.trim();
const endpoint = new URL('/api/v1/check', origin || location.origin);
const codeFormat = /^[A-Z0-9][A-Z0-9-]{2,63}$/;

function showResult(heading, detail, tone = '') {
  title.textContent = heading;
  copy.textContent = detail;
  result.dataset.tone = tone;
}

document.querySelectorAll('[data-code]').forEach((button) => {
  button.addEventListener('click', () => {
    if (submit.disabled) return;
    input.value = button.dataset.code;
    input.focus();
  });
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit.disabled) return;

  const code = input.value.trim().toUpperCase();
  if (!codeFormat.test(code)) {
    showResult('Code ကို ပြန်စစ်ပေးပါ', 'စာလုံး၊ နံပါတ်နဲ့ hyphen သုံးပြီး ၃ လုံးမှ ၆၄ လုံးအထိ ထည့်ပါ။', 'notice');
    input.focus();
    return;
  }

  input.readOnly = true;
  submit.disabled = true;
  showResult('စစ်ဆေးနေပါတယ်', 'ခဏစောင့်ပေးပါ။');
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Check failed');

    const data = await response.json();
    if (data.status === 'available' && typeof data.package?.name === 'string'
        && Number.isInteger(data.package.durationMonths) && data.package.durationMonths > 0) {
      const duration = new Intl.NumberFormat('my').format(data.package.durationMonths);
      showResult(data.package.name, `သုံးလို့ရပါတယ် · သက်တမ်း ${duration} လ`, 'success');
    } else if (data.status === 'already_used') {
      showResult('ဒီ code ကို သုံးပြီးပါပြီ', 'နောက် code တစ်ခု ထည့်စစ်နိုင်ပါတယ်။', 'notice');
    } else if (data.status === 'not_found') {
      showResult('Code မတွေ့ပါ', 'စာလုံးနဲ့ နံပါတ်တွေ မှန်မမှန် ပြန်စစ်ပေးပါ။', 'notice');
    } else {
      throw new Error('Unexpected check result');
    }
  } catch {
    showResult('အခု စစ်လို့မရသေးပါ', 'ခဏစောင့်ပြီး ပြန်စစ်ပေးပါ။', 'notice');
  } finally {
    input.readOnly = false;
    submit.disabled = false;
  }
});
