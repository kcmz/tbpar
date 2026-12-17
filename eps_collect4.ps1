# k122 LocalCalc — Tur 4: tier penceresi katmanları + gritty tier bağımlılığı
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

# A) Üst pencere mi? g7-9 sabit, tier düşür (üst=max dehlizine bakalım: G7 ne olurdu?)
Get-Eps -Name 't4_g7t4' -G '7'
Get-Eps -Name 't4_g7t1' -G '7' -Gt '1'
Get-Eps -Name 't4_g7t2' -G '7' -Gt '2'
Get-Eps -Name 't4_g6t4' -G '6'
Get-Eps -Name 't4_g6t1' -G '6' -Gt '1'
# B) Tier karışımı: G katmanı sabit, S katmanını düşür (S pencere aynı mı?)
Get-Eps -Name 't4_s3' -St '3'
Get-Eps -Name 't4_s1' -St '1'
# C) Karışık: gt=4,st=1 (S üst G alt mı?)
Get-Eps -Name 't4_g4s1' -Gt '4' -St '1'
Get-Eps -Name 't4_g1s4' -Gt '1' -St '4'
