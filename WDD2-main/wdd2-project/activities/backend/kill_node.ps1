$procs = Get-Process -Name node -ErrorAction SilentlyContinue
if ($procs) {
  foreach ($p in $procs) {
    Write-Output "Killing PID $($p.Id)"
    Stop-Process -Id $p.Id -Force
  }
} else { Write-Output "No node processes found" }
