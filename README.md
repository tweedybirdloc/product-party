# Product Party: Shopify Product Scraper & CSV Extractor

A premium Chrome Extension (Manifest V3) that extracts product data, images, and brand assets from any Shopify store. Built for dropshippers, marketers, and developers who need clean data fast — all processed 100% locally in your browser.

## 🎉 Features

- **Product & Catalog Extraction** — Target a single product, visible collection items, or deep-crawl the entire store catalog with configurable pagination.
- **CSV & JSON Export** — Our custom engine converts nested Shopify payloads into flat, Excel-ready CSV spreadsheets with UTF-8 BOM encoding, or exports the native raw JSON.
- **Clean Mode Filter** — Strips HTML description tags and backend ID clutter so you get pure Titles, Prices, Variants, Tags, and Media.
- **Image ZIP Bundles** — Downloads every product image at full Shopify CDN resolution, compressed into a single `.zip` file via embedded JSZip.
- **Brand Kit Extractor** — Scrapes a store's logo, favicon, computed brand colors, theme name, and social handles into a packaged ZIP with a `brand_report.json`.
- **Live Product Previews** — When on a product page, the popup shows a thumbnail, price, and variant count before you even click Extract.
- **Store Intelligence Dashboard** — Detects the store's active currency and theme, displayed in a frosted-glass overview card.
- **Configurable Pipeline** — Strip HTML, exclude columns, choose filename conventions — all synced via `chrome.storage.sync`.

## ⚙️ Installation

1. Clone this repository:
   ```bash
   git clone https://github.com/tweedybirdloc/product-party.git
   ```
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (top right toggle)
4. Click **Load unpacked** and select the `prod/` directory
5. Pin the Product Party icon to your toolbar

## 🎨 Design

Product Party uses a **Glassmorphism** design system with frosted-glass cards, subtle blur effects, and a seamless light/dark mode that respects your system preferences. Typography is powered by [Inter](https://fonts.google.com/specimen/Inter) and [Outfit](https://fonts.google.com/specimen/Outfit) from Google Fonts.

| Token | Light | Dark |
|---|---|---|
| Background | `#dfe5f0 → #f0eef5` | `#0f172a → #1a1033` |
| Glass Surface | `rgba(255,255,255,0.18)` | `rgba(15,23,42,0.75)` |
| Primary Green | `#008060` | `#008060` |
| Text Heading | `#0f172a` | `#f1f5f9` |

## 📁 Project Structure

```
product-party/
├── prod/                   ← Chrome Extension (load this in chrome://extensions)
│   ├── manifest.json
│   ├── icons/
│   ├── lib/jszip.min.js
│   ├── popup/
│   ├── options/
│   └── scripts/
├── README.md
└── LICENSE
```


