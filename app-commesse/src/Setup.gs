/** Da eseguire una volta dall'editor di Apps Script. */

function setup() {
  var props = PropertiesService.getScriptProperties();
  var ss = props.getProperty('DB_ID') ? SpreadsheetApp.openById(props.getProperty('DB_ID')) : null;
  if (!ss) {
    ss = SpreadsheetApp.create('App Commesse – Utenti e registro');
    props.setProperty('DB_ID', ss.getId());
  }
  Object.keys(INTESTAZIONI).forEach(function (nome) {
    var sh = ss.getSheetByName(nome) || ss.insertSheet(nome);
    if (sh.getLastRow() === 0) {
      sh.appendRow(INTESTAZIONI[nome]);
      sh.getRange(1, 1, 1, INTESTAZIONI[nome].length).setFontWeight('bold').setBackground('#13233F').setFontColor('#ffffff');
      sh.setFrozenRows(1);
    }
  });
  var u = ss.getSheetByName('UTENTI');
  if (u.getLastRow() === 1) {
    var pin = String(Math.floor(100000 + Math.random() * 900000));
    u.appendRow(['Titolare', "'" + pin, 'TUTTI', 'ADMIN', 'SI', 200]);
    u.getRange('B:B').setNumberFormat('@');
    console.log('PIN del titolare: ' + pin + ' (lo trovi anche nel foglio UTENTI)');
  }
  var def = ss.getSheetByName('Foglio1') || ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  console.log(mostraConfigurazione());
}

function mostraConfigurazione() {
  var p = PropertiesService.getScriptProperties().getProperties();
  var url = ''; try { url = ScriptApp.getService().getUrl() || ''; } catch (e) {}
  return [
    '=== APP COMMESSE v' + VERSIONE_APP + ' ===',
    'Foglio utenti e registro: ' + (p.DB_ID ? 'https://docs.google.com/spreadsheets/d/' + p.DB_ID : 'MANCANTE → esegui setup()'),
    'Indirizzo dell\'app per le commesse: ' + (url || 'non ancora distribuita → Distribuisci › Nuova distribuzione › App web'),
    'GEMINI_API_KEY: ' + (p.GEMINI_API_KEY ? 'presente' : 'MANCANTE'),
    'ANTHROPIC_API_KEY (testi con Claude, facoltativa): ' + (p.ANTHROPIC_API_KEY ? 'presente' : 'assente → testi con Gemini')
  ].join('\n');
}
