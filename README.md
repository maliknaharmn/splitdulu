# SplitDulu

**Split the bill, not the conversation.** SplitDulu is a browser-based bill splitter for group meals and other shared bills in Indonesian rupiah (IDR). It calculates each person's share down to the last rupiah and makes the result easy to send. No account or database is required. The app's interface is in Indonesian.

**[Try SplitDulu](https://splitdulu.vercel.app/)**

## Preview

From an itemized bill to balanced shares and one full-group receipt ready to send.

<p align="center">
  <a href="screenshots/splitdulu-poster.png">
    <img src="screenshots/splitdulu-poster.png" alt="SplitDulu poster showing a balanced group bill, settlement amounts, and one combined receipt ready to share" width="420" />
  </a>
</p>

## How it works

1. Scan a receipt photo or GoFood/GrabFood screenshot with **AI Scan Struk**, or choose a manual mode (**Bagi Rata**, **Nominal Cepat**, or **Per Item**).
2. Add the people sharing the bill (names are optional — blank names default to `Orang 1`, `Orang 2`, etc.). Assign shared items equally or by custom portions (e.g. `3× Es Teh` → `2:1`).
3. Add discounts (`%` or `Rp`), service charge, tax (supports Indonesian compound PB1-after-service or parallel calculation), extra fees (delivery/platform fees split equally or proportionally), and cashier rounding (`±Rp`).
4. Optionally select who paid (1 person or multi-payer DP/split payment) and add transfer/account notes.
5. Copy a concise or itemized summary for WhatsApp, or share/download a personal or full-group PNG receipt.

## Features

- **AI receipt scan (Gemini):** upload a receipt photo or delivery screenshot to extract merchant name, items, quantities, discounts, service, tax, delivery/extra fees, rounding, and grand total verification.
- **Three manual modes:** **Bagi Rata** (1-number equal split), **Nominal Cepat** (auto-subtotal per-person entry), and **Per Item** (supports equal sharing, one-tap "Pilih semua", and unequal portions like `2:1`).
- **Indonesian receipt math:** discounts (`%`/`Rp`), compound PB1-on-service or parallel tax, delivery/platform extra fees (equal or proportional), and signed cashier rounding (`±Rp`). Largest-remainder integer arithmetic guarantees everyone's shares sum to the exact final total.
- **Flexible settlements:** payer selection is optional, supports single payer and multi-payer (DP / split payment with minimal transfers), plus transfer/account notes included in WhatsApp text and exported PNG receipts.
- **Shareable receipts:** export each personal or full-group receipt as one PNG (1080px wide with automatic safe downscaling for ultra-long receipts on iOS Safari), scrollable preview, and subtle SplitDulu watermark.
- **Draft resume & recent bills:** automatically saves your active draft and up to five recent bills in the same browser.

## Calculation rules

All amounts are in whole rupiah. Shared items are allocated according to each owner's portion weight (default `1` for equal sharing). Discounts (`%` or `Rp`) are allocated proportionally to pre-discount shares. Service charge is calculated on the discounted subtotal. Percentage tax defaults to Indonesian restaurant PB1 (`after_service`: calculated on discounted subtotal + service) and can be toggled to parallel (`subtotal_after_discount`). Fixed-amount tax and service charges are also supported. Extra fees (e.g. delivery/platform fees) can be split equally across active participants or proportionally. Signed cashier rounding and proportional remainders are distributed deterministically using `BigInt` largest-remainder allocation so totals always balance to the exact rupiah.

## Privacy and storage

Your current draft and recent bills are stored only in your browser's `localStorage` — no account or bill database is used. When you explicitly use **AI Scan Struk**, your compressed receipt image is sent through `/api/scan-receipt` to the Google Gemini API with `store: false` and is never persisted by SplitDulu. Manual split modes work 100% locally without any API key or network calls.

## Run locally

Use Node.js 20.9 or newer. Manual split works without environment variables. To enable **AI Scan Struk**, copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`:

```bash
cp .env.example .env.local
# Edit .env.local and add GEMINI_API_KEY=...
npm ci
npm run dev
```

Open `http://localhost:3000`. If the file watcher reports `EMFILE` on macOS or Linux, try `WATCHPACK_POLLING=true npm run dev`.

For Vercel deployments, add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, default `gemini-3.5-flash-lite`) in your Vercel Project Environment Variables.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Browser tests cover Enter navigation, Equal/Quick/Itemized & custom portions, compound PB1, multi-payer, legacy v1 migration, AI receipt scan (mocked API), long receipts, PNG downloads, and sharing on desktop Chromium and mobile WebKit:

```bash
npx playwright install chromium webkit
npm run test:e2e
```

Built with Next.js, TypeScript, Tailwind CSS, shadcn/ui, Lucide icons, and Google GenAI (`@google/genai`).

## License and branding

The application source code is available under the [MIT License](LICENSE) © 2026 Malik Nahar. This does not include permission to reuse the SplitDulu name, logo, wordmark, or other visual identity assets, including the vectors in `components/brand.tsx` and `public/favicon.svg`. Please use your own name and visuals for a published fork, or ask for permission first. Third-party dependencies retain their respective licenses.
