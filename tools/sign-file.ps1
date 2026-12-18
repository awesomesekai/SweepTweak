#Requires -Version 5.1
param(
    [Parameter(Mandatory = $true)][string]$File
)

$ErrorActionPreference = 'Stop'

try {
    if (-not (Test-Path -LiteralPath $File -PathType Leaf)) { throw ('Файл для подписи не найден: ' + $File) }

    $thumbprint = ([string]$env:SWEEPTWEAK_SIGN_THUMBPRINT).Trim()
    $cert = $null
    if ($thumbprint) {
        foreach ($store in @('Cert:\CurrentUser\My', 'Cert:\LocalMachine\My')) {
            $candidate = Get-ChildItem -LiteralPath $store -ErrorAction SilentlyContinue |
                Where-Object { $_.Thumbprint -eq $thumbprint -and $_.HasPrivateKey } |
                Select-Object -First 1
            if ($candidate) { $cert = $candidate; break }
        }
        if (-not $cert) { throw ('Сертификат подписи с отпечатком ' + $thumbprint + ' не найден или не содержит закрытый ключ') }
    } else {
        # Development fallback: a self-signed cert with "SweepTweak" in its subject.
        $cert = Get-ChildItem 'Cert:\CurrentUser\My', 'Cert:\LocalMachine\My' -ErrorAction SilentlyContinue |
            Where-Object {
                $_.HasPrivateKey -and
                $_.Subject -like '*SweepTweak*' -and
                ($_.EnhancedKeyUsageList.ObjectId -contains '1.3.6.1.5.5.7.3.3')
            } |
            Sort-Object NotAfter -Descending |
            Select-Object -First 1
    }
    if (-not $cert) {
        throw 'Сертификат подписи не настроен: задайте SWEEPTWEAK_SIGN_THUMBPRINT или установите self-signed dev-сертификат SweepTweak.'
    }

    $timestamp = ([string]$env:SWEEPTWEAK_SIGN_TIMESTAMP).Trim()
    if (-not $timestamp) { $timestamp = 'http://timestamp.digicert.com' }

    $arguments = @{
        FilePath = $File
        Certificate = $cert
        HashAlgorithm = 'SHA256'
        ErrorAction = 'Stop'
    }
    try {
        $result = Set-AuthenticodeSignature @arguments -TimestampServer $timestamp
    } catch {
        # A timestamp provider can be unavailable. Signing without a timestamp is
        # still valid while the certificate is valid, so retry without it.
        Write-Warning ('Timestamp failed, signing without timestamp: ' + $_.Exception.Message)
        $result = Set-AuthenticodeSignature @arguments
    }
    if ($result.SignatureType -eq 'None') {
        throw ('Подпись не образована: ' + [string]$result.StatusMessage)
    }
    Write-Output ('signed: ' + $File + ' [' + $result.SignatureType + '; ' + $result.Status + ']')
    exit 0
}
catch {
    Write-Error $_.Exception.Message
    exit 1
}
