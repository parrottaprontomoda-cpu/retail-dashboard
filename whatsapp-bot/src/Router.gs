/**
 * Smistamento dei messaggi dei clienti.
 *
 * Ordine delle regole:
 *  1. il mittente è un operatore            → comandi operatore (Operatori.gs)
 *  2. STOP / ATTIVA                         → consenso promozioni
 *  3. "SÌ" a una promo ricevuta di recente  → adesione registrata e girata al negozio
 *  4. MENU                                  → il cliente cambia negozio
 *  5. negozio non ancora scelto             → menu 1-5 (il messaggio resta in attesa)
 *  6. parola chiave (ORARI, DOVE, …)         → risposta automatica dal foglio RISPOSTE
 *  7. tutto il resto                        → richiesta all'operatore del negozio (foglio DA_GESTIRE)
 */

var TESTI_PREDEFINITI = {
  '#MENU': 'Ciao {NOME_CLIENTE} 👋 grazie per averci scritto!\nPer passarti alla persona giusta rispondi con il *numero*:\n\n{ELENCO_NEGOZI}\n\nPuoi cambiare in qualsiasi momento scrivendo *MENU*.',
  '#BENVENUTO': 'Sei in contatto con *{NEGOZIO}* 🙂\nScrivici pure la tua domanda, ti risponderemo al più presto.\n\nPuoi anche scrivere:\n• *ORARI* – orari di apertura\n• *DOVE* – come raggiungerci\n• *CATALOGO* – vedere i prodotti\n• *MENU* – cambiare negozio',
  '#RICEVUTO': 'Grazie {NOME_CLIENTE}, abbiamo ricevuto il tuo messaggio ✅\nUn operatore di *{NEGOZIO}* ti risponderà al più presto.',
  '#CHIUSO': 'Grazie {NOME_CLIENTE}, abbiamo ricevuto il tuo messaggio ✅\nIn questo momento *{NEGOZIO}* è chiuso: ti risponderemo alla riapertura.\n🕒 {ORARI}',
  '#ADESIONE': 'Perfetto {NOME_CLIENTE} ✅ abbiamo registrato la tua richiesta per *{PROMO}*.\n*{NEGOZIO}* ti contatterà a breve.',
  '#FOTO_SENZA_CODICE': 'Grazie {NOME_CLIENTE}, abbiamo ricevuto la foto 📷\nPer verificare subito la disponibilità mandaci anche una *foto dell\'etichetta* con il *codice articolo* (il cartellino attaccato al capo o la bolla).\nUn operatore di *{NEGOZIO}* ti risponderà al più presto.',
  '#STOP':'Fatto ✅ non riceverai più promozioni su WhatsApp.\nSe cambi idea scrivi *ATTIVA*.',
  '#ATTIVA': 'Fatto ✅ riceverai di nuovo le nostre offerte su WhatsApp.'
};

var SALUTI = ['CIAO', 'BUONGIORNO', 'BUONASERA', 'BUON POMERIGGIO', 'SALVE', 'HEY', 'HELLO',
              'CIAO BUONGIORNO', 'CIAO BUONASERA', 'BUONGIORNO A TUTTI'];
var RINGRAZIAMENTI = ['GRAZIE', 'GRAZIE MILLE', 'OK GRAZIE', 'PERFETTO', 'PERFETTO GRAZIE', 'VA BENE',
                      'VA BENE GRAZIE', 'GRAZIE A VOI', 'GRAZIE BUONA GIORNATA', 'GRAZIE BUONA SERATA'];

/* ---------------------------------------------------------------- linee */

function linee_() {
  return leggiTabella_(CFG.FOGLI.LINEE).righe
    .filter(function (l) { return String(l.CODICE).trim() && normalizza_(l.ATTIVA) !== 'NO'; })
    .map(function (l) { l.CODICE = String(l.CODICE).trim(); return l; })
    .sort(function (a, b) { return Number(a.MENU_N || 99) - Number(b.MENU_N || 99); });
}

function lineaPerCodice_(codice, elenco) {
  codice = String(codice || '').trim();
  if (!codice) return null;
  return (elenco || linee_()).filter(function (l) { return l.CODICE === codice; })[0] || null;
}

function aliasLinea_(l) {
  var a = String(l.ALIAS || '').split(/[,;]/).map(normalizza_).filter(String);
  a.push(normalizza_(l.NOME), normalizza_(l.CODICE.replace(/_/g, ' ')));
  return a.filter(String);
}

/** "3" oppure "caramello" oppure "chiaravalle" → linea scelta (solo se non ambigua). */
function sceltaDaMessaggio_(norm, elenco) {
  if (/^\d{1,2}$/.test(norm)) {
    return elenco.filter(function (l) { return String(l.MENU_N) === String(Number(norm)); })[0] || null;
  }
  var testo = ' ' + norm + ' ';
  var candidati = elenco.filter(function (l) {
    return aliasLinea_(l).some(function (a) { return testo.indexOf(' ' + a + ' ') >= 0; });
  });
  return candidati.length === 1 ? candidati[0] : null;
}

function eSoloScelta_(norm, linea) {
  return /^\d{1,2}$/.test(norm) || aliasLinea_(linea).indexOf(norm) >= 0;
}

function elencoNegozi_(elenco) {
  return elenco.filter(function (l) { return l.MENU_N; })
    .map(function (l) { return '*' + l.MENU_N + '* – ' + l.NOME; }).join('\n');
}

/* ------------------------------------------------------------- risposte */

function righeRisposte_() {
  try { return leggiTabella_(CFG.FOGLI.RISPOSTE).righe; } catch (e) { return []; }
}

/** Testo per una chiave speciale (#MENU, #BENVENUTO…): prima quello del negozio, poi TUTTE, poi quello di serie. */
function testoSpeciale_(chiave, linea, righe) {
  righe = righe || righeRisposte_();
  var codice = linea ? linea.CODICE : '';
  var candidati = righe.filter(function (r) {
    return String(r.PAROLE_CHIAVE).trim().toUpperCase() === chiave && String(r.RISPOSTA).trim();
  });
  var specifica = candidati.filter(function (r) { return String(r.LINEA).trim() === codice; })[0];
  var generale = candidati.filter(function (r) {
    var l = normalizza_(r.LINEA); return !l || l === 'TUTTE';
  })[0];
  return (specifica || generale || {}).RISPOSTA || TESTI_PREDEFINITI[chiave] || '';
}

/** Risposta a parola chiave (ORARI, DOVE, CATALOGO, ORDINE…). */
function cercaRisposta_(linea, norm) {
  var testo = ' ' + norm + ' ';
  var righe = righeRisposte_().filter(function (r) {
    var chiavi = String(r.PAROLE_CHIAVE).trim();
    if (!chiavi || chiavi.charAt(0) === '#' || !String(r.RISPOSTA).trim()) return false;
    var l = normalizza_(r.LINEA);
    return !l || l === 'TUTTE' || String(r.LINEA).trim() === linea.CODICE;
  });
  // prima le risposte specifiche del negozio
  righe.sort(function (a, b) {
    return (String(b.LINEA).trim() === linea.CODICE) - (String(a.LINEA).trim() === linea.CODICE);
  });
  for (var i = 0; i < righe.length; i++) {
    var chiavi = String(righe[i].PAROLE_CHIAVE).split(/[,;]/).map(normalizza_).filter(String);
    for (var j = 0; j < chiavi.length; j++) {
      if (testo.indexOf(' ' + chiavi[j] + ' ') >= 0) return righe[i];
    }
  }
  return null;
}

/** true se la risposta usa un dato del negozio che nel foglio LINEE è ancora vuoto. */
function datiMancanti_(testo, linea) {
  var campi = { ORARI: 'ORARI_TESTO', INDIRIZZO: 'INDIRIZZO', CATALOGO: 'LINK_CATALOGO' };
  return Object.keys(campi).some(function (k) {
    return String(testo).indexOf('{' + k + '}') >= 0 && !String(linea[campi[k]] || '').trim();
  });
}

/* ------------------------------------------------------------- contatti */

function caricaContatto_(tel, nome) {
  var tab = leggiTabella_(CFG.FOGLI.CONTATTI);
  var c = tab.righe.filter(function (r) { return normalizzaTelefono_(r.TELEFONO) === tel; })[0];
  var ora = new Date();
  if (!c) {
    var riga = aggiungiRiga_(CFG.FOGLI.CONTATTI, {
      TELEFONO: comeTesto_(tel), NOME: nome, PRIMO_CONTATTO: ora, ULTIMO_MESSAGGIO: ora, NUM_MESSAGGI: 1
    });
    c = { _riga: riga, TELEFONO: tel, NOME: nome, LINEA: '', STOP_PROMO: '', ULTIMO_BENVENUTO: '',
          ULTIMO_AVVISO_CHIUSO: '', IN_ATTESA: '', NUM_MESSAGGI: 1, ULTIMO_MESSAGGIO: ora };
  } else {
    c.ULTIMO_MESSAGGIO_PRECEDENTE = c.ULTIMO_MESSAGGIO;
    scriviCella_(tab, c._riga, 'ULTIMO_MESSAGGIO', ora);
    scriviCella_(tab, c._riga, 'NUM_MESSAGGI', Number(c.NUM_MESSAGGI || 0) + 1);
    if (nome && nome !== c.NOME) scriviCella_(tab, c._riga, 'NOME', nome);
    c.ULTIMO_MESSAGGIO = ora;
    c.NOME = nome || c.NOME;
  }
  c.TELEFONO = tel;
  c._tab = tab;
  return c;
}

function aggiornaContatto_(c, campi) {
  Object.keys(campi).forEach(function (k) {
    scriviCella_(c._tab, c._riga, k, campi[k]);
    c[k] = campi[k];
  });
}

/* ------------------------------------------------------ messaggio entrante */

function gestisciMessaggio_(numero, m, nome) {
  if (giaElaborato_(m.id)) return;
  var tel = normalizzaTelefono_(m.from) || String(m.from);
  var testo = testoMessaggio_(m);
  var elenco = linee_();

  // Vocale → testo, foto → descrizione e codici (Media.gs)
  ALLEGATO_CORRENTE = null;
  var trascrizione = '';
  var fotoSenzaCodice = false;
  if (m.type === 'audio' && m.audio) {
    trascrizione = trascriviVocale_(m.audio.id);
    var comprensibile = trascrizione && trascrizione.indexOf('[incomprensibile]') < 0;
    testo = comprensibile ? '🎤 ' + trascrizione : '🎤 [vocale non trascritto: ascoltalo su WhatsApp]';
  } else if (m.type === 'image' && m.image) {
    var foto = leggiFoto_(m, tel);
    testo = foto.testo;
    fotoSenzaCodice = foto.senzaCodice;
  }

  // 1. Operatore
  var lineeOp = lineeOperatore_(tel, elenco);
  if (lineeOp.length) {
    registraConversazione_('OPERATORE', 'ENTRATA', tel, nome, m.type, testo, m.id);
    gestisciOperatore_(numero, tel, nome, trascrizione || testo, lineeOp, elenco, m.context ? m.context.id : '');
    return;
  }

  var contatto = caricaContatto_(tel, nome);
  nome = nome || contatto.NOME || '';
  registraConversazione_(numero.LINEA_FISSA || contatto.LINEA || '', 'ENTRATA', tel, nome, m.type, testo, m.id);
  segnaLetto_(numero.PHONE_NUMBER_ID, m.id);
  if (m.type === 'reaction') return;

  var norm = normalizza_(testo);
  var linea = numero.LINEA_FISSA ? lineaPerCodice_(numero.LINEA_FISSA, elenco)
                                 : lineaPerCodice_(contatto.LINEA, elenco);
  var risposte = righeRisposte_();
  var rispondi = function (chiave, l, extra) {
    var t = compila_(testoSpeciale_(chiave, l, risposte), l, nome, extra);
    if (t) inviaTesto_(numero.PHONE_NUMBER_ID, tel, t, l ? l.CODICE : '', 'USCITA-BOT');
  };

  // 2. Consenso promozioni
  if (PAROLE_STOP.indexOf(norm) >= 0) {
    aggiornaContatto_(contatto, { STOP_PROMO: 'SI' });
    rispondi('#STOP', linea);
    return;
  }
  if (PAROLE_ATTIVA.indexOf(norm) >= 0) {
    aggiornaContatto_(contatto, { STOP_PROMO: '' });
    rispondi('#ATTIVA', linea);
    return;
  }

  // 3. Adesione a una promozione
  if (eAdesione_(m, norm)) {
    var promo = ultimaPromo_(tel);
    if (promo) {
      var lineaPromo = lineaPerCodice_(promo.LINEA, elenco) || linea;
      if (lineaPromo) {
        if (!numero.LINEA_FISSA) aggiornaContatto_(contatto, { LINEA: lineaPromo.CODICE, IN_ATTESA: '' });
        var nomePromo = String(promo.PROMO_RIF || promo.TEMPLATE);
        aggiungiRiga_(CFG.FOGLI.ADESIONI, {
          DATA: new Date(), LINEA: lineaPromo.CODICE, TELEFONO: comeTesto_(tel), NOME: nome,
          PROMO_RIF: nomePromo, RISPOSTA: testo, STATO: 'DA CONTATTARE'
        });
        apriRichiesta_(numero, lineaPromo, contatto, nome, '✅ ADESIONE PROMO "' + nomePromo + '" – risposta: ' + testo);
        rispondi('#ADESIONE', lineaPromo, { PROMO: nomePromo });
        return;
      }
    }
  }

  // 4. Cambio negozio
  if (!numero.LINEA_FISSA && PAROLE_MENU.indexOf(norm) >= 0) {
    aggiornaContatto_(contatto, { LINEA: '' });
    rispondi('#MENU', null, { ELENCO_NEGOZI: elencoNegozi_(elenco) });
    return;
  }

  // 5. Negozio non ancora scelto
  if (!linea) {
    var scelta = sceltaDaMessaggio_(norm, elenco);
    if (!scelta) {
      var nuovaAttesa = SALUTI.indexOf(norm) >= 0 ? contatto.IN_ATTESA
        : [contatto.IN_ATTESA, testo].filter(String).join('\n').slice(-3000);
      aggiornaContatto_(contatto, { IN_ATTESA: nuovaAttesa || '' });
      rispondi('#MENU', null, { ELENCO_NEGOZI: elencoNegozi_(elenco) });
      return;
    }
    linea = scelta;
    var inAttesa = String(contatto.IN_ATTESA || '');
    aggiornaContatto_(contatto, { LINEA: linea.CODICE, IN_ATTESA: '' });
    if (eSoloScelta_(norm, linea)) {
      rispondi('#BENVENUTO', linea);
      aggiornaContatto_(contatto, { ULTIMO_BENVENUTO: new Date() });
      if (!inAttesa) return;
      testo = inAttesa;                       // ora gestiamo la domanda lasciata prima del menu
    } else if (inAttesa) {
      testo = inAttesa + '\n' + testo;
    }
    norm = normalizza_(testo);
  }

  elaboraRichiesta_(numero, linea, contatto, nome, testo, norm, risposte, rispondi,
    m.type === 'image', fotoSenzaCodice);
}

function elaboraRichiesta_(numero, linea, contatto, nome, testo, norm, risposte, rispondi, eFoto, fotoSenzaCodice) {
  var parole = norm ? norm.split(' ').length : 0;

  if (!eFoto && parole && parole <= CFG.MAX_PAROLE_PAROLA_CHIAVE) {
    if (RINGRAZIAMENTI.indexOf(norm) >= 0) return;            // niente risposta, niente richiesta
    if (SALUTI.indexOf(norm) >= 0) {
      if (orePassate_(contatto.ULTIMO_BENVENUTO) >= CFG.ORE_TRA_BENVENUTI) {
        rispondi('#BENVENUTO', linea);
        aggiornaContatto_(contatto, { ULTIMO_BENVENUTO: new Date() });
      }
      return;
    }
    var r = cercaRisposta_(linea, norm);
    if (r && datiMancanti_(r.RISPOSTA, linea)) r = null;   // es. ORARI non ancora compilati → decide l'operatore
    if (r) {
      var t = compila_(r.RISPOSTA, linea, nome);
      inviaTesto_(numero.PHONE_NUMBER_ID, contatto.TELEFONO, t, linea.CODICE, 'USCITA-BOT');
      if (normalizza_(r.AVVISA_OPERATORE) === 'SI') apriRichiesta_(numero, linea, contatto, nome, testo);
      return;
    }
  }

  // Domanda che il bot non sa gestire → operatore del negozio
  var richiesta = apriRichiesta_(numero, linea, contatto, nome, testo);

  // Foto di un prodotto senza codice leggibile → chiediamo l'etichetta
  if (fotoSenzaCodice) {
    rispondi('#FOTO_SENZA_CODICE', linea);
    aggiornaContatto_(contatto, { ULTIMO_BENVENUTO: new Date() });
    return;
  }
  if (richiesta.aggiunta) return;   // il cliente ha già avuto la conferma poco fa

  if (!aperto_(linea)) {
    if (orePassate_(contatto.ULTIMO_AVVISO_CHIUSO) >= CFG.ORE_TRA_AVVISI_CHIUSO) {
      rispondi('#CHIUSO', linea);
      aggiornaContatto_(contatto, { ULTIMO_AVVISO_CHIUSO: new Date() });
    }
  } else if (orePassate_(contatto.ULTIMO_BENVENUTO) >= CFG.ORE_TRA_BENVENUTI) {
    rispondi('#RICEVUTO', linea);
    aggiornaContatto_(contatto, { ULTIMO_BENVENUTO: new Date() });
  }
}

/* ------------------------------------------------------------- promo */

function eAdesione_(m, norm) {
  if (!norm || PAROLE_STOP.indexOf(norm) >= 0) return false;
  if (m.type === 'button' || m.type === 'interactive') return true;   // pulsante del modello promo
  return PAROLE_ADESIONE.indexOf(norm) >= 0;
}

/** Ultima promo inviata a questo numero negli ultimi N giorni (foglio INVII). */
function ultimaPromo_(tel) {
  var righe = leggiTabella_(CFG.FOGLI.INVII).righe;
  var limite = CFG.GIORNI_VALIDITA_PROMO * 24;
  for (var i = righe.length - 1; i >= 0; i--) {
    var r = righe[i];
    if (normalizzaTelefono_(r.TELEFONO) !== tel) continue;
    if (['INVIATO', 'CONSEGNATO', 'LETTO'].indexOf(normalizza_(r.STATO)) < 0) continue;
    if (orePassate_(r.DATA_INVIO) > limite) continue;
    return r;
  }
  return null;
}
