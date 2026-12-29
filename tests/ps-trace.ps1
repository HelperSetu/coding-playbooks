# Runs $env:PS_COVERAGE_TARGET with the given arguments and records which of its
# statement lines executed. Used only by the coverage run (tests/ps-coverage.mjs).
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSAvoidGlobalVars', '',
    Justification = 'Breakpoint actions run outside this scope.')]
param()

$target = $env:PS_COVERAGE_TARGET
$ast = [System.Management.Automation.Language.Parser]::ParseFile($target, [ref]$null, [ref]$null)
$lines = $ast.FindAll({
        param($node)
        $node -is [System.Management.Automation.Language.PipelineBaseAst] -or
        $node -is [System.Management.Automation.Language.ThrowStatementAst] -or
        $node -is [System.Management.Automation.Language.ExitStatementAst] -or
        $node -is [System.Management.Automation.Language.ReturnStatementAst] -or
        $node -is [System.Management.Automation.Language.ContinueStatementAst]
    }, $true) |
    Where-Object {
        # Parameter defaults and attributes are not statements that can be hit.
        $parent = $_.Parent
        while ($parent -and $parent -isnot [System.Management.Automation.Language.ParamBlockAst]) {
            $parent = $parent.Parent
        }
        -not $parent
    } |
    ForEach-Object { $_.Extent.StartLineNumber } | Sort-Object -Unique

$global:psCoverageHits = @{}
foreach ($line in $lines) {
    $null = Set-PSBreakpoint -Script $target -Line $line -Action (
        [scriptblock]::Create("`$global:psCoverageHits[$line] = `$true"))
}

$global:LASTEXITCODE = 0
try {
    & $target @args
}
catch {
    [Console]::Error.WriteLine($_)
    $global:LASTEXITCODE = 1
}
finally {
    $record = @{ script = $target; lines = @($lines); hits = @($global:psCoverageHits.Keys) }
    $file = Join-Path $env:PLAYBOOKS_PS_COVERAGE_DIR "$([guid]::NewGuid()).json"
    [System.IO.File]::WriteAllText($file, (ConvertTo-Json $record -Compress))
}
exit $LASTEXITCODE
