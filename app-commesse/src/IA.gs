/** Intelligenza artificiale: immagini con Gemini, testi con Claude (se c'è la chiave) o Gemini. */

var STILI = {
  pulito: 'Fotografia e-commerce professionale dello STESSO identico capo della foto: sfondo bianco puro uniforme, ' +
          'luce da studio morbida, capo ben steso o su manichino invisibile, centrato, nessuna altra cosa nell\'inquadratura.',
  indossato: 'Fotografia di catalogo realistica dello STESSO identico capo indossato da una persona dell\'età adatta alla taglia ' +
             '({ETA}), posa naturale, luce morbida, sfondo chiaro e neutro di studio. Volto sereno e naturale.',
  ambientato: 'Fotografia lifestyle realistica dello STESSO identico capo in un ambiente curato e luminoso adatto al prodotto ' +
              '({AMBIENTE}), composizione elegante da catalogo, luce naturale.'
};
var REGOLE_FEDELTA = ' REGOLE: non cambiare colore, fantasia, ricami, stampe, loghi, scritte, bottoni, cuciture o forma del capo; ' +
  'non aggiungere scritte o loghi; nessun testo nell\'immagine; formato verticale 4:5.';

/**
 * Crea la versione per il catalogo della foto. stile: pulito | indossato | ambientato.
 * info: { brand, descrizione, taglie, tipo } per dare contesto.
 */
function generaImmagine(token, base64, mime, stile, info) {
  var u = utente_(token);
  var usate = immaginiOggi_(u);
  if (usate >= u.limite) throw new Error('Hai raggiunto il limite di ' + u.limite + ' immagini per oggi. Riprova domani o chiedi al titolare.');
  var chiave = prop_('GEMINI_API_KEY');
  if (!chiave) throw new Error('Manca la chiave Gemini: il titolare deve inserirla nelle impostazioni dello script.');
  info = info || {};
  var eta = etaDaTaglie_(info.taglie, info.tipo);
  var prompt = (STILI[stile] || STILI.pulito)
    .replace('{ETA}', eta)
    .replace('{AMBIENTE}', /NEONAT|NASCITA|CORRED|CULLA/i.test(info.descrizione + ' ' + info.tipo) ? 'cameretta di un neonato' : 'ambiente di casa o urbano moderno') +
    REGOLE_FEDELTA +
    (info.descrizione ? ' Il prodotto è: ' + info.descrizione + (info.brand ? ' del marchio ' + info.brand : '') + '.' : '');

  var modello = prop_('GEMINI_IMAGE_MODEL') || 'gemini-2.5-flash-image';
  var risposta = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modello + ':generateContent', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-goog-api-key': chiave },
    payload: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime || 'image/jpeg', data: base64 } }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
    })
  });
  var j = JSON.parse(risposta.getContentText() || '{}');
  if (risposta.getResponseCode() !== 200) {
    registra_(u, 'ERRORE_IMMAGINE', '', (j.error && j.error.message) || risposta.getResponseCode());
    throw new Error('Gemini non ha risposto: ' + ((j.error && j.error.message) || 'errore ' + risposta.getResponseCode()));
  }
  var parti = (((j.candidates || [])[0] || {}).content || {}).parts || [];
  var img = parti.map(function (p) { return p.inlineData || p.inline_data; }).filter(Boolean)[0];
  if (!img) throw new Error('Gemini non ha restituito un\'immagine (forse la foto non è chiara). Riprova con un\'altra foto.');
  registra_(u, 'IMMAGINE_IA', info.codice || '', stile + ' (' + (usate + 1) + '/' + u.limite + ')');
  return { base64: img.data, mime: img.mimeType || img.mime_type || 'image/png', restanti: u.limite - usate - 1 };
}

function immaginiOggi_(u) {
  var oggi = Utilities.formatDate(new Date(), 'Europe/Rome', 'yyyyMMdd');
  return righe_(db_().getSheetByName('REGISTRO')).filter(function (r) {
    return r.AZIONE === 'IMMAGINE_IA' && r.UTENTE === u.nome &&
      r.DATA instanceof Date && Utilities.formatDate(r.DATA, 'Europe/Rome', 'yyyyMMdd') === oggi;
  }).length;
}

function etaDaTaglie_(taglie, tipo) {
  var t = String(taglie || '').toUpperCase() + ' ' + String(tipo || '').toUpperCase();
  if (/NEONAT|\b\d{1,2}\s?M\b|MESI|NASCITA/.test(t)) return 'neonato di pochi mesi';
  var m = t.match(/\b(\d{1,2})\s?A(NNI)?\b/);
  if (m) { var a = +m[1]; return a <= 3 ? 'bambino di 2-3 anni' : a <= 8 ? 'bambino di ' + a + ' anni' : 'ragazzo di ' + a + ' anni'; }
  if (/DONNA/.test(t)) return 'donna adulta';
  if (/UOMO/.test(t)) return 'uomo adulto';
  if (/\b(XS|S|M|L|XL|XXL)\b/.test(t)) return 'adulto';
  return 'età coerente con il capo';
}

/**
 * Propone i testi della scheda guardando la foto e i dati di BIGDATA.
 * Restituisce { prodotto, descrizione, sottocategoria, tipo, materiale, stagione }.
 */
function generaTesti(token, base64, mime, info) {
  var u = utente_(token);
  info = info || {};
  var el = elenchi_();
  var istruzioni =
    'Sei il copywriter di un negozio di abbigliamento in Calabria (bambino, cerimonia, intimo, sportswear). ' +
    'Guarda la foto e i dati del gestionale e prepara la scheda per il catalogo online, in italiano. ' +
    'Rispondi SOLO con un JSON con questi campi:\n' +
    '"prodotto": tipo di capo in MAIUSCOLO, breve (es. TUTINA, COMPLETO, POLO, FELPA), preferibilmente uno di: ' + el.prodotti.slice(0, 40).join(', ') + ';\n' +
    '"sottocategoria": una di: ' + el.sottocategorie.slice(0, 40).join(', ') + ' (o una nuova breve se nessuna va bene);\n' +
    '"tipo": a chi è destinato, uno di: ' + el.tipi.join(', ') + ';\n' +
    '"materiale": materiale principale se riconoscibile, altrimenti stringa vuota;\n' +
    '"descrizione": 2-3 frasi per il cliente finale: cos\'è, dettagli visibili, occasione d\'uso. Niente prezzi, niente emoji, ' +
    'non inventare composizioni o caratteristiche che non si vedono e non sono nei dati.\n' +
    'Dati del gestionale: ' + JSON.stringify({ marchio: info.brand, descrizione: info.descrizione, colori: info.colori, taglie: info.taglie });

  var testo = prop_('ANTHROPIC_API_KEY') ? chiamaClaude_(istruzioni, base64, mime) : chiamaGeminiTesto_(istruzioni, base64, mime);
  var j;
  try { j = JSON.parse(String(testo).replace(/^[\s\S]*?\{/, '{').replace(/\}[^}]*$/, '}')); }
  catch (e) { throw new Error('Testo non leggibile, riprova'); }
  registra_(u, 'TESTI_IA', info.codice || '', prop_('ANTHROPIC_API_KEY') ? 'Claude' : 'Gemini');
  return {
    prodotto: String(j.prodotto || '').toUpperCase(), descrizione: String(j.descrizione || ''),
    sottocategoria: String(j.sottocategoria || '').toUpperCase(), tipo: String(j.tipo || '').toUpperCase(),
    materiale: String(j.materiale || '').toUpperCase()
  };
}

function chiamaGeminiTesto_(istruzioni, base64, mime) {
  var chiave = prop_('GEMINI_API_KEY');
  if (!chiave) throw new Error('Manca la chiave Gemini');
  var parti = [{ text: istruzioni }];
  if (base64) parti.push({ inline_data: { mime_type: mime || 'image/jpeg', data: base64 } });
  var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + (prop_('GEMINI_TEXT_MODEL') || 'gemini-2.5-flash') + ':generateContent', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'x-goog-api-key': chiave },
    payload: JSON.stringify({ contents: [{ parts: parti }], generationConfig: { temperature: 0.4, responseMimeType: 'application/json' } })
  });
  var j = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200) throw new Error('Gemini: ' + ((j.error && j.error.message) || r.getResponseCode()));
  return ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(function (p) { return p.text || ''; }).join('');
}

function chiamaClaude_(istruzioni, base64, mime) {
  var contenuto = [];
  if (base64) contenuto.push({ type: 'image', source: { type: 'base64', media_type: mime || 'image/jpeg', data: base64 } });
  contenuto.push({ type: 'text', text: istruzioni });
  var r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': prop_('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: prop_('CLAUDE_MODEL') || 'claude-sonnet-5-5', max_tokens: 800,
                              messages: [{ role: 'user', content: contenuto }] })
  });
  var j = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200) throw new Error('Claude: ' + ((j.error && j.error.message) || r.getResponseCode()));
  return (j.content || []).map(function (c) { return c.text || ''; }).join('');
}
