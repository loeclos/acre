> This repo is fully AI generated. Nothing is guaranteed to work. Use common sense. The owner uses this for personal purposes, and doesn't care about the quality of the code.

# Acre

**A fast, local-first personal money tracker built with Rust, Tauri, React, Tailwind CSS and shadcn/ui — with a Nix flake as its front door.**

Acre is a personal ledger for people who want to know where their money goes without wrestling a spreadsheet. Log spends and profits with a note and a preset, earmark a share of profit toward goals like a car or an emergency fund, see a detailed stats dashboard, estimate your income tax, project your balance, and work out what a recurring habit really costs over time. Everything stays on your machine in SQLite.

The interface is deliberately flat and typographic: white pages, black text, compact cards with small radii, no gradients, and a five-colour palette of berry `#A13D63`, yellow `#F1D302`, teal `#62BBC1`, black and white. Headings and interface numbers use **General Sans Medium**; body copy uses **Switzer Regular** (both bundled offline under the Fontshare Free Font License).

![Acre overview](docs/screenshots/overview.png)

## What it does

- **Add spends and profits in seconds.** Pick Spend or Profit, enter an amount, attach an optional preset, choose a category and date, and write a note (up to 280 characters). Press `N` anywhere outside a form to open the entry dialog.
- **Presets that do the typing.** Create shortcuts such as “Morning Starbucks” or “Weekly Pay” with an icon, colour, category, optional default amount and default note. Choose a preset while adding an entry to fill in the details, or log a fixed-amount preset in one click from the Presets page. Logging a variable preset opens the entry dialog with the preset already applied.
- **Goals funded from profit.** Set a target like “Buy a car”, choose what share of your profit is earmarked for it (for example 15%), and add anything you have already saved. Acre calculates the sum set aside from your all-time profit, tracks progress against the target, estimates your monthly pace and finish date, tells you whether a deadline is on track, and shows how your profit is split across all goals. Adding or editing a profit entry updates every goal automatically.
- **A detailed stats dashboard.** Insights slices your ledger by 3, 6 or 12 months (or all time) with net saved, profit, spending and savings-rate cards, profit-vs-spending trends, weekday rhythm, category breakdowns, largest single expenses, and item-level stats for every preset or category (entries, total, average, share and change vs the previous period).
- **Tax studio.** Estimate annual income tax using 2025 US federal brackets (single or married filing jointly, with the standard deduction) or 2025/26 UK income tax for England, Wales and Northern Ireland (including the £12,570 personal allowance and its taper), or a custom flat rate. See taxable income by bracket, effective and marginal rates, take-home pay, quarterly set-aside and how much to reserve per $1,000 of profit. A quick tax calculator adds tax to a net price or removes it from a gross one, and a ledger tax pot turns your year-to-date profit into a suggested reserve.
- **Forecasts and estimates.** Project your balance over 6, 12 or 24 months with annual profit/spend growth and an optional one-off plan. The recurring estimate shows what a daily, weekday, weekly, biweekly, monthly or yearly spend/profit adds up to over time, and can add its monthly average straight into the projection.
- **Fits any screen.** Persistent sidebar on the left and a large workspace on the right on desktop, with a slide-in navigation sheet and stacked layouts on small screens.
- **Yours alone.** No accounts, no telemetry, no network calls at runtime. The desktop app stores its ledger in SQLite on your device; the browser preview uses `localStorage` so you can work on the UI without rebuilding Rust.

## Screenshots

| Overview | Goals funded from profit |
| --- | --- |
| ![Acre overview](docs/screenshots/overview-full.png) | ![Goals funded from profit](docs/screenshots/goals.png) |

| Insights dashboard | Tax studio |
| --- | --- |
| ![Insights dashboard](docs/screenshots/insights-full.png) | ![Tax studio](docs/screenshots/tax-full.png) |

| Forecast and recurring estimate | Presets |
| --- | --- |
| ![Forecast](docs/screenshots/forecast-full.png) | ![Presets](docs/screenshots/presets.png) |

| Transactions | Add a spend |
| --- | --- |
| ![Transactions](docs/screenshots/transactions.png) | ![Add a spend dialog](docs/screenshots/add-spend-dialog.png) |

| Settings | New goal |
| --- | --- |
| ![Settings](docs/screenshots/settings.png) | ![New goal dialog](docs/screenshots/goal-dialog.png) |

More dialogs: [new preset](docs/screenshots/preset-dialog.png).

Mobile: [overview](docs/screenshots/mobile/overview.png), [goals](docs/screenshots/mobile/goals.png), [transactions](docs/screenshots/mobile/transactions.png), [presets](docs/screenshots/mobile/presets.png), [insights](docs/screenshots/mobile/insights.png), [tax studio](docs/screenshots/mobile/tax.png), [forecast](docs/screenshots/mobile/forecast.png), [navigation sheet](docs/screenshots/mobile/navigation.png), and [add-spend dialog](docs/screenshots/mobile/add-spend-dialog.png).

## Run it on NixOS

Flakes must be enabled. The flake is pinned to `nixos-26.11` in `flake.lock` and supports `x86_64-linux` and `aarch64-linux`.

```bash
# Build and launch straight from the flake
nix run .

# Or build the release package and run it yourself
nix build .
./result/bin/acre
```

The package contains:

- `bin/acre` — the Tauri desktop app with the frontend embedded via the `custom-protocol` Cargo feature, wrapped with its GSettings schemas, GIO modules and GDK pixbuf loaders
- `share/applications/dev.acre.ledger.desktop` — a desktop entry named **Acre**
- `share/icons/hicolor/512x512/apps/dev.acre.ledger.png` — the app icon

The first build compiles WebKitGTK bindings and the Rust backend, so expect a few minutes on a cold cache. Later builds reuse the Nix store and are quick. For development, `nix develop` gives you Rust, Cargo, `cargo-tauri`, Node 24, `pkg-config`, WebKitGTK and every native dependency.

> **Wayland / NVIDIA note:** if WebKitGTK shows a blank window on a particular GPU driver, launch with `WEBKIT_DISABLE_DMABUF_RENDERER=1 acre` (and optionally `WEBKIT_DISABLE_COMPOSITING_MODE=1`).

### Install it on NixOS

Add Acre as a flake input and enable the NixOS module (or add the package to `environment.systemPackages` yourself):

```nix
{
  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";
    acre = {
      url = "path:/home/you/Projects/acre"; # or "github:your-org/acre"
      inputs.nixpkgs.follows = "nixpkgs";
    };
  };

  outputs = { self, nixpkgs, acre, ... }: {
    nixosConfigurations.your-host = nixpkgs.lib.nixosSystem {
      system = "x86_64-linux";
      modules = [
        acre.nixosModules.default
        ({ ... }: {
          programs.acre.enable = true;
        })
      ];
    };
  };
}
```

Then rebuild with `sudo nixos-rebuild switch --flake .#your-host`. Acre appears in your application launcher and as `acre` on the command line. To pick a custom build, set `programs.acre.package`.

Without the module, add `acre.packages.${pkgs.stdenv.hostPlatform.system}.default` to `environment.systemPackages` instead.

Home Manager works the same way with `acre.homeModules.default`:

```nix
home-manager.users.you = {
  imports = [ acre.homeModules.default ];
  programs.acre.enable = true;
};
```

### Flake outputs

| Output | What it is |
| --- | --- |
| `packages.<system>.default` | Release build of Acre: Vite frontend built offline with `importNpmLock`, embedded in the Rust binary via `custom-protocol`; Rust built with `cargoLock`; system SQLite linked through nixpkgs' cargo hook |
| `apps.<system>.default` | `nix run` entry point |
| `devShells.<system>.default` | Rust, Cargo, `cargo-tauri`, Node 24, `pkg-config`, `wrapGAppsHook4`, `librsvg`, `xvfb`, `sqlite` and the WebKitGTK/GTK stack |
| `nixosModules.default` | `programs.acre.enable` and `programs.acre.package` |
| `homeModules.default` | The same `programs.acre` options for Home Manager |
| `overlays.default` | Adds `pkgs.acre` |
| `formatter.<system>` | `nixfmt` |

## Development

Everything is meant to be run inside the dev shell:

```bash
nix develop
npm install                 # only needed after changing package.json / lockfile

# Desktop app with live reload (Rust + Vite + SQLite)
npm run tauri dev

# Browser-only preview at http://127.0.0.1:1420 (same UI, localStorage data layer)
npm run dev

# Checks
npm test                    # frontend unit tests (Vitest)
npm run build               # TypeScript check + production Vite build
cargo test --manifest-path src-tauri/Cargo.toml   # Rust/SQLite tests
```

The browser preview seeds the same six-month sample ledger as the desktop app and keeps changes in `localStorage` under `acre.preview.v1`. The production build is also embedded in the app image; `nix build .#` needs no network access once dependencies are in the store.

## How the money logic works

### Notes, presets and categories

- Every entry stores an integer amount in cents, a kind (`expense` or `income`), a category, a note, an optional preset and a calendar date (`YYYY-MM-DD`, local time, never in the future in the UI).
- Spend categories: Housing, Groceries, Dining, Transport, Utilities, Health, Shopping, Entertainment, Fitness, Travel, Education, Subscriptions, Pets, Other. Profit categories: Salary, Freelance, Investments, Gifts, Refunds, Other income.
- A preset can only be attached to entries of the same kind. If a preset is deleted, entries stay in the ledger and lose the preset marker (`ON DELETE SET NULL`). If a preset switches between Spend and Profit, entries of the other kind are unlinked.
- The entry dialog validates the amount, date and category before saving; Rust re-validates and sanitises everything (length limits, valid kind, preset kind, amount bounds) so the SQLite file stays consistent even outside the UI.
- Notes are trimmed and limited to 280 characters. Amounts use a currency-aware text input that accepts values like `1,234.56`, `1.234,56`, `$42` or `,50` and rounds to whole cents.

### Goals funded from profit

- Every goal stores a target amount, an optional amount already saved, an optional future target date, and a **share of profit** from 0% to 100%.
- **Allocated from profit** = all-time logged profit (the sum of all Profit entries) × the goal's share. **Tracked so far** = allocated from profit + already saved. **Still to go** = max(0, target − tracked so far).
- Because allocation is derived from your profit entries, adding, editing or deleting a Profit entry recalculates every goal immediately; no separate transfer step is needed.
- **Monthly pace** uses your average monthly profit from the last three complete months × the goal's share. Without a deadline, the ETA is `ceil(remaining ÷ monthly pace)`. With a deadline, Acre calculates the monthly amount needed to hit it and marks the goal **On track** or **Behind**.
- The Goals page shows a flat stacked bar of how all-time profit is earmarked, each goal's calculation (`15% × $32,771 = $4,915.65`, plus anything already saved), and a warning if the goals' shares add up to more than 100% of profit.
- The Overview includes a compact goals strip so you can see progress without opening the Goals page.
- Goals are planning buckets inside Acre, not bank accounts and not automatic transfers. Changing a goal never changes your transactions.

### Insights

- Month-to-date figures compare with the same stretch of the previous month (for example, Dec 1–20 vs Nov 1–20).
- The 3/6/12-month ranges compare with the previous period of equal length. “All time” has no previous period.
- Item stats in **Presets** mode group by preset, falling back to category for entries without one; **Categories** mode groups everything by category. Share is a percentage of the type total in the selected range.
- Largest expenses keep the biggest single spend per preset or category, so a monthly rent bill does not fill the whole list.

### Tax studio

- **US federal 2025** brackets and standard deduction (`$15,000` single, `$30,000` married filing jointly) follow IRS Rev. Proc. 2024-40. Other income is added, pre-tax deductions are subtracted, then the standard deduction (if enabled) is applied to taxable income.
- **UK 2025/26** uses the England, Wales and Northern Ireland rates: 20% basic, 40% higher, 45% additional, with a personal allowance of £12,570 tapered by £1 for every £2 of income over £100,000. Measuring the marginal rate over a small step of extra profit captures the 60% effective marginal rate in the taper band.
- **Custom flat rate** applies your rate to profit after deductions.
- The marginal rate is measured on the next slice of profit, so it reflects deduction phase-ins and the UK allowance taper. “Reserve per $1,000” is derived from that marginal rate.
- The ledger tax pot multiplies your positive year-to-date profit (income minus spending since January 1) by the estimator's effective rate. It is a rough reserve, not a filing calculation.
- **Not included:** state and local taxes, FICA, credits, Scottish income tax, National Insurance, VAT/sales tax, FX conversion between your ledger currency and the jurisdiction's currency. Amounts are treated in the jurisdiction's currency (USD for US federal, GBP for UK); the flat-rate mode and quick tax calculator use your ledger currency.

### Forecast and recurring estimates

- The projection compounds growth **once per 12 months** (year two uses the full annual growth rate), not monthly. A one-off plan is applied once in the chosen month.
- Recurring estimates count real calendar days from today across the selected duration (6 months to 5 years). Weekdays skip Saturday and Sunday, monthly repeats clamp to the last day of shorter months, and optional yearly growth steps every 365 days. Per-month and per-year figures are averages over the selected duration.
- “Add to monthly spend/profit” adds the recurring estimate's average monthly amount to the matching forecast assumption.
- “Use ledger averages” fills monthly profit and spending from the last three complete months (falling back to the current month, or the example numbers when the ledger is empty).

## Your data

- **Desktop:** `acre.db` lives in the Tauri app data directory, `~/.local/share/dev.acre.ledger/acre.db` (honouring `$XDG_DATA_HOME`). It is created on first launch with WAL journaling and foreign keys enabled.
- **First launch:** Acre loads the sample ledger once (six months of entries, 12 presets and 3 goals) so every screen has something to show. A marker in `app_meta` makes sure the sample never comes back automatically after you clear it.
- **Browser preview:** the same sample data is seeded into `localStorage` when no preview state exists. Existing preview snapshots from before goals were added are upgraded on load with an empty goals list.
- **Settings → Your data:** export the full ledger as JSON, reload the sample ledger, or clear every entry, preset and goal. Clearing keeps your name, currency and monthly budget. Both sample-loading and clearing ask for confirmation first.
- Deleting a transaction or preset updates stats, forecasts and goals immediately. Deleting a goal releases its profit share but leaves transactions and profit untouched.

## Project layout

```text
acre/
├── flake.nix / flake.lock          Nix package, app, modules, overlay, dev shell, formatter
├── packaging/                      Desktop entry and source icon used by the Nix package
├── docs/screenshots/               Desktop and mobile screenshots
├── src/                            React 19 + TypeScript frontend
│   ├── assets/fonts/               General Sans Medium + Switzer Regular (bundled, FFL)
│   ├── components/
│   │   ├── ui/                     shadcn/ui-style primitives (Radix + Tailwind v4)
│   │   ├── pages/                  Overview, Transactions, Presets, Goals, Insights, Tax studio, Forecast, Settings
│   │   ├── charts.tsx              Lightweight custom SVG charts (flat fills, no gradients)
│   │   ├── Sidebar.tsx / Topbar.tsx
│   │   ├── TransactionDialog.tsx   Add/edit spend or profit with preset picker + note
│   │   ├── PresetDialog.tsx        Create/edit preset with icon, colour, defaults + live preview
│   │   ├── GoalDialog.tsx          Create/edit goal with target, saved, profit share, date, icon/colour + live preview
│   │   └── ...                     Brand, PresetGlyph, ChangePill
│   └── lib/
│       ├── backend.ts              Tauri IPC adapter + localStorage browser adapter (same API, validation)
│       ├── store.tsx               App state and actions
│       ├── goals.ts                Profit-share goal maths, ETA/on-track status, allocation summary (+ tests)
│       ├── stats.ts                Month summaries, ranges, breakdowns, item stats, insights (+ tests)
│       ├── tax.ts                  US/UK/flat tax engine, brackets, quick tax (+ tests)
│       ├── forecast.ts             Projection + recurring estimate maths (+ tests)
│       ├── money.ts / date.ts      Currency parsing/formatting and local-date helpers (+ tests)
│       ├── demo.ts                 Deterministic sample ledger anchored to today (entries, presets, goals)
│       └── types.ts / constants.ts / navigation.ts / utils.ts
└── src-tauri/                      Rust + Tauri backend
    ├── src/db.rs                   SQLite schema, validation, CRUD, goals, sample ledger, tests
    ├── src/lib.rs                  Tauri commands, state, app setup
    ├── tauri.conf.json             Window, CSP, bundle metadata
    ├── capabilities/default.json   Core permissions for the main window
    └── icons/                      Generated app icons
```

## Performance notes

- Vite 8 + React 19 + Tailwind v4 build the UI in a fraction of a second (`~0.3–0.6s` for the split build). The initial JS payload is about 161 KB gzipped; every workspace except Overview loads on demand as a 3–8 KB chunk.
- Charts are hand-built SVG components (with `ResizeObserver` for crisp labels at any width) rather than a charting library, keeping the bundle and runtime light. Area charts use flat translucent fills — there are no SVG or CSS gradients anywhere in the app.
- Fonts are bundled locally (two small static WOFF2 files: General Sans Medium and Switzer Regular) — no Google Fonts request, no network font loading.
- SQLite runs in WAL mode with `synchronous=NORMAL`; a single snapshot feeds the UI and each mutation returns a fresh snapshot, so screens never disagree with storage.
- The desktop bundle embeds the frontend, so there is no dev server and no network access at runtime.

## Tests and verification

- **Frontend:** 67 Vitest unit tests cover amount parsing/formatting, date helpers, month-to-date summaries, range comparisons, category and item breakdowns, insights, trailing averages, YTD profit, goal progress, ETA and on-track maths, goal allocation summaries, US/UK/flat tax maths, quick tax, forecast projections, recurring estimates and the sample ledger.
- **Backend:** 8 Rust tests cover one-time sample seeding, clear/relaunch behaviour, transaction CRUD, preset deletion/unlinking, goal CRUD and validation, settings sanitisation and demo-data integrity.
- The UI was exercised in headless Chromium with real pointer events. A core regression pass covers adding/editing spends and profits with presets and notes, creating and quick-logging presets, searching, deleting through the row menu and confirmation, tax and forecast controls, insights ranges, saving settings, clearing all data and reloading the sample ledger. A dedicated goals pass covers creating a goal with target/saved/profit share/icon/colour, editing it, the over-100% allocation warning, deleting it via menu + confirmation, adding profit and watching allocations recalculate, and clearing/reloading data. Both passed with no console errors or uncaught exceptions. Mobile widths (390 × 844) were checked for navigation, sheet → dialog flows and zero horizontal overflow on every workspace.

## Limits and good-to-know

- One currency per ledger. Switching currency changes formatting, not stored values, and there is no FX conversion between the ledger currency and a tax jurisdiction's currency.
- JSON export is available; JSON import and CSV import/export are not implemented yet.
- Recurring estimates and presets are planning/logging shortcuts — they do not schedule automatic future transactions.
- No cloud sync, accounts, telemetry or crash reporting.
- Tax tables are for 2025 (US federal) and 2025/26 (UK). Check current rates before using the estimates for a real filing.

## License

MIT — see [`LICENSE`](LICENSE). Bundled fonts (General Sans Medium and Switzer Regular) are under the Fontshare Free Font License; license texts live in `src/assets/fonts/FFL-GeneralSans.txt` and `src/assets/fonts/FFL-Switzer.txt`.
