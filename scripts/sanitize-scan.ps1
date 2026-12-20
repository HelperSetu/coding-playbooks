<#
.SYNOPSIS
Generic public-sanitization and secret-hygiene scanner (PowerShell).
Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
Exit 0 if clean, 1 if potential secrets, local paths, or forbidden patterns are found.
#>
[CmdletBinding()]
param(
    [string]$Root = "."
)

$ErrorActionPreference = "Stop"
Push-Location $Root
try {
    $files = @()
    $inGit = $false
    try {
        $null = git rev-parse --is-inside-work-tree 2>$null
        if ($LASTEXITCODE -eq 0) { $inGit = $true }
    } catch {}

    if ($inGit) {
        $files = @(git ls-files)
    } else {
        $files = @(Get-ChildItem -Recurse -File | Where-Object { $_.FullName -notmatch '[\\/]\.git[\\/]' } | ForEach-Object {
            $_.FullName.Substring((Get-Location).Path.Length).TrimStart('\', '/') -replace '\\', '/'
        })
    }

    $patterns = @(
        ('gh' + '[pous]_[A-Za-z0-9_]{20,}'),
        ('github_' + 'pat_[A-Za-z0-9_]{20,}'),
        ('AK' + 'IA[0-9A-Z]{16}'),
        ('AI' + 'za[0-9A-Za-z_-]{35}'),
        ('sk-' + '[A-Za-z0-9]{24,}'),
        ('BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY'),
        ('/(Users|home)/[A-Za-z0-9._-]+/'),
        ('[A-Za-z]:\\Users\\[A-Za-z0-9._-]+\\')
    )

    if (Test-Path ".sanitize-patterns") {
        $extra = Get-Content ".sanitize-patterns" | Where-Object { $_ -and ($_ -notmatch '^\s*#') }
        $patterns += $extra
    }

    if ($env:SANITIZE_EXTRA_PATTERNS) {
        $envExtra = $env:SANITIZE_EXTRA_PATTERNS -split ',' | Where-Object { $_ -and $_.Trim() -ne '' }
        $patterns += $envExtra
    }

    $ignoreGlobs = @("scripts/sanitize-scan.sh", "scripts/sanitize-scan.ps1", "hooks/git/pre-commit")
    if (Test-Path ".sanitizeignore") {
        $ignoreGlobs += @(Get-Content ".sanitizeignore" | Where-Object { $_ -and ($_ -notmatch '^\s*#') })
    }

    $failed = $false
    foreach ($file in $files) {
        if (-not (Test-Path $file -PathType Leaf)) { continue }
        $norm = $file -replace '\\', '/'
        $skip = $false
        foreach ($glob in $ignoreGlobs) {
            if ($norm -like $glob) { $skip = $true; break }
        }
        if ($skip) { continue }

        $name = Split-Path $norm -Leaf
        if (($name -eq ".env" -or $name -like ".env.*") -and ($name -notin @(".env.example", ".env.template", ".env.sample"))) {
            Write-Output "[FAIL] Committed env file detected: $norm"
            $failed = $true
        }

        $bytes = [System.IO.File]::ReadAllBytes((Resolve-Path $file))
        if ($bytes -contains 0) { continue } # skip binary

        $lineNum = 0
        foreach ($line in [System.IO.File]::ReadLines((Resolve-Path $file))) {
            $lineNum++
            foreach ($pat in $patterns) {
                if ($line -match $pat) {
                    Write-Output "[FAIL] Sensitive or local-only pattern in ${norm}:${lineNum}"
                    Write-Output "  $line"
                    $failed = $true
                    break
                }
            }
        }
    }

    if ($failed) {
        Write-Output "`nSanitization check failed. Remove or parameterize flagged entries."
        exit 1
    }

    Write-Output "Sanitization check passed."
    exit 0
}
finally {
    Pop-Location
}
