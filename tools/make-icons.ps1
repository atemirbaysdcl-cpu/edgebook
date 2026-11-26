# Draws the app icons as PNG files.
Add-Type -AssemblyName System.Drawing
$dir = Join-Path (Split-Path $PSScriptRoot -Parent) 'icons'
New-Item -ItemType Directory -Force $dir | Out-Null
foreach ($size in 180, 192, 512) {
  $bmp = [Drawing.Bitmap]::new($size, $size)
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([Drawing.Color]::FromArgb(124, 92, 252))
  $u = $size / 32
  $pen = [Drawing.Pen]::new([Drawing.Color]::White, 2.4 * $u)
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'; $pen.LineJoin = 'Round'
  # Kept in the middle so phones can crop the corners.
  $path = [Drawing.Drawing2D.GraphicsPath]::new()
  $path.AddLines([Drawing.PointF[]]@([Drawing.PointF]::new(21 * $u, 10 * $u), [Drawing.PointF]::new(11 * $u, 10 * $u), [Drawing.PointF]::new(11 * $u, 22 * $u), [Drawing.PointF]::new(22 * $u, 22 * $u)))
  $g.DrawPath($pen, $path)
  $g.DrawLine($pen, 11 * $u, 16 * $u, 19 * $u, 16 * $u)
  $bmp.Save((Join-Path $dir "icon-$size.png"), [Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}
