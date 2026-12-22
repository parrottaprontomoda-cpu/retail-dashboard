/* =====================================================================
   ACCESSO DATI — porta protetta per Analisi Store e Riconciliazione
   Le pagine su GitHub non leggono più i fogli "pubblicati sul web": chiedono i dati
   a questa web app, che risponde solo a chi inserisce la password.

   MESSA IN FUNZIONE (una volta sola)
   1. script.google.com → Nuovo progetto "Accesso Dati" → incolla tutto questo file.
   2. Impostazioni progetto → Proprietà script → aggiungi  PASSWORD = la password scelta (almeno 10 caratteri).
   3. Esegui la funzione  imposta  e autorizza. La password viene trasformata in impronta e cancellata.
   4. Distribuisci → Nuova distribuzione → App web → Esegui come: Me → Accesso: Chiunque. Copia l'indirizzo /exec.
   Cambiare password: ripeti i punti 2 e 3. Far uscire tutti i dispositivi: esegui  esciTutti.
   ===================================================================== */
var POS = '12fAe5wo9IUVTUhLarX5LswgNIpRzT-GOrqOuWU5ZKOM';
var FOGLI = {
  vendite: { id: POS, gid: 1352769388, range: 'A:Y' },
  clienti: { id: POS, gid: 2004428740, range: 'A:I' },   // solo le colonne usate dalla dashboard
  note:    { id: '1OlxI1A6wuhvH0gnfo3VnkyQ58kWBgIfJAVIjUIuZw-I', gid: 863826375, range: 'A:V' }
};
var STORICI = ['storico', 'anagrafica', 'storico_mesi'];
var ORIGINE = 'https://parrottaprontomoda-cpu.github.io/retail-dashboard/analisi-ai/';
var GIORNI = 30, MAX_ERRORI = 15, PAUSA_SEC = 900, GIRI = 300;

function props_() { return PropertiesService.getScriptProperties(); }
function b64_(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ''); }
function firma_(testo, chiave) { return b64_(Utilities.computeHmacSha256Signature(testo, chiave, Utilities.Charset.UTF_8)); }
function impronta_(pw, sale) { var h = pw; for (var i = 0; i < GIRI; i++) h = firma_(h + '|' + i, sale); return h; }
function uguali_(a, b) { a = String(a); b = String(b); var d = a.length ^ b.length; for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i % (b.length || 1)) || 0); return d === 0; }
function casuale_() { return Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid(); }

function imposta() {
  var p = props_(), pw = p.getProperty('PASSWORD');
  if (pw) {
    if (pw.length < 10) throw new Error('La password deve avere almeno 10 caratteri.');
    var sale = casuale_();
    p.setProperties({ SALE: sale, IMPRONTA: impronta_(pw, sale), SEGRETO: casuale_() });
    p.deleteProperty('PASSWORD');
  } else if (!p.getProperty('IMPRONTA')) throw new Error('Aggiungi prima la proprietà PASSWORD (Impostazioni progetto → Proprietà script).');
  // Copia gli storici nel tuo Drive privato, così poi si possono togliere da GitHub
  STORICI.forEach(function (n) {
    if (p.getProperty('FILE_' + n)) return;
    var r = UrlFetchApp.fetch(ORIGINE + n + '.json', { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('Non trovo ' + n + '.json su GitHub (' + r.getResponseCode() + ')');
    JSON.parse(r.getContentText('UTF-8'));
    p.setProperty('FILE_' + n, DriveApp.createFile('accesso-dati ' + n + '.json', r.getContentText('UTF-8'), 'application/json').getId());
  });
  // Prova di lettura dei fogli
  Object.keys(FOGLI).forEach(function (n) { console.log(n + ': ' + leggi_(n, 'A1:B2').length + ' caratteri letti, ok'); });
  console.log('Tutto pronto. Ora: Distribuisci → Nuova distribuzione → App web (Me / Chiunque).');
}
function esciTutti() { props_().setProperty('SEGRETO', casuale_()); }

function leggi_(nome, range) {
  var f = FOGLI[nome];
  var r = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + f.id + '/export?format=csv&gid=' + f.gid + '&range=' + encodeURIComponent(range || f.range),
    { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('foglio ' + nome + ' non leggibile (' + r.getResponseCode() + ')');
  return r.getContentText('UTF-8');
}
function nuovoToken_() { var s = String(Date.now() + GIORNI * 86400000); return s + '.' + firma_(s, props_().getProperty('SEGRETO')); }
function valido_(t) {
  var k = props_().getProperty('SEGRETO'), a = String(t || '').split('.');
  return !!k && a.length === 2 && /^\d{13}$/.test(a[0]) && Number(a[0]) > Date.now() && uguali_(a[1], firma_(a[0], k));
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet() { return out_({ ok: true, servizio: 'accesso dati' }); }
function doPost(e) {
  try {
    var q = JSON.parse(e.postData.contents);
    if (q.azione === 'entra') return out_(entra_(String(q.password || '')));
    if (!valido_(q.token)) return out_({ ok: false, errore: 'accesso' });
    if (q.azione !== 'dati') return out_({ ok: false, errore: 'richiesta sconosciuta' });
    var testo;
    if (Object.prototype.hasOwnProperty.call(FOGLI, q.nome)) testo = leggi_(q.nome);
    else if (STORICI.indexOf(q.nome) >= 0) testo = DriveApp.getFileById(props_().getProperty('FILE_' + q.nome)).getBlob().getDataAsString('UTF-8');
    else return out_({ ok: false, errore: 'dati sconosciuti' });
    return out_({ ok: true, gz: Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(testo, 'text/plain')).getBytes()) });
  } catch (err) {
    console.error(err);
    return out_({ ok: false, errore: 'lettura non riuscita, riprova tra poco' });
  }
}
function entra_(pw) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, errore: 'riprova tra poco' };
  try {
    var c = CacheService.getScriptCache(), n = Number(c.get('errori') || 0), p = props_();
    if (n >= MAX_ERRORI) return { ok: false, errore: 'troppi tentativi: riprova tra 15 minuti' };
    if (pw.length <= 200 && p.getProperty('IMPRONTA') && uguali_(impronta_(pw, p.getProperty('SALE')), p.getProperty('IMPRONTA'))) { c.remove('errori'); return { ok: true, token: nuovoToken_() }; }
    c.put('errori', String(n + 1), PAUSA_SEC);
    return { ok: false, errore: 'password errata' };
  } finally { lock.releaseLock(); }
}
