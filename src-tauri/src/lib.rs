mod backup;
mod project;
mod save;
mod session;

// WebKitGTK (Linux) needs spellcheck enabled explicitly, languages set FIRST
// (RESEARCH Pattern 6). WebView2 (Windows) is default-on; WKWebView (macOS)
// honors the contentAttributes spellcheck flag set on the frontend (setup.ts).
#[cfg(target_os = "linux")]
fn enable_spellcheck(window: &tauri::WebviewWindow) {
    let _ = window.with_webview(|pw| {
        use webkit2gtk::{WebContextExt, WebViewExt};
        if let Some(ctx) = pw.inner().context() {
            ctx.set_spell_checking_languages(&["en_US"]);
            ctx.set_spell_checking_enabled(true);
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            project::create_project,
            project::open_project,
            save::save_screenplay,
            backup::snapshot_backup,
            session::save_session,
            session::load_session,
        ])
        .setup(|_app| {
            #[cfg(target_os = "linux")]
            {
                use tauri::Manager;
                if let Some(win) = _app.get_webview_window("main") {
                    enable_spellcheck(&win);
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
