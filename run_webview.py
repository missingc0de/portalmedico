# -*- coding: utf-8 -*-
import os
import sys
import time
import json
import ssl
import socket
import threading
import urllib.request
import subprocess
from http.server import SimpleHTTPRequestHandler
from socketserver import ThreadingTCPServer
import webview
from ne3_streamer import otoscope_service

APP_VERSION = "1.6.3"
UPDATE_URL = "https://raw.githubusercontent.com/missingc0de/portalmedico/main/latest.yml"

def check_webview2_runtime():
    """
    Check if Microsoft Edge WebView2 Runtime is installed on the system.
    Returns True if available, False otherwise.
    Shows a user-friendly error dialog if missing.
    """
    try:
        import winreg
        # Check both HKLM and HKCU for WebView2 Runtime
        paths = [
            (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"),
            (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"),
            (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"),
        ]
        for hive, path in paths:
            try:
                key = winreg.OpenKey(hive, path)
                winreg.CloseKey(key)
                return True  # Found WebView2 Runtime
            except (FileNotFoundError, OSError):
                continue
        # Not found in registry
        return False
    except Exception:
        # If winreg check fails, assume it's present and let pywebview handle it
        return True

def prompt_install_webview2():
    """Show a dialog asking the user to install WebView2 Runtime."""
    try:
        import ctypes
        result = ctypes.windll.user32.MessageBoxW(
            0,
            "PORTAL MÉDICO requiere Microsoft Edge WebView2 Runtime, que no está instalado en este equipo.\n\n"
            "¿Desea abrir la página de descarga para instalarlo?\n\n"
            "Después de instalarlo, reinicie PORTAL MÉDICO.",
            "Componente requerido no encontrado",
            0x00000034  # MB_YESNO | MB_ICONWARNING
        )
        if result == 6:  # IDYES
            subprocess.Popen(["start", "https://go.microsoft.com/fwlink/p/?LinkId=2124703"], shell=True)
    except Exception as e:
        print(f"Error showing WebView2 install dialog: {e}")

GITHUB_REPO = "missingc0de/portalmedico"


def get_safe_ssl_context():
    try:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        return ctx
    except Exception:
        return ssl._create_unverified_context()

class ReusableTCPServer(ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 128

def is_newer_version(latest: str, current: str) -> bool:
    try:
        l = [int(x) for x in latest.replace('v', '').split('.') if x.isdigit()]
        c = [int(x) for x in current.replace('v', '').split('.') if x.isdigit()]
        for i in range(max(len(l), len(c))):
            l_num = l[i] if i < len(l) else 0
            c_num = c[i] if i < len(c) else 0
            if l_num > c_num:
                return True
            if l_num < c_num:
                return False
        return False
    except Exception:
        return latest != current

import ctypes
from ctypes import wintypes

# Global reference to prevent GC of Win32 WndProc hook
_WNDPROC_REF = None
_ORIG_WNDPROC = None
_IS_FULLSCREEN = False

def setup_native_windows_frameless(window):
    """
    Configures a Win32 frameless window with WS_THICKFRAME | WS_MAXIMIZEBOX | WS_MINIMIZEBOX
    and intercepts WM_NCCALCSIZE so the window has:
      - Zero native black titlebar (continuous custom header)
      - Full Windows 11 Snap Layouts (top-edge drag bar) & Aero Snap (left/right/corners)
      - Native maximize that strictly respects the taskbar (rcWork)
      - Native edge resizing and Windows 11 rounded corners + shadow
    """
    try:
        native_form = getattr(window, 'native', None)
        if native_form is None:
            return
        hwnd = int(native_form.Handle.ToInt64())
        if not hwnd:
            return

        user32 = ctypes.windll.user32
        dwmapi = ctypes.windll.dwmapi

        GWL_STYLE = -16
        GWLP_WNDPROC = -4
        WS_CAPTION = 0x00C00000
        WS_THICKFRAME = 0x00040000
        WS_MINIMIZEBOX = 0x00020000
        WS_MAXIMIZEBOX = 0x00010000
        WS_SYSMENU = 0x00080000
        SWP_NOMOVE = 0x0002
        SWP_NOSIZE = 0x0001
        SWP_NOZORDER = 0x0004
        SWP_FRAMECHANGED = 0x0020
        WM_SIZE = 0x0005
        WM_NCCALCSIZE = 0x0083
        WM_GETMINMAXINFO = 0x0024
        MONITOR_DEFAULTTONEAREST = 2
        DWMWA_WINDOW_CORNER_PREFERENCE = 33
        DWMWCP_DONOTROUND = 1
        DWMWCP_ROUND = 2

        LRESULT = ctypes.c_ssize_t
        WPARAM = ctypes.c_size_t
        LPARAM = ctypes.c_ssize_t

        user32.GetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int]
        user32.GetWindowLongPtrW.restype = ctypes.c_ssize_t
        user32.SetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_ssize_t]
        user32.SetWindowLongPtrW.restype = ctypes.c_ssize_t
        user32.CallWindowProcW.argtypes = [ctypes.c_void_p, wintypes.HWND, wintypes.UINT, WPARAM, LPARAM]
        user32.CallWindowProcW.restype = LRESULT
        user32.IsZoomed.argtypes = [wintypes.HWND]
        user32.IsZoomed.restype = wintypes.BOOL

        class MONITORINFO(ctypes.Structure):
            _fields_ = [
                ("cbSize", wintypes.DWORD),
                ("rcMonitor", wintypes.RECT),
                ("rcWork", wintypes.RECT),
                ("dwFlags", wintypes.DWORD),
            ]

        class NCCALCSIZE_PARAMS(ctypes.Structure):
            _fields_ = [
                ("rgrc", wintypes.RECT * 3),
                ("lppos", ctypes.c_void_p),
            ]

        class MARGINS(ctypes.Structure):
            _fields_ = [
                ("cxLeftWidth", ctypes.c_int),
                ("cxRightWidth", ctypes.c_int),
                ("cyTopHeight", ctypes.c_int),
                ("cyBottomHeight", ctypes.c_int),
            ]

        # 1. Restore native resize/snap/maximize window styles while keeping frameless via WM_NCCALCSIZE
        style = user32.GetWindowLongPtrW(hwnd, GWL_STYLE)
        style |= (WS_THICKFRAME | WS_MAXIMIZEBOX | WS_MINIMIZEBOX | WS_SYSMENU | WS_CAPTION)
        user32.SetWindowLongPtrW(hwnd, GWL_STYLE, style)

        # 2. Subclass WndProc to remove non-client titlebar while preserving native snap & taskbar-safe maximize
        WNDPROC = ctypes.WINFUNCTYPE(LRESULT, wintypes.HWND, wintypes.UINT, WPARAM, LPARAM)
        last_corner_pref = [None]

        def apply_corner_style(h):
            try:
                want = DWMWCP_DONOTROUND if (_IS_FULLSCREEN or user32.IsZoomed(h)) else DWMWCP_ROUND
                if last_corner_pref[0] != want:
                    pref = ctypes.c_int(want)
                    dwmapi.DwmSetWindowAttribute(h, DWMWA_WINDOW_CORNER_PREFERENCE, ctypes.byref(pref), ctypes.sizeof(pref))
                    last_corner_pref[0] = want
            except Exception:
                pass

        def custom_wndproc(h, msg, wp, lp):
            WM_NCHITTEST = 0x0084
            HTTOP = 12
            HTTOPLEFT = 13
            HTTOPRIGHT = 14
            HTLEFT = 10
            HTRIGHT = 11
            HTBOTTOM = 15
            HTBOTTOMLEFT = 16
            HTBOTTOMRIGHT = 17

            if msg == WM_SIZE:
                apply_corner_style(h)
            elif msg == WM_NCCALCSIZE and wp != 0:
                apply_corner_style(h)
                params = ctypes.cast(lp, ctypes.POINTER(NCCALCSIZE_PARAMS)).contents
                if _IS_FULLSCREEN:
                    hmon = user32.MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST)
                    mi = MONITORINFO()
                    mi.cbSize = ctypes.sizeof(MONITORINFO)
                    if user32.GetMonitorInfoW(hmon, ctypes.byref(mi)):
                        params.rgrc[0].left = mi.rcMonitor.left
                        params.rgrc[0].top = mi.rcMonitor.top
                        params.rgrc[0].right = mi.rcMonitor.right
                        params.rgrc[0].bottom = mi.rcMonitor.bottom
                    return 0
                if user32.IsZoomed(h):
                    hmon = user32.MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST)
                    mi = MONITORINFO()
                    mi.cbSize = ctypes.sizeof(MONITORINFO)
                    if user32.GetMonitorInfoW(hmon, ctypes.byref(mi)):
                        params.rgrc[0].left = mi.rcWork.left
                        params.rgrc[0].top = mi.rcWork.top
                        params.rgrc[0].right = mi.rcWork.right
                        params.rgrc[0].bottom = mi.rcWork.bottom
                    return 0
                else:
                    # Keep native invisible Windows 11 resize borders on left/right/bottom
                    # while removing ONLY the top native titlebar!
                    orig_top = params.rgrc[0].top
                    res = user32.CallWindowProcW(_ORIG_WNDPROC, h, msg, wp, lp)
                    params.rgrc[0].top = orig_top
                    return res
            elif msg == WM_NCHITTEST and not _IS_FULLSCREEN and not user32.IsZoomed(h):
                res = user32.CallWindowProcW(_ORIG_WNDPROC, h, msg, wp, lp)
                if res != 1:  # Not HTCLIENT (already handled by native borders)
                    return res
                x = ctypes.c_short(lp & 0xFFFF).value
                y = ctypes.c_short((lp >> 16) & 0xFFFF).value
                rect = wintypes.RECT()
                if user32.GetWindowRect(h, ctypes.byref(rect)):
                    border = 7
                    on_left = x < rect.left + border
                    on_right = x >= rect.right - border
                    on_top = y < rect.top + border
                    on_bottom = y >= rect.bottom - border
                    if on_top and on_left:
                        return HTTOPLEFT
                    if on_top and on_right:
                        return HTTOPRIGHT
                    if on_bottom and on_left:
                        return HTBOTTOMLEFT
                    if on_bottom and on_right:
                        return HTBOTTOMRIGHT
                    if on_top:
                        return HTTOP
                    if on_bottom:
                        return HTBOTTOM
                    if on_left:
                        return HTLEFT
                    if on_right:
                        return HTRIGHT
                return res
            return user32.CallWindowProcW(_ORIG_WNDPROC, h, msg, wp, lp)

        global _WNDPROC_REF, _ORIG_WNDPROC
        _WNDPROC_REF = WNDPROC(custom_wndproc)
        _ORIG_WNDPROC = user32.SetWindowLongPtrW(hwnd, GWLP_WNDPROC, ctypes.cast(_WNDPROC_REF, ctypes.c_void_p).value)

        # 3. Enable subtle DWM shadow & dynamic Windows 11 corners (rounded when windowed, square when maximized)
        try:
            margins = MARGINS(0, 0, 1, 0)
            dwmapi.DwmExtendFrameIntoClientArea(hwnd, ctypes.byref(margins))
            apply_corner_style(hwnd)
        except Exception:
            pass

        # 4. Trigger WM_NCCALCSIZE immediately
        user32.SetWindowPos(hwnd, 0, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_FRAMECHANGED)
    except Exception as e:
        print("Notice: setup_native_windows_frameless failed:", e)


class Api:
    def __init__(self):
        self._window = None
        self._is_maximized = False
        self._restore_bounds = None
        self._active_toasts = []

    def set_window(self, window):
        self._window = window

    def _get_hwnd(self):
        try:
            native_form = getattr(self._window, 'native', None)
            if native_form is not None:
                return int(native_form.Handle.ToInt64())
        except Exception:
            pass
        return 0

    def _run_on_ui_thread(self, fn):
        native_form = getattr(self._window, 'native', None)
        if native_form is None:
            fn()
            return
        try:
            import System
            if native_form.InvokeRequired:
                native_form.BeginInvoke(System.Action(fn))
            else:
                fn()
        except Exception:
            fn()

    def start_window_drag(self):
        """Initiates a true Win32 native titlebar drag on the UI thread so moving & Windows 11 Snap Layouts work."""
        try:
            hwnd = self._get_hwnd()
            if hwnd:
                def _do_drag():
                    user32 = ctypes.windll.user32
                    WM_NCLBUTTONDOWN = 0x00A1
                    HTCAPTION = 2
                    pt = wintypes.POINT()
                    user32.GetCursorPos(ctypes.byref(pt))
                    lparam = (pt.y << 16) | (pt.x & 0xFFFF)
                    user32.ReleaseCapture()
                    user32.SendMessageW(hwnd, WM_NCLBUTTONDOWN, HTCAPTION, lparam)
                self._run_on_ui_thread(_do_drag)
                return {"success": True}
            return {"success": False}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def start_window_resize(self, edge: str):
        """Initiates native Win32 border resize from the UI thread."""
        try:
            hwnd = self._get_hwnd()
            edge_map = {
                'left': 10, 'right': 11, 'top': 12,
                'top-left': 13, 'top-right': 14, 'bottom': 15,
                'bottom-left': 16, 'bottom-right': 17
            }
            ht = edge_map.get(edge, 0)
            if hwnd and ht:
                def _do_resize():
                    user32 = ctypes.windll.user32
                    if user32.IsZoomed(hwnd):
                        return
                    WM_NCLBUTTONDOWN = 0x00A1
                    pt = wintypes.POINT()
                    user32.GetCursorPos(ctypes.byref(pt))
                    lparam = (pt.y << 16) | (pt.x & 0xFFFF)
                    user32.ReleaseCapture()
                    user32.SendMessageW(hwnd, WM_NCLBUTTONDOWN, ht, lparam)
                self._run_on_ui_thread(_do_resize)
                return {"success": True}
            return {"success": False}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def minimize_window(self):
        try:
            hwnd = self._get_hwnd()
            if hwnd:
                ctypes.windll.user32.ShowWindow(hwnd, 6)  # SW_MINIMIZE
            elif self._window:
                self._window.minimize()
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def toggle_maximize_window(self):
        try:
            hwnd = self._get_hwnd()
            if hwnd:
                user32 = ctypes.windll.user32
                if user32.IsZoomed(hwnd):
                    user32.ShowWindow(hwnd, 9)  # SW_RESTORE
                    self._is_maximized = False
                else:
                    user32.ShowWindow(hwnd, 3)  # SW_MAXIMIZE (clamped to rcWork via WM_NCCALCSIZE)
                    self._is_maximized = True
                return {"success": True, "maximized": self._is_maximized}

            if self._window:
                if self._is_maximized:
                    self._window.restore()
                    self._is_maximized = False
                else:
                    self._window.maximize()
                    self._is_maximized = True
            return {"success": True, "maximized": self._is_maximized}
        except Exception as e:
            return {"success": False, "error": str(e), "maximized": self._is_maximized}

    def toggle_fullscreen_window(self):
        """Toggles true borderless fullscreen (covering the taskbar) on F11."""
        global _IS_FULLSCREEN
        try:
            hwnd = self._get_hwnd()
            if not hwnd:
                return {"success": False}

            def _do_toggle():
                global _IS_FULLSCREEN
                user32 = ctypes.windll.user32
                MONITOR_DEFAULTTONEAREST = 2
                SWP_FRAMECHANGED = 0x0020
                SWP_SHOWWINDOW = 0x0040
                SWP_NOZORDER = 0x0004

                class MONITORINFO(ctypes.Structure):
                    _fields_ = [
                        ("cbSize", wintypes.DWORD),
                        ("rcMonitor", wintypes.RECT),
                        ("rcWork", wintypes.RECT),
                        ("dwFlags", wintypes.DWORD),
                    ]

                if not _IS_FULLSCREEN:
                    was_zoomed = bool(user32.IsZoomed(hwnd))
                    rect = wintypes.RECT()
                    user32.GetWindowRect(hwnd, ctypes.byref(rect))
                    self._restore_bounds = (was_zoomed, rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top)
                    _IS_FULLSCREEN = True
                    if was_zoomed:
                        user32.ShowWindow(hwnd, 9)  # SW_RESTORE first so SetWindowPos covers full monitor
                    hmon = user32.MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST)
                    mi = MONITORINFO()
                    mi.cbSize = ctypes.sizeof(MONITORINFO)
                    if user32.GetMonitorInfoW(hmon, ctypes.byref(mi)):
                        user32.SetWindowPos(
                            hwnd, 0,
                            mi.rcMonitor.left, mi.rcMonitor.top,
                            mi.rcMonitor.right - mi.rcMonitor.left,
                            mi.rcMonitor.bottom - mi.rcMonitor.top,
                            SWP_FRAMECHANGED | SWP_SHOWWINDOW
                        )
                else:
                    _IS_FULLSCREEN = False
                    if self._restore_bounds:
                        was_zoomed, x, y, w, h = self._restore_bounds
                        if was_zoomed:
                            user32.ShowWindow(hwnd, 3)  # SW_MAXIMIZE
                        else:
                            user32.SetWindowPos(hwnd, 0, x, y, w, h, SWP_NOZORDER | SWP_FRAMECHANGED | SWP_SHOWWINDOW)
                    else:
                        user32.ShowWindow(hwnd, 9)

            self._run_on_ui_thread(_do_toggle)
            return {"success": True, "fullscreen": not _IS_FULLSCREEN}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def is_window_maximized(self):
        try:
            hwnd = self._get_hwnd()
            if hwnd:
                self._is_maximized = bool(ctypes.windll.user32.IsZoomed(hwnd))
        except Exception:
            pass
        return {"maximized": self._is_maximized}

    def show_login_toast(self, full_name: str, avatar_url: str = ""):
        """
        Displays a native Windows always-on-top MSN-style floating notification toast
        over the desktop and any other open application, without stealing focus.
        """
        try:
            name_clean = (full_name or "Usuario").strip()
            url_clean = (avatar_url or "").strip()

            def _fetch_and_show():
                avatar_bytes = None
                if url_clean:
                    try:
                        if url_clean.startswith("data:image") and "," in url_clean:
                            import base64
                            avatar_bytes = base64.b64decode(url_clean.split(",", 1)[1])
                        elif url_clean.startswith("http://") or url_clean.startswith("https://"):
                            req = urllib.request.Request(
                                url_clean,
                                headers={"User-Agent": "Mozilla/5.0 PortalMedico"}
                            )
                            with urllib.request.urlopen(req, timeout=2.5, context=get_safe_ssl_context()) as resp:
                                avatar_bytes = resp.read()
                    except Exception:
                        avatar_bytes = None

                self._run_on_ui_thread(lambda: self._create_winforms_login_toast(name_clean, avatar_bytes))

            threading.Thread(target=_fetch_and_show, daemon=True).start()
            return {"success": True}
        except Exception as e:
            print("show_login_toast error:", e)
            return {"success": False, "error": str(e)}

    def _create_winforms_login_toast(self, full_name: str, avatar_bytes=None):
        """Creates and animates a WinForms TopMost non-activating MSN toast on the UI thread."""
        try:
            import clr
            clr.AddReference("System.Windows.Forms")
            clr.AddReference("System.Drawing")
            import System
            from System.Windows.Forms import (
                Form, FormBorderStyle, FormStartPosition, Screen, Timer as WinTimer, Cursors
            )
            from System.Drawing import (
                Color, Size, Point, Rectangle, RectangleF, Font, FontStyle,
                SolidBrush, Pen, Image, StringFormat, StringAlignment
            )
            from System.Drawing.Drawing2D import (
                LinearGradientBrush, LinearGradientMode, SmoothingMode,
                InterpolationMode, GraphicsPath
            )
            from System.Drawing.Text import TextRenderingHint

            TOAST_W = 328
            TOAST_H = 72
            MARGIN_RIGHT = 16
            MARGIN_BOTTOM = 16
            GAP = 10

            # Find lowest free vertical slot
            used_slots = set(slot for slot, _ in self._active_toasts)
            slot_idx = 0
            while slot_idx in used_slots:
                slot_idx += 1

            work_area = Screen.PrimaryScreen.WorkingArea
            target_x = int(work_area.Right - TOAST_W - MARGIN_RIGHT)
            target_y = int(work_area.Bottom - TOAST_H - MARGIN_BOTTOM - slot_idx * (TOAST_H + GAP))
            start_x = int(work_area.Right + 10)

            avatar_img = None
            avatar_stream = None
            if avatar_bytes:
                try:
                    avatar_stream = System.IO.MemoryStream(bytes(avatar_bytes))
                    avatar_img = Image.FromStream(avatar_stream)
                except Exception:
                    avatar_img = None

            form = Form()
            form.FormBorderStyle = getattr(FormBorderStyle, "None")
            form.ShowInTaskbar = False
            form.TopMost = True
            form.StartPosition = FormStartPosition.Manual
            form.Size = Size(TOAST_W, TOAST_H)
            form.Location = Point(start_x, target_y)
            form.BackColor = Color.FromArgb(244, 248, 254)
            form.Opacity = 0.0
            form.Cursor = Cursors.Hand

            # Enable double buffering via reflection to prevent flicker
            try:
                prop = form.GetType().GetProperty(
                    "DoubleBuffered",
                    System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic
                )
                if prop is not None:
                    prop.SetValue(form, True, None)
            except Exception:
                pass

            # Rounded corners region
            def _make_rounded_path(rect_x, rect_y, rect_w, rect_h, radius):
                d = radius * 2
                path = GraphicsPath()
                path.AddArc(rect_x, rect_y, d, d, 180, 90)
                path.AddArc(rect_x + rect_w - d, rect_y, d, d, 270, 90)
                path.AddArc(rect_x + rect_w - d, rect_y + rect_h - d, d, d, 0, 90)
                path.AddArc(rect_x, rect_y + rect_h - d, d, d, 90, 90)
                path.CloseFigure()
                return path

            try:
                from System.Drawing import Region as DrawingRegion
                region_path = _make_rounded_path(0, 0, TOAST_W, TOAST_H, 12)
                form.Region = DrawingRegion(region_path)
            except Exception:
                pass

            def _on_paint(sender, args):
                g = args.Graphics
                g.SmoothingMode = SmoothingMode.AntiAlias
                g.InterpolationMode = InterpolationMode.HighQualityBicubic
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit

                # 1. Soft MSN blue-white gradient background
                bg_rect = Rectangle(0, 0, TOAST_W, TOAST_H)
                grad = LinearGradientBrush(
                    bg_rect,
                    Color.FromArgb(244, 248, 254),
                    Color.FromArgb(225, 238, 252),
                    LinearGradientMode.Vertical
                )
                g.FillRectangle(grad, bg_rect)
                grad.Dispose()

                # 2. Top glass sheen
                sheen_brush = SolidBrush(Color.FromArgb(115, 255, 255, 255))
                g.FillRectangle(sheen_brush, Rectangle(0, 0, TOAST_W, 14))
                sheen_brush.Dispose()

                # 3. Outer rounded border
                border_path = _make_rounded_path(1, 1, TOAST_W - 2, TOAST_H - 2, 11)
                border_pen = Pen(Color.FromArgb(148, 186, 226), 1.6)
                g.DrawPath(border_pen, border_path)
                border_pen.Dispose()
                border_path.Dispose()

                # 4. Double-bordered 46x46 avatar box
                av_x, av_y, av_s = 13, 13, 46
                outer_brush = SolidBrush(Color.FromArgb(248, 250, 252))
                outer_pen = Pen(Color.FromArgb(178, 204, 231), 1.4)
                g.FillRectangle(outer_brush, Rectangle(av_x, av_y, av_s, av_s))
                g.DrawRectangle(outer_pen, Rectangle(av_x, av_y, av_s, av_s))
                outer_brush.Dispose()
                outer_pen.Dispose()

                inner_x, inner_y, inner_s = av_x + 3, av_y + 3, av_s - 6
                white_brush = SolidBrush(Color.White)
                g.FillRectangle(white_brush, Rectangle(inner_x, inner_y, inner_s, inner_s))
                white_brush.Dispose()

                if avatar_img is not None:
                    try:
                        # Center-crop to square
                        iw = float(avatar_img.Width)
                        ih = float(avatar_img.Height)
                        side = min(iw, ih)
                        sx = (iw - side) / 2.0
                        sy = (ih - side) / 2.0
                        src_rect = RectangleF(sx, sy, side, side)
                        dst_rect = RectangleF(float(inner_x), float(inner_y), float(inner_s), float(inner_s))
                        g.DrawImage(avatar_img, dst_rect, src_rect, System.Drawing.GraphicsUnit.Pixel)
                    except Exception:
                        pass
                else:
                    # Iconic green MSN silhouette
                    green_brush = SolidBrush(Color.FromArgb(46, 204, 113))
                    g.FillEllipse(green_brush, inner_x + 11, inner_y + 6, 18, 18)
                    g.FillPie(green_brush, inner_x + 5, inner_y + 24, 30, 24, 180, 180)
                    green_brush.Dispose()

                inner_pen = Pen(Color.FromArgb(208, 225, 242), 1.0)
                g.DrawRectangle(inner_pen, Rectangle(inner_x, inner_y, inner_s, inner_s))
                inner_pen.Dispose()

                # 5. Bold MSN text
                text_brush = SolidBrush(Color.FromArgb(15, 59, 140))
                font_bold = Font("Segoe UI", 9.5, FontStyle.Bold)
                sf = StringFormat()
                sf.Alignment = StringAlignment.Near
                sf.LineAlignment = StringAlignment.Center

                msg = f"{full_name.upper()} acaba de\niniciar sesión."
                text_rect = RectangleF(float(av_x + av_s + 12), 6.0, float(TOAST_W - (av_x + av_s + 24)), float(TOAST_H - 12))
                g.DrawString(msg, font_bold, text_brush, text_rect, sf)

                sf.Dispose()
                font_bold.Dispose()
                text_brush.Dispose()

            form.Paint += _on_paint

            # Register active toast entry
            entry = (slot_idx, form)
            self._active_toasts.append(entry)

            # Force Win32 WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TOPMOST and show WITHOUT activating
            hwnd_toast = int(form.Handle.ToInt64())
            user32 = ctypes.windll.user32
            GWL_EXSTYLE = -20
            WS_EX_TOPMOST = 0x00000008
            WS_EX_TOOLWINDOW = 0x00000080
            WS_EX_NOACTIVATE = 0x08000000
            SW_SHOWNOACTIVATE = 4
            HWND_TOPMOST = -1
            SWP_NOACTIVATE = 0x0010
            SWP_SHOWWINDOW = 0x0040

            try:
                ex_style = user32.GetWindowLongPtrW(hwnd_toast, GWL_EXSTYLE)
                user32.SetWindowLongPtrW(hwnd_toast, GWL_EXSTYLE, ex_style | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE)
            except Exception:
                pass

            try:
                dwmapi = ctypes.windll.dwmapi
                pref = ctypes.c_int(2)  # DWMWCP_ROUND
                dwmapi.DwmSetWindowAttribute(hwnd_toast, 33, ctypes.byref(pref), ctypes.sizeof(pref))
            except Exception:
                pass

            user32.ShowWindow(hwnd_toast, SW_SHOWNOACTIVATE)
            user32.SetWindowPos(
                hwnd_toast, HWND_TOPMOST, start_x, target_y, TOAST_W, TOAST_H,
                SWP_NOACTIVATE | SWP_SHOWWINDOW
            )

            # Animation state machine
            state = {"phase": "in", "tick": 0}
            timer = WinTimer()
            timer.Interval = 16  # ~60fps

            def _cleanup():
                try:
                    timer.Stop()
                    timer.Dispose()
                except Exception:
                    pass
                try:
                    if entry in self._active_toasts:
                        self._active_toasts.remove(entry)
                except Exception:
                    pass
                try:
                    form.Close()
                    form.Dispose()
                except Exception:
                    pass
                try:
                    if avatar_img is not None:
                        avatar_img.Dispose()
                    if avatar_stream is not None:
                        avatar_stream.Dispose()
                except Exception:
                    pass

            def _on_click(sender, args):
                if state["phase"] != "out":
                    state["phase"] = "out"
                    state["tick"] = 0

            form.Click += _on_click

            def _on_tick(sender, args):
                try:
                    state["tick"] += 1
                    phase = state["phase"]
                    if phase == "in":
                        t = min(1.0, state["tick"] / 15.0)
                        ease = 1.0 - (1.0 - t) ** 3
                        cur_x = int(start_x + (target_x - start_x) * ease)
                        form.Opacity = 0.98 * ease
                        user32.SetWindowPos(
                            hwnd_toast, HWND_TOPMOST, cur_x, target_y, TOAST_W, TOAST_H,
                            SWP_NOACTIVATE
                        )
                        if t >= 1.0:
                            state["phase"] = "hold"
                            state["tick"] = 0
                    elif phase == "hold":
                        # Stay visible ~4.2 seconds (262 ticks @ 16ms)
                        if state["tick"] >= 262:
                            state["phase"] = "out"
                            state["tick"] = 0
                    elif phase == "out":
                        t = min(1.0, state["tick"] / 14.0)
                        ease = t * t
                        cur_x = int(target_x + (start_x - target_x) * ease)
                        form.Opacity = max(0.0, 0.98 * (1.0 - ease))
                        user32.SetWindowPos(
                            hwnd_toast, HWND_TOPMOST, cur_x, target_y, TOAST_W, TOAST_H,
                            SWP_NOACTIVATE
                        )
                        if t >= 1.0:
                            _cleanup()
                except Exception:
                    _cleanup()

            timer.Tick += _on_tick
            timer.Start()
        except Exception as e:
            print("_create_winforms_login_toast error:", e)

    def close_window(self):
        return self.quit_app()

    def get_version(self):
        return APP_VERSION

    def check_updates(self):
        try:
            url = f"https://api.github.com/repos/{GITHUB_REPO}/releases/latest"
            req = urllib.request.Request(url, headers={"User-Agent": "PortalMedico-Updater"})
            ssl_ctx = get_safe_ssl_context()
            with urllib.request.urlopen(req, timeout=12, context=ssl_ctx) as resp:
                data = json.loads(resp.read().decode('utf-8'))
                latest_tag = data.get("tag_name", "").lstrip('v')
                body = data.get("body", "")
                assets = data.get("assets", [])
                
                download_url = ""
                for asset in assets:
                    name = asset.get("name", "")
                    if "Setup" in name and name.lower().endswith(".exe"):
                        download_url = asset.get("browser_download_url", "")
                        break

                if not download_url:
                    for asset in assets:
                        name = asset.get("name", "")
                        if name.lower().endswith(".exe"):
                            download_url = asset.get("browser_download_url", "")
                            break

                has_update = is_newer_version(latest_tag, APP_VERSION)

                return {
                    "hasUpdate": has_update,
                    "latestVersion": latest_tag,
                    "currentVersion": APP_VERSION,
                    "releaseNotes": body,
                    "downloadUrl": download_url
                }
        except Exception as e:
            print("Error checking updates:", e)
            return {"hasUpdate": False, "error": str(e), "currentVersion": APP_VERSION}

    def install_update(self, download_url):
        if not download_url:
            return {"success": False, "error": "No download URL provided"}
        try:
            temp_dir = os.environ.get("TEMP", os.path.expanduser("~"))
            installer_path = os.path.join(temp_dir, "PortalMedico_Update.exe")
            
            print(f"Downloading update from {download_url} to {installer_path}...")
            req = urllib.request.Request(download_url, headers={"User-Agent": "PortalMedico-Updater"})
            ssl_ctx = get_safe_ssl_context()
            with urllib.request.urlopen(req, timeout=120, context=ssl_ctx) as resp, open(installer_path, "wb") as f:
                f.write(resp.read())
            
            print("Launching update installer...")
            subprocess.Popen([installer_path], shell=True)
            if self._window:
                self._window.destroy()
            return {"success": True}
        except Exception as e:
            print("Error installing update:", e)
            return {"success": False, "error": str(e)}

    def quit_app(self):
        if self._window:
            self._window.destroy()
        else:
            sys.exit(0)

    def save_and_open_pdf(self, base64_data, filename="documento.pdf"):
        try:
            import base64, os
            if not base64_data:
                return {"success": False, "error": "No base64 data provided"}
            if base64_data.startswith("data:"):
                base64_data = base64_data.split(",", 1)[1]
            raw_bytes = base64.b64decode(base64_data)
            
            desktop_dir = os.path.join(os.path.expanduser("~"), "Desktop")
            if not os.path.exists(desktop_dir):
                desktop_dir = os.environ.get("TEMP", os.path.expanduser("~"))
                
            safe_name = "".join(c for c in filename if c.isalnum() or c in "._- ")
            if not safe_name.lower().endswith(".pdf"):
                safe_name += ".pdf"
                
            filepath = os.path.join(desktop_dir, safe_name)
            
            with open(filepath, "wb") as f:
                f.write(raw_bytes)
                
            print(f"Saved PDF to Desktop and opening: {filepath} ({len(raw_bytes)} bytes)")
            os.startfile(filepath)
            return {"success": True, "path": filepath}
        except Exception as e:
            print("Error saving/opening PDF:", e)
            return {"success": False, "error": str(e)}

    def open_external_url(self, url):
        try:
            import webbrowser
            webbrowser.open(url)
            return {"success": True}
        except Exception as e:
            print("Error opening external URL:", e)
            return {"success": False, "error": str(e)}

    def open_pdf(self, base64_data, filename="documento.pdf"):
        return self.save_and_open_pdf(base64_data, filename)

    def save_image_dialog(self, data_url, filename="otoscopia.png"):
        try:
            import base64
            if not data_url:
                return {"success": False, "error": "No data"}
            if "," in data_url:
                data_url = data_url.split(",", 1)[1]
            raw_bytes = base64.b64decode(data_url)
            
            chosen_path = None
            if self._window:
                try:
                    res = self._window.create_file_dialog(
                        webview.SAVE_DIALOG,
                        save_filename=filename,
                        file_types=('Imagen Médica PNG (*.png)', 'Todos los archivos (*.*)')
                    )
                    if res:
                        if isinstance(res, (list, tuple)) and len(res) > 0:
                            chosen_path = res[0]
                        elif isinstance(res, str):
                            chosen_path = res
                    else:
                        # User clicked Cancel
                        return {"success": False, "cancelled": True}
                except Exception as e:
                    print(f"Error with create_file_dialog: {e}")

            if not chosen_path:
                try:
                    import tkinter as tk
                    from tkinter import filedialog
                    root = tk.Tk()
                    root.withdraw()
                    root.attributes('-topmost', True)
                    chosen_path = filedialog.asksaveasfilename(
                        initialfile=filename,
                        defaultextension=".png",
                        filetypes=[("Imagen Médica PNG", "*.png"), ("Todos los archivos", "*.*")]
                    )
                    root.destroy()
                except Exception:
                    pass

            if not chosen_path:
                return {"success": False, "cancelled": True}

            with open(chosen_path, "wb") as f:
                f.write(raw_bytes)

            print(f"Image successfully saved to: {chosen_path}")
            return {"success": True, "path": chosen_path}
        except Exception as e:
            print("Error in save_image_dialog:", e)
            return {"success": False, "error": str(e)}

    def save_received_file(self, filename, data_base64="", is_text=False, text_content=""):
        try:
            import base64, os
            downloads_dir = os.path.join(os.path.expanduser("~"), "Downloads")
            target_dir = os.path.join(downloads_dir, "Recibidos desde PORTAL MÉDICO")
            if not os.path.exists(target_dir):
                os.makedirs(target_dir, exist_ok=True)
            safe_name = "".join(c for c in (filename or "archivo") if c not in '<>:"/\\|?*').strip() or "archivo"
            base, ext = os.path.splitext(safe_name)
            full_path = os.path.join(target_dir, safe_name)
            counter = 1
            while os.path.exists(full_path):
                full_path = os.path.join(target_dir, f"{base}_{counter}{ext}")
                counter += 1
            if is_text and text_content:
                with open(full_path, "w", encoding="utf-8") as f:
                    f.write(text_content)
            elif data_base64:
                if data_base64.startswith("data:"):
                    data_base64 = data_base64.split(",", 1)[1]
                raw_bytes = base64.b64decode(data_base64)
                with open(full_path, "wb") as f:
                    f.write(raw_bytes)
            print(f"Saved received file to: {full_path}")
            return {"success": True, "path": full_path}
        except Exception as e:
            print("Error saving received file in pywebview:", e)
            return {"success": False, "error": str(e)}

def get_dist_path():
    if getattr(sys, 'frozen', False):
        base_path = getattr(sys, '_MEIPASS', os.path.dirname(sys.executable))
    else:
        base_path = os.path.dirname(os.path.abspath(__file__))
    return os.path.join(base_path, 'dist')

def create_handler_class(dist_directory):
    class SafeHTTPRequestHandler(SimpleHTTPRequestHandler):
        extensions_map = {
            **SimpleHTTPRequestHandler.extensions_map,
            '.js': 'application/javascript',
            '.mjs': 'application/javascript',
            '.css': 'text/css',
            '.json': 'application/json',
            '.svg': 'image/svg+xml',
            '.wasm': 'application/wasm',
        }

        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=dist_directory, **kwargs)

        def do_OPTIONS(self):
            self.send_response(200)
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', '*')
            self.end_headers()

        def do_GET(self):
            if self.path.startswith('/api/otoscopio/stream'):
                self.send_response(200)
                self.send_header('Content-Type', 'multipart/x-mixed-replace; boundary=frame')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
                self.send_header('Pragma', 'no-cache')
                self.send_header('Expires', '0')
                self.end_headers()
                
                try:
                    while True:
                        otoscope_service.new_frame_event.wait(timeout=0.5)
                        otoscope_service.new_frame_event.clear()
                        with otoscope_service.lock:
                            frame = otoscope_service.latest_jpeg
                        if frame:
                            header = b'--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ' + str(len(frame)).encode() + b'\r\n\r\n'
                            self.wfile.write(header + frame + b'\r\n')
                        else:
                            time.sleep(0.04)
                except (ConnectionResetError, BrokenPipeError, Exception):
                    return

            elif self.path.startswith('/api/otoscopio/snapshot'):
                with otoscope_service.lock:
                    frame = otoscope_service.latest_jpeg
                if not frame:
                    self.send_response(503)
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.end_headers()
                    return
                self.send_response(200)
                self.send_header('Content-Type', 'image/jpeg')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Content-Length', str(len(frame)))
                self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
                self.end_headers()
                self.wfile.write(frame)
                return

            elif self.path.startswith('/api/otoscopio/status'):
                status = json.dumps(otoscope_service.get_status()).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Content-Length', str(len(status)))
                self.end_headers()
                self.wfile.write(status)
                return

            elif self.path.startswith('/api/avis-sync'):
                state = json.dumps(otoscope_service.get_avis_state()).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
                self.send_header('Content-Length', str(len(state)))
                self.end_headers()
                self.wfile.write(state)
                return

            elif self.path.startswith('/api/avis-agenda'):
                state = json.dumps(otoscope_service.get_avis_agenda()).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
                self.send_header('Content-Length', str(len(state)))
                self.end_headers()
                self.wfile.write(state)
                return

            elif self.path.startswith('/api/avis-active-patient'):
                state = json.dumps(otoscope_service.get_avis_active_patient()).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
                self.send_header('Content-Length', str(len(state)))
                self.end_headers()
                self.wfile.write(state)
                return

            elif self.path.startswith('/api/avis-command'):
                cmds = json.dumps({"commands": otoscope_service.pop_avis_commands()}).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
                self.send_header('Content-Length', str(len(cmds)))
                self.end_headers()
                self.wfile.write(cmds)
                return

            elif self.path.startswith('/api/portal-lab-status'):
                st = json.dumps(otoscope_service.get_portal_lab_status()).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
                self.send_header('Content-Length', str(len(st)))
                self.end_headers()
                self.wfile.write(st)
                return

            elif self.path.startswith('/api/portal-lab-import'):
                items = json.dumps({"imports": otoscope_service.pop_portal_lab_imports()}).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
                self.send_header('Content-Length', str(len(items)))
                self.end_headers()
                self.wfile.write(items)
                return

            super().do_GET()

        def do_POST(self):
            if self.path.startswith('/api/avis-sync'):
                try:
                    content_len = int(self.headers.get('Content-Length', 0))
                    post_body = self.rfile.read(content_len) if content_len > 0 else b'{}'
                    body = json.loads(post_body.decode('utf-8'))
                    updated = otoscope_service.update_avis_state(body)
                    res = json.dumps({"success": True, "seq": updated["seq"], "updatedAt": updated["updatedAt"]}).encode('utf-8')
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(res)))
                    self.end_headers()
                    self.wfile.write(res)
                except Exception as e:
                    err = json.dumps({"success": False, "error": str(e)}).encode('utf-8')
                    self.send_response(400)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(err)))
                    self.end_headers()
                    self.wfile.write(err)
                return
            elif self.path.startswith('/api/avis-agenda'):
                try:
                    content_len = int(self.headers.get('Content-Length', 0))
                    post_body = self.rfile.read(content_len) if content_len > 0 else b'{}'
                    body = json.loads(post_body.decode('utf-8'))
                    updated = otoscope_service.update_avis_agenda(body)
                    res = json.dumps({"success": True, "seq": updated["seq"], "count": len(updated["patients"]), "updatedAt": updated["updatedAt"]}).encode('utf-8')
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(res)))
                    self.end_headers()
                    self.wfile.write(res)
                except Exception as e:
                    err = json.dumps({"success": False, "error": str(e)}).encode('utf-8')
                    self.send_response(400)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(err)))
                    self.end_headers()
                    self.wfile.write(err)
                return

            elif self.path.startswith('/api/avis-active-patient'):
                try:
                    content_len = int(self.headers.get('Content-Length', 0))
                    post_body = self.rfile.read(content_len) if content_len > 0 else b'{}'
                    body = json.loads(post_body.decode('utf-8'))
                    updated = otoscope_service.update_avis_active_patient(body)
                    res = json.dumps({"success": True, "seq": updated["seq"], "updatedAt": updated["updatedAt"]}).encode('utf-8')
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(res)))
                    self.end_headers()
                    self.wfile.write(res)
                except Exception as e:
                    err = json.dumps({"success": False, "error": str(e)}).encode('utf-8')
                    self.send_response(400)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(err)))
                    self.end_headers()
                    self.wfile.write(err)
                return

            elif self.path.startswith('/api/avis-command'):
                try:
                    content_len = int(self.headers.get('Content-Length', 0))
                    post_body = self.rfile.read(content_len) if content_len > 0 else b'{}'
                    body = json.loads(post_body.decode('utf-8'))
                    cmd = otoscope_service.enqueue_avis_command(body)
                    res = json.dumps({"success": True, "command": cmd}).encode('utf-8')
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(res)))
                    self.end_headers()
                    self.wfile.write(res)
                except Exception as e:
                    err = json.dumps({"success": False, "error": str(e)}).encode('utf-8')
                    self.send_response(400)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(err)))
                    self.end_headers()
                    self.wfile.write(err)
                return

            elif self.path.startswith('/api/portal-lab-status'):
                try:
                    content_len = int(self.headers.get('Content-Length', 0))
                    post_body = self.rfile.read(content_len) if content_len > 0 else b'{}'
                    body = json.loads(post_body.decode('utf-8'))
                    st = otoscope_service.update_portal_lab_status(body)
                    res = json.dumps({"success": True, "status": st}).encode('utf-8')
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(res)))
                    self.end_headers()
                    self.wfile.write(res)
                except Exception as e:
                    err = json.dumps({"success": False, "error": str(e)}).encode('utf-8')
                    self.send_response(400)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(err)))
                    self.end_headers()
                    self.wfile.write(err)
                return

            elif self.path.startswith('/api/portal-lab-import'):
                try:
                    content_len = int(self.headers.get('Content-Length', 0))
                    post_body = self.rfile.read(content_len) if content_len > 0 else b'{}'
                    body = json.loads(post_body.decode('utf-8'))
                    item = otoscope_service.enqueue_portal_lab_import(body)
                    res = json.dumps({"success": True, "item": item}).encode('utf-8')
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(res)))
                    self.end_headers()
                    self.wfile.write(res)
                except Exception as e:
                    err = json.dumps({"success": False, "error": str(e)}).encode('utf-8')
                    self.send_response(400)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(err)))
                    self.end_headers()
                    self.wfile.write(err)
                return

            if self.path.startswith('/api/otoscopio/reconnect'):
                otoscope_service.reconnect()
                res = json.dumps({"success": True}).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Content-Length', str(len(res)))
                self.end_headers()
                self.wfile.write(res)
                return
            elif self.path.startswith('/api/otoscopio/save_dialog'):
                try:
                    content_len = int(self.headers.get('Content-Length', 0))
                    post_body = self.rfile.read(content_len)
                    body = json.loads(post_body.decode('utf-8'))
                    data_url = body.get('dataUrl', '')
                    filename = body.get('filename', 'otoscopia.png')
                    
                    import base64
                    if "," in data_url:
                        data_url = data_url.split(",", 1)[1]
                    file_bytes = base64.b64decode(data_url)

                    saved_path = None
                    try:
                        import tkinter as tk
                        from tkinter import filedialog
                        root = tk.Tk()
                        root.withdraw()
                        root.attributes('-topmost', True)
                        saved_path = filedialog.asksaveasfilename(
                            initialfile=filename,
                            defaultextension=".png",
                            filetypes=[("Imagen Médica PNG", "*.png"), ("Todos los archivos", "*.*")]
                        )
                        root.destroy()
                    except Exception:
                        pass

                    if not saved_path:
                        res = json.dumps({"success": False, "cancelled": True}).encode('utf-8')
                        self.send_response(200)
                        self.send_header('Content-Type', 'application/json')
                        self.send_header('Access-Control-Allow-Origin', '*')
                        self.send_header('Content-Length', str(len(res)))
                        self.end_headers()
                        self.wfile.write(res)
                        return

                    with open(saved_path, 'wb') as f:
                        f.write(file_bytes)

                    res = json.dumps({"success": True, "path": saved_path}).encode('utf-8')
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(res)))
                    self.end_headers()
                    self.wfile.write(res)
                    return
                except Exception as e:
                    err_res = json.dumps({"success": False, "error": str(e)}).encode('utf-8')
                    self.send_response(500)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Content-Length', str(len(err_res)))
                    self.end_headers()
                    self.wfile.write(err_res)
                    return

            self.send_error(404, "Not Found")

        def end_headers(self):
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
            self.send_header('Pragma', 'no-cache')
            self.send_header('Expires', '0')
            super().end_headers()

        def log_message(self, format, *args):
            pass  # Suppress HTTP access logging
    return SafeHTTPRequestHandler

def start_server_on_free_port(dist_directory):
    # Start otoscope background receiver thread
    try:
        otoscope_service.start()
    except Exception as e:
        print(f"Notice: Could not start otoscope service: {e}")

    ports = [15432, 15433, 15434, 15435, 15436, 15437, 0]
    handler_class = create_handler_class(dist_directory)
    
    for port in ports:
        try:
            httpd = ReusableTCPServer(('127.0.0.1', port), handler_class)
            actual_port = httpd.socket.getsockname()[1]
            server_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
            server_thread.start()
            print(f"Server started on http://127.0.0.1:{actual_port}/")
            return actual_port
        except Exception as e:
            print(f"Could not bind to port {port}: {e}")
            continue

    raise RuntimeError("Could not bind local HTTP server to any port")

if __name__ == '__main__':
    # Check for WebView2 Runtime before launching - shows friendly error if missing
    if not check_webview2_runtime():
        prompt_install_webview2()
        sys.exit(1)

    dist_dir = get_dist_path()
    if not os.path.exists(dist_dir):
        print(f"Error: Directory '{dist_dir}' not found.")
        sys.exit(1)
        
    port = start_server_on_free_port(dist_dir)
    url = f'http://127.0.0.1:{port}/'
    
    api = Api()
    
    window = webview.create_window(
        'PORTAL MÉDICO',
        url,
        width=1280,
        height=820,
        min_size=(800, 600),
        resizable=True,
        frameless=True,
        easy_drag=False,
        js_api=api,
        text_select=True,
        background_color='#0284c7'
    )
    
    api.set_window(window)
    
    appdata_dir = os.environ.get('APPDATA')
    if appdata_dir:
        storage_dir = os.path.join(appdata_dir, 'PortalMedicoStorage')
    else:
        storage_dir = os.path.join(os.path.expanduser('~'), '.portalmedicostorage')
    
    os.makedirs(storage_dir, exist_ok=True)

    def _on_window_ready():
        import time
        for _ in range(40):
            native_form = getattr(window, 'native', None)
            if native_form is not None:
                try:
                    import System
                    if native_form.InvokeRequired:
                        native_form.Invoke(System.Action(lambda: setup_native_windows_frameless(window)))
                    else:
                        setup_native_windows_frameless(window)
                except Exception:
                    setup_native_windows_frameless(window)
                break
            time.sleep(0.05)

    webview.start(_on_window_ready, private_mode=False, storage_path=storage_dir)

