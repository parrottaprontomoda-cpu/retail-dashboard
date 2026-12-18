/**
 * Vocali e foto ricevuti su WhatsApp, letti con Gemini.
 *
 *  VOCALI → trascritti in testo e trattati come un messaggio scritto (parole chiave, scelta negozio,
 *           inoltro all'operatore con la trascrizione). Vale anche per gli operatori: un vocale che
 *           inizia con "cancelletto 12…" o "richiesta 12…" viene inoltrato al cliente della richiesta #12.
 *
 *  FOTO   → Gemini descrive il prodotto e legge i codici visibili (codice articolo, EAN, etichetta).
 *           La foto viene salvata su Drive (cartella privata) e inoltrata all'operatore insieme alla descrizione.
 *           Se non c'è nessun codice leggibile, il bot chiede al cliente la foto dell'etichetta.
 *
 * Proprietà dello script:
 *   GEMINI_API_KEY   chiave di Google AI Studio (la stessa delle altre web app)
 *   GEMINI_MODEL     facoltativo, predefinito gemini-2.5-flash
 *   CARTELLA_FOTO_ID facoltativo: la crea il bot alla prima foto
 */

var PROMPT_TRASCRIZIONE =
  'Trascrivi fedelmente questo messaggio vocale WhatsApp inviato a un negozio di abbigliamento in Calabria. ' +
  'Se ci sono parole in dialetto calabrese, rendile in italiano comprensibile mantenendo il senso. ' +
  'Scrivi i numeri in cifre (taglie, quantità, prezzi, codici articolo). ' +
  'Restituisci solo il testo trascritto, senza commenti né virgolette. ' +
  'Se l\'audio è vuoto o incomprensibile scrivi soltanto: [incomprensibile]';

var PROMPT_FOTO =
  'Sei l\'assistente di un distributore di abbigliamento, intimo, merceria e tessuti (negozi e ingrosso). ' +
  'Un cliente ha inviato questa foto su WhatsApp. Rispondi SOLO con un JSON con questi campi:\n' +
  '"tipo": "prodotto" se si vede un capo o articolo, "etichetta" se si vede soprattutto un cartellino/etichetta/codice, ' +
  '"documento" se è una bolla, fattura o lista, "altro" negli altri casi;\n' +
  '"descrizione": massimo 25 parole in italiano: tipo di capo, colore, fantasia, materiale se visibile, marca se leggibile;\n' +
  '"codici": elenco dei codici leggibili (codice articolo, modello, EAN/codice a barre in cifre, taglia scritta sull\'etichetta), ' +
  'trascritti esattamente; elenco vuoto se non se ne legge nessuno. Non inventare codici.';

/* Allegato del messaggio in lavorazione: serve per inoltrare la foto all'operatore. */
var ALLEGATO_CORRENTE = null;

/* ------------------------------------------------------------- Gemini */

function chiamaGemini_(parti, rispostaJson) {
  var chiave = prop_('GEMINI_API_KEY');
  if (!chiave) throw new Error('GEMINI_API_KEY mancante nelle Proprietà dello script');
  var modello = prop_('GEMINI_MODEL') || 'gemini-2.5-flash';
  var config = { temperature: 0 };
  if (rispostaJson) config.responseMimeType = 'application/json';
  var risposta = UrlFetchApp.fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/' + modello + ':generateContent', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': chiave },
      muteHttpExceptions: true,
      payload: JSON.stringify({ contents: [{ parts: parti }], generationConfig: config })
    });
  var json = JSON.parse(risposta.getContentText() || '{}');
  if (risposta.getResponseCode() !== 200) {
    throw new Error('Gemini HTTP ' + risposta.getResponseCode() + ': ' + (json.error ? json.error.message : ''));
  }
  var p = (((json.candidates || [])[0] || {}).content || {}).parts || [];
  return p.map(function (x) { return x.text || ''; }).join(' ').trim();
}

function parteMedia_(media) {
  return {
    inline_data: {
      mime_type: String(media.mime || 'application/octet-stream').split(';')[0].trim(),
      data: Utilities.base64Encode(media.blob.getBytes())
    }
  };
}

/* ------------------------------------------------------------- vocali */

/** Trascrizione del vocale, oppure '' se non è stato possibile. */
function trascriviVocale_(mediaId) {
  if (!mediaId) return '';
  if (String(prop_('MODALITA_TEST')).toUpperCase() === 'SI') return '[vocale di prova]';
  try {
    var media = scaricaMediaWhatsApp_(mediaId);
    return chiamaGemini_([{ text: PROMPT_TRASCRIZIONE }, parteMedia_(media)], false).replace(/\s+/g, ' ');
  } catch (e) {
    logErrore_('trascriviVocale_', e, mediaId);
    return '';
  }
}

/* ------------------------------------------------------------- foto */

/**
 * Analizza la foto e prepara il testo per l'operatore.
 * Restituisce { testo, senzaCodice } e imposta ALLEGATO_CORRENTE per l'inoltro.
 */
function leggiFoto_(m, tel) {
  var img = m.image || {};
  var didascalia = String(img.caption || '').trim();
  var esito = { testo: '📷 Foto' + (didascalia ? ' – "' + didascalia + '"' : ''), senzaCodice: false };
  if (String(prop_('MODALITA_TEST')).toUpperCase() === 'SI') {
    esito.testo += '\n🔎 [foto di prova]';
    return esito;
  }
  try {
    var media = scaricaMediaWhatsApp_(img.id);
    ALLEGATO_CORRENTE = { blob: media.blob, mime: media.mime, tipo: 'image' };
    var link = salvaFotoDrive_(media, tel);

    var analisi = {};
    try {
      var parti = [{ text: PROMPT_FOTO + (didascalia ? '\nTesto scritto dal cliente insieme alla foto: ' + didascalia : '') },
                   parteMedia_(media)];
      analisi = JSON.parse(chiamaGemini_(parti, true).replace(/^```(json)?|```$/g, '').trim() || '{}');
    } catch (e) {
      logErrore_('leggiFoto_ analisi', e, img.id);
    }
    var codici = (analisi.codici || []).map(String).filter(String);
    if (analisi.descrizione) esito.testo += '\n🔎 ' + analisi.descrizione;
    esito.testo += codici.length ? '\n🏷️ Codici letti: ' + codici.join(', ')
                                 : (analisi.tipo ? '\n🏷️ Nessun codice leggibile' : '');
    if (link) esito.testo += '\n🖼️ ' + link;
    esito.senzaCodice = analisi.tipo === 'prodotto' && !codici.length;
  } catch (e) {
    logErrore_('leggiFoto_', e, img.id);
    esito.testo += ' (non scaricata: guardala su WhatsApp)';
  }
  return esito;
}

/** Salva la foto in una cartella Drive privata e restituisce il link (visibile solo al proprietario). */
function salvaFotoDrive_(media, tel) {
  try {
    var props = PropertiesService.getScriptProperties();
    var cartella = null;
    var id = props.getProperty('CARTELLA_FOTO_ID');
    if (id) { try { cartella = DriveApp.getFolderById(id); } catch (e) { cartella = null; } }
    if (!cartella) {
      cartella = DriveApp.createFolder('WhatsApp Bot – Foto clienti');
      props.setProperty('CARTELLA_FOTO_ID', cartella.getId());
    }
    var estensione = (String(media.mime).split('/')[1] || 'jpg').split(';')[0];
    var nome = Utilities.formatDate(new Date(), CFG.FUSO, 'yyyyMMdd_HHmmss') + '_' + tel + '.' + estensione;
    return cartella.createFile(media.blob.copyBlob().setName(nome)).getUrl();
  } catch (e) {
    logErrore_('salvaFotoDrive_', e, tel);
    return '';
  }
}

/* ------------------------------------------------------------- WhatsApp media */

/** Scarica un file (audio, foto…) ricevuto su WhatsApp. */
function scaricaMediaWhatsApp_(mediaId) {
  var opzioni = { headers: { Authorization: 'Bearer ' + prop_('WA_TOKEN') }, muteHttpExceptions: true };
  var info = UrlFetchApp.fetch('https://graph.facebook.com/' + CFG.GRAPH_VERSION + '/' + mediaId, opzioni);
  var dati = JSON.parse(info.getContentText() || '{}');
  if (!dati.url) throw new Error('Media WhatsApp non disponibile: ' + info.getContentText().slice(0, 300));
  var file = UrlFetchApp.fetch(dati.url, opzioni);
  if (file.getResponseCode() !== 200) throw new Error('Download media fallito: HTTP ' + file.getResponseCode());
  return { blob: file.getBlob(), mime: dati.mime_type };
}

/** Carica un file su WhatsApp e lo invia (usato per girare la foto all'operatore). */
function inviaMedia_(phoneNumberId, telefono, allegato, didascalia) {
  if (String(prop_('MODALITA_TEST')).toUpperCase() === 'SI') return { ok: true, id: 'TEST' };
  var mime = String(allegato.mime || 'image/jpeg').split(';')[0].trim();
  var caricamento = UrlFetchApp.fetch(
    'https://graph.facebook.com/' + CFG.GRAPH_VERSION + '/' + phoneNumberId + '/media', {
      method: 'post',
      headers: { Authorization: 'Bearer ' + prop_('WA_TOKEN') },
      muteHttpExceptions: true,
      payload: { messaging_product: 'whatsapp', type: mime, file: allegato.blob.copyBlob().setContentType(mime) }
    });
  var dati = JSON.parse(caricamento.getContentText() || '{}');
  if (!dati.id) return { ok: false, errore: 'Caricamento media: ' + caricamento.getContentText().slice(0, 300) };
  var corpo = { id: dati.id };
  if (didascalia) corpo.caption = String(didascalia).slice(0, 1000);
  var messaggio = { messaging_product: 'whatsapp', recipient_type: 'individual', to: telefono, type: allegato.tipo || 'image' };
  messaggio[allegato.tipo || 'image'] = corpo;
  return chiamaApi_(phoneNumberId, messaggio);
}
