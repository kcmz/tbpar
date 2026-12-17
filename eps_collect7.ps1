# k122 LocalCalc — Tur 7: mt=1 penceresi + düşük L G-seviye tek katman testleri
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

# A) mt=1 M sekmeleri (M8 at 10k/30k/90k ile M9 karşılaştır)
Get-Eps -Name 't7_mt1_m8_10k' -M '8' -Mt '1' -L '10000'
Get-Eps -Name 't7_mt1_m8_30k' -M '8' -Mt '1' -L '30000'
Get-Eps -Name 't7_mt1_m7_30k' -M '7' -Mt '1' -L '30000'
Get-Eps -Name 't7_mt1_m6_30k' -M '6' -Mt '1' -L '30000'
# B) Sütun sayımı: G düşük seviye, düşük L (hangi seviyeden X6 gelir?)
Get-Eps -Name 't7_g8_l5k' -G '8' -L '5000'
Get-Eps -Name 't7_g8_l10k' -G '8' -L '10000'
Get-Eps -Name 't7_g7_l5k' -G '7' -L '5000'
Get-Eps -Name 't7_g7_l20k' -G '7' -L '20000'
# C) s=8,4 seviye
Get-Eps -Name 't7_s8_l5k' -S '8' -L '5000'
Get-Eps -Name 't7_s8_l10k' -S '8' -L '10000'
