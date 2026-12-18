/**
 * Installazione e prove. Da eseguire dall'editor di Apps Script (menu ▶ Esegui).
 *
 *  setup()               crea il foglio Google del bot con tutte le schede e i testi di partenza
 *  mostraConfigurazione() scrive nel registro cosa manca e i dati da copiare in Meta
 *  provaMessaggio()      simula un messaggio in arrivo senza passare da Meta (usa MODALITA_TEST)
 */

function setup() {
  var props = PropertiesService.getScriptProperties();
  var ss;
  var id = props.getProperty('SPREADSHEET_ID');
  if (id) ss = SpreadsheetApp.openById(id);
  else {
    ss = SpreadsheetApp.create('WhatsApp Bot – Negozi e Ingrosso');
    props.setProperty('SPREADSHEET_ID', ss.getId());
  }

  Object.keys(INTESTAZIONI).forEach(function (nome) {
    var sh = ss.getSheetByName(nome) || ss.insertSheet(nome);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, INTESTAZIONI[nome].length).setValues([INTESTAZIONI[nome]])
        .setFontWeight('bold').setBackground('#0f5132').setFontColor('#ffffff');
      sh.setFrozenRows(1);
    } else {
      // aggiunge in fondo le colonne nuove introdotte dagli aggiornamenti
      var attuali = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
      INTESTAZIONI[nome].forEach(function (h) {
        if (attuali.indexOf(h) < 0) {
          sh.getRange(1, sh.getLastColumn() + 1).setValue(h).setFontWeight('bold')
            .setBackground('#0f5132').setFontColor('#ffffff');
        }
      });
    }
  });
  ['Foglio1', 'Sheet1'].forEach(function (n) {
    var sh = ss.getSheetByName(n);
    if (sh && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });

  precompila_(ss);

  if (!props.getProperty('WA_VERIFY_TOKEN')) {
    props.setProperty('WA_VERIFY_TOKEN', Utilities.getUuid().replace(/-/g, ''));
  }
  mostraConfigurazione();
}

function precompila_(ss) {
  var numeri = ss.getSheetByName(CFG.FOGLI.NUMERI);
  if (numeri.getLastRow() === 1) {
    numeri.appendRow(['', "'+39 0964 21546", 'Numero aziendale: bot per tutti i negozi e l\'ingrosso (il cliente sceglie dal menu)', '', 'SI']);
  }

  var linee = ss.getSheetByName(CFG.FOGLI.LINEE);
  if (linee.getLastRow() === 1) {
    // CODICE, NOME, TIPO, MENU_N, ALIAS, INDIRIZZO, LINK_MAPS, LINK_CATALOGO, ORARI_TESTO, FASCE_APERTURA,
    // GIORNI_CHIUSURA, OPERATORE_WHATSAPP, EMAIL_AVVISI, NEGOZIO_CASSA, ATTIVA
    [
      ['PEPLO', 'Peplo Shop Locri', 'NEGOZIO', 1, 'PEPLO, PEPLO SHOP, HANGAR', '', '', 'https://peplo.shop', '', '', '', '', '', 'PEPLO', 'SI'],
      ['PP_LOCRI', 'Parrotta Point Locri', 'NEGOZIO', 2, 'POINT LOCRI, PARROTTA LOCRI', '', '', 'https://parrottaprontomoda.it', '', '', '', '', '', 'POINT LOCRI', 'SI'],
      ['CARAMELLO', 'Caramello', 'NEGOZIO', 3, 'CARAMELLO, CERIMONIA, COMUNIONE, BATTESIMO', '', '', 'https://caramellopoint.it', '', '', '', '', '', 'CARAMELLO', 'SI'],
      ['PP_CHIARAVALLE', 'Parrotta Point Chiaravalle', 'NEGOZIO', 4, 'CHIARAVALLE', '', '', 'https://parrottaprontomoda.it', '', '', '', '', '', 'CHIARAVALLE', 'SI'],
      ['INGROSSO', 'Ingrosso Parrotta Pronto Moda', 'INGROSSO', 5, 'INGROSSO, GROSSISTA, RIVENDITORE, NEGOZIANTE', '', '', '', '', '', '', '', '', '', 'SI']
    ].forEach(function (r) { linee.appendRow(r); });
  }

  var risposte = ss.getSheetByName(CFG.FOGLI.RISPOSTE);
  if (risposte.getLastRow() === 1) {
    var righe = Object.keys(TESTI_PREDEFINITI).map(function (k) { return [k, 'TUTTE', TESTI_PREDEFINITI[k], '']; });
    righe = righe.concat([
      ['#BENVENUTO', 'INGROSSO', 'Sei in contatto con l\'*{NEGOZIO}* 🙂\nScrivici pure la tua richiesta: puoi mandare anche foto o vocali.\n\n• *ORDINE* – come fare un ordine\n• *ORARI* – orari del magazzino\n• *MENU* – cambiare reparto', ''],
      ['ORARI, ORARIO, APERTI, APERTO, QUANDO APRITE, A CHE ORA', 'TUTTE', '🕒 Orari di *{NEGOZIO}*:\n{ORARI}', ''],
      ['DOVE, INDIRIZZO, POSIZIONE, DOVE SIETE, DOVE SI TROVA', 'TUTTE', '📍 *{NEGOZIO}*\n{INDIRIZZO}\n{MAPS}', ''],
      ['CATALOGO, PRODOTTI, NOVITA, NOVITÀ, SITO', 'TUTTE', '🛍️ Guarda i nostri prodotti qui: {CATALOGO}', ''],
      ['ORDINE, ORDINARE, FARE UN ORDINE, LISTINO', 'INGROSSO', '📦 Per l\'ordine scrivici in un unico messaggio *codice articolo, taglia/colore e quantità* (va bene anche una foto dell\'etichetta o un vocale).\nUn operatore verifica la disponibilità e ti conferma.', 'SI'],
      ['OPERATORE, PERSONA, PARLARE CON QUALCUNO, RICHIAMATEMI', 'TUTTE', 'Ok {NOME_CLIENTE}, ti farà ricontattare un operatore di *{NEGOZIO}* appena possibile 🙂', 'SI']
    ]);
    risposte.getRange(2, 1, righe.length, 4).setValues(righe);
    risposte.setColumnWidth(1, 260).setColumnWidth(3, 520);
    risposte.getRange('C:C').setWrap(true);
  }
}

function mostraConfigurazione() {
  var p = PropertiesService.getScriptProperties().getProperties();
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { /* non ancora distribuito */ }
  var righe = [
    '=== BOT WHATSAPP v' + VERSIONE_BOT + ' ===',
    'Foglio del bot: ' + (p.SPREADSHEET_ID ? 'https://docs.google.com/spreadsheets/d/' + p.SPREADSHEET_ID : 'MANCANTE → esegui setup()'),
    'Callback URL per Meta: ' + (url || 'non ancora distribuito → Distribuisci › Nuova distribuzione › App web'),
    'Verify token per Meta: ' + (p.WA_VERIFY_TOKEN || 'MANCANTE → esegui setup()'),
    'WA_TOKEN: ' + (p.WA_TOKEN ? 'presente' : 'MANCANTE (token permanente di Meta)'),
    'GEMINI_API_KEY (vocali e foto): ' + (p.GEMINI_API_KEY ? 'presente' : 'MANCANTE'),
    'VENDITE_SPREADSHEET_ID (collaboratore del cliente): ' + (p.VENDITE_SPREADSHEET_ID ? 'presente' : 'mancante (facoltativo)'),
    'TEMPLATE_AVVISO_OPERATORE: ' + (p.TEMPLATE_AVVISO_OPERATORE || 'non impostato (facoltativo)'),
    'MODALITA_TEST: ' + (p.MODALITA_TEST || 'NO')
  ];
  console.log(righe.join('\n'));
  return righe.join('\n');
}

/**
 * Prova senza Meta: imposta MODALITA_TEST = SI, cambia qui sotto numero e testo, esegui,
 * poi guarda i fogli CONVERSAZIONI, CONTATTI e DA_GESTIRE e il registro di esecuzione.
 */
function provaMessaggio() {
  var TELEFONO_PROVA = '393330000000';
  var TESTO_PROVA = 'Ciao, avete ancora l\'abito da comunione bianco in taglia 8?';

  var numero = leggiTabella_(CFG.FOGLI.NUMERI).righe[0];
  if (!numero || !String(numero.PHONE_NUMBER_ID).trim()) {
    throw new Error('Scrivi un PHONE_NUMBER_ID (anche finto, es. 111) nella prima riga del foglio NUMERI per la prova.');
  }
  gestisciEvento_({
    object: 'whatsapp_business_account',
    entry: [{ id: prop_('WABA_ID') || '0', changes: [{ field: 'messages', value: {
      metadata: { phone_number_id: String(numero.PHONE_NUMBER_ID).replace(/^'/, '') },
      contacts: [{ wa_id: TELEFONO_PROVA, profile: { name: 'Cliente Prova' } }],
      messages: [{ from: TELEFONO_PROVA, id: 'prova-' + Date.now(), type: 'text', text: { body: TESTO_PROVA } }]
    } }] }]
  });
  console.log('Prova eseguita: controlla i fogli CONVERSAZIONI e DA_GESTIRE.');
}
