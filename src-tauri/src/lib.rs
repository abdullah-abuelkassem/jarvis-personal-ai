use serde::Serialize;

#[derive(Serialize)]
struct BackendStatus {
    app: &'static str,
    platform: &'static str,
    ready: bool,
}

#[tauri::command]
fn get_backend_status() -> BackendStatus {
    BackendStatus {
        app: "J.A.R.V.I.S.",
        platform: std::env::consts::OS,
        ready: true,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_backend_status])
        .run(tauri::generate_context!())
        .expect("error while running JARVIS");
}