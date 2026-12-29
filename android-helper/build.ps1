param([string]$JdkBin)
$ErrorActionPreference='Stop'
function Test-BuildResult {if($LASTEXITCODE -ne 0){throw "Android build failed with exit code $LASTEXITCODE"}}
$source=$PSScriptRoot
$project=Split-Path $source -Parent
Set-Location -LiteralPath (Join-Path $project 'tmp/android-tools')
New-Item -ItemType Directory -Force -Path classes,res/drawable,dex | Out-Null
Copy-Item "$project/pwa/icon-192.png" res/drawable/icon.png
& "$JdkBin/javac.exe" -proc:none -encoding UTF-8 --release 11 -cp android.jar -d classes "$source/HealthActivity.java" "$source/HealthReader.java" "$source/HealthSync.java"
Test-BuildResult
& "$JdkBin/jar.exe" cf helper.jar -C classes .
Test-BuildResult
& "$JdkBin/java.exe" -cp r8.jar com.android.tools.r8.D8 --min-api 34 --lib android.jar --output dex helper.jar
Test-BuildResult
.\aapt2.exe compile --dir res -o resources.zip
Test-BuildResult
.\aapt2.exe link -I android.jar --manifest "$source/AndroidManifest.xml" -o unsigned.apk resources.zip
Test-BuildResult
& "$JdkBin/jar.exe" uf unsigned.apk -C dex classes.dex
Test-BuildResult
& "$JdkBin/javac.exe" -proc:none -cp apksig.jar -d . "$source/Sign.java"
Test-BuildResult
if(!(Test-Path 'signing.p12')){
  if(!(Test-Path 'signing.dpapi')){
    $bytes=New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    ConvertTo-SecureString -String ([Convert]::ToBase64String($bytes)) -AsPlainText -Force | ConvertFrom-SecureString | Set-Content signing.dpapi
  }
}
try {
  $secret=Get-Content signing.dpapi | ConvertTo-SecureString
  $env:RF_SIGNING=[System.Net.NetworkCredential]::new('health',$secret).Password
  if(!(Test-Path 'signing.p12')){
    & "$JdkBin/keytool.exe" -genkeypair -alias health -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Repflow Health" -keystore signing.p12 -storetype PKCS12 -storepass:env RF_SIGNING
    Test-BuildResult
  }
  & "$JdkBin/java.exe" -cp '.;apksig.jar' Sign
  Test-BuildResult
} finally {Remove-Item Env:RF_SIGNING -ErrorAction SilentlyContinue}
.\aapt2.exe dump badging repflow-health.apk | Select-Object -First 10
Get-FileHash repflow-health.apk -Algorithm SHA256 | Format-List Hash
