# k122 LocalCalc — tersine mühendislik veri toplama (saygılı hız: istek arası 3 sn)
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
  $items | ConvertTo-Json -Depth 3 | Out-File "$outDir\$Name.json" -Encoding utf8
  "$Name : $($items.Count) birim"
  Start-Sleep -Seconds 3
}

# Tur 1: Leadership taraması (sabit seviyeler) + boş leadership davranışı
Get-Eps -Name 'sweep_l_20k' -L '20000'
Get-Eps -Name 'sweep_l_45k' -L '45000'
Get-Eps -Name 'sweep_l_90k' -L '90000'
Get-Eps -Name 'sweep_l_180k' -L '180000'
Get-Eps -Name 'sweep_l_empty' -L ''
