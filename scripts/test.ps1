# Ejecuta scripts/test.sh desde PowerShell usando el bash de Git for Windows (o WSL2).
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$bash = Get-Command bash -ErrorAction SilentlyContinue
if (-not $bash) {
    throw 'No se encontró bash. Instala Git for Windows o ejecuta ./scripts/test.sh desde WSL2.'
}
& $bash.Source ./scripts/test.sh
exit $LASTEXITCODE
