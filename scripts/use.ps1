<#
.SYNOPSIS
Selective remote URI fetcher/installer for coding-playbooks (PowerShell).
Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) - Star if useful.
.DESCRIPTION
Every file of an entry is downloaded before anything is written, and existing
files that differ are left alone unless -Force is given.
.EXAMPLE
.\use.ps1 -Ref v0.3.0 -List
.\use.ps1 -Ref v0.3.0 -Kind skill -Name public-sanitization
#>
[CmdletBinding()]
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSReviewUnusedParameter', 'TargetDir',
    Justification = 'Read by the functions below.')]
param(
    [string]$Repo = "HelperSetu/coding-playbooks",
    [string]$Ref = "main",
    [string]$BaseUrl = "",
    [string]$TargetDir = "",
    [switch]$List,
    [switch]$Print,
    [switch]$Force,
    [Parameter(Position = 0)]
    [string]$Kind,
    [Parameter(Position = 1)]
    [string]$Name
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

# The catalog is remote input: its paths must stay inside the destination.
function Assert-SafeRelative {
    param([string]$Path)
    if (-not $Path -or $Path -match '^[/~]|[\\:]|(^|/)\.\.(/|$)') {
        throw "unsafe path in catalog: $Path"
    }
}

# A default git hook target follows worktrees and core.hooksPath.
function Resolve-TargetRoot {
    param($Entry)
    if ($TargetDir) { return $TargetDir }
    if ($Entry.defaultTarget -ne ".") { Assert-SafeRelative $Entry.defaultTarget }
    if ($Entry.defaultTarget -ne ".git/hooks") { return $Entry.defaultTarget }
    $hooks = & git rev-parse --git-path hooks
    if ($LASTEXITCODE -ne 0) { throw "not inside a git repository" }
    return $hooks
}

function Save-Entry {
    param($Entry, [string]$RawBase, [string]$Staging)
    $root = Resolve-TargetRoot $Entry
    $plan = @()
    foreach ($spec in $Entry.files) {
        $src, $rel = $spec -split ':', 2
        if (-not $rel) {
            $rel = if ($src.StartsWith($Entry.basePrefix)) { $src.Substring($Entry.basePrefix.Length) } else { $src }
        }
        Assert-SafeRelative $src
        Assert-SafeRelative $rel
        $download = Join-Path $Staging ([string]$plan.Count)
        Invoke-WebRequest -Uri "$RawBase/$src" -UseBasicParsing -OutFile $download
        $out = [System.IO.Path]::GetFullPath(
            [System.IO.Path]::Combine((Get-Location).ProviderPath, $root, $rel))
        $plan += @{ Source = $src; Download = $download; Out = $out }
    }
    return $plan
}

# Found before anything is written, so that an install is never left half done.
function Assert-Writable {
    param($Plan)
    foreach ($item in $Plan) {
        if (Test-Path -LiteralPath $item.Out -PathType Container) {
            throw "a directory is in the way: $($item.Out); nothing was written"
        }
        $parent = Split-Path $item.Out -Parent
        while ($parent) {
            if (Test-Path -LiteralPath $parent -PathType Leaf) {
                throw "not a directory: $parent; nothing was written"
            }
            $parent = Split-Path $parent -Parent
        }
    }
}

function Get-Conflicts {
    param($Plan)
    foreach ($item in $Plan) {
        if (-not (Test-Path -LiteralPath $item.Out)) { continue }
        $current = (Get-FileHash -LiteralPath $item.Out).Hash
        if ($current -ne (Get-FileHash -LiteralPath $item.Download).Hash) { $item.Out }
    }
}

# Started with -File inside a folder such as `[slug]`, Windows PowerShell moves
# to its own install folder. The process directory is still the right one.
if ($PWD.ProviderPath -eq $PSHOME -and [Environment]::CurrentDirectory -ne $PSHOME) {
    Set-Location -LiteralPath ([Environment]::CurrentDirectory)
}

$rawBase = if ($BaseUrl) { $BaseUrl } else { "https://raw.githubusercontent.com/$Repo/$Ref" }
$catalog = Invoke-RestMethod -Uri "$rawBase/catalog.json" -UseBasicParsing

if ($List) {
    $catalog.items | ForEach-Object { "{0,-10} {1,-26} {2}" -f $_.kind, $_.id, $_.description }
    exit 0
}

if (-not $Kind -or -not $Name) {
    Write-Error "Provide -Kind and -Name (or use -List)."
}

$entry = $catalog.items | Where-Object { $_.kind -eq $Kind -and $_.id -eq $Name } | Select-Object -First 1
if (-not $entry) {
    Write-Error "Catalog entry not found: kind=$Kind id=$Name (repo=$Repo ref=$Ref)"
}

$staging = Join-Path ([System.IO.Path]::GetTempPath()) ([System.IO.Path]::GetRandomFileName())
$null = New-Item -ItemType Directory -Path $staging
try {
    $plan = @(Save-Entry $entry $rawBase $staging)

    if ($Print) {
        foreach ($item in $plan) {
            Write-Output "=== $rawBase/$($item.Source) ==="
            Write-Output (Get-Content -LiteralPath $item.Download -Raw -Encoding UTF8)
        }
        exit 0
    }

    Assert-Writable $plan
    $conflicts = @(Get-Conflicts $plan)
    if ($conflicts -and -not $Force) {
        Write-Error ("These files already exist and differ; nothing was written:`n  " +
            ($conflicts -join "`n  ") + "`nRe-run with -Force to overwrite, or -Print to merge by hand.")
    }

    foreach ($item in $plan) {
        $null = New-Item -ItemType Directory -Path (Split-Path $item.Out -Parent) -Force
        Copy-Item -LiteralPath $item.Download -Destination $item.Out -Force
        # Git ignores a hook that is not executable; Windows has no such bit.
        if ([System.IO.Path]::DirectorySeparatorChar -eq '/' -and
            $item.Source -match '\.(sh|py)$|^hooks/git/|^templates/husky-pre-commit$') {
            & chmod +x $item.Out
        }
        Write-Output "Installed $($item.Source) -> $($item.Out)"
    }
}
finally {
    Remove-Item -LiteralPath $staging -Recurse -Force
}
