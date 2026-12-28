# NEPSE Auto Trade Info

Live site: **https://dayasah.github.io/Nepse_Auto_Trade_Info/**

Daily post-close NEPSE review journal plus a clean, reusable OHLCV dataset built from the local floorsheet archive.

## What is in this repository

| Path | Contents |
|---|---|
| `index.html` | Static viewer for journals and dataset overview |
| `assets/` | Viewer JavaScript and CSS (no secrets, no build step) |
| `manifest.json` | Generated index of journal entries and OHLCV metadata |
| `NepseJournal/` | Daily review entries, one `YYYY-MM-DD.md` file per trading day |
| `OHLCV/` | Clean OHLCV dataset, one gzipped CSV per trading day |
| `OHLCV/README.md` | Dataset schema, filters, caveats and usage notes |

## Journal rules

- Every trading day gets a journal entry saved in `NepseJournal/`.
- A Telegram alert is sent only when the analysis finds a solid setup.
- Mutual funds, debentures and bonds are excluded from the analysis universe.
- The journal records the verdict, evidence, levels and invalidation for any setup, plus market observations when no trade qualifies.

## Data note

OHLCV data is derived from NEPSE floorsheet archives. It belongs to NEPSE, is provided for research only, and is **not financial advice**.

Automation scripts and credentials are not stored in this repository.
