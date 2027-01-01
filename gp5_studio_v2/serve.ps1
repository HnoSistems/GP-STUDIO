# Sirve la aplicación V2 en localhost (necesario para Web MIDI y SysEx) y abre el navegador.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8767
$bundled = 'C:\Users\SamHouse\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'
$python = $null
if (Test-Path -LiteralPath $bundled) {
    $python = $bundled
} else {
    $cmd = Get-Command python -ErrorAction SilentlyContinue
    if ($cmd) { $python = $cmd.Source }
}
if (-not $python) {
    Write-Host 'No se encontró Python. Abre index.html en Chrome/Edge o sirve la carpeta con tu propio servidor.'
    exit 1
}
$server = Start-Process -FilePath $python -ArgumentList @('-m', 'http.server', "$port", '--bind', '127.0.0.1') -WorkingDirectory $root -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 1
Start-Process "http://127.0.0.1:$port/"
Write-Host "Servidor local: http://127.0.0.1:$port/  (Ctrl+C para detener)"
try {
    Wait-Process -Id $server.Id
} finally {
    if ($server -and -not $server.HasExited) { Stop-Process -Id $server.Id -ErrorAction SilentlyContinue }
}
