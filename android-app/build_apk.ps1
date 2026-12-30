$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$AppDir = $PSScriptRoot
$DistDir = Join-Path $Root "frontend\dist"
$BuildDir = Join-Path $AppDir "build"
$AssetsWww = Join-Path $BuildDir "assets\www"

$SdkDir = Join-Path $env:LOCALAPPDATA "Android\Sdk"
$BuildTools = Join-Path $SdkDir "build-tools\35.0.0"
$AndroidJar = Join-Path $SdkDir "platforms\android-35\android.jar"

$Aapt2 = Join-Path $BuildTools "aapt2.exe"
$D8 = Join-Path $BuildTools "d8.bat"
$ZipAlign = Join-Path $BuildTools "zipalign.exe"
$ApkSigner = Join-Path $BuildTools "apksigner.bat"
$Keystore = Join-Path $AppDir "debug.keystore"

if (-not (Test-Path $DistDir)) { throw "frontend/dist not found! Run vite build first." }
if (-not (Test-Path $AndroidJar)) { throw "Android SDK platform 35 not found at $AndroidJar" }

Write-Host "[1/6] Cleaning & copying frontend/dist -> assets/www (excluding *.apk)..."
if (Test-Path $BuildDir) { Remove-Item -Recurse -Force $BuildDir }
New-Item -ItemType Directory -Force -Path $AssetsWww | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $BuildDir "gen"), (Join-Path $BuildDir "classes"), (Join-Path $BuildDir "dex") | Out-Null

Get-ChildItem -Path $DistDir -Recurse | Where-Object { $_.Extension -ne ".apk" } | ForEach-Object {
    $rel = $_.FullName.Substring($DistDir.Length).TrimStart('\', '/')
    $dest = Join-Path $AssetsWww $rel
    if ($_.PSIsContainer) {
        New-Item -ItemType Directory -Force -Path $dest | Out-Null
    } else {
        $parent = Split-Path -Parent $dest
        if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
        Copy-Item -Force $_.FullName $dest
    }
}

Write-Host "[2/6] Compiling resources with aapt2..."
$CompiledZip = Join-Path $BuildDir "compiled_res.zip"
& $Aapt2 compile --dir (Join-Path $AppDir "res") -o $CompiledZip
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }

$UnalignedApk = Join-Path $BuildDir "unaligned.apk"
& $Aapt2 link `
    -o $UnalignedApk `
    -I $AndroidJar `
    --manifest (Join-Path $AppDir "AndroidManifest.xml") `
    --java (Join-Path $BuildDir "gen") `
    $CompiledZip
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

Write-Host "[3/6] Compiling Java sources (target 11 bytecode)..."
$JavaFiles = @(
    Get-ChildItem -Path (Join-Path $BuildDir "gen") -Recurse -Filter "*.java" | ForEach-Object { $_.FullName }
    Get-ChildItem -Path (Join-Path $AppDir "src") -Recurse -Filter "*.java" | ForEach-Object { $_.FullName }
)
& javac --release 11 -classpath $AndroidJar -d (Join-Path $BuildDir "classes") $JavaFiles
if ($LASTEXITCODE -ne 0) { throw "javac failed" }

Write-Host "[4/6] Converting bytecode to DEX with d8..."
$ClassFiles = Get-ChildItem -Path (Join-Path $BuildDir "classes") -Recurse -Filter "*.class" | ForEach-Object { $_.FullName }
& $D8 --min-api 24 --lib $AndroidJar --output (Join-Path $BuildDir "dex") $ClassFiles
if ($LASTEXITCODE -ne 0) { throw "d8 failed" }

# Add classes.dex AND assets/www/** with STRICT POSIX forward slashes '/'!
# (aapt2 -A on Windows stores '\' backslashes which breaks Android AssetManager.open!)
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$Zip = [System.IO.Compression.ZipFile]::Open($UnalignedApk, [System.IO.Compression.ZipArchiveMode]::Update)
[System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($Zip, (Join-Path $BuildDir "dex\classes.dex"), "classes.dex", [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null

$assetFiles = Get-ChildItem -Path $AssetsWww -Recurse -File
foreach ($af in $assetFiles) {
    $relPosix = $af.FullName.Substring($AssetsWww.Length).TrimStart('\', '/').Replace('\', '/')
    $entryName = "assets/www/$relPosix"
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($Zip, $af.FullName, $entryName, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
}
$Zip.Dispose()

# Assert assets/www/index.html exists with POSIX forward slashes and ZERO backslashes
$CheckZip = [System.IO.Compression.ZipFile]::OpenRead($UnalignedApk)
$BadEntries = @($CheckZip.Entries | Where-Object { $_.FullName -like "*\*" })
$HasIndex = ($CheckZip.Entries | Where-Object { $_.FullName -eq "assets/www/index.html" }).Count -eq 1
$TotalWww = ($CheckZip.Entries | Where-Object { $_.FullName -like "assets/www/*" }).Count
$CheckZip.Dispose()
if (-not $HasIndex) { throw "FATAL: assets/www/index.html missing from APK!" }
if ($BadEntries.Count -gt 0) { throw "FATAL: Found $($BadEntries.Count) entries with Windows backslash paths in APK!" }
Write-Host "  Verified $TotalWww POSIX assets/www/* entries (0 backslashes, index.html OK)."

Write-Host "[5/6] Zipaligning APK..."
$AlignedApk = Join-Path $BuildDir "aligned.apk"
& $ZipAlign -f -p 4 $UnalignedApk $AlignedApk
if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

Write-Host "[6/6] Signing APK with debug keystore (v1 + v2 + v3)..."
if (-not (Test-Path $Keystore)) {
    $KtCmd = Get-Command keytool -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
    if (-not $KtCmd) {
        $KtCmd = Get-ChildItem "C:\Program Files\Java" -Recurse -Filter "keytool.exe" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
    }
    if ($KtCmd) {
        & $KtCmd -genkeypair -keystore $Keystore -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Annadata AI,O=Annadata,C=IN" | Out-Null
    } elseif (Test-Path "$env:USERPROFILE\.android\debug.keystore") {
        Copy-Item "$env:USERPROFILE\.android\debug.keystore" $Keystore
    } else {
        throw "keytool.exe not found!"
    }
}
$OutRoot = Join-Path $Root "Annadata-AI.apk"
$OutPublic = Join-Path $Root "frontend\public\annadata-ai.apk"
& $ApkSigner sign --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --ks $Keystore --ks-pass pass:android --key-pass pass:android --ks-key-alias androiddebugkey --out $OutRoot $AlignedApk
if ($LASTEXITCODE -ne 0) { throw "apksigner failed" }

Copy-Item -Force $OutRoot $OutPublic
& $ApkSigner verify $OutRoot
if ($LASTEXITCODE -ne 0) { throw "apksigner verify failed" }

$SizeMb = [math]::Round((Get-Item $OutRoot).Length / 1MB, 2)
Write-Host "SUCCESS! Built & verified signed APK:"
Write-Host "  $OutRoot ($SizeMb MB)"
Write-Host "  $OutPublic ($SizeMb MB)"
