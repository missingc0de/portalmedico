# PowerShell Script to create the official Windows Setup Installer for PORTAL MÉDICO v1.4.38

$WorkspaceDir = "c:\Users\missi\.gemini\antigravity\scratch\PORTALMEDICO_CLIENTEWEB"
Set-Location $WorkspaceDir

Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "1. Building Python Executable..." -ForegroundColor Cyan
Write-Host "==============================================" -ForegroundColor Cyan
powershell -ExecutionPolicy Bypass -File .\build_python_exe.ps1

if (-not (Test-Path "dist-python\PortalMedico\PortalMedico.exe")) {
    Write-Error "Error: dist-python\PortalMedico\PortalMedico.exe missing."
    Exit 1
}

Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "2. Packaging & Creating Windows Setup Installer..." -ForegroundColor Cyan
Write-Host "==============================================" -ForegroundColor Cyan

$InstallerDir = "dist-installer"
if (-not (Test-Path $InstallerDir)) { New-Item -ItemType Directory -Path $InstallerDir | Out-Null }

$IconPath = Join-Path $WorkspaceDir "portalmedico.ico"
$HasIcon = Test-Path $IconPath

$SourceFile = Join-Path $InstallerDir "InstallerSource.cs"
$PayloadDir = Join-Path $WorkspaceDir "dist-python\PortalMedico"
$PayloadZip = Join-Path $InstallerDir "PortalMedicoApp.zip"
$OutInstallerExe = Join-Path $InstallerDir "PortalMedico_Setup_v1.4.38.exe"

if (Test-Path $PayloadZip) { Remove-Item -Force $PayloadZip }
Write-Host "Compressing --onedir app bundle into PortalMedicoApp.zip..." -ForegroundColor Cyan
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($PayloadDir, $PayloadZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)

$CscPath = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$CscArgs = @("/target:winexe", "/codepage:65001", "/out:$OutInstallerExe", "/r:System.dll", "/r:System.Windows.Forms.dll", "/r:System.Drawing.dll", "/r:System.Core.dll", "/r:System.IO.Compression.dll", "/r:System.IO.Compression.FileSystem.dll", "/resource:$PayloadZip,PortalMedicoApp.zip")

if ($HasIcon) {
    $CscArgs += "/win32icon:$IconPath"
}

$CscArgs += $SourceFile

Write-Host "Compiling setup installer with csc.exe..." -ForegroundColor Cyan
& $CscPath $CscArgs

if ($LASTEXITCODE -eq 0 -and (Test-Path $OutInstallerExe)) {
    Write-Host "==============================================" -ForegroundColor Green
    Write-Host "INSTALADOR CREADO EXITOSAMENTE!" -ForegroundColor Green
    Write-Host "Installer executable generated at: $OutInstallerExe" -ForegroundColor Green
    Write-Host "==============================================" -ForegroundColor Green
} else {
    Write-Error "Failed to generate installer executable."
    Exit 1
}
