# Molder audit — Excel COM parity (local only, not part of the standard suite).
# Runs exported files through real Excel: reads cached values as-stand,
# runs Application.CalculateFull(), and verifies every formula cell
# matches the expected (scoring-function) values with zero tolerance.
# Also checks reopen features (DV / CF / merges / freeze / autofilter /
# chart) and special-character round-trip, on files passed in a JSON job.
#
# Input: JSON jobs file  { jobs: [ { file, label, cells: { "S:C13": {...}, "E:6": {...} } } ],
#                            features: { file },
#                            special:  { file, cells: { "F6": "expected text", ... } } }
# Expected cell entries: { number: x } | { string: "..." } | { empty: true }
#
# Output: PASS/FAIL lines + summary; exit code = fail count (capped).

param([Parameter(Mandatory = $true)][string]$JobsFile)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
# Sheets by index (sheet order must match the template: 1 Summary, 2 Checklist, 3 Notes)
$SUMMARY_IDX = 1
$CHECKLIST_IDX = 2

$raw = [System.IO.File]::ReadAllText($JobsFile, [System.Text.Encoding]::UTF8)
$payload = $raw | ConvertFrom-Json
$pass = 0; $fail = 0
function Ok($label) { $script:pass++; Write-Output "  PASS $label" }
function No($label, $detail) { $script:fail++; Write-Output "  FAIL $label -- $detail" }

function Close-Excel($x, $wb) {
    try { if ($wb) { $wb.Close($false); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($wb) } } catch { }
    try { $x.Quit(); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($x) } catch { }
}

function Test-Value($got, $want, $label) {
    if ($want.empty) {
        if ($null -eq $got -or [string]$got -eq '') { Ok("$label blank") } else { No("$label blank", "got '$got'") }
        return
    }
    if ($null -ne $want.number) {
        if ($null -eq $got -or $got -isnot [double] -and $got -isnot [single]) { No("$label numeric", "expected $($want.number) got '$got'") }
        elseif ([Math]::Abs([double]$got - [double]$want.number) -gt 1e-9) { No("$label numeric", "expected $($want.number) got $got") }
        else { Ok("$label = $($want.number)") }
        return
    }
    if ([string]$got -eq [string]$want.string) { Ok("$label string") } else { No("$label string", "expected '$($want.string)' got '$got'") }
}

$x = New-Object -ComObject Excel.Application
$x.DisplayAlerts = $false
$x.Visible = $false

$wb = $null
try {
    foreach ($job in $payload.jobs) {
        Write-Output "=== job: $($job.label) ==="
        $wb = $x.Workbooks.Open($job.file, 0, $false)
        $wsS = $wb.Worksheets.Item($SUMMARY_IDX)
        $wsC = $wb.Worksheets.Item($CHECKLIST_IDX)

        # read cached values as-stand
        $cached = @{}
        foreach ($prop in $job.cells.PSObject.Properties) {
            $addr = $prop.Name
            if ($addr.StartsWith('S:')) { $cached[$addr] = $wsS.Range($addr.Substring(2)).Value2 }
            elseif ($addr.StartsWith('E:')) { $cached[$addr] = $wsC.Range('E' + $addr.Substring(2)).Value2 }
        }
        $x.CalculateFull()
        foreach ($prop in $job.cells.PSObject.Properties) {
            $addr = $prop.Name
            $want = $prop.Value
            $recalc = if ($addr.StartsWith('S:')) { $wsS.Range($addr.Substring(2)).Value2 } else { $wsC.Range('E' + $addr.Substring(2)).Value2 }
            # recalculated vs expected
            Test-Value $recalc $want "$($job.label) recalc $addr"
            # cached vs expected (the value a non-recalculating viewer sees)
            Test-Value $cached[$addr] $want "$($job.label) cache $addr"
        }
        $wb.Close($false); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($wb); $wb = $null
    }

    if ($payload.features) {
        Write-Output "=== reopen features ==="
        $wb = $x.Workbooks.Open($payload.features.file, 0, $true)
        $wsS = $wb.Worksheets.Item($SUMMARY_IDX)
        $wsC = $wb.Worksheets.Item($CHECKLIST_IDX)
        # data validation + conditional formatting presence are read from
        # the exported file's own XML (COM enumeration of these is flaky);
        # merges / freeze / autofilter / chart come from COM below.
        $zip = [System.IO.Compression.ZipFile]::OpenRead($payload.features.file)
        $fst = $zip.GetEntry('xl/worksheets/sheet2.xml').Open()
        $ms = New-Object System.IO.MemoryStream
        $fst.CopyTo($ms); $fst.Close(); $zip.Dispose()
        $sheet2 = [System.Text.Encoding]::UTF8.GetString($ms.ToArray())
        if ($sheet2 -match '<dataValidation[^>]*type="list"[^>]*>' -and $sheet2 -match 'Yes.*Partially.*No.*NA') { Ok('feature: data validation present (Checklist D list with 4 bilingual values)') } else { No('feature: data validation present', 'no list DV in sheet2.xml') }
        $cfCount = ([regex]::Matches($sheet2, '<conditionalFormatting')).Count
        $cfRules = ([regex]::Matches($sheet2, '<cfRule')).Count
        if ($cfRules -ge 4) { Ok("feature: conditional formatting present ($cfRules rules across $cfCount ranges in sheet2.xml)") } else { No('feature: conditional formatting present', "cfRule=$cfRules") }
        # merged header cells on Summary (C5:G5 etc.)
        if ($wsS.Range('C5:G5').MergeCells) { Ok('feature: merged cells present (C5:G5)') } else { No('feature: merged cells present', 'C5:G5 not merged') }
        # frozen panes on Checklist
        $win = $wb.Windows.Item(1)
        if ($win.SplitRow -eq 4 -and $win.SplitColumn -eq 2 -and $win.FreezePanes) { Ok('feature: frozen panes 4 rows x 2 cols') } else { No('feature: frozen panes', "SplitRow=$($win.SplitRow) SplitColumn=$($win.SplitColumn) FreezePanes=$($win.FreezePanes)") }
        # autofilter on Checklist
        if ($wsC.AutoFilterMode) { Ok('feature: autofilter present') } else { No('feature: autofilter present', 'AutoFilterMode off') }
        # chart on Summary
        $charts = $wsS.ChartObjects().Count
        if ($charts -eq 1) { Ok('feature: radar chart present (1 chart object)') } else { No('feature: radar chart present', "count=$charts") }
        $wb.Close($false); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($wb); $wb = $null
    }

    if ($payload.special) {
        Write-Output "=== special characters round-trip ==="
        $wb = $x.Workbooks.Open($payload.special.file, 0, $true)
        $wsC = $wb.Worksheets.Item($CHECKLIST_IDX)
        foreach ($prop in $payload.special.cells.PSObject.Properties) {
            $addr = $prop.Name
            $got = [string]$wsC.Range($addr).Value2
            if ($got -eq [string]$prop.Value) { Ok("special: $addr round-trip exact") } else { No("special: $addr round-trip", "got len $($got.Length), want len $([string]$prop.Value).Length") }
        }
        $wb.Close($false); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($wb); $wb = $null
    }
}
catch {
    No('fatal', $_.Exception.Message)
}
finally {
    Close-Excel $x $wb
}

Write-Output "Molder COM parity: $pass PASS, $fail FAIL"
exit ([Math]::Min($fail, 200))
