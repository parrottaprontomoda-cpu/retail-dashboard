/**
 * Collaboratore di riferimento del cliente (solo negozi al dettaglio).
 *
 * Quando un cliente scrive a un negozio, il bot cerca nella cassa (Cassa Pro Gold) l'ultima vendita
 * fatta a quel cliente in quel negozio e legge la colonna OPERATORE: la richiesta va sul WhatsApp
 * di quel collaboratore (foglio COLLABORATORI). Se non lo trova, va all'operatore del negozio (foglio LINEE).
 *
 * Il collaboratore risponde al numero del bot:
 *   - scorrendo a destra sull'avviso e scrivendo la risposta (risposta "citata"), oppure
 *   - scrivendo  #12 testo
 * e il bot la inoltra al cliente a nome del negozio.
 *
 * Proprietà dello script:
 *   VENDITE_SPREADSHEET_ID  ID del file Google della cassa (quello con i fogli Vendite e dbcli)
 *   VENDITE_FOGLIO          facoltativo, predefinito "Vendite"
 *   CLIENTI_FOGLIO          facoltativo, predefinito "dbcli"
 * Le colonne vengono riconosciute dal nome (CLIENTE/CARD, TELEFONO/CELLULARE, OPERATORE, NEGOZIO/STORE, DATA).
 * Se una colonna non viene trovata, nel foglio ERRORI compare l'elenco delle intestazioni lette.
 */

var NOMI_COLONNE = {
  cliente: ['CARD_CF', 'CARD', 'IDCLIENTE', 'ID CLIENTE', 'CODCLI', 'COD CLIENTE', 'CLIENTE', 'CF', 'TESSERA'],
  telefono: ['WHATSAPP', 'CELLULARE', 'TELEFONO', 'TEL', 'CELL', 'NUMERO WHATSAPP'],
  operatore: ['OPERATORE', 'COMMESSA', 'VENDITORE', 'OPERATRICE'],
  negozio: ['NEGOZIO', 'STORE', 'PUNTO VENDITA', 'PV'],
  data: ['DATA', 'DATA VENDITA', 'DATAORA', 'TIMESTAMP']
};

function trovaColonna_(intestazioni, chiave) {
  var norm = intestazioni.map(normalizza_);
  var candidati = NOMI_COLONNE[chiave];
  for (var i = 0; i < candidati.length; i++) {
    var j = norm.indexOf(normalizza_(candidati[i]));
    if (j >= 0) return j;
  }
  return -1;
}

/** Restituisce { nome, whatsapp } del collaboratore che ha seguito il cliente in quel negozio, oppure null. */
function collaboratoreDelCliente_(telCliente, linea) {
  if (normalizza_(linea.TIPO) !== 'NEGOZIO') return null;
  var idFile = prop_('VENDITE_SPREADSHEET_ID');
  if (!idFile) return null;
  try {
    var file = SpreadsheetApp.openById(idFile);
    var vendite = file.getSheetByName(prop_('VENDITE_FOGLIO') || 'Vendite');
    if (!vendite) throw new Error('Foglio Vendite non trovato nel file della cassa');

    var dati = vendite.getDataRange().getValues();
    var intest = dati.shift().map(String);
    var cOp = trovaColonna_(intest, 'operatore');
    var cNeg = trovaColonna_(intest, 'negozio');
    var cCli = trovaColonna_(intest, 'cliente');
    var cTel = trovaColonna_(intest, 'telefono');
    if (cOp < 0 || (cCli < 0 && cTel < 0)) {
      logErrore_('collaboratoreDelCliente_', 'Colonne OPERATORE o CLIENTE/TELEFONO non riconosciute nel foglio Vendite',
        'Intestazioni lette: ' + intest.join(' | '));
      return null;
    }

    // Codici cliente (card / CF) collegati a questo numero, dal foglio clienti
    var codici = {};
    if (cCli >= 0) {
      var clienti = file.getSheetByName(prop_('CLIENTI_FOGLIO') || 'dbcli');
      if (clienti) {
        var dc = clienti.getDataRange().getValues();
        var ic = dc.shift().map(String);
        var kCli = trovaColonna_(ic, 'cliente');
        var kTel = trovaColonna_(ic, 'telefono');
        if (kCli >= 0 && kTel >= 0) {
          dc.forEach(function (r) {
            if (normalizzaTelefono_(r[kTel]) === telCliente) codici[chiaveCliente_(r[kCli])] = true;
          });
        } else {
          logErrore_('collaboratoreDelCliente_', 'Colonne CLIENTE o TELEFONO non riconosciute nel foglio clienti',
            'Intestazioni lette: ' + ic.join(' | '));
        }
      }
    }

    var negozioCassa = normalizza_(linea.NEGOZIO_CASSA || linea.NOME);
    for (var i = dati.length - 1; i >= 0; i--) {        // dalla vendita più recente
      var r = dati[i];
      if (cNeg >= 0 && negozioCassa && normalizza_(r[cNeg]).indexOf(negozioCassa) < 0) continue;
      var suo = (cTel >= 0 && normalizzaTelefono_(r[cTel]) === telCliente) ||
                (cCli >= 0 && codici[chiaveCliente_(r[cCli])]);
      if (!suo) continue;
      var operatore = String(r[cOp] || '').trim();
      if (!operatore || normalizza_(operatore) === 'ONLINE') continue;
      var whatsapp = whatsappCollaboratore_(operatore, linea);
      return whatsapp ? { nome: operatore, whatsapp: whatsapp } : null;
    }
  } catch (e) {
    logErrore_('collaboratoreDelCliente_', e, telCliente);
  }
  return null;
}

function chiaveCliente_(v) {
  var s = String(v || '').trim().toUpperCase().replace(/\s+/g, '');
  if (/^\d+$/.test(s)) s = s.replace(/^0+(?=\d)/, '');
  return s;
}

function collaboratori_() {
  try {
    return leggiTabella_(CFG.FOGLI.COLLABORATORI).righe.filter(function (c) {
      return String(c.NOME_CASSA).trim() && normalizzaTelefono_(c.WHATSAPP) && normalizza_(c.ATTIVO) !== 'NO';
    });
  } catch (e) { return []; }
}

function whatsappCollaboratore_(nomeCassa, linea) {
  var n = normalizza_(nomeCassa);
  var trovati = collaboratori_().filter(function (c) { return normalizza_(c.NOME_CASSA) === n; });
  var stessoNegozio = trovati.filter(function (c) {
    var l = normalizza_(c.LINEA); return !l || l === 'TUTTE' || String(c.LINEA).trim() === linea.CODICE;
  })[0];
  var c = stessoNegozio || trovati[0];
  if (!c) {
    logErrore_('whatsappCollaboratore_', 'Collaboratore "' + nomeCassa + '" non presente nel foglio COLLABORATORI',
      'Aggiungilo con il suo numero WhatsApp, scritto come appare nella colonna OPERATORE della cassa');
    return '';
  }
  return normalizzaTelefono_(c.WHATSAPP);
}

/** Linee (negozi) su cui un numero è collaboratore. */
function lineeCollaboratore_(tel, elenco) {
  var codici = {};
  collaboratori_().forEach(function (c) {
    if (normalizzaTelefono_(c.WHATSAPP) !== tel) return;
    var l = String(c.LINEA || '').trim();
    if (!l || normalizza_(l) === 'TUTTE') elenco.forEach(function (x) { if (normalizza_(x.TIPO) === 'NEGOZIO') codici[x.CODICE] = true; });
    else codici[l] = true;
  });
  return elenco.filter(function (l) { return codici[l.CODICE]; });
}

/** Risposta "citata" a un avviso: dal messaggio citato ricava il numero della richiesta. */
function richiestaDaAvvisoCitato_(messageId) {
  if (!messageId) return 0;
  try {
    var sh = foglio_(CFG.FOGLI.CONVERSAZIONI);
    var ultima = sh.getLastRow();
    if (ultima < 2) return 0;
    var colId = INTESTAZIONI.CONVERSAZIONI.indexOf('MESSAGE_ID') + 1;
    var colTesto = INTESTAZIONI.CONVERSAZIONI.indexOf('TESTO') + 1;
    var cella = sh.getRange(2, colId, ultima - 1, 1).createTextFinder(messageId).matchEntireCell(true).findNext();
    if (!cella) return 0;
    var m = String(sh.getRange(cella.getRow(), colTesto).getValue()).match(/#(\d+)/);
    return m ? Number(m[1]) : 0;
  } catch (e) {
    logErrore_('richiestaDaAvvisoCitato_', e, messageId);
    return 0;
  }
}
