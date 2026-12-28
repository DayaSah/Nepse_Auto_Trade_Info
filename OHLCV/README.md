# NEPSE Clean OHLCV Dataset

Daily OHLCV bars built from the NEPSE floorsheet archive, excluding mutual funds, debentures and bonds.

## Files

- `OHLCV/daily/YYYY-MM-DD.csv.gz` — one gzipped CSV per trading day (append-only history).
- `OHLCV/symbol_names.json` — symbol to security name cache used for filtering and reference.
- `manifest.json` (repo root) — current dataset stats (latest date, days, rows, symbols) and available dates.

The daily files are the source of truth. There is no monolithic combined file in git because rewriting a multi-megabyte file every day would bloat history; concatenate the daily files when you need one table.

## Columns

| Column | Type | Meaning |
|---|---|---|
| `date` | string | Trading day, `YYYY-MM-DD` |
| `symbol` | string | NEPSE symbol |
| `instrument` | string | `equity` (ordinary shares) or `promoter` (promoter-share lots, usually `*PO`) |
| `open` | float | Open price (see caveat below) |
| `high` | float | Highest contract rate of the day |
| `low` | float | Lowest contract rate of the day |
| `close` | float | Close price (see caveat below) |
| `volume` | int | Total contract quantity |
| `turnover` | float | Total contract amount in NPR |
| `trades` | int | Number of contracts |
| `vwap` | float | Turnover / volume |
| `close_exact` | bool | `True` when true open/close came from `tradeTime` |

## Filters applied

- Mutual fund schemes are removed (known list plus name/symbol checks).
- Debentures, bonds and other digit-bearing debt symbols are removed.
- Company names containing "Yojana" are treated as funds only when they match the fund list/filter; genuine companies such as `RURU` (Ru Ru Jalbidhyut Pariyojana Limited) remain.
- Ordinary equity and promoter-share lots are both present, tagged by `instrument`. Prefer `instrument == "equity"` for trade analysis.

## Important caveats

- **Open/close proxy before 2026-09-17:** the archive only has `tradeTime` from 2026-09-17 onward. On earlier days `open` is the previous close and `close` is VWAP as a proxy, while high/low/volume/turnover are exact. Check `close_exact` before making candlestick-pattern claims.
- **No corporate-action adjustment:** prices are not adjusted for bonus issues, rights or splits. Ex-date jumps can look like real breakouts or breakdowns.
- **No index, delivery or fundamentals:** this dataset contains floorsheet-derived price/volume fields only.
- **Promoter lots:** tagged as `promoter`; they can be illiquid and behave differently from ordinary shares.

## Usage example

```python
import glob
import pandas as pd

files = sorted(glob.glob("OHLCV/daily/*.csv.gz"))
df = pd.concat(
    [pd.read_csv(path, dtype={"symbol": str}) for path in files],
    ignore_index=True,
)
df["date"] = pd.to_datetime(df["date"])
equities = df[df["instrument"] == "equity"].copy()
```

For a quick single-day read:

```python
day = pd.read_csv("OHLCV/daily/2026-12-28.csv.gz", dtype={"symbol": str})
```

Data belongs to NEPSE and is provided for research only. **Not financial advice.**
