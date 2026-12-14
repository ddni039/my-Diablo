# 暗黑 4 資料抽取腳本（Windows 10/11）
# 用法：雙擊同資料夾的 run.bat，或在 PowerShell 執行：
#   powershell -ExecutionPolicy Bypass -File extract-d4.ps1 [-GamePath "D:\Games\Diablo IV"]
# 產出：桌面上的 d4-data-日期.zip，把它帶回 Mac 即可。
# 只讀取遊戲檔案、不修改遊戲；遊戲開著也可以執行，但建議先關掉 Battle.net 的更新。

param(
  [string]$GamePath = "",
  [string]$ToolDir = "$env:LOCALAPPDATA\my-diablo-tools"
)

$ErrorActionPreference = "Continue"
$RustyDemonVersion = "v0.9.0"
# v0.9.0 tag 指向的 commit（tag 可被移動，所以改釘 SHA）。
# 2026-12-14 查詢：git ls-remote https://github.com/HoldMyBeer-gg/rustydemon.git refs/tags/v0.9.0 "refs/tags/v0.9.0^{}"
# 是 annotated tag，取 ^{} 那行（tag 物件本身是 e13fe86e…，不能用）。該 commit 含 Cargo.lock，故可用 --locked。
$RustyDemonCommit = "64770f83b938db2c840acf6be7dea0484fc4b2dd"

# 要抽的資料夾：遊戲結構定義（base/meta）＋繁中與英文文字
$Folders = @(
  "base/meta/Item", "base/meta/ItemType", "base/meta/Affix", "base/meta/Aspect",
  "base/meta/PlayerClass", "base/meta/Season", "base/meta/Power", "base/meta/SetItemBonus",
  "base/meta/Encounter", "base/meta/GameBalance", "base/meta/ParagonGlyph", "base/meta/ParagonGlyphAffix",
  "zhTW_Text/meta/StringList", "enUS_Text/meta/StringList",
  # 暗金裝備圖示：物品圖示合集貼圖（d4data 對照出的 23 張，含 payload 像素資料）
  "**/Texture/2DInventory_Items_*.tex", "**/Texture/2DInventory_S10_ChaosArmor.tex", "**/Texture/2DInventory_WitchPowers.tex",
  "**/Texture/2DInventory_Bundle_GrabBag_Uniques.tex", "**/Texture/2DInventory_Bundle_HArmor_sor_uniq96.tex"
)

function Step($msg) { Write-Host "`n== $msg" -ForegroundColor Yellow }
function Fail($msg) { throw $msg }

$Desktop = [Environment]::GetFolderPath("Desktop")
$Log = Join-Path $Desktop "d4-extract-log.txt"
Start-Transcript -Path $Log -Force | Out-Null
try {
  # 1. 找遊戲安裝位置
  Step "1/5 尋找暗黑破壞神 4 安裝位置"
  if ($GamePath) {
    # 使用者指定路徑時不改用預設位置，避免抽到別的安裝
    if (-not (Test-Path (Join-Path $GamePath "Diablo IV.exe"))) { Fail "-GamePath 指定的資料夾裡沒有 Diablo IV.exe，請確認路徑：$GamePath" }
    $Game = $GamePath
  } else {
    $candidates = @("C:\Program Files (x86)\Diablo IV", "C:\Program Files\Diablo IV",
      "C:\Program Files (x86)\Steam\steamapps\common\Diablo IV", "D:\Diablo IV", "D:\Games\Diablo IV")
    $Game = $candidates | Where-Object { Test-Path (Join-Path $_ "Diablo IV.exe") } | Select-Object -First 1
  }
  if (-not $Game) {
    $Game = (Read-Host "找不到遊戲，請貼上安裝資料夾路徑（裡面有 Diablo IV.exe 的那層）").Trim().Trim('"').TrimEnd('\')
    if (-not (Test-Path (Join-Path $Game "Diablo IV.exe"))) { Fail "這個資料夾裡沒有 Diablo IV.exe：$Game" }
  }
  Write-Host "遊戲位置：$Game"

  # 2. 準備抽取工具 rustydemon-cli（第一次會下載並編譯，之後直接沿用）
  Step "2/5 準備抽取工具 rustydemon-cli"
  $Cli = Join-Path $ToolDir "rustydemon-cli.exe"
  # 編譯完成時把 commit SHA 寫進標記檔；沿用舊 exe 前比對，不符就重新編譯
  $CliMark = Join-Path $ToolDir "rustydemon-cli.commit"
  $builtCommit = ""
  if (Test-Path $CliMark) { $builtCommit = (Get-Content $CliMark -ErrorAction SilentlyContinue | Select-Object -First 1) }
  if (-not ((Test-Path $Cli) -and ($builtCommit -eq $RustyDemonCommit))) {
    $missing = @()
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { $missing += "Git.Git" }
    if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) { $missing += "Rustlang.Rustup" }
    if ($missing.Count -gt 0) {
      Write-Host "第一次使用需要安裝：$($missing -join '、')，以及 Visual Studio C++ 編譯工具（約 2～4 GB，需 20～40 分鐘）。"
      if ((Read-Host "現在用 winget 安裝？(Y/N)") -notmatch '^[Yy]') { Fail "已取消。" }
      foreach ($id in $missing) { winget install --id $id -e --accept-source-agreements --accept-package-agreements }
      winget install --id Microsoft.VisualStudio.2022.BuildTools -e --accept-source-agreements --accept-package-agreements `
        --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
      # 讓這個視窗認得剛裝好的指令
      $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User") + ";$env:USERPROFILE\.cargo\bin"
      if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) { Fail "安裝完成但找不到 cargo，請關掉視窗重新執行一次。" }
    }
    $src = Join-Path $ToolDir "src"
    # 既有原始碼資料夾的 commit 不符就刪掉重抓（這是工具自己的快取資料夾，刪除安全）
    if (Test-Path $src) {
      $head = (git -C $src rev-parse HEAD 2>$null)
      if ($LASTEXITCODE -ne 0 -or $head -ne $RustyDemonCommit) { Remove-Item $src -Recurse -Force }
    }
    if (-not (Test-Path $src)) {
      git clone --depth 1 --branch $RustyDemonVersion https://github.com/HoldMyBeer-gg/rustydemon.git $src
      if ($LASTEXITCODE -ne 0) { Fail "下載 rustydemon 原始碼失敗（代碼 $LASTEXITCODE）。" }
      $head = (git -C $src rev-parse HEAD)
      if ($LASTEXITCODE -ne 0 -or $head -ne $RustyDemonCommit) { Fail "rustydemon $RustyDemonVersion 的 commit 是 $head，與預期 $RustyDemonCommit 不符，已中止。" }
    }
    Push-Location $src
    cargo build --release --locked -p rustydemon-cli
    $built = $LASTEXITCODE
    Pop-Location
    if ($built -ne 0) { Fail "編譯 rustydemon-cli 失敗，請把上面的錯誤訊息截圖給我。" }
    Copy-Item (Join-Path $src "target\release\rustydemon-cli.exe") $Cli -Force
    Set-Content $CliMark $RustyDemonCommit -Encoding ASCII
  }
  Write-Host "工具：$Cli"

  # 3. 輸出資料夾
  $Stamp = Get-Date -Format "yyyyMMdd-HHmm"
  $Out = Join-Path $env:TEMP "d4-data-$Stamp"
  New-Item -ItemType Directory -Force -Path $Out | Out-Null

  # 4. 先存完整檔案清單（抽錯資料夾時，靠它找出正確路徑），再抽指定資料夾
  Step "3/5 讀取遊戲檔案清單"
  # v0.9.0 起要寫子命令 export；--output 必填（dry-run 不會寫入，只是滿足參數檢查）
  & $Cli export --archive $Game --path "*" --output $Out --dry-run --quiet 2>$null | Out-File (Join-Path $Out "file-list.txt") -Encoding utf8
  if ($LASTEXITCODE -ne 0) { Fail "讀取遊戲檔案清單失敗（代碼 $LASTEXITCODE）。" }
  Write-Host "清單共 $((Get-Content (Join-Path $Out 'file-list.txt')).Count) 行"

  Step "4/5 抽取資料"
  $report = @()
  $Required = @("base/meta/Item", "base/meta/Affix", "enUS_Text/meta/StringList")
  foreach ($f in $Folders) {
    Write-Host "  $f"
    # 用「抽之前/之後的檔案總數差」計數，不依賴輸出資料夾的命名方式
    $before = @(Get-ChildItem (Join-Path $Out "files") -Recurse -File -ErrorAction SilentlyContinue).Count
    & $Cli export --archive $Game --path $f --output (Join-Path $Out "files") --quiet
    if ($LASTEXITCODE -ne 0) { Fail "抽取 $f 失敗（代碼 $LASTEXITCODE）。" }
    $after = @(Get-ChildItem (Join-Path $Out "files") -Recurse -File -ErrorAction SilentlyContinue).Count
    $report += "$f`t$($after - $before)"
    if (($after - $before) -eq 0 -and $Required -contains $f) { Fail "必要資料夾 $f 抽到 0 個檔案，已中止（資料夾保留在 $Out）。" }
  }
  $report | Set-Content (Join-Path $Out "extract-report.txt") -Encoding UTF8
  Copy-Item (Join-Path $Game ".build.info") $Out -ErrorAction SilentlyContinue
  $report | ForEach-Object { Write-Host "  $_" }
  if (($report | Where-Object { $_ -like "zhTW_Text*`t0" })) {
    Write-Host "`n[注意] 沒抽到繁中文字。請在 Battle.net 把遊戲語言設成繁體中文、等下載完成後再執行一次。" -ForegroundColor Red
  }

  # 5. 壓縮到桌面
  Step "5/5 壓縮"
  $Zip = Join-Path $Desktop "d4-data-$Stamp.zip"
  Compress-Archive -Path "$Out\*" -DestinationPath $Zip -Force -ErrorAction Stop
  if (-not (Test-Path $Zip) -or (Get-Item $Zip).Length -le 0) { Fail "壓縮檔未產生或大小為 0，已保留資料夾：$Out" }
  Remove-Item $Out -Recurse -Force
  Write-Host "`n完成！請把這個檔案帶回 Mac：`n$Zip" -ForegroundColor Green
} catch {
  Write-Host "`n[錯誤] $_" -ForegroundColor Red
  Write-Host "執行紀錄在桌面：$Log，請把它傳給我。" -ForegroundColor Red
} finally {
  Stop-Transcript | Out-Null
  Read-Host "`n按 Enter 結束"
}
