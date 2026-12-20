use std::path::Path;

use chrono::{Datelike, Local, NaiveDate, SecondsFormat, Utc};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

const MAX_AMOUNT_CENTS: i64 = 999_999_999_999;
const ACCENTS: [&str; 8] = [
    "coral", "citrus", "moss", "teal", "sky", "indigo", "rose", "amber",
];
const ICONS: [&str; 34] = [
    "coffee",
    "shopping-basket",
    "house",
    "briefcase",
    "laptop",
    "heart",
    "clapperboard",
    "train-front",
    "dumbbell",
    "package",
    "zap",
    "pill",
    "utensils",
    "car",
    "plane",
    "gift",
    "graduation-cap",
    "music",
    "fuel",
    "wifi",
    "paw-print",
    "baby",
    "wallet",
    "banknote",
    "receipt",
    "sparkles",
    "repeat",
    "bus",
    "smartphone",
    "book-open",
    "shirt",
    "cake",
    "piggy-bank",
    "shield",
];
const CURRENCIES: [&str; 10] = [
    "USD", "EUR", "GBP", "JPY", "CAD", "AUD", "CHF", "INR", "SEK", "PLN",
];

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Transaction {
    pub id: String,
    pub kind: String,
    pub amount_cents: i64,
    pub category: String,
    pub note: String,
    pub preset_id: Option<String>,
    pub occurred_on: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransactionInput {
    pub kind: String,
    pub amount_cents: i64,
    pub category: String,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub preset_id: Option<String>,
    pub occurred_on: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Preset {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub category: String,
    pub default_amount_cents: i64,
    pub default_note: String,
    pub icon: String,
    pub accent: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PresetInput {
    pub name: String,
    pub kind: String,
    pub category: String,
    #[serde(default)]
    pub default_amount_cents: i64,
    #[serde(default)]
    pub default_note: String,
    pub icon: String,
    pub accent: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Goal {
    pub id: String,
    pub name: String,
    pub target_cents: i64,
    pub saved_cents: i64,
    pub profit_share_pct: f64,
    pub target_date: Option<String>,
    pub icon: String,
    pub accent: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoalInput {
    pub name: String,
    pub target_cents: i64,
    #[serde(default)]
    pub saved_cents: i64,
    #[serde(default)]
    pub profit_share_pct: f64,
    #[serde(default)]
    pub target_date: Option<String>,
    pub icon: String,
    pub accent: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub display_name: String,
    pub currency: String,
    pub monthly_budget_cents: i64,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            display_name: "Alex".to_string(),
            currency: "USD".to_string(),
            monthly_budget_cents: 360_000,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub transactions: Vec<Transaction>,
    pub presets: Vec<Preset>,
    pub goals: Vec<Goal>,
    pub settings: Settings,
    pub is_demo: bool,
}

// ——— Connection & schema ————————————————————————————————————————————————————

fn configure(conn: &Connection) -> Result<(), String> {
    conn.pragma_update(None, "foreign_keys", "ON")
        .map_err(|error| format!("Could not configure the local ledger: {error}"))?;
    // WAL keeps reads fast and avoids writers blocking readers.
    let _mode: String = conn
        .query_row("PRAGMA journal_mode = WAL", [], |row| row.get(0))
        .map_err(|error| format!("Could not enable WAL mode: {error}"))?;
    conn.pragma_update(None, "synchronous", "NORMAL")
        .map_err(|error| format!("Could not configure the local ledger: {error}"))?;
    Ok(())
}

fn init_schema(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS presets (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
            category TEXT NOT NULL,
            default_amount_cents INTEGER NOT NULL DEFAULT 0 CHECK (default_amount_cents >= 0),
            default_note TEXT NOT NULL DEFAULT '',
            icon TEXT NOT NULL DEFAULT 'sparkles',
            accent TEXT NOT NULL DEFAULT 'moss',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS transactions (
            id TEXT PRIMARY KEY,
            kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
            amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
            category TEXT NOT NULL,
            note TEXT NOT NULL DEFAULT '',
            preset_id TEXT REFERENCES presets(id) ON DELETE SET NULL,
            occurred_on TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_transactions_occurred
            ON transactions (occurred_on DESC, created_at DESC);

        CREATE TABLE IF NOT EXISTS settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            display_name TEXT NOT NULL,
            currency TEXT NOT NULL,
            monthly_budget_cents INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS goals (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            target_cents INTEGER NOT NULL CHECK (target_cents > 0),
            saved_cents INTEGER NOT NULL DEFAULT 0 CHECK (saved_cents >= 0),
            profit_share_pct REAL NOT NULL DEFAULT 0 CHECK (profit_share_pct >= 0 AND profit_share_pct <= 100),
            target_date TEXT,
            icon TEXT NOT NULL DEFAULT 'piggy-bank',
            accent TEXT NOT NULL DEFAULT 'moss',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        INSERT OR IGNORE INTO settings (id, display_name, currency, monthly_budget_cents)
        VALUES (1, 'Alex', 'USD', 360000);
        ",
    )
    .map_err(|error| format!("Could not prepare the local ledger: {error}"))
}

/// Opens (or creates) the SQLite database and applies the schema.
pub fn open(path: &Path) -> Result<Connection, String> {
    let conn = Connection::open(path)
        .map_err(|error| format!("Could not open the ledger database: {error}"))?;
    configure(&conn)?;
    init_schema(&conn)?;
    Ok(conn)
}

/// On a brand-new database, loads the sample ledger once so the app opens with something
/// to explore. A marker in app_meta prevents re-seeding after the user clears their data.
pub fn bootstrap(conn: &mut Connection) -> Result<(), String> {
    let initialized: Option<String> = conn
        .query_row(
            "SELECT value FROM app_meta WHERE key = 'initialized'",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| format!("Could not read the ledger state: {error}"))?;
    if initialized.is_none() {
        seed_demo(conn)?;
        set_meta(conn, "initialized", "1")?;
    }
    Ok(())
}

fn set_meta(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
    conn.execute(
        "INSERT INTO app_meta (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )
    .map_err(|error| format!("Could not update the ledger state: {error}"))?;
    Ok(())
}

fn is_demo(conn: &Connection) -> Result<bool, String> {
    let value: Option<String> = conn
        .query_row(
            "SELECT value FROM app_meta WHERE key = 'is_demo'",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| format!("Could not read the ledger state: {error}"))?;
    Ok(value.as_deref() == Some("1"))
}

// ——— Reading ————————————————————————————————————————————————————————————————

fn map_transaction(row: &Row<'_>) -> rusqlite::Result<Transaction> {
    Ok(Transaction {
        id: row.get(0)?,
        kind: row.get(1)?,
        amount_cents: row.get(2)?,
        category: row.get(3)?,
        note: row.get(4)?,
        preset_id: row.get(5)?,
        occurred_on: row.get(6)?,
        created_at: row.get(7)?,
    })
}

fn map_preset(row: &Row<'_>) -> rusqlite::Result<Preset> {
    Ok(Preset {
        id: row.get(0)?,
        name: row.get(1)?,
        kind: row.get(2)?,
        category: row.get(3)?,
        default_amount_cents: row.get(4)?,
        default_note: row.get(5)?,
        icon: row.get(6)?,
        accent: row.get(7)?,
        created_at: row.get(8)?,
    })
}

fn map_goal(row: &Row<'_>) -> rusqlite::Result<Goal> {
    Ok(Goal {
        id: row.get(0)?,
        name: row.get(1)?,
        target_cents: row.get(2)?,
        saved_cents: row.get(3)?,
        profit_share_pct: row.get(4)?,
        target_date: row.get(5)?,
        icon: row.get(6)?,
        accent: row.get(7)?,
        created_at: row.get(8)?,
    })
}

fn load_settings(conn: &Connection) -> Result<Settings, String> {
    let settings = conn
        .query_row(
            "SELECT display_name, currency, monthly_budget_cents FROM settings WHERE id = 1",
            [],
            |row| {
                Ok(Settings {
                    display_name: row.get(0)?,
                    currency: row.get(1)?,
                    monthly_budget_cents: row.get(2)?,
                })
            },
        )
        .optional()
        .map_err(|error| format!("Could not read your settings: {error}"))?;
    Ok(settings.unwrap_or_default())
}

pub fn load_snapshot(conn: &Connection) -> Result<Snapshot, String> {
    let transactions = {
        let mut statement = conn
            .prepare(
                "SELECT id, kind, amount_cents, category, note, preset_id, occurred_on, created_at
                 FROM transactions
                 ORDER BY occurred_on DESC, created_at DESC",
            )
            .map_err(|error| format!("Could not read transactions: {error}"))?;
        let rows = statement
            .query_map([], map_transaction)
            .map_err(|error| format!("Could not read transactions: {error}"))?;
        let mut items = Vec::new();
        for row in rows {
            items.push(row.map_err(|error| format!("Could not read a transaction: {error}"))?);
        }
        items
    };

    let presets = {
        let mut statement = conn
            .prepare(
                "SELECT id, name, kind, category, default_amount_cents, default_note, icon, accent, created_at
                 FROM presets
                 ORDER BY created_at ASC, rowid ASC",
            )
            .map_err(|error| format!("Could not read presets: {error}"))?;
        let rows = statement
            .query_map([], map_preset)
            .map_err(|error| format!("Could not read presets: {error}"))?;
        let mut items = Vec::new();
        for row in rows {
            items.push(row.map_err(|error| format!("Could not read a preset: {error}"))?);
        }
        items
    };

    let goals = {
        let mut statement = conn
            .prepare(
                "SELECT id, name, target_cents, saved_cents, profit_share_pct, target_date, icon, accent, created_at
                 FROM goals
                 ORDER BY created_at ASC, rowid ASC",
            )
            .map_err(|error| format!("Could not read goals: {error}"))?;
        let rows = statement
            .query_map([], map_goal)
            .map_err(|error| format!("Could not read goals: {error}"))?;
        let mut items = Vec::new();
        for row in rows {
            items.push(row.map_err(|error| format!("Could not read a goal: {error}"))?);
        }
        items
    };

    Ok(Snapshot {
        transactions,
        presets,
        goals,
        settings: load_settings(conn)?,
        is_demo: is_demo(conn)?,
    })
}

// ——— Validation ——————————————————————————————————————————————————————————————

fn truncate_chars(value: &str, max_chars: usize) -> String {
    value.chars().take(max_chars).collect()
}

fn validate_kind(kind: &str) -> Result<(), String> {
    if kind == "expense" || kind == "income" {
        Ok(())
    } else {
        Err("Choose spend or profit.".to_string())
    }
}

fn valid_amount(amount_cents: i64) -> Result<(), String> {
    if amount_cents <= 0 {
        return Err("Enter an amount greater than zero.".to_string());
    }
    if amount_cents > MAX_AMOUNT_CENTS {
        return Err("That amount is too large.".to_string());
    }
    Ok(())
}

fn clean_transaction(
    conn: &Connection,
    input: TransactionInput,
) -> Result<TransactionInput, String> {
    validate_kind(&input.kind)?;
    valid_amount(input.amount_cents)?;

    let date = NaiveDate::parse_from_str(input.occurred_on.trim(), "%Y-%m-%d")
        .map_err(|_| "Choose a valid date.".to_string())?;
    let occurred_on = date.format("%Y-%m-%d").to_string();

    let category = {
        let trimmed = truncate_chars(input.category.trim(), 60);
        if trimmed.is_empty() {
            if input.kind == "expense" {
                "Other".to_string()
            } else {
                "Other income".to_string()
            }
        } else {
            trimmed
        }
    };

    let note = truncate_chars(input.note.trim(), 280);

    // A transaction may only point at a preset of the same kind.
    let preset_id = match input.preset_id {
        Some(id) if !id.is_empty() => {
            let preset_kind: Option<String> = conn
                .query_row(
                    "SELECT kind FROM presets WHERE id = ?1",
                    params![id],
                    |row| row.get(0),
                )
                .optional()
                .map_err(|error| format!("Could not check the preset: {error}"))?;
            if preset_kind.as_deref() == Some(input.kind.as_str()) {
                Some(id)
            } else {
                None
            }
        }
        _ => None,
    };

    Ok(TransactionInput {
        kind: input.kind,
        amount_cents: input.amount_cents,
        category,
        note,
        preset_id,
        occurred_on,
    })
}

fn clean_preset(input: PresetInput) -> Result<PresetInput, String> {
    validate_kind(&input.kind)?;
    if input.default_amount_cents < 0 || input.default_amount_cents > MAX_AMOUNT_CENTS {
        return Err("Enter a valid default amount, or leave it blank.".to_string());
    }
    let name = truncate_chars(input.name.trim(), 60);
    if name.is_empty() {
        return Err("Give the preset a name.".to_string());
    }
    let category = {
        let trimmed = truncate_chars(input.category.trim(), 60);
        if trimmed.is_empty() {
            if input.kind == "expense" {
                "Other".to_string()
            } else {
                "Other income".to_string()
            }
        } else {
            trimmed
        }
    };
    let icon = if ICONS.contains(&input.icon.as_str()) {
        input.icon
    } else {
        "sparkles".to_string()
    };
    let accent = if ACCENTS.contains(&input.accent.as_str()) {
        input.accent
    } else {
        "moss".to_string()
    };
    Ok(PresetInput {
        name,
        kind: input.kind,
        category,
        default_amount_cents: input.default_amount_cents,
        default_note: truncate_chars(input.default_note.trim(), 280),
        icon,
        accent,
    })
}

fn clean_goal(input: GoalInput) -> Result<GoalInput, String> {
    let name = truncate_chars(input.name.trim(), 60);
    if name.is_empty() {
        return Err("Give the goal a name.".to_string());
    }
    if input.target_cents <= 0 {
        return Err("Enter a target amount greater than zero.".to_string());
    }
    if input.target_cents > MAX_AMOUNT_CENTS {
        return Err("That target is too large.".to_string());
    }
    if input.saved_cents < 0 || input.saved_cents > MAX_AMOUNT_CENTS {
        return Err("Enter a valid saved amount.".to_string());
    }
    if !input.profit_share_pct.is_finite() {
        return Err("Enter a profit share between 0 and 100.".to_string());
    }
    let profit_share_pct = ((input.profit_share_pct.clamp(0.0, 100.0)) * 100.0).round() / 100.0;
    let target_date = match input.target_date {
        Some(value) if !value.trim().is_empty() => {
            let parsed = NaiveDate::parse_from_str(value.trim(), "%Y-%m-%d")
                .map_err(|_| "Choose a valid target date or leave it empty.".to_string())?;
            Some(parsed.format("%Y-%m-%d").to_string())
        }
        _ => None,
    };
    let icon = if ICONS.contains(&input.icon.as_str()) {
        input.icon
    } else {
        "piggy-bank".to_string()
    };
    let accent = if ACCENTS.contains(&input.accent.as_str()) {
        input.accent
    } else {
        "moss".to_string()
    };
    Ok(GoalInput {
        name,
        target_cents: input.target_cents,
        saved_cents: input.saved_cents,
        profit_share_pct,
        target_date,
        icon,
        accent,
    })
}

fn now_iso() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

// ——— Mutations ——————————————————————————————————————————————————————————————

pub fn create_transaction(
    conn: &mut Connection,
    input: TransactionInput,
) -> Result<Snapshot, String> {
    let clean = clean_transaction(conn, input)?;
    conn.execute(
        "INSERT INTO transactions (id, kind, amount_cents, category, note, preset_id, occurred_on, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            format!("tx-{}", Uuid::new_v4()),
            clean.kind,
            clean.amount_cents,
            clean.category,
            clean.note,
            clean.preset_id,
            clean.occurred_on,
            now_iso()
        ],
    )
    .map_err(|error| format!("The entry could not be saved: {error}"))?;
    load_snapshot(conn)
}

pub fn update_transaction(
    conn: &mut Connection,
    id: &str,
    input: TransactionInput,
) -> Result<Snapshot, String> {
    let clean = clean_transaction(conn, input)?;
    let changed = conn
        .execute(
            "UPDATE transactions
             SET kind = ?1, amount_cents = ?2, category = ?3, note = ?4, preset_id = ?5, occurred_on = ?6
             WHERE id = ?7",
            params![
                clean.kind,
                clean.amount_cents,
                clean.category,
                clean.note,
                clean.preset_id,
                clean.occurred_on,
                id
            ],
        )
        .map_err(|error| format!("The entry could not be updated: {error}"))?;
    if changed == 0 {
        return Err("That entry no longer exists.".to_string());
    }
    load_snapshot(conn)
}

pub fn delete_transaction(conn: &mut Connection, id: &str) -> Result<Snapshot, String> {
    let changed = conn
        .execute("DELETE FROM transactions WHERE id = ?1", params![id])
        .map_err(|error| format!("The entry could not be deleted: {error}"))?;
    if changed == 0 {
        return Err("That entry no longer exists.".to_string());
    }
    load_snapshot(conn)
}

pub fn create_preset(conn: &mut Connection, input: PresetInput) -> Result<Snapshot, String> {
    let clean = clean_preset(input)?;
    conn.execute(
        "INSERT INTO presets (id, name, kind, category, default_amount_cents, default_note, icon, accent, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            format!("preset-{}", Uuid::new_v4()),
            clean.name,
            clean.kind,
            clean.category,
            clean.default_amount_cents,
            clean.default_note,
            clean.icon,
            clean.accent,
            now_iso()
        ],
    )
    .map_err(|error| format!("The preset could not be saved: {error}"))?;
    load_snapshot(conn)
}

pub fn update_preset(
    conn: &mut Connection,
    id: &str,
    input: PresetInput,
) -> Result<Snapshot, String> {
    let clean = clean_preset(input)?;
    let tx = conn
        .transaction()
        .map_err(|error| format!("The preset could not be updated: {error}"))?;
    let changed = tx
        .execute(
            "UPDATE presets
             SET name = ?1, kind = ?2, category = ?3, default_amount_cents = ?4, default_note = ?5, icon = ?6, accent = ?7
             WHERE id = ?8",
            params![
                clean.name,
                clean.kind,
                clean.category,
                clean.default_amount_cents,
                clean.default_note,
                clean.icon,
                clean.accent,
                id
            ],
        )
        .map_err(|error| format!("The preset could not be updated: {error}"))?;
    if changed == 0 {
        return Err("That preset no longer exists.".to_string());
    }
    // If a preset switches between spend and profit, unlink entries of the other kind.
    tx.execute(
        "UPDATE transactions SET preset_id = NULL WHERE preset_id = ?1 AND kind != ?2",
        params![id, clean.kind],
    )
    .map_err(|error| format!("The preset could not be updated: {error}"))?;
    tx.commit()
        .map_err(|error| format!("The preset could not be updated: {error}"))?;
    load_snapshot(conn)
}

pub fn delete_preset(conn: &mut Connection, id: &str) -> Result<Snapshot, String> {
    let changed = conn
        .execute("DELETE FROM presets WHERE id = ?1", params![id])
        .map_err(|error| format!("The preset could not be deleted: {error}"))?;
    if changed == 0 {
        return Err("That preset no longer exists.".to_string());
    }
    // ON DELETE SET NULL clears preset_id on entries that used it (foreign keys are enabled).
    load_snapshot(conn)
}

pub fn create_goal(conn: &mut Connection, input: GoalInput) -> Result<Snapshot, String> {
    let clean = clean_goal(input)?;
    conn.execute(
        "INSERT INTO goals (id, name, target_cents, saved_cents, profit_share_pct, target_date, icon, accent, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            format!("goal-{}", Uuid::new_v4()),
            clean.name,
            clean.target_cents,
            clean.saved_cents,
            clean.profit_share_pct,
            clean.target_date,
            clean.icon,
            clean.accent,
            now_iso()
        ],
    )
    .map_err(|error| format!("The goal could not be saved: {error}"))?;
    load_snapshot(conn)
}

pub fn update_goal(conn: &mut Connection, id: &str, input: GoalInput) -> Result<Snapshot, String> {
    let clean = clean_goal(input)?;
    let changed = conn
        .execute(
            "UPDATE goals
             SET name = ?1, target_cents = ?2, saved_cents = ?3, profit_share_pct = ?4, target_date = ?5, icon = ?6, accent = ?7
             WHERE id = ?8",
            params![
                clean.name,
                clean.target_cents,
                clean.saved_cents,
                clean.profit_share_pct,
                clean.target_date,
                clean.icon,
                clean.accent,
                id
            ],
        )
        .map_err(|error| format!("The goal could not be updated: {error}"))?;
    if changed == 0 {
        return Err("That goal no longer exists.".to_string());
    }
    load_snapshot(conn)
}

pub fn delete_goal(conn: &mut Connection, id: &str) -> Result<Snapshot, String> {
    let changed = conn
        .execute("DELETE FROM goals WHERE id = ?1", params![id])
        .map_err(|error| format!("The goal could not be deleted: {error}"))?;
    if changed == 0 {
        return Err("That goal no longer exists.".to_string());
    }
    load_snapshot(conn)
}

pub fn update_settings(conn: &Connection, input: Settings) -> Result<Snapshot, String> {
    let display_name = {
        let trimmed = truncate_chars(input.display_name.trim(), 40);
        if trimmed.is_empty() {
            "Friend".to_string()
        } else {
            trimmed
        }
    };
    let currency = if CURRENCIES.contains(&input.currency.as_str()) {
        input.currency
    } else {
        "USD".to_string()
    };
    let monthly_budget_cents = input.monthly_budget_cents.clamp(0, MAX_AMOUNT_CENTS);
    conn.execute(
        "UPDATE settings SET display_name = ?1, currency = ?2, monthly_budget_cents = ?3 WHERE id = 1",
        params![display_name, currency, monthly_budget_cents],
    )
    .map_err(|error| format!("Your settings could not be saved: {error}"))?;
    load_snapshot(conn)
}

pub fn clear_all(conn: &mut Connection) -> Result<Snapshot, String> {
    let tx = conn
        .transaction()
        .map_err(|error| format!("The ledger could not be cleared: {error}"))?;
    tx.execute("DELETE FROM transactions", [])
        .map_err(|error| format!("The ledger could not be cleared: {error}"))?;
    tx.execute("DELETE FROM presets", [])
        .map_err(|error| format!("The ledger could not be cleared: {error}"))?;
    tx.execute("DELETE FROM goals", [])
        .map_err(|error| format!("The ledger could not be cleared: {error}"))?;
    tx.execute(
        "INSERT INTO app_meta (key, value) VALUES ('is_demo', '0')
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [],
    )
    .map_err(|error| format!("The ledger could not be cleared: {error}"))?;
    tx.commit()
        .map_err(|error| format!("The ledger could not be cleared: {error}"))?;
    load_snapshot(conn)
}

// ——— Sample ledger ——————————————————————————————————————————————————————————

struct DemoPreset {
    id: &'static str,
    name: &'static str,
    kind: &'static str,
    category: &'static str,
    default_amount_cents: i64,
    default_note: &'static str,
    icon: &'static str,
    accent: &'static str,
}

struct DemoEntry {
    occurred_on: String,
    kind: &'static str,
    amount_cents: i64,
    category: &'static str,
    note: String,
    preset_id: Option<&'static str>,
}

const DEMO_PRESETS: [DemoPreset; 12] = [
    DemoPreset {
        id: "preset-starbucks",
        name: "Morning Starbucks",
        kind: "expense",
        category: "Dining",
        default_amount_cents: 575,
        default_note: "Oat latte before standup",
        icon: "coffee",
        accent: "coral",
    },
    DemoPreset {
        id: "preset-groceries",
        name: "Weekly Groceries",
        kind: "expense",
        category: "Groceries",
        default_amount_cents: 0,
        default_note: "Market run for the week",
        icon: "shopping-basket",
        accent: "moss",
    },
    DemoPreset {
        id: "preset-rent",
        name: "Monthly Rent",
        kind: "expense",
        category: "Housing",
        default_amount_cents: 185_000,
        default_note: "Apartment rent",
        icon: "house",
        accent: "sky",
    },
    DemoPreset {
        id: "preset-pay",
        name: "Weekly Pay",
        kind: "income",
        category: "Salary",
        default_amount_cents: 118_000,
        default_note: "Direct deposit",
        icon: "briefcase",
        accent: "citrus",
    },
    DemoPreset {
        id: "preset-freelance",
        name: "Freelance Project",
        kind: "income",
        category: "Freelance",
        default_amount_cents: 0,
        default_note: "Design retainer invoice",
        icon: "laptop",
        accent: "indigo",
    },
    DemoPreset {
        id: "preset-date",
        name: "Date Night",
        kind: "expense",
        category: "Dining",
        default_amount_cents: 0,
        default_note: "Dinner out together",
        icon: "heart",
        accent: "rose",
    },
    DemoPreset {
        id: "preset-streaming",
        name: "Streaming",
        kind: "expense",
        category: "Subscriptions",
        default_amount_cents: 1_599,
        default_note: "Monthly streaming plan",
        icon: "clapperboard",
        accent: "amber",
    },
    DemoPreset {
        id: "preset-commute",
        name: "Commute Pass",
        kind: "expense",
        category: "Transport",
        default_amount_cents: 9_000,
        default_note: "Monthly metro pass",
        icon: "train-front",
        accent: "sky",
    },
    DemoPreset {
        id: "preset-gym",
        name: "Gym Membership",
        kind: "expense",
        category: "Fitness",
        default_amount_cents: 4_200,
        default_note: "Monthly gym dues",
        icon: "dumbbell",
        accent: "teal",
    },
    DemoPreset {
        id: "preset-amazon",
        name: "Amazon Run",
        kind: "expense",
        category: "Shopping",
        default_amount_cents: 0,
        default_note: "Household odds and ends",
        icon: "package",
        accent: "amber",
    },
    DemoPreset {
        id: "preset-utilities",
        name: "Utilities",
        kind: "expense",
        category: "Utilities",
        default_amount_cents: 0,
        default_note: "Power and water bill",
        icon: "zap",
        accent: "amber",
    },
    DemoPreset {
        id: "preset-pharmacy",
        name: "Pharmacy",
        kind: "expense",
        category: "Health",
        default_amount_cents: 0,
        default_note: "Prescription refill",
        icon: "pill",
        accent: "teal",
    },
];

fn days_in_month(year: i32, month: u32) -> u32 {
    let next = if month == 12 {
        NaiveDate::from_ymd_opt(year + 1, 1, 1)
    } else {
        NaiveDate::from_ymd_opt(year, month + 1, 1)
    };
    next.expect("valid month")
        .pred_opt()
        .expect("valid previous day")
        .day()
}

fn shift_month(year: i32, month: u32, delta: i32) -> (i32, u32) {
    let total = year * 12 + (month as i32 - 1) + delta;
    (total.div_euclid(12), (total.rem_euclid(12) + 1) as u32)
}

fn build_demo_entries(now: NaiveDate) -> Vec<DemoEntry> {
    let today = now;
    let mut entries: Vec<DemoEntry> = Vec::new();
    let mut sequence: u32 = 0;

    {
        let mut add = |date: NaiveDate,
                       kind: &'static str,
                       amount_cents: i64,
                       category: &'static str,
                       note: String,
                       preset_id: Option<&'static str>| {
            if date > today {
                return;
            }
            sequence += 1;
            entries.push(DemoEntry {
                occurred_on: date.format("%Y-%m-%d").to_string(),
                kind,
                amount_cents,
                category,
                note,
                preset_id,
            });
        };

        let coffee_notes = [
            "Oat latte before standup",
            "Flat white on the walk in",
            "Cold brew and a croissant",
            "Cappuccino for the morning review",
            "Latte before the 10am call",
        ];
        let grocery_notes = [
            "Market run — produce and pantry",
            "Weekly shop: chicken, greens, rice",
            "Fresh produce and coffee beans",
            "Big shop before the week starts",
        ];
        let grocery_amounts: [i64; 6] = [9_840, 11_230, 8_760, 12_450, 10_190, 9_350];
        let date_notes = [
            "Dinner at the corner bistro",
            "Ramen and a film downtown",
            "Tapas night on the patio",
            "Wood-fired pizza and a walk",
        ];
        let amazon_notes = [
            "Kitchen drawer organisers",
            "USB-C hub and cables",
            "Running socks and a water bottle",
            "Bookshelf brackets and screws",
        ];
        let amazon_amounts: [i64; 6] = [3_420, 5_890, 2_175, 7_460, 4_190, 2_875];

        // Six months, oldest first. index 5 is the current (partial) month.
        for age in (0..=5).rev() {
            let index = (5 - age) as usize;
            let (year, month) = shift_month(now.year(), now.month(), -age);
            let dim = days_in_month(year, month);
            let day_of = |day: u32| -> NaiveDate {
                NaiveDate::from_ymd_opt(year, month, day.min(dim)).expect("valid demo date")
            };

            // Fixed monthly commitments.
            add(
                day_of(1),
                "expense",
                185_000,
                "Housing",
                "Apartment rent".to_string(),
                Some("preset-rent"),
            );
            add(
                day_of(2),
                "expense",
                9_000,
                "Transport",
                "Monthly metro pass".to_string(),
                Some("preset-commute"),
            );
            add(
                day_of(3),
                "expense",
                1_599,
                "Subscriptions",
                "Monthly streaming plan".to_string(),
                Some("preset-streaming"),
            );
            add(
                day_of(5),
                "expense",
                4_200,
                "Fitness",
                "Monthly gym dues".to_string(),
                Some("preset-gym"),
            );
            add(
                day_of(8),
                "expense",
                12_850 + (((month as i64) * 719) % 2_900),
                "Utilities",
                "Power and water bill".to_string(),
                Some("preset-utilities"),
            );

            // Weekly pay every Friday that has happened so far.
            let mut week = 0;
            for day in 1..=dim {
                let date = day_of(day);
                if date.weekday().num_days_from_monday() == 4 {
                    week += 1;
                    let note = if week == 1 {
                        "Direct deposit".to_string()
                    } else {
                        format!("Direct deposit · week {week}")
                    };
                    add(date, "income", 118_000, "Salary", note, Some("preset-pay"));
                }
            }

            // Freelance income in selected months.
            let freelance: Option<(u32, i64, &str)> = match index {
                0 => Some((12, 48_000, "Logo refresh invoice")),
                1 => Some((16, 72_000, "Landing page build")),
                3 => Some((11, 62_000, "Design retainer — November")),
                4 => Some((18, 54_000, "Pitch deck design")),
                5 => Some((9, 85_000, "Brand sprint final invoice")),
                _ => None,
            };
            if let Some((day, amount, note)) = freelance {
                add(
                    day_of(day),
                    "income",
                    amount,
                    "Freelance",
                    note.to_string(),
                    Some("preset-freelance"),
                );
            }

            // A weekday coffee habit, skipping an occasional day.
            let mut coffee_count: usize = 0;
            for day in 1..=dim {
                let date = day_of(day);
                let weekday = date.weekday().num_days_from_monday();
                if weekday < 5 {
                    coffee_count += 1;
                    if coffee_count % 6 != 0 {
                        add(
                            date,
                            "expense",
                            575,
                            "Dining",
                            coffee_notes[(coffee_count + index) % coffee_notes.len()].to_string(),
                            Some("preset-starbucks"),
                        );
                    }
                }
            }

            // Weekly groceries.
            for (grocery_week, day) in [6u32, 13, 20, 27].into_iter().enumerate() {
                let amount = grocery_amounts[(index + grocery_week) % grocery_amounts.len()];
                add(
                    day_of(day),
                    "expense",
                    amount,
                    "Groceries",
                    grocery_notes[(index + grocery_week) % grocery_notes.len()].to_string(),
                    Some("preset-groceries"),
                );
            }

            // Second Saturday date night.
            let mut saturdays = 0;
            for day in 1..=dim {
                let date = day_of(day);
                if date.weekday().num_days_from_monday() == 5 {
                    saturdays += 1;
                    if saturdays == 2 {
                        add(
                            date,
                            "expense",
                            7_850 + (((index as i64) * 617) % 2_400),
                            "Dining",
                            date_notes[index % date_notes.len()].to_string(),
                            Some("preset-date"),
                        );
                    }
                }
            }

            // One online shopping order and one pharmacy visit.
            add(
                day_of(9 + (index as u32 % 3)),
                "expense",
                amazon_amounts[index % amazon_amounts.len()],
                "Shopping",
                amazon_notes[index % amazon_notes.len()].to_string(),
                Some("preset-amazon"),
            );
            add(
                day_of(17),
                "expense",
                2_450 + (((index as i64) * 190) % 900),
                "Health",
                "Prescription refill".to_string(),
                Some("preset-pharmacy"),
            );

            // One-off entries without a preset, so item stats show both kinds of grouping.
            if index == 2 {
                add(
                    day_of(21),
                    "expense",
                    14_600,
                    "Travel",
                    "Weekend train tickets to the coast".to_string(),
                    None,
                );
            }
            if index == 1 {
                add(
                    day_of(14),
                    "income",
                    3_240,
                    "Investments",
                    "Index fund dividend".to_string(),
                    None,
                );
            }
            if index == 4 {
                add(
                    day_of(22),
                    "expense",
                    6_800,
                    "Entertainment",
                    "Concert tickets with Sam".to_string(),
                    None,
                );
            }
            if index == 5 {
                add(
                    day_of(4),
                    "income",
                    2_899,
                    "Refunds",
                    "Returned the spare monitor".to_string(),
                    None,
                );
                add(
                    day_of(11),
                    "expense",
                    3_900,
                    "Entertainment",
                    "Friday film night".to_string(),
                    None,
                );
            }
        }
    }

    entries
}

pub fn seed_demo(conn: &mut Connection) -> Result<Snapshot, String> {
    let now = Local::now().date_naive();
    let entries = build_demo_entries(now);
    let created = format!("{:04}-01-01T09:00:00.000Z", now.year());
    let goal_created = format!("{}T09:00:00.000Z", now.format("%Y-%m-%d"));
    let add_months = |months: i32| -> String {
        let (year, month) = shift_month(now.year(), now.month(), months);
        let day = now.day().min(days_in_month(year, month));
        NaiveDate::from_ymd_opt(year, month, day)
            .expect("valid demo target date")
            .format("%Y-%m-%d")
            .to_string()
    };
    let demo_goals: [(&str, &str, i64, i64, f64, Option<String>, &str, &str); 3] = [
        (
            "goal-car",
            "Car fund",
            1_400_000,
            200_000,
            15.0,
            Some(add_months(12)),
            "car",
            "coral",
        ),
        (
            "goal-emergency",
            "Emergency fund",
            600_000,
            150_000,
            10.0,
            None,
            "shield",
            "moss",
        ),
        (
            "goal-japan",
            "Japan trip",
            350_000,
            0,
            5.0,
            Some(add_months(6)),
            "plane",
            "citrus",
        ),
    ];

    let tx = conn
        .transaction()
        .map_err(|error| format!("The sample ledger could not be loaded: {error}"))?;
    tx.execute("DELETE FROM transactions", [])
        .map_err(|error| format!("The sample ledger could not be loaded: {error}"))?;
    tx.execute("DELETE FROM presets", [])
        .map_err(|error| format!("The sample ledger could not be loaded: {error}"))?;
    tx.execute("DELETE FROM goals", [])
        .map_err(|error| format!("The sample ledger could not be loaded: {error}"))?;

    for (id, name, target_cents, saved_cents, profit_share_pct, target_date, icon, accent) in
        demo_goals.iter()
    {
        tx.execute(
            "INSERT INTO goals (id, name, target_cents, saved_cents, profit_share_pct, target_date, icon, accent, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                id,
                name,
                target_cents,
                saved_cents,
                profit_share_pct,
                target_date,
                icon,
                accent,
                goal_created
            ],
        )
        .map_err(|error| format!("The sample ledger could not be loaded: {error}"))?;
    }

    for preset in DEMO_PRESETS.iter() {
        tx.execute(
            "INSERT INTO presets (id, name, kind, category, default_amount_cents, default_note, icon, accent, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                preset.id,
                preset.name,
                preset.kind,
                preset.category,
                preset.default_amount_cents,
                preset.default_note,
                preset.icon,
                preset.accent,
                created
            ],
        )
        .map_err(|error| format!("The sample ledger could not be loaded: {error}"))?;
    }

    for (position, entry) in entries.iter().enumerate() {
        let seq = position as u32 + 1;
        let hour = 8 + (seq % 11);
        let minute = (seq * 7) % 60;
        let created_at = format!("{}T{:02}:{:02}:00.000Z", entry.occurred_on, hour, minute);
        tx.execute(
            "INSERT INTO transactions (id, kind, amount_cents, category, note, preset_id, occurred_on, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                format!("demo-tx-{seq:03}"),
                entry.kind,
                entry.amount_cents,
                entry.category,
                entry.note,
                entry.preset_id,
                entry.occurred_on,
                created_at
            ],
        )
        .map_err(|error| format!("The sample ledger could not be loaded: {error}"))?;
    }

    tx.execute(
        "UPDATE settings SET display_name = 'Alex', currency = 'USD', monthly_budget_cents = 420000 WHERE id = 1",
        [],
    )
    .map_err(|error| format!("The sample ledger could not be loaded: {error}"))?;
    tx.execute(
        "INSERT INTO app_meta (key, value) VALUES ('is_demo', '1')
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [],
    )
    .map_err(|error| format!("The sample ledger could not be loaded: {error}"))?;
    tx.commit()
        .map_err(|error| format!("The sample ledger could not be loaded: {error}"))?;

    load_snapshot(conn)
}

// ——— Tests —————————————————————————————————————————————————————————————————

#[cfg(test)]
mod tests {
    use super::*;

    fn memory() -> Connection {
        let conn = Connection::open_in_memory().expect("in-memory database");
        configure(&conn).expect("configure");
        init_schema(&conn).expect("schema");
        conn
    }

    fn tx_input(
        kind: &str,
        amount: i64,
        category: &str,
        note: &str,
        preset: Option<&str>,
    ) -> TransactionInput {
        TransactionInput {
            kind: kind.to_string(),
            amount_cents: amount,
            category: category.to_string(),
            note: note.to_string(),
            preset_id: preset.map(str::to_string),
            occurred_on: "2026-12-18".to_string(),
        }
    }

    fn preset_input(name: &str, kind: &str) -> PresetInput {
        PresetInput {
            name: name.to_string(),
            kind: kind.to_string(),
            category: if kind == "expense" {
                "Dining"
            } else {
                "Salary"
            }
            .to_string(),
            default_amount_cents: 575,
            default_note: "Oat latte".to_string(),
            icon: "coffee".to_string(),
            accent: "coral".to_string(),
        }
    }

    #[test]
    fn bootstrap_seeds_once_and_clear_is_permanent() {
        let mut conn = memory();
        bootstrap(&mut conn).expect("bootstrap");
        let seeded = load_snapshot(&conn).expect("snapshot");
        assert!(seeded.is_demo);
        assert_eq!(seeded.presets.len(), 12);
        assert_eq!(seeded.goals.len(), 3);
        assert!(seeded.transactions.len() > 20);
        assert_eq!(seeded.settings.monthly_budget_cents, 420_000);

        let cleared = clear_all(&mut conn).expect("clear");
        assert!(!cleared.is_demo);
        assert!(cleared.transactions.is_empty());
        assert!(cleared.presets.is_empty());
        assert!(cleared.goals.is_empty());
        assert_eq!(cleared.settings.display_name, "Alex");

        // Relaunching must not bring the sample ledger back after the user cleared it.
        bootstrap(&mut conn).expect("second bootstrap");
        let after = load_snapshot(&conn).expect("snapshot");
        assert!(after.transactions.is_empty());
        assert!(!after.is_demo);
    }

    #[test]
    fn transaction_crud_works_with_presets_and_notes() {
        let mut conn = memory();
        let snapshot =
            create_preset(&mut conn, preset_input("Morning Starbucks", "expense")).expect("preset");
        let preset_id = snapshot.presets[0].id.clone();

        let snapshot = create_transaction(
            &mut conn,
            tx_input(
                "expense",
                575,
                "Dining",
                "  Oat latte before standup  ",
                Some(&preset_id),
            ),
        )
        .expect("create");
        assert_eq!(snapshot.transactions.len(), 1);
        let entry = &snapshot.transactions[0];
        assert_eq!(entry.note, "Oat latte before standup");
        assert_eq!(entry.preset_id.as_deref(), Some(preset_id.as_str()));

        let snapshot = update_transaction(
            &mut conn,
            &entry.id,
            tx_input(
                "expense",
                675,
                "Dining",
                "Cold brew and a pastry",
                Some(&preset_id),
            ),
        )
        .expect("update");
        assert_eq!(snapshot.transactions[0].amount_cents, 675);
        assert_eq!(snapshot.transactions[0].note, "Cold brew and a pastry");

        let snapshot = delete_transaction(&mut conn, &entry.id).expect("delete");
        assert!(snapshot.transactions.is_empty());
        assert!(delete_transaction(&mut conn, &entry.id).is_err());
    }

    #[test]
    fn deleting_a_preset_keeps_entries_but_clears_the_marker() {
        let mut conn = memory();
        let snapshot =
            create_preset(&mut conn, preset_input("Weekly Pay", "income")).expect("preset");
        let preset_id = snapshot.presets[0].id.clone();
        let snapshot = create_transaction(
            &mut conn,
            tx_input(
                "income",
                118_000,
                "Salary",
                "Direct deposit",
                Some(&preset_id),
            ),
        )
        .expect("create");
        let entry_id = snapshot.transactions[0].id.clone();

        let snapshot = delete_preset(&mut conn, &preset_id).expect("delete preset");
        assert!(snapshot.presets.is_empty());
        assert_eq!(snapshot.transactions.len(), 1);
        assert_eq!(snapshot.transactions[0].id, entry_id);
        assert_eq!(snapshot.transactions[0].preset_id, None);
    }

    #[test]
    fn mismatched_preset_kinds_are_unlinked_and_bad_input_is_rejected() {
        let mut conn = memory();
        let snapshot =
            create_preset(&mut conn, preset_input("Weekly Pay", "income")).expect("preset");
        let preset_id = snapshot.presets[0].id.clone();

        let snapshot = create_transaction(
            &mut conn,
            tx_input("expense", 1_500, "Dining", "Lunch", Some(&preset_id)),
        )
        .expect("create");
        assert_eq!(snapshot.transactions[0].preset_id, None);

        assert!(create_transaction(&mut conn, tx_input("expense", 0, "Dining", "", None)).is_err());
        assert!(
            create_transaction(&mut conn, tx_input("transfer", 1_000, "Dining", "", None)).is_err()
        );

        let mut bad_date = tx_input("expense", 1_000, "Dining", "", None);
        bad_date.occurred_on = "2026-02-31".to_string();
        assert!(create_transaction(&mut conn, bad_date).is_err());

        let mut bad_preset = preset_input("  ", "expense");
        bad_preset.name = "   ".to_string();
        assert!(create_preset(&mut conn, bad_preset).is_err());
    }

    #[test]
    fn updating_a_preset_kind_unlinks_other_kind_entries() {
        let mut conn = memory();
        let snapshot =
            create_preset(&mut conn, preset_input("Side gig", "income")).expect("preset");
        let preset_id = snapshot.presets[0].id.clone();
        let snapshot = create_transaction(
            &mut conn,
            tx_input("income", 20_000, "Freelance", "Invoice", Some(&preset_id)),
        )
        .expect("create");
        assert!(snapshot.transactions[0].preset_id.is_some());

        let snapshot = update_preset(&mut conn, &preset_id, preset_input("Side gig", "expense"))
            .expect("update");
        assert_eq!(snapshot.transactions[0].preset_id, None);
    }

    #[test]
    fn settings_are_sanitized_and_saved() {
        let conn = memory();
        let snapshot = update_settings(
            &conn,
            Settings {
                display_name: "  Sam Rivera  ".to_string(),
                currency: "EUR".to_string(),
                monthly_budget_cents: 250_000,
            },
        )
        .expect("settings");
        assert_eq!(snapshot.settings.display_name, "Sam Rivera");
        assert_eq!(snapshot.settings.currency, "EUR");
        assert_eq!(snapshot.settings.monthly_budget_cents, 250_000);

        let snapshot = update_settings(
            &conn,
            Settings {
                display_name: "   ".to_string(),
                currency: "NOPE".to_string(),
                monthly_budget_cents: -50,
            },
        )
        .expect("settings");
        assert_eq!(snapshot.settings.display_name, "Friend");
        assert_eq!(snapshot.settings.currency, "USD");
        assert_eq!(snapshot.settings.monthly_budget_cents, 0);
    }

    fn goal_input(name: &str) -> GoalInput {
        GoalInput {
            name: name.to_string(),
            target_cents: 1_400_000,
            saved_cents: 200_000,
            profit_share_pct: 15.0,
            target_date: Some("2027-12-20".to_string()),
            icon: "car".to_string(),
            accent: "coral".to_string(),
        }
    }

    #[test]
    fn goal_crud_validates_and_persists_share_and_targets() {
        let mut conn = memory();
        let snapshot = create_goal(&mut conn, goal_input("  Car fund  ")).expect("create goal");
        assert_eq!(snapshot.goals.len(), 1);
        let goal = &snapshot.goals[0];
        assert_eq!(goal.name, "Car fund");
        assert_eq!(goal.target_cents, 1_400_000);
        assert_eq!(goal.saved_cents, 200_000);
        assert_eq!(goal.profit_share_pct, 15.0);
        assert_eq!(goal.target_date.as_deref(), Some("2027-12-20"));
        assert_eq!(goal.icon, "car");
        assert_eq!(goal.accent, "coral");

        let snapshot = update_goal(
            &mut conn,
            &goal.id,
            GoalInput {
                name: "Car fund".to_string(),
                target_cents: 1_500_000,
                saved_cents: 250_000,
                profit_share_pct: 12.5,
                target_date: None,
                icon: "piggy-bank".to_string(),
                accent: "moss".to_string(),
            },
        )
        .expect("update goal");
        let updated = &snapshot.goals[0];
        assert_eq!(updated.target_cents, 1_500_000);
        assert_eq!(updated.saved_cents, 250_000);
        assert_eq!(updated.profit_share_pct, 12.5);
        assert_eq!(updated.target_date, None);
        assert_eq!(updated.icon, "piggy-bank");

        assert!(create_goal(&mut conn, goal_input("   ")).is_err());
        let mut bad_target = goal_input("Bad target");
        bad_target.target_cents = 0;
        assert!(create_goal(&mut conn, bad_target).is_err());
        let mut bad_date = goal_input("Bad date");
        bad_date.target_date = Some("2027-02-31".to_string());
        assert!(create_goal(&mut conn, bad_date).is_err());
        let mut clamped = goal_input("Clamped share");
        clamped.profit_share_pct = 140.0;
        clamped.icon = "not-an-icon".to_string();
        let snapshot = create_goal(&mut conn, clamped).expect("clamped goal");
        let clamped_goal = snapshot
            .goals
            .iter()
            .find(|item| item.name == "Clamped share")
            .unwrap();
        assert_eq!(clamped_goal.profit_share_pct, 100.0);
        assert_eq!(clamped_goal.icon, "piggy-bank");

        let goal_id = goal.id.clone();
        let snapshot = delete_goal(&mut conn, &goal_id).expect("delete goal");
        assert_eq!(snapshot.goals.len(), 1);
        assert!(delete_goal(&mut conn, &goal_id).is_err());
    }

    #[test]
    fn demo_generation_is_relative_to_today_and_has_valid_presets() {
        let today = Local::now().date_naive();
        let today_text = today.format("%Y-%m-%d").to_string();
        let entries = build_demo_entries(today);
        assert!(entries
            .iter()
            .all(|entry| entry.occurred_on.as_str() <= today_text.as_str()));
        let ids: std::collections::HashSet<&str> =
            DEMO_PRESETS.iter().map(|preset| preset.id).collect();
        assert_eq!(ids.len(), DEMO_PRESETS.len());
        assert!(entries
            .iter()
            .all(|entry| entry.preset_id.map(|id| ids.contains(id)).unwrap_or(true)));
        // Only expenses should carry expense presets and vice versa.
        for entry in &entries {
            if let Some(preset_id) = entry.preset_id {
                let preset = DEMO_PRESETS
                    .iter()
                    .find(|preset| preset.id == preset_id)
                    .unwrap();
                assert_eq!(preset.kind, entry.kind);
            }
        }
    }
}
