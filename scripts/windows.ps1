$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
if (-not (Test-Path -LiteralPath 'dist\index.html')) { throw 'Run npm run build first.' }

dotnet restore 'desktop\ForecastLab.csproj' --locked-mode
if ($LASTEXITCODE -ne 0) { throw 'Cannot restore the locked WebView2 package.' }
dotnet build 'desktop\ForecastLab.csproj' -c Release --no-restore
if ($LASTEXITCODE -ne 0) { throw 'Desktop build failed.' }

# Only the explicit application files and the clean Vite output go into the ZIP.
$work = Join-Path (Resolve-Path -LiteralPath 'desktop\obj').Path ('package-' + [guid]::NewGuid())
$stage = Join-Path $work 'ForecastLab'
New-Item -ItemType Directory -Path $stage | Out-Null
$files = @('ForecastLab.exe', 'ForecastLab.exe.config', 'Microsoft.Web.WebView2.Core.dll',
    'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll', 'WebView2-LICENSE.txt', 'WebView2-NOTICE.txt')
foreach ($file in $files) {
    Copy-Item -LiteralPath (Join-Path 'desktop\bin\Release\net48\win-x64' $file) -Destination $stage
}
Copy-Item -LiteralPath 'dist' -Destination (Join-Path $stage 'www') -Recurse
New-Item -ItemType Directory -Path 'release' -Force | Out-Null
$archive = 'release\ForecastLab-win-x64.zip'
Compress-Archive -LiteralPath $stage -DestinationPath $archive -Force
Copy-Item -LiteralPath $stage -Destination 'release' -Recurse -Force
$expectedParent = (Resolve-Path -LiteralPath 'desktop\obj').Path
if ((Split-Path -Parent (Resolve-Path -LiteralPath $work).Path) -eq $expectedParent) {
    Remove-Item -LiteralPath $work -Recurse -Force
}
# Some npm shells launch Windows PowerShell without Get-FileHash on the module path.
$sha = [System.Security.Cryptography.SHA256]::Create()
try {
    $digest = $sha.ComputeHash([IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $archive).Path))
    $line = [BitConverter]::ToString($digest).Replace('-', '').ToLowerInvariant() + '  ForecastLab-win-x64.zip'
    [IO.File]::WriteAllText((Join-Path $PWD 'release\SHA256SUMS.txt'), $line + "`n", [Text.Encoding]::ASCII)
    $line
} finally { $sha.Dispose() }
