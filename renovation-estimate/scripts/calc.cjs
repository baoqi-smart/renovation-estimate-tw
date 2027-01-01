const fs=require('node:fs');
try{const run=Object.values(require('./engine.js'))[0];console.log(JSON.stringify(run(JSON.parse(fs.readFileSync(0,'utf8'))),null,2))}
catch(e){console.error(e.message);process.exitCode=1}
