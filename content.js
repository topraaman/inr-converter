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

  // Handles sites like BestBuy that split prices across sibling elements:
  // e.g. <span>$</span><span>399</span><span>.99</span>
  // walkAndConvert misses these because each text node is too short to match alone.
  function processElementCombined(root) {
    const allElements = root.querySelectorAll('*:not([data-inr-done]):not(.inr-converted)');
    for (const el of allElements) {
      if (SKIP_TAGS.has(el.tagName)) continue;
      if (el.hasAttribute(PROCESSED_ATTR)) continue;
      if (el.childElementCount === 0) continue; // pure text nodes handled by walkAndConvert

      // Collapse whitespace so split spans like <span>$</span><span>399</span><span>.99</span>
      // appear as "$399.99". Only convert if the ENTIRE collapsed text IS a price
      // (not just contains one) — prevents replacing paragraphs that mention a price.
      const collapsed = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!collapsed) continue;

      let hit = null;
      for (const p of PATTERNS) {
        p.re.lastIndex = 0;
        const m = p.re.exec(collapsed);
        if (m && rates?.[p.currency] && m[0].trim() === collapsed) {
          hit = { amount: parseAmount(m[1]), currency: p.currency, match: m[0] };
          break;
        }
      }
      if (!hit) continue;

      const inrAmount = hit.amount * rates[hit.currency];
      const converted = document.createElement('span');
      converted.className = 'inr-converted';
      converted.dataset.original = hit.match;
      converted.textContent = `₹${formatINR(inrAmount)}`;

      el.setAttribute(PROCESSED_ATTR, '1');
      while (el.firstChild) el.removeChild(el.firstChild);
      el.appendChild(converted);
    }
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
      processElementCombined(document.body);
      observeMutations();

      // Retry for sites that load prices asynchronously (e.g. BestBuy pricing API)
      setTimeout(() => {
        walkAndConvert(document.body);
        processElementCombined(document.body);
      }, 2000);
    });
  }

  // MutationObserver for SPAs
  // Re-scan the full body on any batch of mutations rather than only added nodes —
  // BestBuy fetches prices asynchronously and may update existing text nodes or
  // replace entire subtrees, both of which the narrower approach misses.
  let mutationTimer = null;
  function observeMutations() {
    const observer = new MutationObserver(() => {
      clearTimeout(mutationTimer);
      mutationTimer = setTimeout(() => {
        walkAndConvert(document.body);
        processElementCombined(document.body);
      }, 300);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true  // catch text node value changes (e.g. price updates in place)
    });
  }

  // Wait for document.body to exist
  if (document.body) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();
