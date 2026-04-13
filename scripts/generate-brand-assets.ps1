Add-Type -AssemblyName System.Drawing

$imagesDir = 'C:\Users\Admin\controle-gastos - CC\assets\images'
New-Item -ItemType Directory -Path $imagesDir -Force | Out-Null

$bgOuter = [System.Drawing.ColorTranslator]::FromHtml('#F4EFE7')
$tileTop = [System.Drawing.ColorTranslator]::FromHtml('#214F59')
$tileBottom = [System.Drawing.ColorTranslator]::FromHtml('#102C33')
$cream = [System.Drawing.ColorTranslator]::FromHtml('#FFF4E5')
$accent = [System.Drawing.ColorTranslator]::FromHtml('#E0A458')
$shadow = [System.Drawing.Color]::FromArgb(28, 16, 44, 51)
$mono = [System.Drawing.ColorTranslator]::FromHtml('#1A2E35')

function New-RoundedPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function New-Canvas([int]$width, [int]$height, [System.Drawing.Color]$background) {
  $bmp = New-Object System.Drawing.Bitmap $width, $height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear($background)
  return @{ Bitmap = $bmp; Graphics = $g }
}

function Draw-Symbol($g, [float]$size, [float]$offsetX, [float]$offsetY, [bool]$transparentBg, [bool]$monochrome) {
  $tileColorA = if ($monochrome) { $mono } else { $tileTop }
  $tileColorB = if ($monochrome) { $mono } else { $tileBottom }
  $barColor = if ($monochrome) { $mono } else { $cream }
  $lineColor = if ($monochrome) { $mono } else { $accent }
  $dotColor = $lineColor

  if (-not $transparentBg) {
    $shadowPath = New-RoundedPath ($offsetX + $size * 0.11) ($offsetY + $size * 0.13) ($size * 0.78) ($size * 0.78) ($size * 0.24)
    $shadowBrush = New-Object System.Drawing.SolidBrush $shadow
    $g.FillPath($shadowBrush, $shadowPath)
    $shadowBrush.Dispose()
    $shadowPath.Dispose()
  }

  $tilePath = New-RoundedPath ($offsetX + $size * 0.10) ($offsetY + $size * 0.10) ($size * 0.78) ($size * 0.78) ($size * 0.24)
  $tileBrushBounds = New-Object System.Drawing.RectangleF ($offsetX + $size * 0.10), ($offsetY + $size * 0.10), ($size * 0.78), ($size * 0.78)
  $tileBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush $tileBrushBounds, $tileColorA, $tileColorB, 45
  $g.FillPath($tileBrush, $tilePath)
  $tileBrush.Dispose()
  $tilePath.Dispose()

  $barWidth = $size * 0.10
  $radius = $barWidth / 2
  $bars = @(
    @{ x = 0.30; y = 0.56; h = 0.16 },
    @{ x = 0.43; y = 0.45; h = 0.27 },
    @{ x = 0.56; y = 0.34; h = 0.38 }
  )

  $barBrush = New-Object System.Drawing.SolidBrush $barColor
  foreach ($bar in $bars) {
    $path = New-RoundedPath ($offsetX + $size * $bar.x) ($offsetY + $size * $bar.y) $barWidth ($size * $bar.h) $radius
    $g.FillPath($barBrush, $path)
    $path.Dispose()
  }
  $barBrush.Dispose()

  $pen = New-Object System.Drawing.Pen $lineColor, ($size * 0.06)
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $points = @(
    (New-Object System.Drawing.PointF ($offsetX + $size * 0.30), ($offsetY + $size * 0.65)),
    (New-Object System.Drawing.PointF ($offsetX + $size * 0.44), ($offsetY + $size * 0.54)),
    (New-Object System.Drawing.PointF ($offsetX + $size * 0.58), ($offsetY + $size * 0.44)),
    (New-Object System.Drawing.PointF ($offsetX + $size * 0.70), ($offsetY + $size * 0.36))
  )
  $g.DrawCurve($pen, $points)
  $pen.Dispose()

  $dotBrush = New-Object System.Drawing.SolidBrush $dotColor
  $dotSize = $size * 0.09
  $g.FillEllipse($dotBrush, $offsetX + $size * 0.64, $offsetY + $size * 0.20, $dotSize, $dotSize)
  $dotBrush.Dispose()
}

function Save-Png($bitmap, [string]$path) {
  $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
}

$icon = New-Canvas 1024 1024 $bgOuter
Draw-Symbol $icon.Graphics 820 102 102 $false $false
Save-Png $icon.Bitmap (Join-Path $imagesDir 'icon.png')
$icon.Graphics.Dispose(); $icon.Bitmap.Dispose()

$favicon = New-Canvas 256 256 $bgOuter
Draw-Symbol $favicon.Graphics 208 24 24 $false $false
Save-Png $favicon.Bitmap (Join-Path $imagesDir 'favicon.png')
$favicon.Graphics.Dispose(); $favicon.Bitmap.Dispose()

$splash = New-Canvas 512 512 ([System.Drawing.Color]::Transparent)
Draw-Symbol $splash.Graphics 420 46 46 $true $false
Save-Png $splash.Bitmap (Join-Path $imagesDir 'splash-icon.png')
$splash.Graphics.Dispose(); $splash.Bitmap.Dispose()

$adaptiveBg = New-Canvas 432 432 $bgOuter
Save-Png $adaptiveBg.Bitmap (Join-Path $imagesDir 'android-icon-background.png')
$adaptiveBg.Graphics.Dispose(); $adaptiveBg.Bitmap.Dispose()

$adaptiveFg = New-Canvas 432 432 ([System.Drawing.Color]::Transparent)
Draw-Symbol $adaptiveFg.Graphics 360 36 36 $true $false
Save-Png $adaptiveFg.Bitmap (Join-Path $imagesDir 'android-icon-foreground.png')
$adaptiveFg.Graphics.Dispose(); $adaptiveFg.Bitmap.Dispose()

$monoFg = New-Canvas 432 432 ([System.Drawing.Color]::Transparent)
Draw-Symbol $monoFg.Graphics 360 36 36 $true $true
Save-Png $monoFg.Bitmap (Join-Path $imagesDir 'android-icon-monochrome.png')
$monoFg.Graphics.Dispose(); $monoFg.Bitmap.Dispose()

$logo = New-Canvas 1400 420 ([System.Drawing.Color]::Transparent)
Draw-Symbol $logo.Graphics 300 24 60 $true $false
$fontTitle = New-Object System.Drawing.Font('Segoe UI', 54, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$fontSub = New-Object System.Drawing.Font('Segoe UI', 20, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$brushTitle = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#1A2E35'))
$brushSub = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#6A7B80'))
$logo.Graphics.DrawString('FinControl', $fontTitle, $brushTitle, 360, 128)
$logo.Graphics.DrawString('Controle financeiro com clareza e ritmo diario', $fontSub, $brushSub, 364, 204)
Save-Png $logo.Bitmap (Join-Path $imagesDir 'fincontrol-logo.png')
$brushTitle.Dispose(); $brushSub.Dispose(); $fontTitle.Dispose(); $fontSub.Dispose(); $logo.Graphics.Dispose(); $logo.Bitmap.Dispose()

