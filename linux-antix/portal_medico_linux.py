#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PORTAL MÉDICO - Edición Ligera para Linux (antiX 26.1 x64 / 1 GB RAM)
Motor nativo GTK3 + WebKit2GTK con perfil de bajo consumo de memoria.
No modifica ni depende de la versión de Windows ni Android.
"""

import os
import sys
import socket
import shutil
import threading
import subprocess
from pathlib import Path
from http.server import SimpleHTTPRequestHandler
from socketserver import ThreadingTCPServer

APP_VERSION = "1.5.2"
APP_TITLE = f"PORTAL MÉDICO v{APP_VERSION}"

# ==============================================================================
# Optimizaciones críticas de memoria y compatibilidad para antiX 26.1 (1 GB RAM)
# Deben establecerse ANTES de importar GTK / WebKit2.
# ==============================================================================
os.environ.setdefault("GDK_BACKEND", "x11")
os.environ.setdefault("WEBKIT_DISABLE_COMPOSITING_MODE", "1")
os.environ.setdefault("WEBKIT_DISABLE_DMABUF_RENDERER", "1")
os.environ.setdefault("MALLOC_ARENA_MAX", "2")
os.environ.setdefault("LIBGL_ALWAYS_SOFTWARE", "1")


class ReusableTCPServer(ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 64


def get_app_dir() -> Path:
    base = Path(__file__).resolve().parent
    candidate = base / "app"
    if candidate.is_dir():
        return candidate
    # Fallback para pruebas locales desde el repositorio
    repo_dist = base.parent / "dist"
    if repo_dist.is_dir():
        return repo_dist
    return base


def get_icon_path() -> Path:
    base = Path(__file__).resolve().parent
    for name in ("portalmedico.png", "icon.png"):
        p = base / name
        if p.is_file():
            return p
    return base / "portalmedico.png"


def get_downloads_dir() -> Path:
    home = Path.home()
    for folder in ("Descargas", "Downloads"):
        p = home / folder
        if p.is_dir():
            return p
    return home


def get_data_dir() -> Path:
    xdg = os.environ.get("XDG_DATA_HOME")
    base = Path(xdg) if xdg else (Path.home() / ".local" / "share")
    data_dir = base / "portal-medico-linux"
    data_dir.mkdir(parents=True, exist_ok=True)
    return data_dir


def start_local_server(static_dir: Path):
    """Inicia servidor HTTP local en 127.0.0.1 con puerto libre automático."""
    static_str = str(static_dir)

    class QuietSPAHandler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=static_str, **kwargs)

        def log_message(self, format, *args):
            # Silenciar logs HTTP para evitar uso innecesario de CPU/IO
            pass

        def end_headers(self):
            self.send_header("Cache-Control", "no-store, must-revalidate")
            super().end_headers()

        def do_GET(self):
            # Fallback SPA para rutas sin extensión
            clean_path = self.path.split("?", 1)[0].split("#", 1)[0]
            full_path = os.path.join(static_str, clean_path.lstrip("/"))
            if clean_path != "/" and not os.path.exists(full_path) and "." not in os.path.basename(clean_path):
                self.path = "/index.html"
            return super().do_GET()

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]

    server = ReusableTCPServer(("127.0.0.1", port), QuietSPAHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


def open_external_url(url: str):
    if not url:
        return
    try:
        subprocess.Popen(
            ["xdg-open", url],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
    except Exception:
        pass


def notify_user(title: str, body: str):
    if shutil.which("notify-send"):
        try:
            subprocess.Popen(
                ["notify-send", title, body],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        except Exception:
            pass


def launch_browser_fallback(url: str, server):
    """Respaldo ultra-ligero si WebKit2GTK no está instalado en el equipo."""
    print("Aviso: WebKit2GTK no disponible. Abriendo en navegador ligero del sistema...")
    candidates = [
        ["falkon", url],
        ["midori", url],
        ["chromium", f"--app={url}"],
        ["google-chrome", f"--app={url}"],
        ["firefox-esr", url],
        ["firefox", url],
        ["xdg-open", url],
    ]
    launched = False
    for cmd in candidates:
        if shutil.which(cmd[0]):
            try:
                proc = subprocess.Popen(cmd)
                launched = True
                print(f"PORTAL MÉDICO ejecutándose en {url} (usando {cmd[0]})")
                proc.wait()
                break
            except Exception:
                continue
    if not launched:
        print(f"No se encontró navegador. Abre manualmente: {url}")
        try:
            input("Presiona Enter para cerrar el servidor local...")
        except EOFError:
            pass
    server.shutdown()


def launch_gtk_webkit(url: str, server):
    import gi

    gi.require_version("Gtk", "3.0")
    webkit_ver = None
    for ver in ("4.1", "4.0"):
        try:
            gi.require_version("WebKit2", ver)
            webkit_ver = ver
            break
        except ValueError:
            continue

    if webkit_ver is None:
        raise ImportError("No se encontró WebKit2 (ni 4.1 ni 4.0).")

    from gi.repository import Gtk, Gdk, WebKit2, GLib

    data_dir = get_data_dir()
    webkit_base = data_dir / "webkit-data"
    cache_dir = data_dir / "webkit-cache"
    webkit_base.mkdir(parents=True, exist_ok=True)
    cache_dir.mkdir(parents=True, exist_ok=True)

    # Persistencia de sesión, localStorage e IndexedDB (Firebase)
    data_manager = WebKit2.WebsiteDataManager(
        base_data_directory=str(webkit_base),
        base_cache_directory=str(cache_dir),
    )
    context = WebKit2.WebContext.new_with_website_data_manager(data_manager)

    # Perfil ultra-ligero para 1 GB RAM
    context.set_cache_model(WebKit2.CacheModel.DOCUMENT_VIEWER)
    try:
        context.set_process_model(WebKit2.ProcessModel.SHARED_SECONDARY_PROCESS)
    except Exception:
        pass

    # Manejo de descargas (PDF, Word, Excel, CSV) directo a ~/Descargas o ~/Downloads
    def on_download_started(_ctx, download):
        def on_decide_destination(dl, suggested_filename):
            dl_dir = get_downloads_dir()
            safe_name = os.path.basename(suggested_filename or "documento_portal_medico.pdf")
            target = dl_dir / safe_name
            stem = target.stem
            suffix = target.suffix
            counter = 1
            while target.exists():
                target = dl_dir / f"{stem}_{counter}{suffix}"
                counter += 1
            dl.set_destination(target.as_uri())
            return True

        def on_finished(dl):
            dest = dl.get_destination() or ""
            fname = os.path.basename(dest.replace("file://", ""))
            notify_user("Descarga completada", f"Guardado en Descargas: {fname}")

        download.connect("decide-destination", on_decide_destination)
        download.connect("finished", on_finished)

    context.connect("download-started", on_download_started)

    # Ajustes del motor WebKit orientados a estabilidad y mínimo consumo de RAM
    settings = WebKit2.Settings()
    settings.set_enable_javascript(True)
    settings.set_enable_html5_local_storage(True)
    settings.set_enable_html5_database(True)
    settings.set_javascript_can_open_windows_automatically(True)
    settings.set_enable_smooth_scrolling(False)
    settings.set_enable_webgl(False)
    settings.set_enable_developer_extras(False)
    settings.set_enable_page_cache(False)
    try:
        settings.set_hardware_acceleration_policy(WebKit2.HardwareAccelerationPolicy.NEVER)
    except Exception:
        pass

    webview = WebKit2.WebView.new_with_context(context)
    webview.set_settings(settings)

    # Ventana principal GTK3
    window = Gtk.Window(title=APP_TITLE)
    window.set_default_size(1024, 680)
    window.set_position(Gtk.WindowPosition.CENTER)

    icon_path = get_icon_path()
    if icon_path.is_file():
        try:
            window.set_icon_from_file(str(icon_path))
        except Exception:
            pass

    # Abrir enlaces externos (_blank) en el navegador del sistema sin abrir otra ventana WebKit
    def on_create(_view, nav_action):
        req = nav_action.get_request()
        target_uri = req.get_uri() if req else ""
        if target_uri and not target_uri.startswith(url.rsplit("/", 1)[0]):
            open_external_url(target_uri)
        elif target_uri:
            webview.load_uri(target_uri)
        return None

    webview.connect("create", on_create)

    # Soporte nativo de impresión (window.print)
    def on_print(_view, print_op):
        print_op.run_dialog(window)
        return True

    webview.connect("print", on_print)

    # Atajos de teclado: F11 pantalla completa, Ctrl+R recargar
    is_fullscreen = [False]

    def on_key_press(_win, event):
        if event.keyval == Gdk.KEY_F11:
            if is_fullscreen[0]:
                window.unfullscreen()
                is_fullscreen[0] = False
            else:
                window.fullscreen()
                is_fullscreen[0] = True
            return True
        if (event.state & Gdk.ModifierType.CONTROL_MASK) and event.keyval in (Gdk.KEY_r, Gdk.KEY_R):
            webview.reload_bypass_cache()
            return True
        return False

    window.connect("key-press-event", on_key_press)

    def on_destroy(_win):
        try:
            server.shutdown()
        except Exception:
            pass
        Gtk.main_quit()

    window.connect("destroy", on_destroy)

    window.add(webview)
    webview.load_uri(url)
    window.show_all()

    # Maximizar suavemente en pantallas pequeñas (ej. netbooks 1024x600 / 1366x768)
    try:
        screen = window.get_screen()
        if screen and (screen.get_width() <= 1366 or screen.get_height() <= 768):
            GLib.idle_add(window.maximize)
    except Exception:
        pass

    Gtk.main()


def main():
    app_dir = get_app_dir()
    if not (app_dir / "index.html").is_file():
        print(f"Error: No se encontró index.html en {app_dir}", file=sys.stderr)
        sys.exit(1)

    server, port = start_local_server(app_dir)
    url = f"http://127.0.0.1:{port}/"

    try:
        launch_gtk_webkit(url, server)
    except Exception as exc:
        print(f"No se pudo iniciar GTK3/WebKit2GTK ({exc}). Usando modo respaldo...")
        launch_browser_fallback(url, server)


if __name__ == "__main__":
    main()
