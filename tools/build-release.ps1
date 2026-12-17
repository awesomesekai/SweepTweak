#requires -Version 5.1
<#
.SYNOPSIS
    Собирает чистый релизный ZIP SweepTweak.
.DESCRIPTION
    В архив попадают только файлы, нужные пользователю:
    SweepTweak.bat, README.md, CHANGELOG.md, web/, engine/, docs/.
    QA-профили, _qa, ._archive, .git, dist и служебные файлы исключаются.
#>
param()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$engineFile = Join-Path $root 'engine\Engine.ps1'
$engineText = [IO.File]::ReadAllText($engineFile, [Text.Encoding]::UTF8)
if ($engineText -notmatch '\$script:Version\s*=\s*''([^'']+)''') {
    throw 'Не найдена версия в engine\Engine.ps1'
}
$version = [string]$Matches[1]
$releaseName = 'SweepTweak-v' + $version
$distDir = Join-Path $root 'dist'
$stage = Join-Path $distDir ('stage-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$releaseDir = Join-Path $stage $releaseName
$zip = Join-Path $distDir ($releaseName + '.zip')

# Проверяем, что PowerShell-файлы сохранены с UTF-8 BOM.
$psFiles = @(
    (Join-Path $root 'web\server.ps1'),
    (Join-Path $root 'engine\Engine.ps1'),
    (Join-Path $root 'engine\Tools.ps1'),
    (Join-Path $root 'engine\Optimization.ps1'),
    (Join-Path $root 'engine\Targets.psd1'),
    (Join-Path $root 'engine\Strings.psd1')
)
foreach ($f in $psFiles) {
    $bytes = [IO.File]::ReadAllBytes($f)
    if ($bytes.Length -lt 3 -or $bytes[0] -ne 0xEF -or $bytes[1] -ne 0xBB -or $bytes[2] -ne 0xBF) {
        throw ('PS-файл без UTF-8 BOM: ' + $f)
    }
}

if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
[void](New-Item -ItemType Directory -Force -Path $releaseDir)

$items = @('SweepTweak.bat', 'README.md', 'CHANGELOG.md', 'web', 'engine', 'docs')
foreach ($item in $items) {
    $src = Join-Path $root $item
    if (-not (Test-Path -LiteralPath $src)) { throw ('Нет обязательного файла/папки: ' + $item) }
    $dst = Join-Path $releaseDir $item
    if (Test-Path -LiteralPath $src -PathType Container) {
        Copy-Item -LiteralPath $src -Destination $dst -Recurse -Force
    } else {
        Copy-Item -LiteralPath $src -Destination $dst -Force
    }
}

if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
Compress-Archive -LiteralPath $releaseDir -DestinationPath $zip -CompressionLevel Optimal

$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
$sumFile = $zip + '.sha256'
Set-Content -LiteralPath $sumFile -Value ($hash + '  ' + [IO.Path]::GetFileName($zip)) -Encoding ASCII

try { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue } catch { }

Write-Host ''
Write-Host ('  Релиз собран: ' + $zip) -ForegroundColor Cyan
Write-Host ('  Версия: ' + $version) -ForegroundColor White
Write-Host ('  SHA-256: ' + $hash) -ForegroundColor White
Write-Host ('  Контрольная сумма: ' + $sumFile) -ForegroundColor DarkGray
Write-Host '  Не забудьте приложить ZIP к GitHub Release и заполнить Release notes.' -ForegroundColor DarkGray
Write-Host ''
