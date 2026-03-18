function formatINR(amount) {
  return Math.round(amount).toLocaleString('en-IN');
}

function timeAgo(ms) {
  const diff = Date.now() - ms;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins === 1) return '1 min ago';
  if (mins < 60) return `${mins} mins ago`;
  const hrs = Math.floor(mins / 60);
  return hrs === 1 ? '1 hour ago' : `${hrs} hours ago`;
}

function renderRates(data) {
  const { rates, fetchedAt } = data;

  const usdEl = document.getElementById('rate-usd');
  const eurEl = document.getElementById('rate-eur');
  const gbpEl = document.getElementById('rate-gbp');
  const updatedEl = document.getElementById('last-updated');
  const errorEl = document.getElementById('error');

  if (!rates || (!rates.USD && !rates.EUR && !rates.GBP)) {
    errorEl.textContent = 'Could not load rates. Check your connection.';
    errorEl.style.display = 'block';
    usdEl.textContent = '—';
    eurEl.textContent = '—';
    gbpEl.textContent = '—';
    updatedEl.textContent = 'No data';
    return;
  }

  errorEl.style.display = 'none';

  usdEl.textContent = rates.USD ? `₹ ${formatINR(rates.USD)}` : '—';
  eurEl.textContent = rates.EUR ? `₹ ${formatINR(rates.EUR)}` : '—';
  gbpEl.textContent = rates.GBP ? `₹ ${formatINR(rates.GBP)}` : '—';

  updatedEl.textContent = fetchedAt ? `Updated ${timeAgo(fetchedAt)}` : 'Updated recently';
}

function loadRates() {
  chrome.runtime.sendMessage({ type: 'getStatus' }, (response) => {
    if (chrome.runtime.lastError) {
      document.getElementById('error').textContent = 'Extension error: ' + chrome.runtime.lastError.message;
      document.getElementById('error').style.display = 'block';
      return;
    }
    if (response) renderRates(response);
  });
}

document.getElementById('refresh-btn').addEventListener('click', () => {
  document.getElementById('rate-usd').textContent = '…';
  document.getElementById('rate-eur').textContent = '…';
  document.getElementById('rate-gbp').textContent = '…';
  document.getElementById('last-updated').textContent = 'Refreshing…';

  // Tell background to re-fetch, then reload
  chrome.storage.local.remove('exchangeRates', () => {
    chrome.runtime.sendMessage({ type: 'getRates' }, (response) => {
      if (response) renderRates(response);
    });
  });
});

loadRates();
