# k122 LocalCalc — Tur 2: ince Leadership taraması + tier seviyeleri + seviye etkisi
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
  $r = curl.exe -s -X POST 'https://k122.net/eps' `
    -H 'Content-Type: application/x-www-form-urlencoded' --max-time 40 -d $body
  if (-not $r) { "$Name : HATA (yanıt yok)"; Start-Sleep -Seconds 3; return }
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
  Start-Sleep -Seconds 3
}

# İnce L taraması (eşikler için) — 90k zaten var
Get-Eps -Name 't2_l_5k' -L '5000'
Get-Eps -Name 't2_l_10k' -L '10000'
Get-Eps -Name 't2_l_15k' -L '15000'
Get-Eps -Name 't2_l_25k' -L '25000'
Get-Eps -Name 't2_l_30k' -L '30000'
Get-Eps -Name 't2_l_35k' -L '35000'
Get-Eps -Name 't2_l_40k' -L '40000'
Get-Eps -Name 't2_l_50k' -L '50000'
# Tier etkisi (L=90k sabit) — tier4 zaten tm/90k'de var
Get-Eps -Name 't2_tier_1' -Gt '1' -St '1' -Mt '1'
Get-Eps -Name 't2_tier_2' -Gt '2' -St '2' -Mt '2'
Get-Eps -Name 't2_tier_3' -Gt '3' -St '3' -Mt '3'
# Seviye etkisi (L=90k, tier4): g/s/m=5 tamamı, sonra tek tek
Get-Eps -Name 't2_lvl_555' -G '5' -S '5' -M '5'
Get-Eps -Name 't2_lvl_g5' -G '5'
Get-Eps -Name 't2_lvl_m5' -M '5'
