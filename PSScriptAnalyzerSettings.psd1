@{
    Severity     = @('Error', 'Warning')
    ExcludeRules = @(
        # These are command-line scripts whose findings belong on the host.
        'PSAvoidUsingWriteHost',
        # "Get-Rules", "Get-Conflicts" and "Find-Matches" return collections.
        'PSUseSingularNouns'
    )
}
