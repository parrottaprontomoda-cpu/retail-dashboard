/**
 * Richieste girate agli operatori.
 *
 * Quando il bot non sa rispondere, la domanda finisce nel foglio DA_GESTIRE con un numero (#12)
 * e arriva sul WhatsApp dell'operatore del negozio (colonna OPERATORE_WHATSAPP del foglio LINEE),
 * più una e-mail di riserva se è compilata EMAIL_AVVISI.
 *
 * L'operatore risponde scrivendo al numero del bot:
 *   #12 Sì, l'abbiamo in taglia 8   → il bot lo inoltra al cliente a nome del negozio
 *   #12 FATTO                       → chiude la richiesta
 *   APERTE                          → elenco delle richieste aperte
 * Oppure tocca il link wa.me nell'avviso e scrive al cliente dal proprio telefono.
 */

var PAROLE_CHIUSURA = ['FATTO', 'CHIUDI', 'CHIUSA', 'CHIUSO', 'OK FATTO', 'RISOLTO', 'RISOLTA'];

function operatoriLinea_(linea) {
  return String(linea.OPERATORE_WHATSAPP || '').split(/[,;\/]/).map(normalizzaTelefono_).filter(String);
}

/** Negozi su cui questo numero può rispondere: operatore del negozio (LINEE) o collaboratore (COLLABORATORI). */
function lineeOperatore_(tel, elenco) {
  var collab = lineeCollaboratore_(tel, elenco).map(function (l) { return l.CODICE; });
  return elenco.filter(function (l) {
    return operatoriLinea_(l).indexOf(tel) >= 0 || collab.indexOf(l.CODICE) >= 0;
  });
}

/* Finestra delle 24 ore: un operatore che ci ha scritto da poco riceve gli avvisi come messaggio normale. */
function segnaOperatoreAttivo_(tel) {
  PropertiesService.getScriptProperties().setProperty('OPLAST_' + tel, String(Date.now()));
}
function finestraOperatoreAperta_(tel) {
  var t = Number(prop_('OPLAST_' + tel) || 0);
  return t && (Date.now() - t) / 3600000 < CFG.ORE_FINESTRA_WHATSAPP;
}

/* ------------------------------------------------------- apertura richiesta */

function apriRichiesta_(numero, linea, contatto, nome, testo) {
  var tab = leggiTabella_(CFG.FOGLI.DA_GESTIRE);
  var tel = contatto.TELEFONO;

  // Messaggi ravvicinati dello stesso cliente → stessa richiesta
  for (var i = tab.righe.length - 1; i >= 0; i--) {
    var r = tab.righe[i];
    if (normalizzaTelefono_(r.TELEFONO) === tel && String(r.LINEA) === linea.CODICE &&
        normalizza_(r.STATO) === 'APERTA' && orePassate_(r.DATA) <= CFG.ORE_UNIONE_RICHIESTA) {
      var unito = (String(r.MESSAGGIO) + '\n' + testo).slice(-5000);
      scriviCella_(tab, r._riga, 'MESSAGGIO', unito);
      var esistente = { ID: r.ID, LINEA: linea.CODICE, TELEFONO: tel, NOME: nome, MESSAGGIO: testo, aggiunta: true,
                        ASSEGNATA_A: r.ASSEGNATA_A, ASSEGNATA_WHATSAPP: normalizzaTelefono_(r.ASSEGNATA_WHATSAPP) };
      avvisaOperatore_(numero, linea, esistente);
      return esistente;
    }
  }

  var ultimoId = tab.righe.reduce(function (max, x) { return Math.max(max, Number(x.ID) || 0); }, 0);
  // Negozi: la richiesta va al collaboratore che ha servito il cliente l'ultima volta (Collaboratori.gs)
  var collab = collaboratoreDelCliente_(tel, linea);
  var nuova = {
    ID: ultimoId + 1, DATA: new Date(), LINEA: linea.CODICE, TELEFONO: comeTesto_(tel), NOME: nome,
    MESSAGGIO: testo, STATO: 'APERTA',
    ASSEGNATA_A: collab ? collab.nome : '', ASSEGNATA_WHATSAPP: collab ? comeTesto_(collab.whatsapp) : ''
  };
  aggiungiRiga_(CFG.FOGLI.DA_GESTIRE, nuova);
  nuova.TELEFONO = tel;
  nuova.ASSEGNATA_WHATSAPP = collab ? collab.whatsapp : '';
  nuova.aggiunta = false;
  avvisaOperatore_(numero, linea, nuova);
  return nuova;
}

function avvisaOperatore_(numero, linea, richiesta) {
  var tel = richiesta.TELEFONO;
  var titolo = richiesta.aggiunta ? '➕ *Nuovo messaggio su #' + richiesta.ID + '*'
                                  : '📩 *Nuova richiesta #' + richiesta.ID + '*';
  var testo = titolo + ' – ' + linea.NOME + '\n' +
    '👤 ' + (richiesta.NOME || 'Cliente') + ' – ' + telefonoLeggibile_(tel) + '\n' +
    '💬 ' + richiesta.MESSAGGIO + '\n\n' +
    '↩️ Rispondi: scorri a destra su questo messaggio e scrivi, oppure *#' + richiesta.ID + '* seguito dal testo\n' +
    '✅ Chiudi: *#' + richiesta.ID + ' FATTO*\n' +
    '📱 Oppure scrivigli tu: https://wa.me/' + tel +
    (richiesta.ASSEGNATA_A ? '\n\n👩‍💼 Cliente seguito da ' + richiesta.ASSEGNATA_A + ' (ultima vendita)' : '');

  // Al collaboratore che ha seguito il cliente, altrimenti all'operatore del negozio
  var operatori = richiesta.ASSEGNATA_WHATSAPP ? [richiesta.ASSEGNATA_WHATSAPP] : operatoriLinea_(linea);
  var template = prop_('TEMPLATE_AVVISO_OPERATORE');
  operatori.forEach(function (op) {
    var r;
    if (finestraOperatoreAperta_(op) || !template) {
      if (ALLEGATO_CORRENTE) {
        var foto = inviaMedia_(numero.PHONE_NUMBER_ID, op, ALLEGATO_CORRENTE, '#' + richiesta.ID + ' – ' + linea.NOME);
        if (foto.ok) registraConversazione_(linea.CODICE, 'AVVISO-OPERATORE', op, '', 'image', 'Foto richiesta #' + richiesta.ID, foto.id);
        else logErrore_('avvisaOperatore_ foto', foto.errore, op);
      }
      r = inviaTesto_(numero.PHONE_NUMBER_ID, op, testo, linea.CODICE, 'AVVISO-OPERATORE');
    } else {
      // fuori dalle 24 ore serve un modello approvato: {{1}} n. richiesta, {{2}} negozio, {{3}} cliente, {{4}} messaggio
      r = inviaTemplate_(numero.PHONE_NUMBER_ID, op, template, 'it',
        [richiesta.ID, linea.NOME, (richiesta.NOME || 'Cliente') + ' ' + telefonoLeggibile_(tel), richiesta.MESSAGGIO]);
      if (r.ok) registraConversazione_(linea.CODICE, 'AVVISO-OPERATORE', op, '', 'template', testo, r.id);
      else logErrore_('avvisaOperatore_', r.errore, op);
    }
  });

  var email = String(linea.EMAIL_AVVISI || '').trim();
  if (email) {
    try {
      MailApp.sendEmail(email, '[WhatsApp] ' + (richiesta.aggiunta ? 'Aggiornamento' : 'Richiesta') +
        ' #' + richiesta.ID + ' – ' + linea.NOME, testo.replace(/\*/g, ''));
    } catch (e) { logErrore_('avvisaOperatore_ email', e, email); }
  }
  if (!operatori.length && !email) {
    logErrore_('avvisaOperatore_', 'Nessun operatore né e-mail per ' + linea.CODICE,
      'Compila OPERATORE_WHATSAPP o EMAIL_AVVISI nel foglio LINEE');
  }
}

/* ------------------------------------------------------- comandi operatore */

function gestisciOperatore_(numero, tel, nome, testo, lineeOp, elenco, idCitato) {
  segnaOperatoreAttivo_(tel);
  var codiciOp = lineeOp.map(function (l) { return l.CODICE; });
  var rispondiOp = function (t) { inviaTesto_(numero.PHONE_NUMBER_ID, tel, t, 'OPERATORE', 'USCITA-BOT'); };
  var t = String(testo || '').trim();

  // Risposta "citata" a un avviso del bot → vale come "#numero testo"
  if (idCitato && !/^(?:#|cancelletto|richiesta|numero)\s*\d+/i.test(t)) {
    var idDaCitazione = richiestaDaAvvisoCitato_(idCitato);
    if (idDaCitazione) t = '#' + idDaCitazione + ' ' + t;
  }
  // "#12 testo" scritto, oppure "cancelletto 12 …" / "richiesta 12 …" dettato a voce
  var comando = t.match(/^(?:#|cancelletto|richiesta|numero)\s*(\d+)[\s,.:;-]*([\s\S]*)$/i);

  if (comando) {
    var id = Number(comando[1]);
    var corpo = comando[2].trim();
    var tab = leggiTabella_(CFG.FOGLI.DA_GESTIRE);
    var r = tab.righe.filter(function (x) { return Number(x.ID) === id; })[0];
    if (!r) { rispondiOp('⚠️ Richiesta #' + id + ' non trovata.'); return; }
    if (codiciOp.indexOf(String(r.LINEA)) < 0 && normalizzaTelefono_(r.ASSEGNATA_WHATSAPP) !== tel) {
      rispondiOp('⚠️ La richiesta #' + id + ' è di un altro negozio (' + r.LINEA + ').');
      return;
    }
    var linea = lineaPerCodice_(r.LINEA, elenco);
    var telCliente = normalizzaTelefono_(r.TELEFONO);

    if (!corpo) {
      rispondiOp('📋 *#' + id + '* – ' + linea.NOME + ' – ' + r.STATO + '\n👤 ' + (r.NOME || '') + ' ' +
        telefonoLeggibile_(telCliente) + '\n💬 ' + r.MESSAGGIO +
        (r.RISPOSTA ? '\n↩️ ' + r.RISPOSTA : ''));
      return;
    }
    if (PAROLE_CHIUSURA.indexOf(normalizza_(corpo)) >= 0) {
      scriviCella_(tab, r._riga, 'STATO', 'CHIUSA');
      scriviCella_(tab, r._riga, 'OPERATORE', nome || telefonoLeggibile_(tel));
      rispondiOp('✅ Richiesta #' + id + ' chiusa.');
      return;
    }

    // Inoltro della risposta al cliente: possibile solo entro 24 ore dal suo ultimo messaggio
    var cliente = leggiTabella_(CFG.FOGLI.CONTATTI).righe.filter(function (c) {
      return normalizzaTelefono_(c.TELEFONO) === telCliente;
    })[0];
    if (!cliente || orePassate_(cliente.ULTIMO_MESSAGGIO) >= CFG.ORE_FINESTRA_WHATSAPP) {
      rispondiOp('⚠️ Il cliente ci ha scritto più di 24 ore fa: WhatsApp non permette al bot di rispondergli.\n' +
        'Scrivigli direttamente: https://wa.me/' + telCliente);
      return;
    }
    var esito = inviaTesto_(numero.PHONE_NUMBER_ID, telCliente, '💬 *' + linea.NOME + '*\n' + corpo,
      linea.CODICE, 'USCITA-OPERATORE');
    if (!esito.ok) { rispondiOp('⚠️ Invio non riuscito: ' + esito.errore); return; }
    scriviCella_(tab, r._riga, 'STATO', 'RISPOSTA');
    scriviCella_(tab, r._riga, 'OPERATORE', nome || telefonoLeggibile_(tel));
    scriviCella_(tab, r._riga, 'RISPOSTA', (r.RISPOSTA ? r.RISPOSTA + '\n' : '') + corpo);
    scriviCella_(tab, r._riga, 'DATA_RISPOSTA', new Date());
    rispondiOp('✅ Inviato a ' + (r.NOME || telefonoLeggibile_(telCliente)) + ' (#' + id + ').');
    return;
  }

  if (['APERTE', 'LISTA', 'RICHIESTE', 'ELENCO'].indexOf(normalizza_(t)) >= 0) {
    var aperte = leggiTabella_(CFG.FOGLI.DA_GESTIRE).righe.filter(function (x) {
      return codiciOp.indexOf(String(x.LINEA)) >= 0 && normalizza_(x.STATO) === 'APERTA';
    }).slice(-15);
    if (!aperte.length) { rispondiOp('👍 Nessuna richiesta aperta.'); return; }
    rispondiOp('📋 *Richieste aperte*\n\n' + aperte.map(function (x) {
      return '*#' + x.ID + '* ' + x.LINEA + ' – ' + (x.NOME || telefonoLeggibile_(normalizzaTelefono_(x.TELEFONO))) +
        ': ' + String(x.MESSAGGIO).replace(/\s+/g, ' ').slice(0, 70);
    }).join('\n'));
    return;
  }

  rispondiOp('Ciao ' + (nome || '') + ', sei operatore di: ' +
    lineeOp.map(function (l) { return l.NOME; }).join(', ') + '.\n\n' +
    '*#numero testo* → rispondi al cliente\n' +
    '*#numero FATTO* → chiudi la richiesta\n' +
    '*#numero* → rivedi la richiesta\n' +
    '*APERTE* → richieste ancora aperte\n\n' +
    'Se scrivi qui almeno una volta al giorno, gli avvisi ti arrivano come messaggio normale.');
}
