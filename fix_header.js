const fs = require('fs');
let content = fs.readFileSync('src/components/Header.tsx', 'utf-8');
content = content.replace(/<Link to=\
\/events\ title=\{t\('nav\.events'\)\} aria-label=\{t\('nav\.events'\)\}\>\\n                🗓️\\n              <\/Link>\\n/g, '<Link to=\/events\ title={t(\'nav.events\')} aria-label={t(\'nav.events\')}>
                🗓️
              </Link>');
console.log('Done');
