/* Report automatico da riga di comando (usato dall'attività pianificata di Claude).
   Uso: node report.js <vendite.json> [AAAA-MM-GG di oggi]
   vendite.json = risposta della lettura del foglio "Vendite" (oggetto con "values", oppure elenco di righe). */
const fs = require('fs'), path = require('path'), M = require('./motore.js');
const leggi = f => JSON.parse(fs.readFileSync(f, 'utf8'));
let v = leggi(process.argv[2]);
v = Array.isArray(v) ? v : (v.values || (v.content && v.content.values));
if (!v || !v.length) throw new Error('Nessuna riga di vendita nel file');
if (/ID/i.test(String(v[0][0]))) v = v.slice(1);
const oggi = process.argv[3] || new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const st = leggi(path.join(__dirname, 'storico.json')), an = leggi(path.join(__dirname, 'anagrafica.json'));
const C = M.cubo(st, M.righeCassa(v, M.creaBrandDi(an)), M.toN(oggi));
const out = M.sintesi(C, C.stores);
out.strategie = C.stores.map(s => ({ negozio: s, punti: M.strategie(C, s, C.a) }));
console.log(JSON.stringify(out, null, 1));
