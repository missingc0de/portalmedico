#!/usr/bin/env bash
# Desinstalador de PORTAL MÉDICO (Edición Linux antiX)
set -e

INSTALL_DIR="${HOME}/.local/share/portal-medico-app"
BIN_FILE="${HOME}/.local/bin/portal-medico"
APP_DESKTOP="${HOME}/.local/share/applications/portal-medico.desktop"

echo "Desinstalando PORTAL MÉDICO..."
rm -rf "${INSTALL_DIR}"
rm -f "${BIN_FILE}" "${APP_DESKTOP}" \
      "${HOME}/Desktop/PortalMedico.desktop" \
      "${HOME}/Escritorio/PortalMedico.desktop"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "${HOME}/.local/share/applications" 2>/dev/null || true
fi

echo "PORTAL MÉDICO desinstalado correctamente."
echo "(Tus datos/sesión locales permanecen en ~/.local/share/portal-medico-linux por seguridad)."
