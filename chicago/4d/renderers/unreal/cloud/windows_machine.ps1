# T-3958: runs at each boot of the rented Windows machine (the workflow passes it as the startup
# script). Compiles Unreal from the 5.8.2 source in our private bucket with Microsoft's build tools
# (terms accepted by the owner, 2026-12-27), builds the app and copies the package, receipt and logs
# back. The workflow then deletes the machine; Google deletes it at its time limit whatever happens.
# When a build fails the workflow keeps a copy of this disk, and {"action": "windows", "resume": true}
# starts from it: the engine compiled so far is still there, and only the project is laid down again.
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
function Meta($name) {
  Invoke-RestMethod -Headers @{'Metadata-Flavor' = 'Google'} "http://metadata.google.internal/computeMetadata/v1/instance/attributes/$name"
}
$out = Meta 'results'; $source = Meta 'engine'; $commit = Meta 'commit'; $world = Meta 'world'
$rehearsal = $source -eq 'rehearsal'   # everything but the engine
$work = 'C:\w'; $engine = 'C:\ue'; $log = "$work\machine.log"
New-Item -ItemType Directory -Force $work | Out-Null
function Note($text) { "$((Get-Date).ToUniversalTime().ToString('HH:mm')) $text" | Out-File -Append -Encoding ascii $log }
function Say($text) {
  Note $text
  Set-Content -Encoding ascii "$work\STATUS" $text
  gcloud storage cp "$work\STATUS" "$out/STATUS" 2>&1 | Out-Null
}
function Finish($text) {
  gcloud storage cp $log "$out/logs/machine.log" 2>&1 | Out-Null
  if (Test-Path "$work\project\Scripts") {
    gcloud storage cp "$work\project\Scripts\*.log" "$work\project\Scripts\*.json" "$out/logs/" 2>&1 | Out-Null
  }
  Say $text
  Stop-Computer -Force   # off at once: the job that deletes this machine can wait for a runner
  exit 0
}
function Must($what, $good = @(0)) {
  if ($good -notcontains $LASTEXITCODE) { Note "$what ended with code $LASTEXITCODE"; Finish 'failed' }
}
$me = Invoke-RestMethod -Headers @{'Metadata-Flavor' = 'Google'} 'http://metadata.google.internal/computeMetadata/v1/instance/name'
if ((Test-Path "$work\started") -and "$(Get-Content "$work\started")" -eq $me) { Finish 'failed' }   # a restart never builds twice
$resume = Test-Path "$work\engine-ready"
if ($resume -and -not (Test-Path "$work\started-$me")) {
  New-Item "$work\started-$me" | Out-Null
  foreach ($old in 'project', 'package', 'world', '4d', 'source.tgz', 'build.log', 'machine.log') {
    if (Test-Path "$work\$old") { Remove-Item -Recurse -Force "$work\$old" }
  }
}

# Windows Server leaves out the media libraries the editor loads; adding them can need one restart.
if (-not (Test-Path "$work\prepared")) {
  Say 'preparing Windows'
  Set-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' LongPathsEnabled 1
  Set-MpPreference -DisableRealtimeMonitoring $true   # this machine lives a few hours and only compiles
  $feature = Install-WindowsFeature Server-Media-Foundation
  New-Item "$work\prepared" | Out-Null
  if ("$($feature.RestartNeeded)" -eq 'Yes') { Restart-Computer -Force; exit 0 }
}
Set-Content -Encoding ascii "$work\started" $me
if ($resume) { Note 'the engine is here from an earlier build' }

if (-not $rehearsal -and -not $resume) {
  Say 'copying the engine source'
  gcloud storage cp $source "$work\engine.zip" 2>&1 | Out-File -Append -Encoding ascii $log; Must 'copying the engine source'
}
gcloud storage cp "$out/source.tgz" "$work\source.tgz" 2>&1 | Out-File -Append -Encoding ascii $log; Must 'copying the project'
if (-not $rehearsal -and -not $resume) {
  New-Item -ItemType Directory -Force 'C:\x' | Out-Null
  tar -xf "$work\engine.zip" -C 'C:\x' 2>&1 | Select-Object -Last 20 | Out-File -Append -Encoding ascii $log
  # A link Windows cannot make is only a warning; a short count is not.
  Note "unpacking ended with code $LASTEXITCODE"
  $count = [IO.Directory]::GetFiles('C:\x', '*', 'AllDirectories').Count; Note "$count engine files, $([IO.Directory]::GetDirectories('C:\x', '*', 'AllDirectories').Count) folders"
  if ($count -lt 220000) { Finish 'failed' }
  Move-Item (Get-ChildItem 'C:\x' -Directory | Select-Object -First 1).FullName $engine   # short paths
}
tar -xzf "$work\source.tgz" -C $work 2>&1 | Out-File -Append -Encoding ascii $log; Must 'unpacking the project'
if (-not $rehearsal -and -not (Test-Path "$engine\Engine\Build\Build.version")) { Note 'no engine in the zip'; Finish 'failed' }

if (-not $resume) {
Say 'installing the Microsoft build tools'
# The engine lists the components it wants, in a file with comments that PowerShell cannot parse as JSON.
if ($rehearsal) { $sdk = '"SuggestedComponents": ["Microsoft.VisualStudio.Component.VC.Tools.x86.x64", "Microsoft.VisualStudio.Component.Windows11SDK.22621", "Microsoft.Net.Component.4.6.2.TargetingPack"]' }
else { $sdk = Get-Content -Raw "$engine\Engine\Config\Windows\Windows_SDK.json" }
# One module asks for the .NET Framework SDK, which Epic's list leaves to the full Visual Studio.
$parts = @('Microsoft.VisualStudio.Workload.VCTools', 'Microsoft.Net.Component.4.8.SDK', 'Microsoft.Net.Component.4.8.TargetingPack')
foreach ($list in [regex]::Matches($sdk, '(?s)"(\w*SuggestedComponents)"\s*:\s*\[(.*?)\]')) {
  if ($list.Groups[1].Value -match '2026') { continue }
  $parts += [regex]::Matches($list.Groups[2].Value, '"(Microsoft\.[\w.]+)"') | ForEach-Object { $_.Groups[1].Value }
}
# The listed workloads belong to the full Visual Studio; the build tools have the one above.
$parts = $parts | Select-Object -Unique | Where-Object { $_ -notmatch '\.Workload\.' -or $_ -match 'VCTools$' }
Note "components: $($parts -join ' ')"
Invoke-WebRequest -UseBasicParsing 'https://aka.ms/vs/17/release/vs_buildtools.exe' -OutFile "$work\vs.exe"
$wanted = @('--quiet', '--wait', '--norestart', '--nocache') + ($parts | ForEach-Object { '--add'; $_ })
$setup = Start-Process "$work\vs.exe" -ArgumentList $wanted -Wait -PassThru
if (@(0, 3010) -notcontains $setup.ExitCode) { Note "build tools ended with code $($setup.ExitCode)"; Finish 'failed' }

if ($rehearsal) {
  $cl = Get-ChildItem 'C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Tools\MSVC\*\bin\Hostx64\x64\cl.exe' -ErrorAction SilentlyContinue
  $media = Test-Path 'C:\Windows\System32\mfplat.dll'
  Note "compiler: $($cl.FullName -join ' '); media library: $media; free: $([int]((Get-PSDrive C).Free / 1GB)) GB"
  if (-not $cl -or -not $media) { Finish 'failed' }
  Set-Content -Encoding ascii "$work\build-receipt.json" '{"rehearsal": true}'
  gcloud storage cp "$work\build-receipt.json" "$out/build-receipt.json" 2>&1 | Out-Null
  Finish 'done'
}
}
Set-Location $engine
# Every platform's files: Unreal's packaging tool compiles its iPhone part too. What is here is not fetched again.
Say 'fetching the engine libraries'
& "$engine\Engine\Binaries\DotNET\GitDependencies\win-x64\GitDependencies.exe" --force --threads=16 `
  2>&1 | Select-Object -Last 3 | Out-File -Append -Encoding ascii $log; Must 'fetching the engine libraries'
if (-not $resume) {
# The two installers Epic's own Setup.bat runs.
$redist = "$engine\Engine\Extras\Redist\en-us"
$vc = Start-Process "$redist\vc_redist.x64.exe" -ArgumentList '/quiet', '/norestart' -Wait -PassThru
$gi = Start-Process msiexec.exe -ArgumentList '/i', "$redist\GameInputRedist.msi", '/quiet', '/norestart' -Wait -PassThru
Note "runtime installers ended with $($vc.ExitCode) and $($gi.ExitCode)"
Remove-Item "$work\engine.zip"
New-Item "$work\engine-ready" | Out-Null
}

$which = @()
if ($world -ne 'none') {
  Say 'copying the imported year'
  New-Item -ItemType Directory -Force "$work\world" | Out-Null
  gcloud storage rsync -r $world "$work\world" 2>&1 | Select-Object -Last 3 | Out-File -Append -Encoding ascii $log; Must 'copying the imported year'
  $which = "--world $work\world"
}

Say 'building'
# Copies what is known so far each minute, so a machine Google takes back still leaves its logs.
$beat = Start-Job -ArgumentList $work, $out {
  param($work, $out)
  while ($true) {
    Start-Sleep 60
    gcloud storage cp "$work\build.log" "$out/logs/build.log" 2>&1 | Out-Null
    gcloud storage cp "$work\project\Scripts\*.log" "$out/logs/" 2>&1 | Out-Null
  }
}
$python = "$engine\Engine\Binaries\ThirdParty\Python3\Win64\python.exe"
cmd /c "`"$python`" -X utf8 -u $work\4d\renderers\unreal\cloud\build_native.py --platform Win64 --engine $engine --commit $commit --project-dir $work\project --archive-dir $work\package $which > $work\build.log 2>&1"
$code = $LASTEXITCODE
Stop-Job $beat
Get-Content "$work\build.log" -Tail 120 | Out-File -Append -Encoding ascii $log
if (-not (Test-Path "$work\package\build-receipt.json")) { Finish 'failed' }   # a package that failed its walk is still saved

Say 'saving the build'
tar -a -cf "$work\Chicago1835-Windows.zip" -C "$work\package\Windows" . 2>&1 | Out-File -Append -Encoding ascii $log; Must 'packing the build'
$sum = (Get-FileHash -Algorithm SHA256 "$work\Chicago1835-Windows.zip").Hash.ToLower()
Set-Content -Encoding ascii "$work\SHA256SUMS.txt" "$sum  Chicago1835-Windows.zip"
gcloud storage cp "$work\Chicago1835-Windows.zip" "$work\SHA256SUMS.txt" "$work\package\build-receipt.json" "$out/" 2>&1 | Out-File -Append -Encoding ascii $log; Must 'saving the build'
if ($code -ne 0) { Finish 'failed' }
Finish 'done'
