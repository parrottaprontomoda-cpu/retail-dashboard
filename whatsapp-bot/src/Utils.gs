/** Funzioni di servizio: fogli, testi, telefoni, date. */

function prop_(chiave) {
  return PropertiesService.getScriptProperties().getProperty(chiave);
}

function ss_() {
  var id = prop_('SPREADSHEET_ID');
  if (!id) throw new Error('SPREADSHEET_ID mancante: esegui prima la funzione setup().');
  return SpreadsheetApp.openById(id);
}

function foglio_(nome) {
  var sh = ss_().getSheetByName(nome);
  if (!sh) throw new Error('Foglio "' + nome + '" mancante: esegui setup().');
  return sh;
}

/** Legge un foglio come elenco di oggetti {INTESTAZIONE: valore, _riga: n}. */
function leggiTabella_(nomeFoglio) {
  var sh = foglio_(nomeFoglio);
  var valori = sh.getDataRange().getValues();
  var intest = (valori.shift() || []).map(function (h) { return String(h).trim(); });
  var righe = valori.map(function (r, i) {
    var o = { _riga: i + 2 };
    intest.forEach(function (h, j) { o[h] = r[j]; });
    return o;
  });
  return { foglio: sh, intestazioni: intest, righe: righe };
}

function col_(tab, nome) {
  var i = tab.intestazioni.indexOf(nome);
  if (i < 0) throw new Error('Colonna "' + nome + '" mancante nel foglio ' + tab.foglio.getName());
  return i + 1;
}

function scriviCella_(tab, riga, colonna, valore) {
  tab.foglio.getRange(riga, col_(tab, colonna)).setValue(valore);
}

/** Aggiunge una riga rispettando l'ordine delle intestazioni. */
function aggiungiRiga_(nomeFoglio, oggetto) {
  var sh = foglio_(nomeFoglio);
  var intest = INTESTAZIONI[nomeFoglio];
  sh.appendRow(intest.map(function (h) { return oggetto[h] === undefined ? '' : oggetto[h]; }));
  return sh.getLastRow();
}

/** Forza il testo in Sheets (numeri di telefono e ID lunghi non diventano numeri). */
function comeTesto_(v) {
  return v === '' || v === null || v === undefined ? '' : "'" + String(v);
}

/** Maiuscolo, senza accenti, senza punteggiatura ed emoji: "Sì!!" → "SI". */
function normalizza_(testo) {
  return String(testo || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Numero in formato internazionale senza + (es. 393331234567). */
function normalizzaTelefono_(v) {
  var t = String(v || '').trim();
  if (t.charAt(0) === "'") t = t.slice(1);
  t = t.replace(/[^\d+]/g, '');
  if (t.indexOf('+') === 0) t = t.slice(1);
  if (t.indexOf('00') === 0) t = t.slice(2);
  t = t.replace(/\D/g, '');
  if (/^3\d{8,9}$/.test(t)) t = '39' + t;      // cellulare italiano senza prefisso
  else if (/^0\d{5,10}$/.test(t)) t = '39' + t; // fisso italiano senza prefisso
  return t.length >= 10 ? t : '';
}

function telefonoLeggibile_(t) {
  return t ? '+' + t : '';
}

function orePassate_(d) {
  if (!(d instanceof Date) || isNaN(d.getTime())) return Infinity;
  return (Date.now() - d.getTime()) / 3600000;
}

function oraNormalizzata_(s) {
  var p = String(s).trim().replace('.', ':').split(':');
  return ('0' + Number(p[0] || 0)).slice(-2) + ':' + ('0' + Number(p[1] || 0)).slice(-2);
}

/**
 * Negozio aperto adesso?
 * FASCE_APERTURA es. "09:00-13:00, 16:30-20:00"  (vuoto = sempre aperto, nessun avviso)
 * GIORNI_CHIUSURA es. "DOM"  oppure  "LUN, DOM"
 */
function aperto_(linea, quando) {
  var fasce = String(linea.FASCE_APERTURA || '').trim();
  if (!fasce) return true;
  quando = quando || new Date();
  var giorno = Number(Utilities.formatDate(quando, CFG.FUSO, 'u')); // 1 = lunedì … 7 = domenica
  var sigle = ['', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM'];
  var chiusi = normalizza_(linea.GIORNI_CHIUSURA).split(' ');
  if (chiusi.some(function (c) { return c && c.indexOf(sigle[giorno]) === 0; })) return false;
  var hm = Utilities.formatDate(quando, CFG.FUSO, 'HH:mm');
  return fasce.split(/[,;]/).some(function (f) {
    var p = f.split('-');
    return p.length === 2 && hm >= oraNormalizzata_(p[0]) && hm < oraNormalizzata_(p[1]);
  });
}

/** Sostituisce i segnaposto nei testi del foglio RISPOSTE. */
function compila_(testo, linea, nomeCliente, extra) {
  var primoNome = String(nomeCliente || '').trim().split(/\s+/)[0] || '';
  var valori = {
    NOME_CLIENTE: primoNome,
    NEGOZIO: linea ? linea.NOME : '',
    ORARI: linea && linea.ORARI_TESTO ? linea.ORARI_TESTO : '',
    INDIRIZZO: linea && linea.INDIRIZZO ? linea.INDIRIZZO : '',
    MAPS: linea && linea.LINK_MAPS ? linea.LINK_MAPS : '',
    CATALOGO: linea && linea.LINK_CATALOGO ? linea.LINK_CATALOGO : ''
  };
  Object.keys(extra || {}).forEach(function (k) { valori[k] = extra[k]; });
  return String(testo || '')
    .replace(/\\n/g, '\n')
    .replace(/\{([A-Z_]+)\}/g, function (m, k) { return valori[k] !== undefined ? valori[k] : m; })
    .replace(/ +([,.!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Testo leggibile di qualsiasi tipo di messaggio WhatsApp. */
function testoMessaggio_(m) {
  if (!m) return '';
  switch (m.type) {
    case 'text': return (m.text && m.text.body) || '';
    case 'button': return (m.button && (m.button.text || m.button.payload)) || '';
    case 'interactive':
      var i = m.interactive || {};
      if (i.button_reply) return i.button_reply.title || i.button_reply.id;
      if (i.list_reply) return i.list_reply.title || i.list_reply.id;
      return '[interattivo]';
    case 'image': case 'video': case 'document': case 'audio': case 'sticker':
      var media = m[m.type] || {};
      return '[' + m.type + ']' + (media.caption ? ' ' + media.caption : '');
    case 'location':
      var l = m.location || {};
      return '[posizione] ' + (l.name || '') + ' ' + (l.latitude || '') + ',' + (l.longitude || '');
    case 'reaction': return '[reazione ' + ((m.reaction && m.reaction.emoji) || '') + ']';
    default: return '[' + m.type + ']';
  }
}

function registraConversazione_(codiceLinea, direzione, telefono, nome, tipo, testo, messageId) {
  try {
    aggiungiRiga_(CFG.FOGLI.CONVERSAZIONI, {
      DATA: new Date(), LINEA: codiceLinea || '', DIREZIONE: direzione, TELEFONO: comeTesto_(telefono),
      NOME: nome || '', TIPO: tipo || '', TESTO: String(testo || '').slice(0, 4000), MESSAGE_ID: messageId || ''
    });
  } catch (e) { console.error(e); }
}

function logErrore_(funzione, errore, dettagli) {
  var msg = errore && errore.stack ? errore.stack : String(errore);
  console.error(funzione + ': ' + msg);
  try {
    aggiungiRiga_(CFG.FOGLI.ERRORI, {
      DATA: new Date(), FUNZIONE: funzione, ERRORE: msg.slice(0, 2000),
      DETTAGLI: String(dettagli || '').slice(0, 4000)
    });
  } catch (e) { console.error(e); }
}

/** Evita di gestire due volte lo stesso messaggio (Meta a volte lo rimanda). */
function giaElaborato_(messageId) {
  if (!messageId) return false;
  var cache = CacheService.getScriptCache();
  var chiave = 'm_' + messageId;
  if (cache.get(chiave)) return true;
  cache.put(chiave, '1', 21600);
  return false;
}
