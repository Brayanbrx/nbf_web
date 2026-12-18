# Crea los secretos de DESARROLLO que falten en .\secrets. Nunca sobrescribe uno existente.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root 'secrets'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$chars = [char[]]'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
foreach ($name in 'db_superuser_password', 'db_migrator_password', 'db_app_password') {
    $file = Join-Path $dir $name
    if ((Test-Path $file) -and ((Get-Item $file).Length -gt 0)) {
        Write-Host "  = secrets/$name ya existe (se conserva)"
        continue
    }
    $bytes = [System.Security.Cryptography.RandomNumberGenerator]::GetBytes(40)
    $value = -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
    [System.IO.File]::WriteAllText($file, $value)
    Write-Host "  + secrets/$name creado"
}
