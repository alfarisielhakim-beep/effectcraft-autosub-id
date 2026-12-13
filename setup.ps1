$ErrorActionPreference = "Stop"

$BaseDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BinDir = Join-Path $BaseDir "bin"
$UvExe = Join-Path $BinDir "uv.exe"
$VenvDir = Join-Path $BaseDir ".venv"
$JobsDir = Join-Path $BaseDir "jobs"

$env:UV_CACHE_DIR = Join-Path $BaseDir "cache\uv"
$env:UV_PYTHON_INSTALL_DIR = Join-Path $BaseDir "python"

Write-Host "[1/5] Menyiapkan uv & Python 3.12..."
New-Item -ItemType Directory -Force -Path $BinDir, $JobsDir, $env:UV_CACHE_DIR, $env:UV_PYTHON_INSTALL_DIR | Out-Null

if (-not (Test-Path $UvExe)) {
    $UvCmd = Get-Command uv -ErrorAction SilentlyContinue
    if ($UvCmd) {
        $UvExe = $UvCmd.Source
    } else {
        $ZipPath = Join-Path $BinDir "uv.zip"
        Invoke-WebRequest -Uri "https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-pc-windows-msvc.zip" -OutFile $ZipPath
        Expand-Archive -Path $ZipPath -DestinationPath $BinDir -Force
        Remove-Item $ZipPath -Force
    }
}

if (-not (Test-Path (Join-Path $VenvDir "Scripts\python.exe"))) {
    & $UvExe venv --python 3.12 $VenvDir
}

Write-Host "[2/5] Menginstall faster-whisper & CUDA dependencies..."
& $UvExe pip install --python (Join-Path $VenvDir "Scripts\python.exe") -r (Join-Path $BaseDir "requirements.txt")

Write-Host "[3/5] Menginstall font Poppins..."
$FontsSrc = Join-Path $BaseDir "fonts"
$FontsDst = Join-Path $env:LOCALAPPDATA "Microsoft\Windows\Fonts"
New-Item -ItemType Directory -Force -Path $FontsDst | Out-Null

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class FontHelper {
    [DllImport("gdi32.dll", CharSet = CharSet.Unicode)]
    public static extern int AddFontResourceW(string lpFileName);
}
"@

$RegPath = "HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts"
foreach ($FontFile in Get-ChildItem $FontsSrc -Filter "*.ttf") {
    $Target = Join-Path $FontsDst $FontFile.Name
    Copy-Item $FontFile.FullName $Target -Force
    $FontTitle = ($FontFile.BaseName -replace "-", " ") + " (TrueType)"
    Set-ItemProperty -Path $RegPath -Name $FontTitle -Value $Target
    [void][FontHelper]::AddFontResourceW($Target)
}

Write-Host "[4/5] Memasang panel AutoSubtitleID.jsx ke EffectCraft..."
$PanelDir = Join-Path $env:APPDATA "EffectCraft\Scripts\ScriptUI Panels"
New-Item -ItemType Directory -Force -Path $PanelDir | Out-Null

$EscapedJobs = ($JobsDir -replace "\\", "\\\\")
$JsxContent = Get-Content (Join-Path $BaseDir "AutoSubtitleID.jsx") -Raw -Encoding UTF8
$JsxContent = $JsxContent.Replace("D:\\effectcraft-autosub\\jobs", $EscapedJobs)
[System.IO.File]::WriteAllText((Join-Path $PanelDir "AutoSubtitleID.jsx"), $JsxContent, (New-Object System.Text.UTF8Encoding($false)))

$PrefsPath = Join-Path $env:APPDATA "EffectCraft\prefs.json"
if (Test-Path $PrefsPath) {
    $PrefsRaw = Get-Content $PrefsPath -Raw -Encoding UTF8
    if ($PrefsRaw -match '"allowScriptsWriteFiles"\s*:\s*false') {
        $PrefsRaw = $PrefsRaw -replace '"allowScriptsWriteFiles"\s*:\s*false', '"allowScriptsWriteFiles": true'
        [System.IO.File]::WriteAllText($PrefsPath, $PrefsRaw, (New-Object System.Text.UTF8Encoding($false)))
    }
}

Write-Host "[5/5] Menjalankan worker & memasang Startup shortcut..."
$StartupDir = [Environment]::GetFolderPath("Startup")
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut((Join-Path $StartupDir "EffectCraftAutoSubWorker.lnk"))
$Shortcut.TargetPath = "wscript.exe"
$Shortcut.Arguments = "`"$(Join-Path $BaseDir 'Start_Worker.vbs')`""
$Shortcut.WorkingDirectory = $BaseDir
$Shortcut.Save()

Start-Process "wscript.exe" -ArgumentList "`"$(Join-Path $BaseDir 'Start_Worker.vbs')`""

Write-Host ""
Write-Host "Setup selesai! Buka EffectCraft -> Window -> AutoSubtitleID.jsx"
