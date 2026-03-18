(() => {
  // Avoid running multiple times on same page
  if (window.__inrConverterActive) return;
  window.__inrConverterActive = true;

  let rates = null;
  const PROCESSED_ATTR = 'data-inr-done';

  // Tags to skip when walking the DOM
  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT',
    'SELECT', 'BUTTON', 'CODE', 'PRE', 'IFRAME', 'SVG', 'CANVAS'
  ]);

  // Currency patterns: [regex, currency code, symbol]
  const PATTERNS = [
    { re: /\$\s*([\d,]+(?:\.\d{1,2})?)/g,      currency: 'USD', symbol: '$' },
    { re: /USD\s*([\d,]+(?:\.\d{1,2})?)/g,     currency: 'USD', symbol: 'USD' },
    { re: /€\s*([\d,]+(?:\.\d{1,2})?)/g,       currency: 'EUR', symbol: '€' },
    { re: /EUR\s*([\d,]+(?:\.\d{1,2})?)/g,     currency: 'EUR', symbol: 'EUR' },
    { re: /£\s*([\d,]+(?:\.\d{1,2})?)/g,       currency: 'GBP', symbol: '£' },
    { re: /GBP\s*([\d,]+(?:\.\d{1,2})?)/g,     currency: 'GBP', symbol: 'GBP' },
  ];

  function formatINR(amount) {
    // Indian number formatting: XX,XX,XXX
    const num = Math.round(amount);
    return num.toLocaleString('en-IN');
  }

  function parseAmount(str) {
    return parseFloat(str.replace(/,/g, ''));
  }

  // Finds the first pattern that matches the text and returns match info
  function findFirstMatch(text) {
    let earliest = null;
    for (const p of PATTERNS) {
      p.re.lastIndex = 0;
      const m = p.re.exec(text);
      if (m && (!earliest || m.index < earliest.index)) {
        earliest = { match: m[0], amount: parseAmount(m[1]), currency: p.currency, index: m.index };
      }
    }
    return earliest;
  }

  function processTextNode(node) {
    if (!node.nodeValue || !node.nodeValue.trim()) return;
    const parent = node.parentNode;
    if (!parent || parent.hasAttribute?.(PROCESSED_ATTR)) return;
    if (SKIP_TAGS.has(parent.tagName)) return;

    let text = node.nodeValue;
    let hasMatch = false;

    // Check if any pattern matches
    for (const p of PATTERNS) {
      p.re.lastIndex = 0;
      if (p.re.test(text) && rates?.[p.currency]) {
        hasMatch = true;
        break;
      }
    }
    if (!hasMatch) return;

    // Build replacement fragment
    const fragment = document.createDocumentFragment();
    let remaining = text;
    let safety = 0;

    while (remaining.length > 0 && safety++ < 100) {
      const hit = findFirstMatch(remaining);
      if (!hit || !rates?.[hit.currency]) {
        fragment.appendChild(document.createTextNode(remaining));
        break;
      }

      // Text before match
      if (hit.index > 0) {
        fragment.appendChild(document.createTextNode(remaining.slice(0, hit.index)));
      }

      // In-place replacement with tooltip showing original
      const inrAmount = hit.amount * rates[hit.currency];
      const converted = document.createElement('span');
      converted.className = 'inr-converted';
      converted.dataset.original = hit.match;
      converted.textContent = `₹${formatINR(inrAmount)}`;

      fragment.appendChild(converted);

      remaining = remaining.slice(hit.index + hit.match.length);
    }

    parent.setAttribute(PROCESSED_ATTR, '1');
    parent.replaceChild(fragment, node);
  }

  function walkAndConvert(root) {
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          const parent = node.parentNode;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
          if (parent.hasAttribute?.(PROCESSED_ATTR)) return NodeFilter.FILTER_REJECT;
          if (parent.classList?.contains('inr-converted')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const nodes = [];
    let node;
    while ((node = walker.nextNode())) nodes.push(node);
    nodes.forEach(processTextNode);
  }

  function init() {
    chrome.runtime.sendMessage({ type: 'getRates' }, (response) => {
      if (chrome.runtime.lastError) {
        console.warn('[INR Converter] Could not get rates:', chrome.runtime.lastError.message);
        return;
      }
      if (!response?.rates) return;

      rates = response.rates;
      walkAndConvert(document.body);
      observeMutations();
    });
  }

  // MutationObserver for SPAs
  let mutationTimer = null;
  function observeMutations() {
    const observer = new MutationObserver((mutations) => {
      clearTimeout(mutationTimer);
      mutationTimer = setTimeout(() => {
        for (const m of mutations) {
          for (const node of m.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE) walkAndConvert(node);
            else if (node.nodeType === Node.TEXT_NODE) processTextNode(node);
          }
        }
      }, 300);
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  // Wait for document.body to exist
  if (document.body) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();
