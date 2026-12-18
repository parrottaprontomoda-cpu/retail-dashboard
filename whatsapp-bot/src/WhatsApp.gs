/** Chiamate alle API WhatsApp Cloud di Meta. */

function chiamaApi_(phoneNumberId, payload) {
  if (String(prop_('MODALITA_TEST')).toUpperCase() === 'SI') {
    console.log('[MODALITA_TEST] ' + JSON.stringify(payload));
    return { ok: true, id: 'TEST-' + Utilities.getUuid() };
  }
  var token = prop_('WA_TOKEN');
  if (!token) return { ok: false, errore: 'WA_TOKEN mancante nelle Proprietà dello script' };
  if (!phoneNumberId) return { ok: false, errore: 'PHONE_NUMBER_ID mancante' };

  var url = 'https://graph.facebook.com/' + CFG.GRAPH_VERSION + '/' + phoneNumberId + '/messages';
  var risposta = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  var codice = risposta.getResponseCode();
  var json = {};
  try { json = JSON.parse(risposta.getContentText()); } catch (e) { /* risposta non JSON */ }
  if (codice >= 200 && codice < 300) {
    return { ok: true, id: json.messages && json.messages[0] ? json.messages[0].id : '' };
  }
  var err = json.error || {};
  var dettaglio = (err.error_data && err.error_data.details) || err.message || ('HTTP ' + codice);
  return { ok: false, codice: err.code, errore: dettaglio };
}

/** Messaggio di testo libero (vale solo entro 24 ore dall'ultimo messaggio del destinatario). */
function inviaTesto_(phoneNumberId, telefono, testo, codiceLinea, direzione) {
  var r = chiamaApi_(phoneNumberId, {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: telefono,
    type: 'text',
    text: { preview_url: true, body: String(testo).slice(0, 4096) }
  });
  if (r.ok) registraConversazione_(codiceLinea, direzione || 'USCITA-BOT', telefono, '', 'text', testo, r.id);
  else logErrore_('inviaTesto_', r.errore, telefono + ' | ' + testo);
  return r;
}

/**
 * Modello approvato da Meta (promozioni, avvisi). Unico modo per scrivere a chi
 * non ci ha scritto nelle ultime 24 ore.
 * parametri: array di testi per {{1}}, {{2}}… del corpo; immagine: link pubblico per l'intestazione.
 */
function inviaTemplate_(phoneNumberId, telefono, nomeTemplate, lingua, parametri, immagine) {
  var componenti = [];
  if (immagine) {
    componenti.push({ type: 'header', parameters: [{ type: 'image', image: { link: immagine } }] });
  }
  if (parametri && parametri.length) {
    componenti.push({
      type: 'body',
      parameters: parametri.map(function (p) { return { type: 'text', text: pulisciParametro_(p) }; })
    });
  }
  var template = { name: nomeTemplate, language: { code: lingua || 'it' } };
  if (componenti.length) template.components = componenti;
  return chiamaApi_(phoneNumberId, {
    messaging_product: 'whatsapp', recipient_type: 'individual', to: telefono, type: 'template', template: template
  });
}

/** Meta non accetta a-capo, tabulazioni o più di 4 spazi di fila nei parametri dei modelli. */
function pulisciParametro_(p) {
  return String(p === undefined || p === null ? '' : p)
    .replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, '   ').trim().slice(0, 1000) || '-';
}

function segnaLetto_(phoneNumberId, messageId) {
  if (String(prop_('SEGNA_LETTI')).toUpperCase() !== 'SI') return;
  chiamaApi_(phoneNumberId, { messaging_product: 'whatsapp', status: 'read', message_id: messageId });
}
