// Tauri shell: all application logic lives in the TypeScript frontend; the
// shell provides the window and the SQLite plugin (local-first storage, §23).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
        .run(tauri::generate_context!())
        .expect("error while running flynn-learning");
}
