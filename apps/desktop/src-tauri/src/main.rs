// Spiral OS desktop: abre a janela e roda o servidor (sidecar `spiral-server`, um executável Node SEA)
// numa porta local livre. O servidor serve UI + API; os dados ficam no diretório de dados do app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::error::Error;
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, RunEvent};

struct Sidecar(Mutex<Option<Child>>);

fn free_port() -> std::io::Result<u16> {
    Ok(TcpListener::bind("127.0.0.1:0")?.local_addr()?.port())
}

/// O Tauri instala o externalBin ao lado do executável principal, sem o target triple no nome.
fn sidecar_path() -> Result<PathBuf, Box<dyn Error>> {
    let exe = std::env::current_exe()?;
    let dir = exe.parent().ok_or("diretório do executável não encontrado")?;
    Ok(dir.join(if cfg!(windows) { "spiral-server.exe" } else { "spiral-server" }))
}

/// Pasta com o build da web (recurso do app). Tenta os layouts de recurso conhecidos.
fn web_dir(app: &AppHandle) -> Result<PathBuf, Box<dyn Error>> {
    let base = app.path().resource_dir()?;
    [base.join("web"), base.join("resources").join("web")]
        .into_iter()
        .find(|p| p.join("index.html").is_file())
        .ok_or_else(|| "recurso da web (index.html) não encontrado".into())
}

fn plain(path: PathBuf) -> String {
    path.to_string_lossy().trim_start_matches(r"\\?\").to_string()
}

fn start_server(app: &AppHandle, port: u16) -> Result<Child, Box<dyn Error>> {
    let data = app.path().app_data_dir()?;
    std::fs::create_dir_all(&data)?;
    let mut cmd = Command::new(sidecar_path()?);
    cmd.env("PORT", port.to_string())
        .env("SPIRAL_DB", plain(data.join("spiral.db")))
        .env("SPIRAL_WEB_DIR", plain(web_dir(app)?))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW: sem janela de console para o servidor
    }
    Ok(cmd.spawn()?)
}

fn wait_ready(port: u16, timeout: Duration) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let start = Instant::now();
    while start.elapsed() < timeout {
        if TcpStream::connect_timeout(&addr, Duration::from_millis(300)).is_ok() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    false
}

fn main() {
    let app = tauri::Builder::default()
        .setup(|app| {
            let port = free_port()?;
            let child = start_server(app.handle(), port)?;
            app.manage(Sidecar(Mutex::new(Some(child))));
            let window = app.get_webview_window("main").ok_or("janela principal ausente")?;
            // A janela abre na tela de carregamento local; troca para o servidor quando ele responder.
            std::thread::spawn(move || {
                if wait_ready(port, Duration::from_secs(30)) {
                    std::thread::sleep(Duration::from_millis(300));
                    let _ = window.eval(format!("window.location.replace('http://127.0.0.1:{port}/')"));
                } else {
                    let _ = window.eval(
                        "document.querySelector('p').textContent = 'Não foi possível iniciar o servidor do Spiral OS.'",
                    );
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("erro ao iniciar o Spiral OS");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            if let Some(state) = handle.try_state::<Sidecar>() {
                if let Ok(mut guard) = state.0.lock() {
                    if let Some(mut child) = guard.take() {
                        let _ = child.kill();
                    }
                }
            }
        }
    });
}