/**
 * Punto di ingresso: l'URL della web app va messo come "Callback URL" del webhook in Meta.
 *  - doGet  → verifica del webhook (Meta manda hub.challenge)
 *  - doPost → messaggi in arrivo e stati di consegna
 */

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p['hub.mode'] === 'subscribe' && p['hub.verify_token'] &&
      p['hub.verify_token'] === prop_('WA_VERIFY_TOKEN')) {
    return ContentService.createTextOutput(p['hub.challenge']);
  }
  return ContentService.createTextOutput('Bot WhatsApp attivo – versione ' + VERSIONE_BOT);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var bloccato = lock.tryLock(25000);
  try {
    var corpo = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    gestisciEvento_(corpo);
  } catch (err) {
    logErrore_('doPost', err, e && e.postData ? e.postData.contents : '');
  } finally {
    if (bloccato) lock.releaseLock();
  }
  return ContentService.createTextOutput('OK');
}

function gestisciEvento_(corpo) {
  if (corpo.object !== 'whatsapp_business_account') return;
  var wabaAtteso = prop_('WABA_ID');

  (corpo.entry || []).forEach(function (entry) {
    if (wabaAtteso && String(entry.id) !== String(wabaAtteso)) return;

    (entry.changes || []).forEach(function (cambio) {
      var v = cambio.value || {};
      var pnid = v.metadata && v.metadata.phone_number_id;
      var numero = trovaNumero_(pnid);
      if (!numero) return;

      if (cambio.field === 'messages') {
        var nomi = {};
        (v.contacts || []).forEach(function (c) { nomi[c.wa_id] = c.profile ? c.profile.name : ''; });
        (v.messages || []).forEach(function (m) {
          try { gestisciMessaggio_(numero, m, nomi[m.from] || ''); }
          catch (err) { logErrore_('gestisciMessaggio_', err, JSON.stringify(m)); }
        });
        (v.statuses || []).forEach(function (s) {
          try { aggiornaStatoInvio_(s); }
          catch (err) { logErrore_('aggiornaStatoInvio_', err, JSON.stringify(s)); }
        });
      } else if (cambio.field === 'smb_message_echoes') {
        // Messaggi scritti dall'app WhatsApp Business sullo stesso numero (modalità coesistenza)
        (v.message_echoes || []).forEach(function (m) {
          registraConversazione_(numero.LINEA_FISSA || '', 'USCITA-APP', m.to, '', m.type, testoMessaggio_(m), m.id);
        });
      }
    });
  });
}

/** Numero WhatsApp collegato al bot (foglio NUMERI). */
function trovaNumero_(phoneNumberId) {
  if (!phoneNumberId) return null;
  var righe = leggiTabella_(CFG.FOGLI.NUMERI).righe;
  var trovato = righe.filter(function (r) {
    return String(r.PHONE_NUMBER_ID).replace(/^'/, '').trim() === String(phoneNumberId) &&
           normalizza_(r.ATTIVO) !== 'NO';
  })[0];
  if (!trovato) {
    logErrore_('trovaNumero_', 'Messaggio arrivato su un numero non presente nel foglio NUMERI',
      'PHONE_NUMBER_ID = ' + phoneNumberId + '  → copialo nel foglio NUMERI per attivarlo');
    return null;
  }
  trovato.PHONE_NUMBER_ID = String(phoneNumberId);
  trovato.LINEA_FISSA = String(trovato.LINEA_FISSA || '').trim();
  return trovato;
}
