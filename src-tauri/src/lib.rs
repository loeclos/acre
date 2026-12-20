mod db;

use std::sync::{Mutex, MutexGuard};

use db::{GoalInput, PresetInput, Settings, Snapshot, TransactionInput};
use rusqlite::Connection;
use tauri::{Manager, State};

struct AppState {
    conn: Mutex<Connection>,
}

fn lock_db<'a>(state: &'a State<'a, AppState>) -> Result<MutexGuard<'a, Connection>, String> {
    state
        .conn
        .lock()
        .map_err(|_| "The local ledger is busy. Try again in a moment.".to_string())
}

#[tauri::command]
fn load_snapshot(state: State<'_, AppState>) -> Result<Snapshot, String> {
    let conn = lock_db(&state)?;
    db::load_snapshot(&conn)
}

#[tauri::command]
fn create_transaction(
    state: State<'_, AppState>,
    input: TransactionInput,
) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::create_transaction(&mut conn, input)
}

#[tauri::command]
fn update_transaction(
    state: State<'_, AppState>,
    id: String,
    input: TransactionInput,
) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::update_transaction(&mut conn, &id, input)
}

#[tauri::command]
fn delete_transaction(state: State<'_, AppState>, id: String) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::delete_transaction(&mut conn, &id)
}

#[tauri::command]
fn create_preset(state: State<'_, AppState>, input: PresetInput) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::create_preset(&mut conn, input)
}

#[tauri::command]
fn update_preset(
    state: State<'_, AppState>,
    id: String,
    input: PresetInput,
) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::update_preset(&mut conn, &id, input)
}

#[tauri::command]
fn delete_preset(state: State<'_, AppState>, id: String) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::delete_preset(&mut conn, &id)
}

#[tauri::command]
fn create_goal(state: State<'_, AppState>, input: GoalInput) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::create_goal(&mut conn, input)
}

#[tauri::command]
fn update_goal(
    state: State<'_, AppState>,
    id: String,
    input: GoalInput,
) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::update_goal(&mut conn, &id, input)
}

#[tauri::command]
fn delete_goal(state: State<'_, AppState>, id: String) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::delete_goal(&mut conn, &id)
}

#[tauri::command]
fn update_settings(state: State<'_, AppState>, input: Settings) -> Result<Snapshot, String> {
    let conn = lock_db(&state)?;
    db::update_settings(&conn, input)
}

#[tauri::command]
fn seed_demo(state: State<'_, AppState>) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::seed_demo(&mut conn)
}

#[tauri::command]
fn clear_all(state: State<'_, AppState>) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::clear_all(&mut conn)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app.path().app_data_dir().map_err(|error| {
                std::io::Error::other(format!("Could not find the app data folder: {error}"))
            })?;
            std::fs::create_dir_all(&data_dir)?;
            let db_path = data_dir.join("acre.db");

            let mut conn = db::open(&db_path).map_err(std::io::Error::other)?;
            db::bootstrap(&mut conn).map_err(std::io::Error::other)?;
            app.manage(AppState {
                conn: Mutex::new(conn),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_snapshot,
            create_transaction,
            update_transaction,
            delete_transaction,
            create_preset,
            update_preset,
            delete_preset,
            create_goal,
            update_goal,
            delete_goal,
            update_settings,
            seed_demo,
            clear_all
        ])
        .run(tauri::generate_context!())
        .expect("error while running Acre");
}
