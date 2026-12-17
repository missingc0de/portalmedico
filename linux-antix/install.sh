#!/usr/bin/env bash
# ==============================================================================
# Instalador de PORTAL MÉDICO v1.5.2 para Linux antiX-26.1_x64-full (1 GB RAM)
# Versión paralela ligera (GTK3 + WebKit2GTK, sin Electron ni Chromium).
# ==============================================================================
set -e

APP_NAME="PORTAL MÉDICO"
APP_VERSION="1.5.2"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "============================================================"
echo "  Instalador de ${APP_NAME} v${APP_VERSION} (antiX Linux 1 GB RAM)"
echo "============================================================"
echo ""

# 1. Instalar dependencias mínimas de GTK3 + WebKit2GTK (si apt-get está disponible)
if command -v apt-get >/dev/null 2>&1; then
  SUDO=""
  if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
  fi

  echo "[1/4] Verificando dependencias ligeras (Python3 + GTK3 + WebKit2GTK)..."
  NEED_APT=0
  python3 -c "import gi; gi.require_version('Gtk', '3.0')" 2>/dev/null || NEED_APT=1
  python3 -c "import gi
for v in ('4.1','4.0'):
    try:
        gi.require_version('WebKit2', v); raise SystemExit(0)
    except ValueError:
        pass
raise SystemExit(1)" 2>/dev/null || NEED_APT=1

  if [ "$NEED_APT" -eq 1 ]; then
    echo "      Instalando paquetes ligeros desde los repositorios de antiX/Debian..."
    $SUDO apt-get update -qq || true
    # Intentar WebKit2 4.1 (Debian 12/13 / antiX 23-26) y si no existe usar 4.0
    if ! $SUDO apt-get install -y --no-install-recommends \
      python3 python3-gi gir1.2-gtk-3.0 gir1.2-webkit2-4.1 xdg-utils 2>/dev/null; then
      $SUDO apt-get install -y --no-install-recommends \
        python3 python3-gi gir1.2-gtk-3.0 gir1.2-webkit2-4.0 xdg-utils || true
    fi
  else
    echo "      Dependencias GTK3 + WebKit2GTK ya instaladas."
  fi
else
  echo "[1/4] apt-get no detectado; se omitirá instalación automática de paquetes."
fi

# 2. Definir directorio de instalación (usuario local para no requerir permisos complejos)
INSTALL_DIR="${HOME}/.local/share/portal-medico-app"
BIN_DIR="${HOME}/.local/bin"
APPS_DIR="${HOME}/.local/share/applications"

echo "[2/4] Copiando archivos de la aplicación en ${INSTALL_DIR}..."
rm -rf "${INSTALL_DIR}"
mkdir -p "${INSTALL_DIR}" "${BIN_DIR}" "${APPS_DIR}"

cp -r "${SCRIPT_DIR}/app" "${INSTALL_DIR}/app"
cp "${SCRIPT_DIR}/portal_medico_linux.py" "${INSTALL_DIR}/portal_medico_linux.py"
cp "${SCRIPT_DIR}/uninstall.sh" "${INSTALL_DIR}/uninstall.sh"
if [ -f "${SCRIPT_DIR}/portalmedico.png" ]; then
  cp "${SCRIPT_DIR}/portalmedico.png" "${INSTALL_DIR}/portalmedico.png"
fi

chmod +x "${INSTALL_DIR}/portal_medico_linux.py" "${INSTALL_DIR}/uninstall.sh"

# 3. Crear comando ejecutable 'portal-medico'
echo "[3/4] Creando lanzador en ${BIN_DIR}/portal-medico..."
cat > "${BIN_DIR}/portal-medico" <<EOF
#!/usr/bin/env bash
exec python3 "${INSTALL_DIR}/portal_medico_linux.py" "\$@"
EOF
chmod +x "${BIN_DIR}/portal-medico"

# 4. Crear acceso directo en Menú de Aplicaciones y Escritorio (IceWM / Fluxbox / JWM)
echo "[4/4] Creando accesos directos de escritorio y menú..."
DESKTOP_ENTRY="[Desktop Entry]
Version=1.0
Type=Application
Name=PORTAL MÉDICO
GenericName=Portal Clínico APS
Comment=PORTAL MÉDICO v${APP_VERSION} (Edición ligera para antiX)
Exec=${BIN_DIR}/portal-medico
Icon=${INSTALL_DIR}/portalmedico.png
Terminal=false
Categories=Office;Science;MedicalSoftware;
StartupNotify=true
"

echo "${DESKTOP_ENTRY}" > "${APPS_DIR}/portal-medico.desktop"
chmod +x "${APPS_DIR}/portal-medico.desktop"

for DESK in "${HOME}/Desktop" "${HOME}/Escritorio"; do
  if [ -d "${DESK}" ]; then
    echo "${DESKTOP_ENTRY}" > "${DESK}/PortalMedico.desktop"
    chmod +x "${DESK}/PortalMedico.desktop"
  fi
done

# Actualizar caché de menú de antiX si existe
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "${APPS_DIR}" 2>/dev/null || true
fi
if command -v desktop-menu >/dev/null 2>&1; then
  desktop-menu --write-out-global 2>/dev/null || true
fi

# Verificar RAM / Swap e informar si es útil
TOTAL_RAM_MB=$(awk '/MemTotal/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo "0")
TOTAL_SWAP_MB=$(awk '/SwapTotal/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo "0")

echo ""
echo "============================================================"
echo "  ¡PORTAL MÉDICO v${APP_VERSION} instalado correctamente!"
echo "============================================================"
echo "  - Ejecutar desde menú: Aplicaciones -> Oficina -> PORTAL MÉDICO"
echo "  - Ejecutar desde terminal: ${BIN_DIR}/portal-medico"
echo "  - Desinstalar: ${INSTALL_DIR}/uninstall.sh"
if [ "${TOTAL_RAM_MB}" -gt 0 ] && [ "${TOTAL_RAM_MB}" -le 1200 ] && [ "${TOTAL_SWAP_MB}" -lt 512 ]; then
  echo ""
  echo "  [Consejo 1 GB RAM]: Detectado ${TOTAL_RAM_MB} MB RAM y ${TOTAL_SWAP_MB} MB Swap."
  echo "  Para mayor fluidez en antiX, se recomienda activar al menos 1 GB de swap o zram."
fi
echo ""
