# Fetch CC0 audio for chapter 1, convert to mono 96kbps MP3 into assets/audio.
# All sources are CC0 (public domain dedication). Provenance is written to assets/audio/CREDITS.md.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$out = Join-Path $root "assets\audio"
$tmp = Join-Path $env:TEMP "chalice_audio"
New-Item -ItemType Directory -Force -Path $out, $tmp | Out-Null

$ffmpeg = (python -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())").Trim()
if (-not (Test-Path $ffmpeg)) { throw "ffmpeg not found" }

# name -> source url
$sources = @{
  "doc-open"    = "https://opengameart.org/sites/default/files/snd_use_map.mp3"
  "doc-close"   = "https://opengameart.org/sites/default/files/snd_close_map.mp3"
  "page-turn"   = "https://opengameart.org/sites/default/files/paper_sound_-_2.mp3"
  "paper-crush" = "https://opengameart.org/sites/default/files/paper_crushed_-_1.mp3"
  "fire-loop"   = "https://opengameart.org/sites/default/files/fire-1_0.ogg"
  "grind"       = "https://opengameart.org/sites/default/files/scrape-1.ogg"
  "grind-2"     = "https://opengameart.org/sites/default/files/scrape-3.ogg"
  "steam"       = "https://opengameart.org/sites/default/files/prev-steam.mp3"
  # 正统格里高利圣咏（CC0 / 公有领域），用于尾声"神迹"
  "chant"       = "https://opengameart.org/sites/default/files/chant.mp3"
  # 备选：更阴森的吟唱，暂不使用，留作气氛备选
  "chant-dark"  = "https://opengameart.org/sites/default/files/preview_mixdown.ogg"
  # 备选：管弦乐颂歌式铺陈（"欢乐颂"那种恢弘上扬），可替换尾声圣咏
  "chant-hymn"  = "https://opengameart.org/sites/default/files/4-hymn-orchestral-build_0.mp3"
}

# BGM 单独用立体声编码，并截取适合循环的一段
$bgm = @{
  "bgm-explore" = "https://opengameart.org/sites/default/files/Exploration.mp3"
}

# 名称 -> @(起始秒, 时长秒)；不在表里的整段保留
$trims = @{
  "chant"       = @(0, 46)
  "chant-dark"  = @(0, 40)
  "chant-hymn"  = @(6, 46)
  "bgm-explore" = @(9, 100)
}

foreach ($k in $sources.Keys) {
  $src = Join-Path $tmp ("src_" + $k + [IO.Path]::GetExtension($sources[$k]))
  curl.exe -sL -A "Mozilla/5.0" -o $src $sources[$k]
  if (-not (Test-Path $src) -or (Get-Item $src).Length -lt 2000) { Write-Host "[fail] $k"; continue }
  $dst = Join-Path $out ($k + ".mp3")
  if ($trims.ContainsKey($k)) {
    # 长音频只截取需要的一段，并加淡入淡出，避免首尾爆音
    $a, $b = $trims[$k]
    & $ffmpeg -y -hide_banner -loglevel error -ss $a -t $b -i $src -ac 1 -ar 44100 -b:a 96k `
      -af "afade=t=in:st=0:d=1.2,afade=t=out:st=$($b - 1.8):d=1.8" -map_metadata -1 $dst
  } else {
    & $ffmpeg -y -hide_banner -loglevel error -i $src -ac 1 -ar 44100 -b:a 96k -map_metadata -1 $dst
  }
  Write-Host ("[ok] {0}  {1} KB" -f $k, [int]((Get-Item $dst).Length / 1024))
}

# Kenney interface sounds (CC0) - picked single files out of the earlier extracted pack
$kenney = @{
  "ui-click"    = "click_002.ogg"
  "ui-hover"    = "click_001.ogg"
  "pick-up"     = "drop_002.ogg"
  "combine-ok"  = "confirmation_001.ogg"
  "denied"      = "error_004.ogg"
  "lock-rod"    = "drop_003.ogg"
  "lock-open"   = "close_004.ogg"
}
$kdir = Join-Path $tmp "ui"
foreach ($k in $kenney.Keys) {
  $src = Get-ChildItem -Path $kdir -Recurse -Filter $kenney[$k] -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $src) { Write-Host "[miss] $k ($($kenney[$k]))"; continue }
  $dst = Join-Path $out ($k + ".mp3")
  & $ffmpeg -y -hide_banner -loglevel error -i $src.FullName -ac 1 -ar 44100 -b:a 96k -map_metadata -1 $dst
  Write-Host ("[ok] {0}  {1} KB" -f $k, [int]((Get-Item $dst).Length / 1024))
}

foreach ($k in $bgm.Keys) {
  $src = Join-Path $tmp ("src_" + $k + [IO.Path]::GetExtension($bgm[$k]))
  curl.exe -sL -A "Mozilla/5.0" -o $src $bgm[$k]
  if (-not (Test-Path $src) -or (Get-Item $src).Length -lt 5000) { Write-Host "[fail] $k"; continue }
  $dst = Join-Path $out ($k + ".mp3")
  if ($trims.ContainsKey($k)) {
    $a, $b = $trims[$k]
    & $ffmpeg -y -hide_banner -loglevel error -ss $a -t $b -i $src -ac 2 -ar 44100 -b:a 96k `
      -af "afade=t=in:st=0:d=2,afade=t=out:st=$($b - 2.5):d=2.5" -map_metadata -1 $dst
  } else {
    & $ffmpeg -y -hide_banner -loglevel error -i $src -ac 2 -ar 44100 -b:a 96k -map_metadata -1 $dst
  }
  Write-Host ("[ok] {0}  {1} KB" -f $k, [int]((Get-Item $dst).Length / 1024))
}

Get-ChildItem $out -Filter *.mp3 | Measure-Object -Property Length -Sum |
  ForEach-Object { Write-Host ("total {0} files, {1} KB" -f $_.Count, [int]($_.Sum / 1024)) }
