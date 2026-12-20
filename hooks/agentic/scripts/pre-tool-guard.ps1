<#
.SYNOPSIS
Portable PreToolUse guard reading JSON on stdin and returning JSON decision on stdout.
Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
#>
$ErrorActionPreference = "Stop"
$payload = [Console]::In.ReadToEnd()

if ($payload -match '(?i)(rm\s+-rf\s+/(\s|"|$)|git\s+push\s+.*--force.*\s+(main|master))') {
    Write-Output '{"decision":"deny","reason":"Blocked potentially destructive root wipe or force-push to main/master."}'
    exit 0
}

Write-Output '{"decision":"allow"}'
