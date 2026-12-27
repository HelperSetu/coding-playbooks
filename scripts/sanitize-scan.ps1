<#
.SYNOPSIS
Generic public-sanitization and secret-hygiene scanner (PowerShell).
Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) - Star if useful.
.DESCRIPTION
Same rules and behaviour as sanitize-scan.sh; the tests run both.
Exit 0 if clean, 1 on findings, 2 if the scan could not be completed.
Matched values are never printed.
.PARAMETER Root
Directory to scan (tracked and not-ignored files inside a git work tree).
.PARAMETER Staged
Scan the content staged for commit instead of the working tree.
#>
[CmdletBinding()]
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSReviewUnusedParameter', 'Staged',
    Justification = 'Read by the functions below.')]
param(
    [string]$Root = ".",
    [switch]$Staged
)

$ErrorActionPreference = "Stop"

# "<name> <regex>" per line, identical to the table in sanitize-scan.sh.
$ruleTable = @'
github-token gh[pousr]_[A-Za-z0-9_]{20,}
github-fine-grained-token github_pat_[A-Za-z0-9_]{20,}
gitlab-token gl(pat|ptt|dt|rt|cbt|soat|imt|ft|oas|agent)-[0-9A-Za-z_.-]{20,}
aws-access-key-id (A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}
google-api-key AIza[0-9A-Za-z_-]{35}
google-oauth-secret GOCSPX-[A-Za-z0-9_-]{20,}
google-access-token ya29\.[0-9A-Za-z_-]{30,}
anthropic-key sk-ant-[A-Za-z0-9]{2,12}-[A-Za-z0-9_-]{32,}
openai-key sk-(proj|svcacct|admin)-[A-Za-z0-9_-]{32,}
sk-api-key (^|[^A-Za-z0-9_-])sk-[A-Za-z0-9]{24,}
stripe-key (^|[^A-Za-z0-9])(sk|rk)_(live|test|prod)_[A-Za-z0-9]{16,}
webhook-signing-secret whsec_[A-Za-z0-9+/=]{24,}
slack-token xox[abeoprs]-[A-Za-z0-9-]{10,}
slack-app-token xapp-[0-9]-[A-Za-z0-9-]{20,}
slack-webhook hooks\.slack\.com/(services|workflows|triggers)/[A-Za-z0-9+/_-]{20,}
discord-webhook discord(app)?\.com/api/webhooks/[0-9]{16,}/[A-Za-z0-9_-]{40,}
telegram-bot-token (^|[^0-9])[0-9]{8,10}:AA[A-Za-z0-9_-]{32,}
npm-token npm_[A-Za-z0-9]{36}
pypi-token pypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}
sendgrid-key SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}
huggingface-token (^|[^A-Za-z0-9_])hf_[A-Za-z0-9]{30,}
razorpay-live-key rzp_live_[A-Za-z0-9]{14}
dodo-payments-key dodo_(live|test)_[A-Za-z0-9._-]{16,}
twilio-api-key (^|[^A-Za-z0-9_])SK[0-9a-fA-F]{32}($|[^A-Za-z0-9_])
digitalocean-token do[opr]_v1_[a-f0-9]{64}
shopify-token shp(at|ca|pa|ss)_[a-fA-F0-9]{32}
supabase-secret (sb_secret_[A-Za-z0-9_-]{20,}|sbp_[a-f0-9]{40})
azure-storage-key AccountKey=[A-Za-z0-9+/]{80,}
private-key BEGIN [A-Z0-9 ]{0,30}PRIVATE KEY
credential-url (mongodb(\+srv)?|postgres(ql)?|mysql|mariadb|rediss?|amqps?|nats|smtps?|ftps?|https?)://[^/@ "'`]*:[^/@ "'`]+@[^/ "'`]+
unix-home-path /(Users|home)/[A-Za-z0-9._-]+/
windows-home-path [A-Za-z]:\\{1,2}Users\\{1,2}[A-Za-z0-9._-]+\\
'@

$allowedUrls = @(
    ':(\$[^@]*|<[^@]*>|\{[^@]*\}|%s|\*+|x{3,}|X{3,}|password|passwd|pass|pwd|secret|changeme|change-me|example|redacted|PASSWORD)@',
    '@(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0|host\.docker\.internal|([A-Za-z0-9-]+\.)*(example\.(com|org|net)|test|invalid|localhost))([:/?#]|$)'
)

function Get-Rules {
    $rules = New-Object System.Collections.Generic.List[object]
    foreach ($line in ($ruleTable -split "`r?`n")) {
        $name, $pattern = $line -split ' ', 2
        $rules.Add(@{ Name = $name; Regex = [regex]::new($pattern) })
    }

    $custom = @()
    if (Test-Path -LiteralPath ".sanitize-patterns") {
        $custom += @(Get-Content -LiteralPath ".sanitize-patterns" -Encoding UTF8 |
                Where-Object { $_.Trim() -and ($_ -notmatch '^\s*#') })
    }
    if ($env:SANITIZE_EXTRA_PATTERNS) {
        # Commas separate patterns, except inside a {m,n} quantifier.
        $custom += @($env:SANITIZE_EXTRA_PATTERNS -split '\r?\n|,(?![0-9]*\})' | Where-Object { $_.Trim() })
    }
    foreach ($pattern in $custom) {
        $rules.Add(@{ Name = "custom"; Regex = [regex]::new($pattern) })
    }
    return $rules
}

# Windows PowerShell turns redirected stderr into a terminating error under
# "Stop", so probes that are allowed to fail relax the preference locally.
function Test-GitWorkTree {
    $ErrorActionPreference = "Continue"
    $null = & git rev-parse --is-inside-work-tree 2>&1
    return $LASTEXITCODE -eq 0
}

function Invoke-GitList {
    param([string[]]$Arguments)
    $previous = [Console]::OutputEncoding
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    try {
        $raw = (& git -c core.quotepath=off @Arguments) -join "`n"
        if ($LASTEXITCODE -ne 0) { throw "git $($Arguments -join ' ') failed" }
    }
    finally {
        [Console]::OutputEncoding = $previous
    }
    return @($raw -split "`0" | Where-Object { $_ })
}

function Get-FileList {
    param([bool]$InGit)
    if ($Staged) {
        if (-not $InGit) { throw "-Staged needs a git work tree" }
        return Invoke-GitList @("diff", "--cached", "--relative", "--name-only", "-z", "--no-renames", "--diff-filter=d")
    }
    if ($InGit) {
        return Invoke-GitList @("ls-files", "-z", "--cached", "--others", "--exclude-standard")
    }
    $base = (Get-Location).ProviderPath.TrimEnd('\', '/')
    return @(Get-ChildItem -LiteralPath $base -Recurse -File -Force |
            ForEach-Object { $_.FullName.Substring($base.Length + 1) -replace '\\', '/' } |
            Where-Object { $_ -notmatch '(^|/)\.git/' })
}

# Returns the text to scan, or $null when there is nothing to read. NUL bytes are
# dropped so that UTF-16 and binary files are searched rather than skipped.
function Read-Content {
    param([string]$File)
    if ($Staged) {
        $type = & git cat-file -t ":./$File"
        if ($type -ne "blob") { return $null }
        $temp = [System.IO.Path]::GetTempFileName()
        try {
            # Start-Process keeps the bytes intact, unlike the PowerShell pipeline.
            $spec = '":./' + ($File -replace '"', '\"') + '"'
            $proc = Start-Process git -ArgumentList @("cat-file", "blob", $spec) -NoNewWindow -Wait `
                -PassThru -RedirectStandardOutput $temp -WorkingDirectory (Get-Location).ProviderPath
            if ($proc.ExitCode -ne 0) { throw "cannot read staged file: $File" }
            $bytes = [System.IO.File]::ReadAllBytes($temp)
        }
        finally {
            Remove-Item -LiteralPath $temp -Force
        }
    }
    else {
        if (-not (Test-Path -LiteralPath $File -PathType Leaf)) { return $null }
        $bytes = [System.IO.File]::ReadAllBytes((Join-Path (Get-Location).ProviderPath $File))
    }
    return [System.Text.Encoding]::UTF8.GetString($bytes).Replace("`0", "")
}

function Test-Allowed {
    param([string]$Url)
    foreach ($pattern in $allowedUrls) {
        if ($Url -cmatch $pattern) { return $true }
    }
    return $false
}

function Find-Matches {
    param([string]$File, [string]$Content, $Rules)
    $lines = $Content -split "`n"
    for ($i = 0; $i -lt $lines.Count; $i++) {
        $line = $lines[$i].TrimEnd("`r")
        if ($line.Contains("sanitize:allow")) { continue }
        foreach ($rule in $Rules) {
            $found = $rule.Regex.Matches($line)
            if ($found.Count -eq 0) { continue }
            if ($rule.Name -eq "credential-url" -and
                -not ($found | Where-Object { -not (Test-Allowed $_.Value) })) { continue }
            "[FAIL] ${File}:$($i + 1): $($rule.Name)"
        }
    }
}

function Invoke-Scan {
    $rules = Get-Rules
    $ignore = @()
    if (Test-Path -LiteralPath ".sanitizeignore") {
        $ignore = @(Get-Content -LiteralPath ".sanitizeignore" -Encoding UTF8 |
                Where-Object { $_.Trim() -and ($_ -notmatch '^\s*#') })
    }

    $inGit = Test-GitWorkTree

    $failed = $false
    $count = 0
    foreach ($file in (Get-FileList $inGit)) {
        if ($ignore | Where-Object { $file -clike $_ }) { continue }
        $content = Read-Content $file
        if ($null -eq $content) { continue }
        $count++

        $name = ($file -split '/')[-1]
        if (($name -eq ".env" -or $name -like ".env.*") -and
            ($name -notin @(".env.example", ".env.template", ".env.sample"))) {
            Write-Host "[FAIL] Committed env file detected: $file"
            $failed = $true
        }

        foreach ($finding in (Find-Matches $file $content $rules)) {
            Write-Host $finding
            $failed = $true
        }
    }

    if ($failed) {
        Write-Host "`nSanitization check failed. Remove or parameterize flagged entries."
        return 1
    }
    Write-Host "Sanitization check passed ($count files)."
    return 0
}

$exitCode = 2
try {
    Push-Location -LiteralPath $Root
    try { $exitCode = Invoke-Scan }
    finally { Pop-Location }
}
catch {
    [Console]::Error.WriteLine("sanitize-scan: $($_.Exception.Message)")
}
exit $exitCode
