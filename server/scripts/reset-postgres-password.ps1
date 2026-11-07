<#
  Reset the password of the PostgreSQL "postgres" user when nobody knows it,
  and save the new password into server/.env for MarkSure.

  Run from any PowerShell window (it asks Windows for administrator permission itself):
    powershell -ExecutionPolicy Bypass -File "E:\Final Year Projects\Lokesh Patil\server\scripts\reset-postgres-password.ps1"

  What it does:
    1. Asks for the new password (hidden input).
    2. Backs up pg_hba.conf, temporarily allows local login without a password ("trust"), restarts PostgreSQL.
    3. Runs ALTER USER postgres PASSWORD '...'.
    4. ALWAYS restores the original pg_hba.conf and restarts PostgreSQL again (even if something fails).
    5. Writes DB_PASSWORD=... into server/.env and tests the login.
#>
$ErrorActionPreference = 'Stop'

# Not elevated? Re-launch this script in a new administrator window (Windows shows a "Yes/No" prompt).
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host 'Administrator permission is needed. Click "Yes" on the Windows prompt; the script continues in a new window.' -ForegroundColor Yellow
  Start-Process powershell.exe -Verb RunAs -ArgumentList @('-NoExit', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"")
  exit
}

$PgRoot  = 'C:\Program Files\PostgreSQL\18'
$PgBin   = Join-Path $PgRoot 'bin'
$Psql    = Join-Path $PgBin 'psql.exe'
$Hba     = Join-Path $PgRoot 'data\pg_hba.conf'
$Service = 'postgresql-x64-18'
$EnvFile = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\.env'))

function Plain([Security.SecureString]$s) {
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

foreach ($p in @($Psql, $Hba)) { if (-not (Test-Path $p)) { throw "Not found: $p (is PostgreSQL 18 installed in the default folder?)" } }
Get-Service $Service | Out-Null

Write-Host ''
Write-Host 'Choose a NEW password for the PostgreSQL user "postgres".' -ForegroundColor Cyan
Write-Host 'Use letters, digits and these symbols only: @ ! _ - .  (minimum 8 characters)'
$pw1 = Plain (Read-Host 'New password' -AsSecureString)
$pw2 = Plain (Read-Host 'Type it again' -AsSecureString)
if ($pw1 -ne $pw2) { throw 'The two passwords do not match. Nothing was changed.' }
if ($pw1.Length -lt 8) { throw 'Password must be at least 8 characters. Nothing was changed.' }
if ($pw1 -notmatch '^[A-Za-z0-9@!_.\-]+$') { throw 'Use only letters, digits and @ ! _ - . in the password. Nothing was changed.' }

$Backup = "$Hba.marksure-backup"
Copy-Item $Hba $Backup -Force
Write-Host "Backed up pg_hba.conf -> $Backup"

try {
  $text = [IO.File]::ReadAllText($Hba)
  $pattern = '(?m)^(host\s+all\s+all\s+(127\.0\.0\.1/32|::1/128)\s+)scram-sha-256'
  $changed = [regex]::Replace($text, $pattern, '${1}trust')
  if ($changed -eq $text) { throw 'Could not find the localhost scram-sha-256 lines in pg_hba.conf.' }
  [IO.File]::WriteAllText($Hba, $changed)   # no BOM, keeps CRLF line endings

  Write-Host 'Restarting PostgreSQL with temporary local "trust" login...'
  Restart-Service $Service
  Start-Sleep -Seconds 3

  & $Psql -U postgres -h 127.0.0.1 -d postgres -v ON_ERROR_STOP=1 -q -c "ALTER USER postgres PASSWORD '$pw1';"
  if ($LASTEXITCODE -ne 0) { throw 'ALTER USER failed (see message above).' }
  Write-Host 'Password changed.' -ForegroundColor Green
}
finally {
  Copy-Item $Backup $Hba -Force
  Remove-Item $Backup -Force
  Write-Host 'Restored original pg_hba.conf (password login required again). Restarting PostgreSQL...'
  Restart-Service $Service
  Start-Sleep -Seconds 3
}

# Save into server/.env (create from the example if needed), without a BOM
if (-not (Test-Path $EnvFile)) { Copy-Item ([IO.Path]::Combine((Split-Path $EnvFile), '.env.example')) $EnvFile }
$envText = [IO.File]::ReadAllText($EnvFile)
if ($envText -match '(?m)^DB_PASSWORD=.*$') { $envText = [regex]::Replace($envText, '(?m)^DB_PASSWORD=.*?(\r?)$', "DB_PASSWORD=$pw1`$1") }
else { $envText += "`r`nDB_PASSWORD=$pw1`r`n" }
[IO.File]::WriteAllText($EnvFile, $envText)
Write-Host "Saved DB_PASSWORD in $EnvFile"

# Verify the new password works with normal (password) authentication
$env:PGPASSWORD = $pw1
try {
  $out = & $Psql -U postgres -h localhost -d postgres -tAc 'select 1'
  if ($LASTEXITCODE -eq 0 -and "$out".Trim() -eq '1') { Write-Host 'Login test OK. You can now run "npm run build".' -ForegroundColor Green }
  else { Write-Host 'Login test FAILED - check the messages printed above.' -ForegroundColor Red }
} finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
