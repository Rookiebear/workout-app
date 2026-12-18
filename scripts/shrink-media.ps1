# public/media の画像を幅480pxのJPEG（品質72）に縮める。Windows の System.Drawing を使う。
#   pwsh scripts/shrink-media.ps1
Add-Type -AssemblyName System.Drawing
$width = 480
$quality = 72
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality, [long]$quality)

$files = Get-ChildItem -Path (Join-Path $PSScriptRoot '..\public\media') -Recurse -Filter *.jpg
$before = 0; $after = 0
foreach ($f in $files) {
  $before += $f.Length
  $src = [System.Drawing.Image]::FromFile($f.FullName)
  if ($src.Width -le $width) { $src.Dispose(); $after += $f.Length; continue }
  $h = [int][math]::Round($src.Height * $width / $src.Width)
  $bmp = New-Object System.Drawing.Bitmap $width, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($src, 0, 0, $width, $h)
  $g.Dispose(); $src.Dispose()
  $tmp = "$($f.FullName).tmp"
  $bmp.Save($tmp, $codec, $params)
  $bmp.Dispose()
  Move-Item -Force $tmp $f.FullName
  $after += (Get-Item $f.FullName).Length
}
"{0} 枚：{1} KB → {2} KB" -f $files.Count, [int]($before / 1024), [int]($after / 1024)
