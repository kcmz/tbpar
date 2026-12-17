# k122 LocalCalc — Tur 5: M9 katkı ağırlığı + scarface eşiği + wind lord düşük L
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

# A) M9 katkı karşılaştırması mt4'te (46k sorun noktası dahil)
Get-Eps -Name 't5_mt4_45k' -L '45000'
Get-Eps -Name 't5_mt4_50k' -L '50000'
Get-Eps -Name 't5_mt4_60k' -L '60000'
Get-Eps -Name 't5_mt4_70k' -L '70000'
Get-Eps -Name 't5_mt4_80k' -L '80000'
Get-Eps -Name 't5_mt4_120k' -L '120000'
Get-Eps -Name 't5_mt4_150k' -L '150000'
# B) J (mt1) ince tarama — M7-WIND LORD + SCARFACE
Get-Eps -Name 't5_mt1_5k' -Mt '1' -L '5000'
Get-Eps -Name 't5_mt1_10k' -Mt '1' -L '10000'
Get-Eps -Name 't5_mt1_15k' -Mt '1' -L '15000'
Get-Eps -Name 't5_mt1_20k' -Mt '1' -L '20000'
Get-Eps -Name 't5_mt1_25k' -Mt '1' -L '25000'
Get-Eps -Name 't5_mt1_30k' -Mt '1' -L '30000'
