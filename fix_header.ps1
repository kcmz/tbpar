=
Get-Content
-Path
src\components\Header.tsx
-Raw
=
-replace
`<Link to="/events" title={t\(
'
nav.events
'
)} aria-label={t\(
'
nav.events
'
)}>\\\\n                🗓️\\\\n              </Link>\\\\n
<Link to="/events" title={t(
'
nav.events
'
)} aria-label={t(
'
nav.events
'
)}>
                🗓️
              </Link>
