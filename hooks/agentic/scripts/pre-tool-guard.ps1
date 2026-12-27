<#
.SYNOPSIS
PreToolUse guard launcher for PowerShell. The rules live in pre-tool-safety.js so
that there is one implementation; this needs Node.js on PATH.
Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) - Star if useful.
.EXAMPLE
Get-Content payload.json | powershell -File pre-tool-guard.ps1 --format=claude-code
#>
$ErrorActionPreference = "Stop"
$payload = [Console]::In.ReadToEnd()
$script = Join-Path $PSScriptRoot "pre-tool-safety.js"
$node = if ($env:PLAYBOOKS_NODE) { $env:PLAYBOOKS_NODE } else { "node" }

if ((Get-Command $node -ErrorAction SilentlyContinue) -and (Test-Path -LiteralPath $script)) {
    $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
    $payload | & $node $script @args
    exit $LASTEXITCODE
}

# Fail closed: without the rules nothing can be judged safe.
if ($args.Count -eq 0 -or $args[0] -eq "--format=antigravity") {
    Write-Output '{"decision":"force_ask","reason":"Safety Gate: node or pre-tool-safety.js is missing."}'
    exit 0
}
[Console]::Error.WriteLine("Safety Gate: node or pre-tool-safety.js is missing.")
exit 2
