# k122 LocalCalc — Tur 3: tier seviye etkileşimi + düşük Leadership eşikleri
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

# A) Tier üst-alt asimetrisi (L=90k, üst 2 alt 4 ile başlıyoruz)
Get-Eps -Name 't3_t44_hi11' -Gt '1' -St '1' -Mt '1'
# B) Pencere kayması: üstleri tek tek düşür (pencere alt sınırı mı değişiyor?)
Get-Eps -Name 't3_g44_s44_m43' -Mt '3'
Get-Eps -Name 't3_g44_s44_m42' -Mt '2'
Get-Eps -Name 't3_g44_s44_m41' -Mt '1'
# C) Düşük L eşiği: en düşük seviye grup görünür mü? (g/s/m=1-3-3, L küçük)
Get-Eps -Name 't3_low_l1k' -G '1' -S '1' -M '3' -L '1000'
Get-Eps -Name 't3_low_l5k' -G '1' -S '1' -M '3' -L '5000'
Get-Eps -Name 't3_low_g2' -G '2' -S '9' -L '90000'
Get-Eps -Name 't3_low_g8' -G '8' -L '90000'
# D) Tier karışımı: gt=1, st=4, mt=4 (tier bağımlılığı üstten mi?)
Get-Eps -Name 't3_mix_g1s4m4' -Gt '1' -St '4' -Mt '4'
Get-Eps -Name 't3_mix_g2s4m4' -Gt '2' -St '4' -Mt '4'
Get-Eps -Name 't3_mix_g3s4m4' -Gt '3' -St '4' -Mt '4'
