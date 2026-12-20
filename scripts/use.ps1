<#
.SYNOPSIS
Selective remote URI fetcher/installer for coding-playbooks (PowerShell).
Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
.EXAMPLE
.\use.ps1 -Ref v0.1.0 -List
.\use.ps1 -Ref v0.1.0 -Kind skill -Name public-sanitization
#>
[CmdletBinding()]
param(
    [string]$Repo = "HelperSetu/coding-playbooks",
    [string]$Ref = "main",
    [string]$TargetDir = "",
    [switch]$List,
    [switch]$Print,
    [Parameter(Position = 0)]
    [string]$Kind,
    [Parameter(Position = 1)]
    [string]$Name
)

$ErrorActionPreference = "Stop"
$rawBase = "https://raw.githubusercontent.com/$Repo/$Ref"
$catalog = Invoke-RestMethod -Uri "$rawBase/catalog.json" -UseBasicParsing

if ($List) {
    $catalog.items | Format-Table kind, id, defaultTarget, description -AutoSize
    exit 0
}

if (-not $Kind -or -not $Name) {
    Write-Error "Provide -Kind and -Name (or use -List)."
    exit 1
}

$entry = $catalog.items | Where-Object { $_.kind -eq $Kind -and $_.id -eq $Name } | Select-Object -First 1
if (-not $entry) {
    Write-Error "Catalog entry not found: kind=$Kind id=$Name (repo=$Repo ref=$Ref)"
    exit 1
}

$destRoot = if ($TargetDir) { $TargetDir } else { $entry.defaultTarget }
foreach ($src in $entry.files) {
    $rel = if ($src.StartsWith($entry.basePrefix)) { $src.Substring($entry.basePrefix.Length) } else { $src }
    $url = "$rawBase/$src"
    $content = Invoke-WebRequest -Uri $url -UseBasicParsing | Select-Object -ExpandProperty Content
    if ($Print) {
        Write-Output "=== $url ==="
        Write-Output $content
    } else {
        $outPath = Join-Path $destRoot $rel
        $parent = Split-Path $outPath -Parent
        if ($parent -and -not (Test-Path $parent)) {
            New-Item -ItemType Directory -Path $parent -Force | Out-Null
        }
        [System.IO.File]::WriteAllText($outPath, $content, [System.Text.UTF8Encoding]::new($false))
        Write-Output "Installed $src -> $outPath"
    }
}
