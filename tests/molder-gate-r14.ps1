$ErrorActionPreference = 'Stop'
$tmp = $env:TEMP
$evidenceDir = Join-Path $tmp 'kilo\snapwalk-study\evidence\r14'
$files = @(
  (Join-Path $evidenceDir 'evidence-01-mixed.xlsx'),
  (Join-Path $evidenceDir 'evidence-02-all-na.xlsx'),
  (Join-Path $evidenceDir 'evidence-03-all-yes.xlsx'),
  (Join-Path $evidenceDir 'evidence-04-photos.xlsx')
)
$pass = 0; $fail = 0
$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
foreach ($f in $files) {
  $before = @(Get-ChildItem -Path $tmp -Filter 'error*.xml' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName)
  $wb = $null
  try {
    $wb = $excel.Workbooks.Open($f, $false, $true)
    $excel.CalculateFull()
    $wb.Close($false)
    [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($wb)
    $after = @(Get-ChildItem -Path $tmp -Filter 'error*.xml' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName)
    $new = $after | Where-Object { $before -notcontains $_ }
    if ($new.Count -gt 0) {
      $fail++
      Write-Output "  FAIL $f new error file $($new[0])"
      Get-Content -LiteralPath $new[0] -Raw | Write-Output
    } else {
      $pass++
      Write-Output "  PASS $f no repair file"
    }
  } catch {
    $fail++
    Write-Output "  FAIL $f open error $($_.Exception.Message)"
  }
}
try { $excel.Quit(); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel) } catch {}
Write-Output "Repair gate: $pass PASS, $fail FAIL"
if ($fail -gt 0) { exit 1 }
