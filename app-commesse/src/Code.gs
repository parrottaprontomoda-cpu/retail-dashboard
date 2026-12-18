/** Web app, accessi, ricerca prodotto, salvataggio scheda. Le funzioni senza "_" sono chiamate dalla pagina. */

function doGet() {
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('Schede prodotto')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ------------------------------------------------------------- fogli */

function db_() {
  var id = prop_('DB_ID');
  if (!id) throw new Error('App non ancora configurata: esegui setup() dall\'editor.');
  return SpreadsheetApp.openById(id);
}

function righe_(sh) {
  var v = sh.getDataRange().getValues();
  var h = (v.shift() || []).map(function (x) { return String(x).trim(); });
  return v.map(function (r, i) { var o = { _riga: i + 2 }; h.forEach(function (k, j) { o[k] = r[j]; }); return o; });
}

function registra_(utente, azione, codice, dettagli) {
  try {
    db_().getSheetByName('REGISTRO').appendRow([new Date(), utente ? utente.nome : '', utente ? utente.negozio : '',
      azione, codice || '', String(dettagli || '').slice(0, 1000)]);
  } catch (e) { console.error(e); }
}

/* ------------------------------------------------------------- accesso con PIN */

function login(pin) {
  pin = String(pin || '').trim();
  if (!/^\d{4,8}$/.test(pin)) throw new Error('PIN non valido');
  var u = righe_(db_().getSheetByName('UTENTI')).filter(function (r) {
    return String(r.PIN).trim() === pin && String(r.ATTIVO).trim().toUpperCase() !== 'NO';
  })[0];
  if (!u) {
    Utilities.sleep(1200);   // rallenta chi prova i PIN a caso
    throw new Error('PIN non riconosciuto o accesso disattivato');
  }
  var utente = {
    nome: String(u.NOME), negozio: String(u.NEGOZIO || ''),
    admin: String(u.RUOLO).trim().toUpperCase() === 'ADMIN',
    limite: Number(u.LIMITE_IMMAGINI_GIORNO) || CFG.LIMITE_IMMAGINI_PREDEFINITO, pin: pin
  };
  var token = Utilities.getUuid();
  CacheService.getScriptCache().put('tk_' + token, JSON.stringify(utente), CFG.ORE_SESSIONE * 3600);
  registra_(utente, 'ACCESSO', '', '');
  return { token: token, nome: utente.nome, negozio: utente.negozio, admin: utente.admin, elenchi: elenchi_() };
}

/** Controlla il token e che il PIN sia ancora attivo (un accesso tolto vale subito). */
function utente_(token) {
  var s = token && CacheService.getScriptCache().get('tk_' + token);
  if (!s) throw new Error('SESSIONE_SCADUTA');
  var u = JSON.parse(s);
  var attivo = righe_(db_().getSheetByName('UTENTI')).some(function (r) {
    return String(r.PIN).trim() === u.pin && String(r.ATTIVO).trim().toUpperCase() !== 'NO';
  });
  if (!attivo) throw new Error('SESSIONE_SCADUTA');
  return u;
}

/* ------------------------------------------------------------- elenchi per i menu */

/** Valori già usati in Gestione immagini: stagioni, tipi, sottocategorie, prodotti, materiali. */
function elenchi_() {
  var cache = CacheService.getScriptCache();
  var c = cache.get('elenchi');
  if (c) return JSON.parse(c);
  var sh = SpreadsheetApp.openById(CFG.IMMAGINI_ID).getSheetByName(CFG.IMMAGINI_FOGLIO);
  var n = sh.getLastRow();
  var da = Math.max(2, n - 3000);
  var v = sh.getRange(da, 1, n - da + 1, 17).getValues();
  var uniq = function (col) {
    var s = {};
    v.forEach(function (r) { var x = String(r[col] || '').trim().toUpperCase(); if (x) s[x] = (s[x] || 0) + 1; });
    return Object.keys(s).sort(function (a, b) { return s[b] - s[a]; }).slice(0, 80);
  };
  var out = { prodotti: uniq(2), stagioni: uniq(11), tipi: uniq(12), materiali: uniq(13), sottocategorie: uniq(16) };
  cache.put('elenchi', JSON.stringify(out), 3600);
  return out;
}

/* ------------------------------------------------------------- ricerca in BIGDATA */

/**
 * Cerca per EAN, codice interno (CODI) o codice fornitore (CODICE) nel foglio ARCHIVIO.
 * Restituisce il modello con tutte le varianti (colori e taglie) dello stesso codice.
 */
function cercaProdotto(token, q) {
  var u = utente_(token);
  q = String(q || '').trim();
  if (!q) throw new Error('Scrivi o spara un codice');
  var sh = SpreadsheetApp.openById(CFG.BIGDATA_ID).getSheetByName(CFG.BIGDATA_FOGLIO);
  var n = sh.getLastRow();
  var trova = function (col) {
    return sh.getRange(2, col, n - 1, 1).createTextFinder(q).matchEntireCell(true).findAll().map(function (c) { return c.getRow(); });
  };
  var rows = trova(COL_ARCH.EAN);
  var trovatoPer = 'EAN';
  if (!rows.length) { rows = trova(COL_ARCH.CODI); trovatoPer = 'codice interno'; }
  if (!rows.length) { rows = trova(COL_ARCH.CODICE); trovatoPer = 'codice fornitore'; }
  if (!rows.length) {
    registra_(u, 'CERCA_NON_TROVATO', q, '');
    return { trovato: false, q: q };
  }
  var leggi = function (r) { return sh.getRange(r, 1, 1, COL_ARCH.LIS5).getValues()[0]; };
  var prima = leggi(rows[0]);
  var codice = String(prima[COL_ARCH.CODICE - 1] || '').trim();
  // tutte le varianti dello stesso codice fornitore (o dello stesso codice interno)
  var varianti = codice ? trova2_(sh, n, COL_ARCH.CODICE, codice) : rows;
  var V = varianti.slice(0, 300).map(leggi);
  var set = function (col) {
    var s = []; V.forEach(function (r) { var x = String(r[col - 1] || '').trim(); if (x && s.indexOf(x) < 0) s.push(x); }); return s;
  };
  var g = function (col) { return String(prima[col - 1] || '').trim(); };
  var prezzo = num_(prima[COL_ARCH.LIS5 - 1]) || num_(prima[COL_ARCH.LIS3 - 1]);
  var res = {
    trovato: true, q: q, trovatoPer: trovatoPer,
    brand: g(COL_ARCH.BRAND), codice: codice, codiceInterno: g(COL_ARCH.CODI),
    ean: trovatoPer === 'EAN' ? q : g(COL_ARCH.EAN),
    descrizione: g(COL_ARCH.DESCR) || g(COL_ARCH.DESCRIZIONE) || g(COL_ARCH.DESCRIZIONE2),
    colori: set(COL_ARCH.DESCR_COLORE).length ? set(COL_ARCH.DESCR_COLORE) : set(COL_ARCH.COLORE),
    taglie: set(COL_ARCH.MIS),
    coloreLetto: g(COL_ARCH.DESCR_COLORE) || g(COL_ARCH.COLORE),
    prezzo: prezzo,
    fotoGia: fotoEsistenti_(codice, g(COL_ARCH.CODI))
  };
  registra_(u, 'CERCA', q, res.brand + ' ' + res.codice);
  return res;
}

function trova2_(sh, n, col, valore) {
  return sh.getRange(2, col, n - 1, 1).createTextFinder(valore).matchEntireCell(true).findAll().map(function (c) { return c.getRow(); });
}

function num_(v) {
  if (typeof v === 'number') return v;
  var s = String(v || '').replace(/[€\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  var n = parseFloat(s);
  return isFinite(n) ? n : 0;
}

/** Foto già presenti in Gestione immagini per quel codice (per non rifarle). */
function fotoEsistenti_(codice, codiceInterno) {
  if (!codice && !codiceInterno) return 0;
  var sh = SpreadsheetApp.openById(CFG.IMMAGINI_ID).getSheetByName(CFG.IMMAGINI_FOGLIO);
  var n = sh.getLastRow();
  if (n < 2) return 0;
  var c = 0;
  if (codice) c += sh.getRange(2, 10, n - 1, 1).createTextFinder(codice).matchEntireCell(true).findAll().length;
  if (!c && codiceInterno) c += sh.getRange(2, 19, n - 1, 1).createTextFinder(codiceInterno).matchEntireCell(true).findAll().length;
  return c;
}

/* ------------------------------------------------------------- salvataggio */

/**
 * Salva la scheda in Gestione immagini (Drive + foglio): da lì il Catalog Manager la propone in "Da caricare".
 * s = { immagini:[{base64, mime, tipo}], brand, prodotto, colore, taglie, codice, codiceInterno, ean,
 *       stagione, tipo, materiale, sottocategoria, descrizione }
 */
function salvaScheda(token, s) {
  var u = utente_(token);
  if (!s || !s.immagini || !s.immagini.length) throw new Error('Manca la foto');
  if (!String(s.brand || '').trim()) throw new Error('Manca il marchio');
  if (!String(s.prodotto || '').trim()) throw new Error('Manca il tipo di prodotto (es. TUTINA, POLO)');

  var brand = pulisci_(s.brand), stagione = pulisci_(s.stagione || 'GENERALE'), prodotto = pulisci_(s.prodotto);
  var cartella = sottoCartella_(sottoCartella_(sottoCartella_(DriveApp.getFolderById(CFG.CARTELLA_IMMAGINI_ID), brand), stagione), prodotto);
  var ora = new Date();
  var stamp = Utilities.formatDate(ora, 'Europe/Rome', 'yyyyMMdd_HHmm');
  var base = [brand, s.codice || s.codiceInterno || '', prodotto].filter(String).join('_').replace(/[^\w\-]+/g, '_');

  var salvate = s.immagini.slice(0, 4).map(function (im, i) {
    var mime = im.mime || 'image/jpeg';
    var est = mime.indexOf('png') >= 0 ? 'png' : 'jpg';
    var nome = base + '_' + stamp + (i ? '_' + (i + 1) : '') + '.' + est;
    var f = cartella.createFile(Utilities.newBlob(Utilities.base64Decode(im.base64), mime, nome));
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    f.setDescription('Caricata da ' + u.nome + ' (' + u.negozio + ') con App Commesse' + (im.tipo ? ' – ' + im.tipo : ''));
    return { nome: nome, view: f.getUrl(), lh3: 'https://lh3.googleusercontent.com/d/' + f.getId() };
  });

  var p = salvate[0];
  var id = 'P' + Utilities.formatDate(ora, 'Europe/Rome', 'yyyyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 900 + 100);
  var riga = [
    ora, brand, prodotto, String(s.colore || '').toUpperCase(), String(s.taglie || ''), p.nome, p.view,
    brand + ' > ' + stagione + ' > ' + prodotto, String(s.descrizione || ''),
    s.codice || '', s.ean ? "'" + s.ean : '', stagione, pulisci_(s.tipo || ''), pulisci_(s.materiale || ''),
    '=IMAGE("' + p.lh3 + '")', p.lh3, pulisci_(s.sottocategoria || ''), id,
    s.codiceInterno || '', s.codiceInterno ? 'COLLEGATO' : 'DA COLLEGARE',
    salvate.slice(1).map(function (x) { return x.lh3; }).join(' ')
  ];
  var sh = SpreadsheetApp.openById(CFG.IMMAGINI_ID).getSheetByName(CFG.IMMAGINI_FOGLIO);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { sh.appendRow(riga); } finally { lock.releaseLock(); }

  registra_(u, 'SCHEDA_INVIATA', s.codice || s.codiceInterno, brand + ' ' + prodotto + ' ' + (s.colore || '') + ' | ' + id);
  return { ok: true, id: id, foto: salvate.map(function (x) { return x.lh3; }) };
}

function pulisci_(x) { return String(x || '').trim().toUpperCase().replace(/[\\\/<>:"|?*]+/g, ' ').replace(/\s+/g, ' '); }

function sottoCartella_(padre, nome) {
  var it = padre.getFoldersByName(nome);
  return it.hasNext() ? it.next() : padre.createFolder(nome);
}

/** Ultime schede inviate dalla commessa (o da tutti, per l'admin). */
function mieSchede(token) {
  var u = utente_(token);
  var r = righe_(db_().getSheetByName('REGISTRO')).filter(function (x) {
    return x.AZIONE === 'SCHEDA_INVIATA' && (u.admin || x.UTENTE === u.nome);
  }).slice(-30).reverse();
  return r.map(function (x) {
    return { data: Utilities.formatDate(new Date(x.DATA), 'Europe/Rome', 'dd/MM HH:mm'), utente: x.UTENTE,
             negozio: x.NEGOZIO, codice: String(x.CODICE), dettagli: String(x.DETTAGLI) };
  });
}
