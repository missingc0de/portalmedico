#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Empaquetador para generar dist-linux/PortalMedico_Linux_antiX_v1.5.2.tar.gz
con permisos ejecutables POSIX (0755) y saltos de línea Unix (LF) desde Windows o Linux.
"""

import io
import os
import tarfile
from pathlib import Path

APP_VERSION = "1.5.2"
ROOT_DIR = Path(__file__).resolve().parent.parent
LINUX_SRC = ROOT_DIR / "linux-antix"
DIST_WEB = ROOT_DIR / "dist"
OUT_DIR = ROOT_DIR / "dist-linux"
PKG_NAME = f"PortalMedico_Linux_antiX_v{APP_VERSION}"
OUT_TAR = OUT_DIR / f"{PKG_NAME}.tar.gz"


def ensure_png_icon() -> Path:
    png_path = LINUX_SRC / "portalmedico.png"
    ico_path = ROOT_DIR / "portalmedico.ico"
    if not png_path.is_file() and ico_path.is_file():
        try:
            from PIL import Image
            with Image.open(ico_path) as im:
                im.convert("RGBA").save(png_path, "PNG")
        except Exception as e:
            print(f"Aviso: no se pudo convertir portalmedico.ico a PNG: {e}")
    return png_path


def add_text_file_lf(tar: tarfile.TarFile, src_path: Path, arcname: str, mode: int = 0o644):
    raw = src_path.read_bytes().replace(b"\r\n", b"\n")
    info = tarfile.TarInfo(name=arcname)
    info.size = len(raw)
    info.mode = mode
    info.mtime = int(src_path.stat().st_mtime)
    tar.addfile(info, io.BytesIO(raw))


def main():
    if not (DIST_WEB / "index.html").is_file():
        raise SystemExit("Error: dist/index.html no existe. Ejecuta 'npm run build' primero.")

    icon_png = ensure_png_icon()
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    with tarfile.open(OUT_TAR, "w:gz", compresslevel=9) as tar:
        # 1. Scripts y documentación (LF garantizado + permisos +x donde corresponda)
        add_text_file_lf(tar, LINUX_SRC / "portal_medico_linux.py", f"{PKG_NAME}/portal_medico_linux.py", 0o755)
        add_text_file_lf(tar, LINUX_SRC / "install.sh", f"{PKG_NAME}/install.sh", 0o755)
        add_text_file_lf(tar, LINUX_SRC / "uninstall.sh", f"{PKG_NAME}/uninstall.sh", 0o755)
        add_text_file_lf(tar, LINUX_SRC / "LEEME_ANTIX.txt", f"{PKG_NAME}/LEEME_ANTIX.txt", 0o644)

        # 2. Ícono PNG
        if icon_png.is_file():
            tar.add(icon_png, arcname=f"{PKG_NAME}/portalmedico.png")

        # 3. Bundle web compilado (dist/ -> app/)
        for root, _, files in os.walk(DIST_WEB):
            for fname in files:
                fpath = Path(root) / fname
                rel = fpath.relative_to(DIST_WEB).as_posix()
                tar.add(fpath, arcname=f"{PKG_NAME}/app/{rel}")

    size_mb = OUT_TAR.stat().st_size / (1024 * 1024)
    print(f"Paquete Linux antiX generado exitosamente: {OUT_TAR} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
