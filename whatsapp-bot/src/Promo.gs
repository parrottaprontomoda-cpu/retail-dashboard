/**
 * Promozioni mirate.
 *
 * 1. Crea il modello (template) della promo in Meta e attendi l'approvazione.
 * 2. Nel foglio INVII metti una riga per cliente: TELEFONO, NOME, LINEA (negozio), TEMPLATE,
 *    PARAMETRI (testi per {{1}}, {{2}}… separati da | ), IMMAGINE_URL (facoltativa), PROMO_RIF (nome breve).
 * 3. Esegui inviaPromozioniInCoda(): invia le righe con STATO vuoto o "DA INVIARE".
 *    Chi ha scritto STOP viene saltato. Gli stati (consegnato, letto, fallito) si aggiornano da soli.
 * Chi risponde "SÌ" o tocca il pulsante del modello finisce nel foglio ADESIONI e l'operatore
 * del negozio riceve l'avviso.
 */

function inviaPromozioniInCoda() {
  var tab = leggiTabella_(CFG.FOGLI.INVII);
  var elenco = linee_();
  var stop = {};
  leggiTabella_(CFG.FOGLI.CONTATTI).righe.forEach(function (c) {
    if (normalizza_(c.STOP_PROMO) === 'SI') stop[normalizzaTelefono_(c.TELEFONO)] = true;
  });

  var inviati = 0, saltati = 0, errori = 0;
  for (var i = 0; i < tab.righe.length; i++) {
    var r = tab.righe[i];
    var stato = normalizza_(r.STATO);
    if (stato && stato !== 'DA INVIARE') continue;
    if (inviati >= CFG.MAX_INVII_PER_ESECUZIONE) break;

    var segna = function (campi) {
      Object.keys(campi).forEach(function (k) { scriviCella_(tab, r._riga, k, campi[k]); });
    };
    var tel = normalizzaTelefono_(r.TELEFONO);
    var linea = lineaPerCodice_(r.LINEA, elenco);
    if (!tel) { segna({ STATO: 'ERRORE', ERRORE: 'Telefono non valido' }); errori++; continue; }
    if (!linea) { segna({ STATO: 'ERRORE', ERRORE: 'LINEA sconosciuta: usa un CODICE del foglio LINEE' }); errori++; continue; }
    if (!String(r.TEMPLATE).trim()) { segna({ STATO: 'ERRORE', ERRORE: 'TEMPLATE mancante' }); errori++; continue; }
    if (stop[tel]) { segna({ STATO: 'ESCLUSO (STOP)' }); saltati++; continue; }

    var numero = numeroMittente_(linea.CODICE);
    if (!numero) { segna({ STATO: 'ERRORE', ERRORE: 'Nessun numero attivo nel foglio NUMERI' }); errori++; continue; }

    var parametri = String(r.PARAMETRI || '').split('|').map(function (p) { return p.trim(); }).filter(String);
    var esito = inviaTemplate_(numero.PHONE_NUMBER_ID, tel, String(r.TEMPLATE).trim(),
      String(r.LINGUA || 'it').trim(), parametri, String(r.IMMAGINE_URL || '').trim());

    if (esito.ok) {
      segna({ STATO: 'INVIATO', DATA_INVIO: new Date(), MESSAGE_ID: esito.id, ERRORE: '' });
      registraConversazione_(linea.CODICE, 'USCITA-PROMO', tel, r.NOME, 'template',
        (r.PROMO_RIF || r.TEMPLATE) + (parametri.length ? ' | ' + parametri.join(' | ') : ''), esito.id);
      inviati++;
      Utilities.sleep(200);
    } else {
      segna({ STATO: 'ERRORE', ERRORE: esito.errore });
      errori++;
    }
  }
  var riepilogo = 'Promozioni – inviate: ' + inviati + ', escluse (STOP): ' + saltati + ', errori: ' + errori;
  console.log(riepilogo);
  return riepilogo;
}

/** Numero da cui inviare: quello dedicato al negozio, altrimenti il numero aziendale generale. */
function numeroMittente_(codiceLinea) {
  var numeri = leggiTabella_(CFG.FOGLI.NUMERI).righe.filter(function (n) {
    return String(n.PHONE_NUMBER_ID).replace(/^'/, '').trim() && normalizza_(n.ATTIVO) !== 'NO';
  });
  var dedicato = numeri.filter(function (n) { return String(n.LINEA_FISSA).trim() === codiceLinea; })[0];
  var generale = numeri.filter(function (n) { return !String(n.LINEA_FISSA).trim(); })[0];
  var scelto = dedicato || generale;
  if (scelto) scelto.PHONE_NUMBER_ID = String(scelto.PHONE_NUMBER_ID).replace(/^'/, '').trim();
  return scelto || null;
}

var ORDINE_STATI = { 'INVIATO': 1, 'CONSEGNATO': 2, 'LETTO': 3 };

/** Aggiorna il foglio INVII con gli stati che manda Meta (sent / delivered / read / failed). */
function aggiornaStatoInvio_(s) {
  if (!s || !s.id) return;
  var mappa = { sent: 'INVIATO', delivered: 'CONSEGNATO', read: 'LETTO', failed: 'FALLITO' };
  var nuovo = mappa[s.status];
  if (!nuovo) return;
  var tab = leggiTabella_(CFG.FOGLI.INVII);
  var cella = tab.foglio.getRange(2, col_(tab, 'MESSAGE_ID'), Math.max(tab.foglio.getLastRow() - 1, 1), 1)
    .createTextFinder(s.id).matchEntireCell(true).findNext();
  if (!cella) return;   // non è una promo (es. risposta normale): niente da aggiornare
  var riga = cella.getRow();
  var attuale = String(tab.foglio.getRange(riga, col_(tab, 'STATO')).getValue()).toUpperCase();
  if (nuovo !== 'FALLITO' && (ORDINE_STATI[attuale] || 0) >= ORDINE_STATI[nuovo]) return;
  scriviCella_(tab, riga, 'STATO', nuovo);
  if (nuovo === 'FALLITO' && s.errors && s.errors.length) {
    var e = s.errors[0];
    scriviCella_(tab, riga, 'ERRORE', (e.code || '') + ' ' + ((e.error_data && e.error_data.details) || e.title || e.message || ''));
  }
}
