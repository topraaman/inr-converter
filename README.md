# ₹ INR Converter

<p align="center">
  <img src="images.jpeg" alt="INR Converter" width="180"/>
</p>

> **The last currency converter you'll ever need. Probably.**

The internet, bless its heart, was not built for people who think in rupees.

That football kit you've been eyeing? *39 USD.* The perfume your significant other hinted at three times? *50 EUR.* Even Wikipedia — a free encyclopaedia built on the goodwill of strangers — will casually tell you a bridge built in 1950 cost *12 Million USD* without a shred of remorse.

So there you are. Tab open. Brain doing long division. Googling "currency to INR converter" for the fourth time this week like some kind of financial archaeologist.

**There is a better way. You're looking at it.**

INR Converter is a Chrome extension that intercepts every $, €, and £ on the internet and replaces them with ₹ — inline, instantly, without breaking the page. Live exchange rates. Indian number formatting. Hover to see the original if you suddenly develop nostalgia for the pound sterling.

No accounts. No subscriptions. No nonsense.

So the next time a website tries to quote you in a currency you don't think in — **Tu Kya hai be?**

<p align="center">
  <img src="Before.png" alt="Before — foreign currency on page" width="48%" />
  &nbsp;
  <img src="After.png" alt="After — converted to ₹ in place" width="48%" />
</p>
<p align="center"><em>Before → After. Same page. Zero effort.</em></p>

---

## Features

- Converts **USD · EUR · GBP** → ₹ inline on any webpage
- Rates fetched from [Frankfurter API](https://www.frankfurter.app/) — free, open, no key needed
- **1-hour cache** — no API call spam, no lag
- Works on **SPAs** (React, Next.js, Vue) — MutationObserver handles dynamic content
- Works on **BestBuy, Walmart, Target** and other e-commerce sites that render prices across split elements or load them asynchronously
- **CSS-only tooltips** — hover any converted price to see the original
- Skips `<script>`, `<code>`, `<input>`, and other elements it has no business touching
- Popup shows live reference rates when you click the extension icon

---

## Install (it takes 90 seconds)

Chrome doesn't let you install extensions from a ZIP like a normal person, so you'll do it developer-style. Don't worry, it's four clicks.

### Step 1 — Download

Click **Code → Download ZIP** on this page, then unzip it somewhere you won't accidentally delete it (not your Downloads folder).

### Step 2 — Open Chrome Extensions

Go to `chrome://extensions` in your address bar.

Or: **Menu (⋮) → Extensions → Manage Extensions**

### Step 3 — Enable Developer Mode

Top-right corner. Flip the toggle. New buttons appear.

### Step 4 — Load the extension

Click **"Load unpacked"** → navigate to the folder you unzipped → select it → click Open.

Done. The ₹ icon appears in your toolbar. Pin it if you want.

---

## Usage

**It just works.** Load any page. Prices get converted.

Click the toolbar icon to see current reference rates and a manual **Refresh** button if rates feel stale.

Converted prices get a dashed amber underline — that's your signal it's been touched. Hover for the original.

---

## Supported patterns

| What you type/see | Gets matched |
|---|---|
| `$12.99` · `$ 1,200` · `USD 50` | ✅ USD |
| `€9.99` · `€ 299` · `EUR 100` | ✅ EUR |
| `£40` · `£ 1,299.99` · `GBP 40` | ✅ GBP |

---

## How rates work

Rates are pulled from [frankfurter.app](https://www.frankfurter.app/) — an open-source, no-auth, ECB-sourced exchange rate API. They update daily. The extension caches them for 60 minutes and refreshes automatically via Chrome's Alarms API. You never need to do anything.

---

## Privacy

This extension:
- Makes **one outbound request** — to `api.frankfurter.app` for exchange rates
- Stores **nothing** except those rates in `chrome.storage.local` on your own machine
- Has **no tracking, no analytics, no telemetry**
- Does **not** read, collect, or transmit anything from the pages you visit

---

## Adding the extension icon to your browser

After loading unpacked, the extension appears in Chrome's puzzle-piece menu (top right). Click it, find **INR Converter**, and hit the pin icon to keep it visible in your toolbar.

---

## Tech

Manifest V3 · vanilla JS · no dependencies · ~5KB total

`background.js` — service worker, rate fetching, caching
`content.js` — DOM walker, text replacement, mutation observer
`popup.html/js` — toolbar popup UI
`styles.css` — injected tooltip styles

---

## Changelog

### v1.1 — E-commerce compatibility fixes

**Problem:** Prices on sites like BestBuy weren't being converted.

Three root causes were identified and fixed:

**1. Split price elements**
Many e-commerce sites render prices across sibling elements rather than a single text node:
```html
<span>$</span><span>52</span><span>.49</span>
```
The original regex ran on individual text nodes, so `"$"`, `"52"`, and `".49"` never matched. Fixed by adding `processElementCombined()` — a second pass that checks the **combined text content** of parent elements. If the whole element's collapsed text is a price, it replaces the element's content with the INR equivalent.

**2. Screen-reader text inflating textContent**
The combined-text pass originally skipped elements whose `textContent` exceeded 30 characters. BestBuy embeds accessible descriptions inside price containers:
```html
<span>
  <span>$</span><span>52</span><span>.49</span>
  <span class="sr-only">Your price for this item is $52.49</span>
</span>
```
That pushes `textContent` well past 30 chars, causing the element to be skipped. Fixed by replacing the length check with an exact-match check: the collapsed text must **be** a price, not merely contain one.

**3. Async price loading**
BestBuy fetches prices from an API after the page renders and often updates existing text nodes in place — invisible to the previous `addedNodes`-only observer. Fixed by making the MutationObserver re-scan the full body on every mutation batch, and adding `characterData: true` to also catch in-place text node value changes.

---

*Built for people who think in rupees.*
