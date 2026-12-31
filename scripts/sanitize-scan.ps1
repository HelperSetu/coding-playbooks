<#
.SYNOPSIS
Generic public-sanitization and secret-hygiene scanner (PowerShell).
Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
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
stripe-key (^|[^A-Za-z0-9])((sk|rk)_(live|test|prod)|pk_live)_[A-Za-z0-9]{16,}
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
openrouter-key sk-or-v1-[a-f0-9]{64}
groq-key (^|[^A-Za-z0-9_])gsk_[A-Za-z0-9]{40,}
xai-key (^|[^A-Za-z0-9_-])xai-[A-Za-z0-9]{40,}
replicate-token (^|[^A-Za-z0-9_])r8_[A-Za-z0-9]{30,}
aws-secret-access-key [Aa][Ww][Ss]_?[Ss][Ee][Cc][Rr][Ee][Tt]_?[Aa][Cc][Cc][Ee][Ss][Ss]_?[Kk][Ee][Yy]["']?[ ]*[:=][ ]*["']?[A-Za-z0-9/+]{40}
supabase-service-role-jwt eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*(InJvbGUiOiJzZXJ2aWNlX3JvbGUi|Jyb2xlIjoic2VydmljZV9yb2xlI|icm9sZSI6InNlcnZpY2Vfcm9sZS)[A-Za-z0-9_-]*\.[A-Za-z0-9_-]{20,}
private-key BEGIN [A-Z0-9 ]{0,30}PRIVATE KEY
credential-url (mongodb(\+srv)?|postgres(ql)?|mysql|mariadb|rediss?|amqps?|nats|smtps?|ftps?|https?)(\+[a-z0-9]+)?://[^/@ "'`]*:[^/@ "'`]+@[^/ "'`]+
unix-home-path /(Users|home)/[A-Za-z0-9._-]+/
windows-home-path [A-Za-z]:\\{1,2}Users\\{1,2}[A-Za-z0-9._-]+\\
secret-assignment-env ^[ ]*(export[ ]+|-[ ]+)?[A-Z0-9_]*(PASSWORD|PASSWD|PWD|SECRET|SECRET_?KEY|API_?KEY|PRIVATE_?KEY|SIGNING[-_]?KEY|ACCESS_?TOKEN|AUTH_?TOKEN|TOKEN)=["']?[^ "'`,;]{6,}
'@

# Case-insensitive rules for source-code files, identical to rules-i-code in sanitize-scan.sh.
$ruleTableCodeIgnoreCase = @'
secret-assignment-code (^|[^A-Za-z0-9_])[A-Z0-9_]*(PASSWORD|PASSWD|PWD|SECRET|SECRET_?KEY|API_?KEY|PRIVATE_?KEY|SIGNING[-_]?KEY|ACCESS_?TOKEN|AUTH_?TOKEN|TOKEN)["']?[ ]*(:=|[:=])[ ]*["'][^ "'`,;]{6,}["']
secret-assignment-url [?&](access_?token|auth_?token|api_?key|token|secret|password|passwd|pwd)=[^ "'`&;,()]{6,}
bearer-token (^|[^A-Za-z0-9_])Bearer[ ]+[A-Za-z0-9._~+/=-]{20,}
'@

# Case-insensitive rules for config/env/Dockerfile/properties/YAML/shell/Markdown
# files, identical to rules-i-config in sanitize-scan.sh.
$ruleTableConfigIgnoreCase = @'
secret-assignment-config (^|[^A-Za-z0-9_])[A-Z0-9_]*(PASSWORD|PASSWD|PWD|SECRET|SECRET_?KEY|API_?KEY|PRIVATE_?KEY|SIGNING[-_]?KEY|ACCESS_?TOKEN|AUTH_?TOKEN|TOKEN)["']?[ ]*(:=|[:=])[ ]*["']?[^ "'`,;]{6,}
bearer-token (^|[^A-Za-z0-9_])Bearer[ ]+[A-Za-z0-9._~+/=-]{20,}
'@

$codeExtensions = [System.Collections.Generic.HashSet[string]]::new(
    [string[]]@(
        '.go', '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts',
        '.py', '.pyi', '.java', '.kt', '.kts', '.scala', '.rs', '.c', '.h',
        '.cc', '.cpp', '.hpp', '.cs', '.rb', '.php', '.swift', '.dart',
        '.ex', '.exs', '.erl', '.lua', '.r', '.sql', '.vue', '.svelte', '.astro'
    ),
    [System.StringComparer]::OrdinalIgnoreCase
)

$allowedUrls = @(
    ':(\$[^@]*|<[^@]*>|\{[^@]*\}|%s|\*+|x{3,}|X{3,}|password|passwd|pass|pwd|secret|changeme|change-me|example|redacted|PASSWORD)@',
    '@(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0|host\.docker\.internal|([A-Za-z0-9-]+\.)*(example\.(com|org|net)|test|invalid|localhost))([:/?#]|$)'
)

$allowedSecrets = @(
    '((:=|[:=])[ ]*["'']?|Bearer[ ]+)(\$|<|\{|%[sd]|replace[-_]|your[-_]|x{3,}|\*+|os\.|process\.env|getenv|var\.[a-z_][a-z0-9_.]*["'']?$)',
    '((:=|[:=])[ ]*["'']?|Bearer[ ]+)(change[-_]?me|example|placeholder|redacted|dummy|fake|mock|sample|todo)([-_.:/ ](value|val|key|token|secret|pass|password|passwd|pwd|here|me|please|fill|in|replace|with|your|example|sample|todo|placeholder|dummy|fake|mock|redacted|only|text|string|name|id|url|uri|host|user|db|api|auth|access|signing|private|webhook|jwt|foo|bar|baz|this|set|update|change|env|config|dev|local|test|prod|staging|production|to|something|not|real))*["'']?$',
    '((:=|[:=])[ ]*["'']?|Bearer[ ]+)(password|passwd|pwd|secret|token|api[-_]?key|secret[-_]?key|private[-_]?key|signing[-_]?key|access[-_]?token|auth[-_]?token|none|null|true|false|nil|undefined|string|opaque)(["'']?$|[ ])',
    '((:=|[:=])[ ]*["'']?|Bearer[ ]+)x-[a-z]+(-[a-z]+)*-(token|key|secret|password)["'']?$'
)

# Case-sensitive exceptions for constants that merely name an environment variable.
$allowedSecretsCs = @(
    '(^|[^A-Za-z0-9_])(Env|env_)[A-Za-z0-9_]*[ ]*(:=|[:=])[ ]*["''][A-Z][A-Z_]*_(TOKEN|TOKENS|KEY|SECRET|PASSWORD|PASSWD|PWD)["'']$',
    '(^|[^A-Za-z0-9_])(OLD)?PWD=["'']?/(bin|boot|dev|etc|home|mnt|opt|proc|root|run|srv|sys|tmp|usr|var|app|apps|workspace|workspaces|builds|github|data|code|projects|Users|Volumes|[a-z])(/[A-Za-z0-9._-]+)+/?["'']?$'
)

# In source code only, a line that is just NAME=<lookup> (as a keyword argument
# is) passes a variable on rather than holding a secret. Each form must itself
# name a secret, and a bare name also needs a following comma or bracket. Matched
# case-sensitively: an identifier is all one case, a password often is not.
$codeLookups = @(
    '^[ ]*[A-Z0-9_]+=(([a-z_][a-z0-9_]*|[A-Z_][A-Z0-9_]*)\.)+([a-z0-9_]*(password|passwd|pwd|secret|token|key)[a-z0-9_]*|[A-Z0-9_]*(PASSWORD|PASSWD|PWD|SECRET|TOKEN|KEY)[A-Z0-9_]*)(\(\))?[ ]*[\]),;}]*[ ]*((#|//).*)?$',
    '^[ ]*[A-Z0-9_]+=([a-z0-9_]*(password|passwd|pwd|secret|token|key)[a-z0-9_]*|[A-Z0-9_]*(PASSWORD|PASSWD|PWD|SECRET|TOKEN|KEY)[A-Z0-9_]*)\(\)[ ]*[\]),;}]*[ ]*((#|//).*)?$',
    '^[ ]*[A-Z0-9_]+=(([a-z_][a-z0-9_]*|[A-Z_][A-Z0-9_]*)\.)*([a-z_][a-z0-9_]*|[A-Z_][A-Z0-9_]*)(\[|\.get\()["'']([a-z0-9_-]*(password|passwd|pwd|secret|token|key)[a-z0-9_-]*|[A-Z0-9_-]*(PASSWORD|PASSWD|PWD|SECRET|TOKEN|KEY)[A-Z0-9_-]*)["''](\]|\))[ ]*[\]),;}]*[ ]*((#|//).*)?$',
    '^[ ]*[A-Z0-9_]+=(([a-z]+_)+[a-z]*(password|passwd|pwd|secret|token|key)[a-z]*(_[a-z]+)*|[a-z]*(password|passwd|pwd|secret|token|key)[a-z]*(_[a-z]+)+|([A-Z]+_)+[A-Z]*(PASSWORD|PASSWD|PWD|SECRET|TOKEN|KEY)[A-Z]*(_[A-Z]+)*|[A-Z]*(PASSWORD|PASSWD|PWD|SECRET|TOKEN|KEY)[A-Z]*(_[A-Z]+)+)[ ]*[\]),;}]+[ ]*((#|//).*)?$'
)

function Get-Rules {
    $rules = New-Object System.Collections.Generic.List[object]
    foreach ($line in ($ruleTable -split "`r?`n")) {
        $name, $pattern = $line -split ' ', 2
        $rules.Add(@{ Name = $name; Scope = "all"; Regex = [regex]::new($pattern) })
    }
    foreach ($line in ($ruleTableCodeIgnoreCase -split "`r?`n")) {
        $name, $pattern = $line -split ' ', 2
        $rules.Add(@{ Name = $name; Scope = "code"; Regex = [regex]::new($pattern, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase) })
    }
    foreach ($line in ($ruleTableConfigIgnoreCase -split "`r?`n")) {
        $name, $pattern = $line -split ' ', 2
        $rules.Add(@{ Name = $name; Scope = "config"; Regex = [regex]::new($pattern, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase) })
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
        # GNU grep reads \d as a plain d, and .NET has no [[:digit:]].
        # A doubled backslash is a literal one, so it is removed before looking.
        if (($pattern -replace '\\\\', '') -cmatch '\\[dD]|\[:[a-z]+:\]') {
            throw 'custom patterns must work in both POSIX ERE and .NET regex: write [0-9], not \d or [[:digit:]]'
        }
        # The pattern may itself be private, so it never appears in the error.
        try { $regex = [regex]::new($pattern) }
        catch { throw "invalid regular expression in custom patterns" }
        $rules.Add(@{ Name = "custom"; Scope = "all"; Regex = $regex })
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
        # A redirected stream keeps the bytes intact, unlike the PowerShell pipeline,
        # and Start-Process cannot start in a folder such as `[slug]`.
        $info = New-Object System.Diagnostics.ProcessStartInfo
        $info.FileName = "git"
        $info.Arguments = 'cat-file blob ":./' + ($File -replace '"', '\"') + '"'
        $info.WorkingDirectory = (Get-Location).ProviderPath
        $info.UseShellExecute = $false
        $info.RedirectStandardOutput = $true
        $proc = [System.Diagnostics.Process]::Start($info)
        $buffer = New-Object System.IO.MemoryStream
        $proc.StandardOutput.BaseStream.CopyTo($buffer)
        $proc.WaitForExit()
        if ($proc.ExitCode -ne 0) { throw "cannot read staged file: $File" }
        $bytes = $buffer.ToArray()
    }
    else {
        $path = Join-Path (Get-Location).ProviderPath $File
        $item = Get-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
        if ($null -eq $item -or $item.PSIsContainer) { return $null }
        # A link's target text is what gets committed; never follow it.
        if ($item.LinkType -eq "SymbolicLink") { return [string]($item.Target | Select-Object -First 1) }
        $bytes = [System.IO.File]::ReadAllBytes($path)
    }
    return [System.Text.Encoding]::UTF8.GetString($bytes).Replace("`0", "")
}

function Test-Allowed {
    param([string]$Value, [string[]]$Patterns = $allowedUrls, [switch]$IgnoreCase)
    foreach ($pattern in $Patterns) {
        if ($IgnoreCase) {
            if ($Value -imatch $pattern) { return $true }
        }
        elseif ($Value -cmatch $pattern) { return $true }
    }
    return $false
}

function Find-Matches {
    param([string]$File, [string]$Content, $Rules)
    $ext = [System.IO.Path]::GetExtension($File)
    $scope = if ($codeExtensions.Contains($ext)) { "code" } else { "config" }
    $lines = $Content -split "`n"
    for ($i = 0; $i -lt $lines.Count; $i++) {
        $line = $lines[$i].TrimEnd("`r")
        if ($line.Contains("sanitize:allow")) { continue }
        $seen = New-Object 'System.Collections.Generic.HashSet[string]'
        foreach ($rule in $Rules) {
            if ($rule.Scope -ne "all" -and $rule.Scope -ne $scope) { continue }
            $found = $rule.Regex.Matches($line)
            if ($found.Count -eq 0) { continue }
            $display = if ($rule.Name.StartsWith("secret-assignment-")) { "secret-assignment" } else { $rule.Name }
            if ($rule.Name -eq "secret-assignment-env" -and $scope -eq "code" -and
                (Test-Allowed $line $codeLookups)) { continue }
            if ($rule.Name -eq "credential-url" -and
                -not ($found | Where-Object { -not (Test-Allowed $_.Value $allowedUrls) })) { continue }
            if (($display -eq "secret-assignment" -or $rule.Name -eq "bearer-token") -and
                -not ($found | Where-Object {
                        -not (Test-Allowed $_.Value $allowedSecrets -IgnoreCase) -and
                        -not (Test-Allowed $_.Value $allowedSecretsCs)
                    })) { continue }
            if ($seen.Add($display)) { "[FAIL] ${File}:$($i + 1): $display" }
        }
    }
}

function Test-HasFiles {
    $base = (Get-Location).ProviderPath
    $first = Get-ChildItem -LiteralPath $base -Recurse -File -Force |
        Where-Object { $_.FullName.Substring($base.Length) -notmatch '(^|[\\/])\.git[\\/]' } |
        Select-Object -First 1
    return [bool]$first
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
    $skipped = 0
    foreach ($file in (Get-FileList $inGit)) {
        if ($ignore | Where-Object { $file -clike $_ }) { $skipped++; continue }
        $content = Read-Content $file
        if ($null -eq $content) { continue }
        $count++

        $name = ($file -split '/')[-1]
        $isEnvExample = $name -in @(".env.example", ".env.template", ".env.sample", "example.env", "template.env", "sample.env") -or
            $name -like "*.env.example" -or $name -like "*.env.template" -or $name -like "*.env.sample"
        if (-not $isEnvExample -and
            ($name -eq ".env" -or $name -like ".env.*" -or $name -like "*.env" -or $name -like "*.env.*")) {
            Write-Host "[FAIL] Committed env file detected: $file"
            $failed = $true
        }

        foreach ($finding in (Find-Matches $file $content $rules)) {
            Write-Host $finding
            $failed = $true
        }
    }

    if ($skipped) { Write-Host "$skipped file(s) skipped by .sanitizeignore." }
    # A clean result for a tree nothing was read from would be a false pass.
    if (-not $Staged -and $count -eq 0 -and (Test-HasFiles)) {
        throw "no files were scanned, although the directory is not empty"
    }

    if ($failed) {
        Write-Host "`nSanitization check failed. Remove or parameterize flagged entries."
        return 1
    }
    Write-Host "Sanitization check passed ($count files)."
    return 0
}

$exitCode = 2
# Started with -File inside a folder such as `[slug]`, Windows PowerShell moves
# to its own install folder. The process directory is still the right one.
if (-not [System.IO.Path]::IsPathRooted($Root) -and $PWD.ProviderPath -eq $PSHOME) {
    $Root = Join-Path ([Environment]::CurrentDirectory) $Root
}
try {
    Push-Location -LiteralPath $Root
    try { $exitCode = Invoke-Scan }
    finally { Pop-Location }
}
catch {
    [Console]::Error.WriteLine("sanitize-scan: $($_.Exception.Message)")
}
exit $exitCode
