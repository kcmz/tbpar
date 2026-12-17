const fs = require('fs');
let c = fs.readFileSync('d:/_Codes-Latest/TBPAR/src/pages/Proofs.tsx', 'utf8');
c = c.replace('    <div className=\
page\>', '      return (\n        <div className=\page\>');
fs.writeFileSync('d:/_Codes-Latest/TBPAR/src/pages/Proofs.tsx', c);
console.log('done');

