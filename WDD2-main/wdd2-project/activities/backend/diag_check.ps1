$out = @()
$out += "==== TIMESTAMP: $(Get-Date -Format o) ===="
$out += "\n-- NETSTAT (ports 3000 and 5173) --"
$out += netstat -ano | Select-String ":3000"
$out += netstat -ano | Select-String ":5173"
$out += "\n-- TASKLIST (node.exe) --"
$out += (tasklist /FI "IMAGENAME eq node.exe")
$out += "\n-- NODE PROCESS COMMAND LINES --"
$nodes = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue
if ($nodes) { foreach ($n in $nodes) { $out += ("PID: "$n.ProcessId); $out += ($n.CommandLine) } } else { $out += "No node.exe processes found" }
$out += "\n-- CURL HEADERS /health --"
try { $h = curl.exe -I http://localhost:3000/api/health -s 2>&1; $out += $h } catch { $out += "curl 3000 failed" }
$out += "\n-- CURL HEADERS FRONTEND 5173 --"
try { $f = curl.exe -I http://localhost:5173/ -s 2>&1; $out += $f } catch { $out += "curl 5173 failed" }
$out += "\n-- END --"
$out | Out-File -FilePath .\\diag_output.txt -Encoding utf8
Write-Output "WROTE diag_output.txt"