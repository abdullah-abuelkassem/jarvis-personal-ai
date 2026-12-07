use rusqlite::Connection;
use serde::Serialize;
use std::{fs, path::PathBuf, time::Duration};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, WindowEvent,
};

const KEYRING_SERVICE: &str = "com.jarvis.personal";
const KEYRING_USER: &str = "gemini-api-key";

#[derive(Serialize)]
struct BackendStatus {
    app: &'static str,
    platform: &'static str,
    ready: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SetupStatus {
    api_key_configured: bool,
    database_ready: bool,
    setup_complete: bool,
    platform: &'static str,
}


#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ChatMessage {
    role: String,
    content: String,
    created_at: String,
}

fn database_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("jarvis.sqlite3"))
}

fn initialize_database(app: &AppHandle) -> Result<(), String> {
    let path = database_path(app)?;
    let connection = Connection::open(path).map_err(|e| e.to_string())?;
    connection.execute_batch(
        "PRAGMA journal_mode=WAL;
         PRAGMA foreign_keys=ON;
         CREATE TABLE IF NOT EXISTS conversations (
           id TEXT PRIMARY KEY,
           title TEXT NOT NULL DEFAULT 'New conversation',
           created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
           updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
         );
         CREATE TABLE IF NOT EXISTS messages (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           conversation_id TEXT NOT NULL,
           role TEXT NOT NULL CHECK(role IN ('user','assistant','system','tool')),
           content TEXT NOT NULL,
           created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
           FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
         );
         CREATE INDEX IF NOT EXISTS idx_messages_conversation
           ON messages(conversation_id, id);
         CREATE TABLE IF NOT EXISTS memories (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           category TEXT NOT NULL DEFAULT 'general',
           content TEXT NOT NULL,
           created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
           updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
         );
         CREATE TABLE IF NOT EXISTS tasks (
           id TEXT PRIMARY KEY,
           title TEXT NOT NULL,
           status TEXT NOT NULL DEFAULT 'pending',
           details TEXT NOT NULL DEFAULT '',
           created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
           updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
         );
         CREATE TABLE IF NOT EXISTS app_settings (
           key TEXT PRIMARY KEY,
           value TEXT NOT NULL,
           updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
         );"
    ).map_err(|e| e.to_string())?;
    Ok(())
}

fn read_api_key() -> Result<String, String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER)
        .map_err(|e| format!("Windows Credential Manager unavailable: {e}"))?;
    entry.get_password().map_err(|e| format!("Gemini API key is not configured: {e}"))
}

#[tauri::command]
fn get_backend_status() -> BackendStatus {
    BackendStatus {
        app: "J.A.R.V.I.S.",
        platform: std::env::consts::OS,
        ready: true,
    }
}

#[tauri::command]
fn get_setup_status(app: AppHandle) -> SetupStatus {
    let api_key_configured = read_api_key().is_ok();
    let database_ready = database_path(&app)
        .map(|path| path.exists())
        .unwrap_or(false);
    let setup_complete = Connection::open(database_path(&app).unwrap_or_default())
        .ok()
        .and_then(|connection| connection.query_row(
            "SELECT value FROM app_settings WHERE key='setup_complete'",
            [],
            |row| row.get::<_, String>(0),
        ).ok())
        .map(|value| value == "true")
        .unwrap_or(false);
    SetupStatus {
        api_key_configured,
        database_ready,
        setup_complete,
        platform: std::env::consts::OS,
    }
}

#[tauri::command]
fn save_gemini_api_key(api_key: String) -> Result<(), String> {
    let cleaned = api_key.trim();
    if cleaned.len() < 20 {
        return Err("The API key looks incomplete. Check it and try again.".into());
    }
    let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER)
        .map_err(|e| format!("Could not access Windows Credential Manager: {e}"))?;
    entry.set_password(cleaned).map_err(|e| format!("Could not securely save the API key: {e}"))
}

#[tauri::command]
fn remove_gemini_api_key() -> Result<(), String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER)
        .map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(()) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
fn initialize_local_database(app: AppHandle) -> Result<(), String> {
    initialize_database(&app)
}

#[tauri::command]
async fn test_gemini_connection() -> Result<String, String> {
    let api_key = read_api_key()?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(45))
        .build()
        .map_err(|e| e.to_string())?;
    let response = client
        .post("https://generativelanguage.googleapis.com/v1beta/interactions")
        .header("x-goog-api-key", api_key)
        .json(&serde_json::json!({
            "model": "gemini-3.8-flash",
            "input": "Reply with exactly: JARVIS connection successful.",
            "store": false
        }))
        .send()
        .await
        .map_err(|e| describe_network_error(&e))?;
    let status = response.status();
    if status.is_success() {
        Ok("Gemini connection verified successfully.".into())
    } else {
        let body = response.text().await.unwrap_or_default();
        let safe_body: String = body.chars().take(700).collect();
        Err(format!("Gemini returned HTTP {}: {}", status.as_u16(), safe_body))
    }
}


#[tauri::command]
fn complete_initial_setup(app: AppHandle) -> Result<(), String> {
    let connection = Connection::open(database_path(&app)?).map_err(|e| e.to_string())?;
    connection.execute(
        "INSERT INTO app_settings (key, value) VALUES ('setup_complete', 'true')
         ON CONFLICT(key) DO UPDATE SET value='true', updated_at=CURRENT_TIMESTAMP",
        [],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

fn extract_gemini_text(body: &serde_json::Value) -> String {
    let mut parts = Vec::new();
    if let Some(steps) = body.get("steps").and_then(serde_json::Value::as_array) {
        for step in steps {
            if step.get("type").and_then(serde_json::Value::as_str) == Some("model_output") {
                if let Some(items) = step.get("content").and_then(serde_json::Value::as_array) {
                    for item in items {
                        if let Some(value) = item.get("text").and_then(serde_json::Value::as_str) {
                            parts.push(value.to_string());
                        }
                    }
                }
            }
        }
    }
    if parts.is_empty() {
        if let Some(value) = body.get("output_text").and_then(serde_json::Value::as_str) {
            parts.push(value.to_string());
        }
    }
    parts.join("\n").trim().to_string()
}

// reqwest's Display only prints "error sending request"; the real cause
// (DNS, TLS certificate, proxy, firewall, timeout...) is in the source chain.
fn describe_network_error(e: &reqwest::Error) -> String {
    use std::error::Error;
    let mut parts = vec![e.to_string()];
    let mut source = e.source();
    while let Some(s) = source {
        parts.push(s.to_string());
        source = s.source();
    }
    let kind = if e.is_timeout() { "timeout" } else if e.is_connect() { "connect" } else { "request" };
    format!("Could not reach Gemini ({kind} error). Details: {}", parts.join(" -> "))
}

async fn ask_gemini(input: &str) -> Result<String, String> {
    let api_key = read_api_key()?;
    let response = reqwest::Client::builder()
        .timeout(Duration::from_secs(90))
        .build().map_err(|e| e.to_string())?
        .post("https://generativelanguage.googleapis.com/v1beta/interactions")
        .header("x-goog-api-key", api_key)
        .json(&serde_json::json!({
            "model": "gemini-3.8-flash",
            "input": input,
            "system_instruction": "You are J.A.R.V.I.S., a helpful personal AI assistant. Reply in the user's language. Be honest: do not claim to control the computer or perform actions; no desktop tools are connected yet.",
            "store": false
        }))
        .send().await
        .map_err(|e| describe_network_error(&e))?;
    let status = response.status();
    let body: serde_json::Value = response.json().await
        .map_err(|e| format!("Gemini returned an unreadable response: {e}"))?;
    if !status.is_success() {
        let message = body.get("error").and_then(|e| e.get("message"))
            .and_then(serde_json::Value::as_str).unwrap_or("Gemini request failed.");
        return Err(format!("Gemini HTTP {}: {}", status.as_u16(), message));
    }
    let answer = extract_gemini_text(&body);
    if answer.is_empty() { return Err("Gemini returned no text.".into()); }
    Ok(answer)
}

#[tauri::command]
fn get_chat_history(app: AppHandle) -> Result<Vec<ChatMessage>, String> {
    let connection = Connection::open(database_path(&app)?).map_err(|e| e.to_string())?;
    let mut statement = connection.prepare(
        "SELECT role, content, created_at FROM messages WHERE conversation_id='main' ORDER BY id DESC LIMIT 60"
    ).map_err(|e| e.to_string())?;
    let rows = statement.query_map([], |row| Ok(ChatMessage {
        role: row.get(0)?, content: row.get(1)?, created_at: row.get(2)?,
    })).map_err(|e| e.to_string())?;
    let mut messages = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    messages.reverse();
    Ok(messages)
}

// SQLite work lives in plain synchronous helpers so that no rusqlite value
// (Connection / Statement are not Send) is ever alive across an `.await`.
fn store_user_message_and_build_transcript(app: &AppHandle, text: &str) -> Result<String, String> {
    let connection = Connection::open(database_path(app)?).map_err(|e| e.to_string())?;
    connection.execute("INSERT OR IGNORE INTO conversations (id, title) VALUES ('main', 'JARVIS conversation')", [])
        .map_err(|e| e.to_string())?;
    connection.execute("INSERT INTO messages (conversation_id, role, content) VALUES ('main', 'user', ?1)", [text])
        .map_err(|e| e.to_string())?;
    let mut statement = connection.prepare(
        "SELECT role, content FROM messages WHERE conversation_id='main' ORDER BY id DESC LIMIT 20"
    ).map_err(|e| e.to_string())?;
    let rows = statement.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
        .map_err(|e| e.to_string())?;
    let mut history = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    history.reverse();
    Ok(history.iter().map(|(role, content)| {
        format!("{}: {}", if role == "user" { "User" } else { "J.A.R.V.I.S." }, content)
    }).collect::<Vec<_>>().join("\n"))
}

fn store_assistant_message(app: &AppHandle, answer: &str) -> Result<(), String> {
    let connection = Connection::open(database_path(app)?).map_err(|e| e.to_string())?;
    connection.execute("INSERT INTO messages (conversation_id, role, content) VALUES ('main', 'assistant', ?1)", [answer])
        .map_err(|e| e.to_string())?;
    connection.execute("UPDATE conversations SET updated_at=CURRENT_TIMESTAMP WHERE id='main'", [])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn send_chat_message(app: AppHandle, message: String) -> Result<ChatMessage, String> {
    let text = message.trim().to_string();
    if text.is_empty() { return Err("Message cannot be empty.".into()); }
    if text.chars().count() > 8000 { return Err("Message is too long (maximum 8,000 characters).".into()); }
    let transcript = store_user_message_and_build_transcript(&app, &text)?;
    let answer = ask_gemini(&transcript).await?;
    store_assistant_message(&app, &answer)?;
    Ok(ChatMessage { role: "assistant".into(), content: answer, created_at: "just now".into() })
}

#[tauri::command]
fn hide_main_window(app: AppHandle) -> Result<(), String> {
    app.get_webview_window("main")
        .ok_or_else(|| "Main window not found".to_string())?
        .hide()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            initialize_database(&app.handle()).map_err(std::io::Error::other)?;
            let show = MenuItem::with_id(app, "show", "Open JARVIS", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit JARVIS", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            if let Some(icon) = app.default_window_icon() {
                TrayIconBuilder::new()
                    .icon(icon.clone())
                    .menu(&menu)
                    .tooltip("J.A.R.V.I.S. — Personal AI")
                    .on_menu_event(|app, event| match event.id().as_ref() {
                        "show" => {
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                        "quit" => app.exit(0),
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::DoubleClick { .. } = event {
                            if let Some(window) = tray.app_handle().get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    })
                    .build(app)?;
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_backend_status,
            get_setup_status,
            save_gemini_api_key,
            remove_gemini_api_key,
            initialize_local_database,
            complete_initial_setup,
            test_gemini_connection,
            get_chat_history,
            send_chat_message,
            hide_main_window,
            quit_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running JARVIS");
}
