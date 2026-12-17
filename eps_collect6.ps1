# k122 LocalCalc — Tur 6: mt2/mt3 penceresi + düşük L S7 katmanı + g8/g7 eşikleri
$outDir = 'd:\TBPAR\eps_data'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function Get-Eps {
  param(
    [string]$Name,
    [string]$G = '9', [string]$Gt = '4',
    [string]$S = '9', [string]$St = '4',
    [string]$M = '9', [string]$Mt = '4',
    [string]$L = '90000'
  )
  $body = "g=$G&gt=$Gt&s=$S&st=$St&m=$M&mt=$Mt&l=$L&calculateTroops=Show+Troops"
  $r = $null
  try { $r = curl.exe -s -X POST 'https://k122.net/eps' `
    -H 'Content-Type: application/x-www-form-urlencoded' --max-time 40 -d $body } catch {}
  if (-not $r) { "$Name : HATA (yanıt yok)"; Start-Sleep -Seconds 4; return }
  $r | Out-File "$outDir\${Name}_raw.html" -Encoding utf8
  $re = [regex] "<div class='troops'>[\s\S]*?<p>([^<]*)<span class='info'>\(([^)]*)\)</span></p><img class='thumbnail' src='([^']*)'><div class='count'>([^<]*)</div>"
  $items = @($re.Matches($r) | ForEach-Object {
    [pscustomobject]@{
      name   = $_.Groups[1].Value.Trim()
      health = $_.Groups[2].Value.Trim()
      img    = $_.Groups[3].Value
      count  = $_.Groups[4].Value.Trim()
    }
  })
  $items | ConvertTo-Json -Depth 3 -Compress | Out-File "$outDir\$Name.json" -Encoding utf8 -NoNewline
  "$Name : $($items.Count) birim"
  Start-Sleep -Seconds 4
}

# A) mt=2 penceresi (M6-M9 mu?)
Get-Eps -Name 't6_mt2' -Mt '2'
# B) mt=3 penceresi (M7-M9 mu?)
Get-Eps -Name 't6_mt3' -Mt '3'
# C) Düşük leadership'ta S7 katmanı eşiği (st=4, g/s/m=9-9-9)
Get-Eps -Name 't6_s7_5k' -L '5000'
Get-Eps -Name 't6_s7_10k' -L '10000'
# D) M7-WIND LORD düşük liderlikte m=8-8-8 ile var mı? (m=8 sabit)
Get-Eps -Name 't6_wind_m8_10k' -M '8' -L '10000'
Get-Eps -Name 't6_wind_m8_25k' -M '8' -L '25000'
