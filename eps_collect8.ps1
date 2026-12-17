# k122 LocalCalc — Tur 8: mt=1 pencere üst sınırı (m=9 sabit, tier1, L=90k zaten var)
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

# A) mt=1, m=9 sabit, L=90k ile pencerenin tamamı
Get-Eps -Name 't8_mt1_90k' -Mt '1'
# B) mt=1 ince L taraması (kaç kaynı M9 kapatır?)
Get-Eps -Name 't8_mt1_30k' -Mt '1' -L '30000'
Get-Eps -Name 't8_mt1_40k' -Mt '1' -L '40000'
Get-Eps -Name 't8_mt1_50k' -Mt '1' -L '50000'
Get-Eps -Name 't8_mt1_60k' -Mt '1' -L '60000'
Get-Eps -Name 't8_mt1_70k' -Mt '1' -L '70000'
Get-Eps -Name 't8_mt1_80k' -Mt '1' -L '80000'
Get-Eps -Name 't8_mt1_120k' -Mt '1' -L '120000'
Get-Eps -Name 't8_mt1_150k' -Mt '1' -L '150000'
Get-Eps -Name 't8_mt1_200k' -Mt '1' -L '200000'
