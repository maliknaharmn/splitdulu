<div align="center">
  <a href="https://splitdulu.vercel.app/">
    <img src="public/favicon.svg" alt="SplitDulu logo" width="76" height="76" />
  </a>

  <h1>SplitDulu</h1>

  <p><strong>Split the bill, not the conversation.</strong></p>

  <p>
    A fast, browser-based bill splitter for Indonesian rupiah (IDR) with AI receipt scanning,
    rupiah-exact math, and one-click PNG receipts for WhatsApp — no login or database required.
    <br />
    <sub><em>App interface is in Indonesian.</em></sub>
  </p>

  <p>
    <a href="https://splitdulu.vercel.app/"><strong>Live Demo</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/maliknaharmn/splitdulu/issues/new">Report Bug</a>
    &nbsp;·&nbsp;
    <a href="https://github.com/maliknaharmn/splitdulu/issues/new">Request Feature</a>
  </p>

  <p>
    <a href="https://splitdulu.vercel.app/"><img src="https://img.shields.io/badge/Demo-splitdulu.vercel.app-C8F269?style=for-the-badge&logo=vercel&logoColor=171B16&labelColor=171B16" alt="Live Demo" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-3B82F6?style=for-the-badge&labelColor=171B16" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Node.js-20.9%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white&labelColor=171B16" alt="Node.js 20.9+" />
  </p>
</div>

---

## Tech Stack

<p align="center">
  <img src="https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Google_Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Google Gemini" />
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />
  <img src="https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge" alt="Playwright" />
</p>

## Preview

From AI receipt scanning or manual entry to balanced per-person totals and one combined PNG receipt ready to paste straight into WhatsApp.

<p align="center">
  <a href="screenshots/splitdulu-poster.png">
    <img src="screenshots/splitdulu-poster.png" alt="SplitDulu poster showing AI receipt scan, balanced per-person shares, direct PNG clipboard copy, and one combined group receipt" width="420" />
  </a>
</p>

## Key Features

- **AI Receipt Scan (`Gemini 3.5 Flash-Lite`):** Upload a restaurant receipt photo or GoFood/GrabFood screenshot to extract merchant name, items, discounts, service, PB1/tax, extra fees, rounding, and automatic grand-total reconciliation in ~2–4 seconds.
- **Two Focused Modes:** Switch cleanly between **Bagi Rata** (1-number equal split) and **Per Item** (equal sharing, one-tap *Pilih semua*, and custom portion ratios like `2:1`).
- **Indonesian Receipt Math:** Handles `%` / `Rp` discounts, compound PB1-after-service tax, equal delivery/extra fees, and automatic cashier rounding (`±Rp`) with deterministic `BigInt` largest-remainder allocation — zero rounding drift.
- **Instant WhatsApp & PNG Export:** Copy a concise WhatsApp summary, copy the full-group PNG receipt straight to the clipboard (Safari/iOS-safe `Promise<Blob>`), or download/share a single 1080px PNG with automatic iOS Safari canvas-ceiling downscaling.
- **Zero-Friction & Local-First:** Optional participant names (`Orang 1`, `Orang 2`), automatic draft recovery, and up to 5 recent bills stored locally in `localStorage` with backward-compatible schema migrations (`v1 → v4`).

## How It Works

1. Open [splitdulu.vercel.app](https://splitdulu.vercel.app/) and start with **Scan Struk (AI)** or **Mulai Split**.
2. Add participants (names optional) and assign items — or enter one total in **Bagi Rata**.
3. Review discounts, service, tax, and delivery/extra fees (pre-filled automatically when scanned).
4. Copy the text summary, copy the combined **PNG receipt** directly to clipboard, or share/download the image to your group chat.

## Project Structure

```text
splitdulu/
├── app/
│   ├── api/scan-receipt/route.ts   # Gemini multimodal OCR endpoint (rate-limited, magic-byte checked)
│   ├── page.tsx                    # Landing page, draft resume banner & recent bills
│   ├── split/page.tsx              # Bill input flow (AI scanner, Bagi Rata & Per Item)
│   ├── result/page.tsx             # Per-person breakdown, WhatsApp & PNG clipboard actions
│   ├── layout.tsx                  # Root layout, metadata & Montserrat font setup
│   └── globals.css                 # Tailwind CSS 4 theme tokens & base styles
├── components/
│   ├── receipt-scanner.tsx         # Drag-and-drop / camera AI receipt scanner + reconciliation preview
│   ├── receipt-dialog.tsx          # Scrollable full-group PNG preview, download & Web Share modal
│   ├── money-input.tsx             # Indonesian Rupiah (k-shorthand), signed rounding & percent inputs
│   ├── site-header.tsx             # Header, step indicator & branding
│   ├── brand.tsx                   # SplitDulu SVG mark & wordmark
│   └── ui/                         # Reusable shadcn/ui primitives (button, card, input, tabs)
├── lib/
│   ├── bill.ts                     # Pure BigInt largest-remainder bill calculation engine
│   ├── receipt-scan.ts             # Gemini JSON schema, Indonesian receipt normalizer & reconciler
│   ├── receipt-plan.ts             # Deterministic single-image receipt layout planner
│   ├── receipt.ts                  # HTML5 Canvas PNG renderer, Safari-safe clipboard copy & Web Share
│   ├── image-compress.ts           # Client-side canvas image resizing & JPEG compression before upload
│   ├── format.ts                   # IDR/percent parsers & WhatsApp summary formatter
│   ├── storage.ts                  # Versioned localStorage persistence with v1–v4 auto-migration
│   ├── keyboard.ts                 # Enter-key form progression helper
│   └── *.test.ts                   # Vitest unit test suites (28 tests)
├── providers/
│   └── bill-provider.tsx           # React context syncing active draft & recent bills
├── e2e/
│   └── bill-flow.e2e.ts            # Playwright E2E tests (Desktop Chromium & Mobile WebKit)
├── public/favicon.svg              # App icon
└── screenshots/splitdulu-poster.png
```

## Under the Hood

<details>
  <summary><strong>Calculation rules (BigInt largest-remainder)</strong></summary>

  <br />

  - All amounts are whole Indonesian rupiah (integers).
  - Shared items split by each participant's portion weight (default `1` for equal sharing).
  - Discounts (`%` or `Rp`) are distributed proportionally to pre-discount item totals.
  - Service charge applies to the discounted subtotal; percentage tax follows the Indonesian restaurant PB1 convention (`(subtotal - discount + service) × tax%`). Fixed-amount service and tax are also supported.
  - Delivery / extra fees split equally across active participants (`gross > 0`).
  - Signed cashier rounding (`±Rp`) and all integer division remainders are allocated deterministically via `BigInt` largest-remainder arithmetic so individual shares always sum to the exact final total.
</details>

<details>
  <summary><strong>Privacy, security & storage</strong></summary>

  <br />

  - **No accounts or database:** Active drafts and up to 5 recent bills live strictly in your browser's `localStorage`.
  - **Manual split is 100% offline-capable:** No API key or backend requests are needed for manual modes.
  - **Private AI receipt scan:** When you trigger **AI Scan Struk**, the image is compressed client-side, validated for size/MIME/magic bytes, rate-limited per IP, and sent to Google Gemini via `/api/scan-receipt` with `store: false` — SplitDulu never stores uploaded receipts.
</details>

## How to Contribute

Bug reports, ideas, and pull requests are welcome!

1. Fork the repository and create a feature branch:
   ```bash
   git checkout -b feat/your-improvement
   ```
2. Install dependencies and start the local dev server (**Node.js 20.9+**):
   ```bash
   npm ci
   npm run dev
   ```
3. *(Optional)* To test **AI Scan Struk** locally, copy `.env.example` to `.env.local` and configure:

   | Variable | Required | Default | Description |
   | --- | --- | --- | --- |
   | `GEMINI_API_KEY` | Only for AI Scan Struk | — | Google Gemini API key used by `/api/scan-receipt` |
   | `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Override the Gemini multimodal model for receipt extraction |

4. Make sure all checks pass before opening a pull request:
   ```bash
   npm run lint && npm run typecheck && npm test && npm run build
   ```
   *(For browser E2E tests: `npx playwright install chromium webkit && npm run test:e2e`.)*
5. Open a pull request with a clear summary of what changed and why.

## License and Branding

The application source code is available under the [MIT License](LICENSE) © 2026 Malik Nahar. This does not include permission to reuse the SplitDulu name, logo, wordmark, or other visual identity assets, including the vectors in `components/brand.tsx` and `public/favicon.svg`. Please use your own name and visuals for a published fork, or ask for permission first. Third-party dependencies retain their respective licenses.
