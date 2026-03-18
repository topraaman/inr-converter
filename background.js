const CACHE_KEY = 'exchangeRates';
const BASE_URL = 'https://api.frankfurter.app/latest?symbols=INR&base=';

async function fetchRate(currency) {
  const res = await fetch(`${BASE_URL}${currency}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${currency}`);
  const data = await res.json();
  return data.rates?.INR ?? null;
}

async function fetchAndCacheRates() {
  try {
    const [usd, eur, gbp] = await Promise.all([
      fetchRate('USD'),
      fetchRate('EUR'),
      fetchRate('GBP'),
    ]);

    const rates = { USD: usd, EUR: eur, GBP: gbp };

    await chrome.storage.local.set({
      [CACHE_KEY]: { rates, fetchedAt: Date.now() }
    });

    console.log('[INR Converter] Rates cached:', rates);
    return rates;
  } catch (err) {
    console.error('[INR Converter] Failed to fetch rates:', err);
    return null;
  }
}

async function getCachedOrFetch() {
  const result = await chrome.storage.local.get(CACHE_KEY);
  const cached = result[CACHE_KEY];

  if (cached?.rates && (Date.now() - cached.fetchedAt) < 60 * 60 * 1000) {
    return cached;
  }

  // Stale or missing — refresh
  const rates = await fetchAndCacheRates();
  if (rates) {
    const fresh = await chrome.storage.local.get(CACHE_KEY);
    return fresh[CACHE_KEY];
  }
  return cached ?? { rates: null };
}

// Fetch on install
chrome.runtime.onInstalled.addListener(() => {
  fetchAndCacheRates();
  chrome.alarms.create('refreshRates', { periodInMinutes: 60 });
});

// Fetch on startup
chrome.runtime.onStartup.addListener(() => {
  fetchAndCacheRates();
});

// Hourly refresh
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'refreshRates') {
    fetchAndCacheRates();
  }
});

// Respond to messages from content.js and popup.js
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'getRates' || msg.type === 'getStatus') {
    getCachedOrFetch().then(sendResponse);
    return true; // keep channel open for async
  }
});
