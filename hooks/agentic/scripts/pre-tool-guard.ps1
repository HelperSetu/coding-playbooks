<#
.SYNOPSIS
Portable PreToolUse guard reading JSON on stdin and returning JSON decision on stdout.
Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
#>
$ErrorActionPreference = "Stop"
$payload = [Console]::In.ReadToEnd()

$command = $payload
try {
    $parsed = $payload | ConvertFrom-Json
    if ($parsed.toolCall.args.CommandLine) { $command = [string]$parsed.toolCall.args.CommandLine }
    elseif ($parsed.toolCall.arguments) { $command = [string]$parsed.toolCall.arguments }
    elseif ($parsed.tool_input.command) { $command = [string]$parsed.tool_input.command }
} catch {}

$patterns = @(
    '(?i)git\s+push\s+.*(--force|-f\b)',
    '(?i)git\s+reset\s+--hard',
    '(?i)git\s+clean\s+-[a-zA-Z]*f',
    '(?i)rm\s+-rf\s+([/\\]|\*|\.)(\s|"|$)',
    '(?i)Remove-Item\s+.*-Recurse\s+.*-Force\s+[A-Za-z]:\\',
    '(?i)DROP\s+(DATABASE|SCHEMA|TABLE)\b',
    '(?i)prisma\s+migrate\s+reset'
)

foreach ($pat in $patterns) {
    if ($command -match $pat) {
        Write-Output '{"decision":"force_ask","reason":"Safety Gate: potentially destructive command detected."}'
        exit 0
    }
}

Write-Output '{"decision":"allow"}'
