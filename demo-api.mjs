const products = Object.freeze([
  { id: 'chatgpt-plus', category: 'ChatGPT', name: 'ChatGPT Plus', durationMonths: 1 },
  { id: 'grok-plus', category: 'Grok', name: 'Grok Plus', durationMonths: 1 },
  { id: 'gemini-ai-pro', category: 'Gemini', name: 'Google AI Pro', durationMonths: 1 },
]);

const demoCodes = new Map([
  ['DEMO-1234', { productId: 'chatgpt-plus', name: 'Demo Plus' }],
  ['DEMO-USED', { productId: 'chatgpt-plus', used: true }],
  ['DEMO-GROK', { productId: 'grok-plus' }],
  ['DEMO-GEMINI', { productId: 'gemini-ai-pro' }],
]);
const records = new Map();
const storagePrefix = `gamepay-vol2-demo:v1:${location.pathname}:`;
const delay = 2500;

function readRecord(key) {
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    if (typeof stored?.reference === 'string' && Number.isFinite(stored.completeAt)) return stored;
  } catch {
    // Private browsing and storage restrictions can limit the demo to this page.
  }
  return records.get(key);
}

function createRecord(key) {
  const record = { reference: crypto.randomUUID(), completeAt: Date.now() + delay };
  records.set(key, record);
  try {
    localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // The in-memory copy keeps the current page usable.
  }
  return record;
}

export async function runDemoRequest(action, body, signal) {
  signal?.throwIfAborted();
  if (action === 'products') return { products };

  const { code, productId } = body;
  const item = demoCodes.get(code);
  if (!item) return { status: 'not_found' };
  if (action !== 'status' && productId !== item.productId) return { status: 'product_mismatch' };
  if (item.used) return { status: 'already_used' };

  const product = products.find(entry => entry.id === item.productId);
  const info = { name: item.name ?? product.name, durationMonths: product.durationMonths };
  const key = storagePrefix + code;
  let record = readRecord(key);
  if (!record && action === 'redeem') {
    const getOrCreate = () => {
      signal?.throwIfAborted();
      return readRecord(key) ?? createRecord(key);
    };
    record = navigator.locks
      ? await navigator.locks.request(key, { signal }, getOrCreate)
      : getOrCreate();
  }
  if (!record) return { status: 'available', package: info };
  return {
    status: Date.now() < record.completeAt ? 'processing' : 'succeeded',
    package: info,
    reference: record.reference,
  };
}
