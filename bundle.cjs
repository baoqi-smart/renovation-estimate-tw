// SPDX-License-Identifier: AGPL-3.0-only
const fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const files=["engine.js", "importer.js", "ledger.js", "offers.js", "negotiate.js", "common.js", "app.js", "senior.js"];
const code=files.map(read).join('\n;\n');
const html=read('shell.html').replace('<!-- CONTENT -->',()=>read('form.html')).replace('/* CSS */',()=>read('shared.css')+read('theme.css')).replace('/* JAVASCRIPT */',()=>code);
fs.writeFileSync(__dirname+'/index.html',html);
