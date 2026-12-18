/**
 * ============================================================
 *  BOT WHATSAPP – Negozi e Ingrosso (numero aziendale 0964 21546)
 *  Peplo Locri · Parrotta Point Locri · Caramello ·
 *  Parrotta Point Chiaravalle · Ingrosso
 * ============================================================
 *  Il codice è su GitHub (repo retail-dashboard, cartella whatsapp-bot)
 *  e arriva su Apps Script da solo tramite CLASP + GitHub Actions.
 *
 *  I dati riservati NON stanno nel codice (il repo è pubblico):
 *  vanno in  Impostazioni progetto → Proprietà dello script:
 *    WA_TOKEN                    token permanente di Meta (System User)
 *    WA_VERIFY_TOKEN             lo crea setup() da solo
 *    SPREADSHEET_ID              lo crea setup() da solo
 *    WABA_ID                     (facoltativo) ID account WhatsApp Business, per scartare chiamate estranee
 *    TEMPLATE_AVVISO_OPERATORE   (facoltativo) nome del modello Meta per avvisare l'operatore fuori dalle 24 ore
 *    MODALITA_TEST               SI = non invia niente a Meta, scrive solo nel registro (per le prove)
 *    SEGNA_LETTI                 SI = segna come letti i messaggi dei clienti
 * ============================================================
 */

var VERSIONE_BOT = '1.0.0';

var CFG = {
  GRAPH_VERSION: 'v21.0',
  FUSO: 'Europe/Rome',
  FOGLI: {
    NUMERI: 'NUMERI',
    LINEE: 'LINEE',
    RISPOSTE: 'RISPOSTE',
    CONTATTI: 'CONTATTI',
    DA_GESTIRE: 'DA_GESTIRE',
    ADESIONI: 'ADESIONI',
    INVII: 'INVII',
    COLLABORATORI: 'COLLABORATORI',
    CONVERSAZIONI: 'CONVERSAZIONI',
    ERRORI: 'ERRORI'
  },
  GIORNI_VALIDITA_PROMO: 7,      // un "SÌ" vale per la promo ricevuta negli ultimi N giorni
  ORE_TRA_BENVENUTI: 24,         // il messaggio di benvenuto parte al massimo una volta ogni N ore
  ORE_TRA_AVVISI_CHIUSO: 12,     // idem per "siamo chiusi"
  ORE_UNIONE_RICHIESTA: 3,       // messaggi ravvicinati dello stesso cliente finiscono nella stessa richiesta
  ORE_FINESTRA_WHATSAPP: 23.5,   // margine sulle 24 ore di Meta per i messaggi liberi
  MAX_PAROLE_PAROLA_CHIAVE: 5,   // oltre questo numero di parole il messaggio va all'operatore
  MAX_INVII_PER_ESECUZIONE: 80
};

var INTESTAZIONI = {
  NUMERI: ['PHONE_NUMBER_ID', 'NUMERO', 'DESCRIZIONE', 'LINEA_FISSA', 'ATTIVO'],
  LINEE: ['CODICE', 'NOME', 'TIPO', 'MENU_N', 'ALIAS', 'INDIRIZZO', 'LINK_MAPS', 'LINK_CATALOGO',
          'ORARI_TESTO', 'FASCE_APERTURA', 'GIORNI_CHIUSURA', 'OPERATORE_WHATSAPP', 'EMAIL_AVVISI', 'NEGOZIO_CASSA', 'ATTIVA'],
  RISPOSTE: ['PAROLE_CHIAVE', 'LINEA', 'RISPOSTA', 'AVVISA_OPERATORE'],
  CONTATTI: ['TELEFONO', 'NOME', 'LINEA', 'PRIMO_CONTATTO', 'ULTIMO_MESSAGGIO', 'NUM_MESSAGGI',
             'STOP_PROMO', 'ULTIMO_BENVENUTO', 'ULTIMO_AVVISO_CHIUSO', 'IN_ATTESA'],
  DA_GESTIRE: ['ID', 'DATA', 'LINEA', 'TELEFONO', 'NOME', 'MESSAGGIO', 'STATO', 'ASSEGNATA_A', 'ASSEGNATA_WHATSAPP',
               'OPERATORE', 'RISPOSTA', 'DATA_RISPOSTA'],
  COLLABORATORI: ['NOME_CASSA', 'WHATSAPP', 'LINEA', 'ATTIVO'],
  ADESIONI: ['DATA', 'LINEA', 'TELEFONO', 'NOME', 'PROMO_RIF', 'RISPOSTA', 'STATO', 'NOTE'],
  INVII: ['TELEFONO', 'NOME', 'LINEA', 'TEMPLATE', 'LINGUA', 'PARAMETRI', 'IMMAGINE_URL', 'PROMO_RIF',
          'STATO', 'DATA_INVIO', 'MESSAGE_ID', 'ERRORE'],
  CONVERSAZIONI: ['DATA', 'LINEA', 'DIREZIONE', 'TELEFONO', 'NOME', 'TIPO', 'TESTO', 'MESSAGE_ID'],
  ERRORI: ['DATA', 'FUNZIONE', 'ERRORE', 'DETTAGLI']
};

var PAROLE_STOP = ['STOP', 'BASTA', 'CANCELLAMI', 'NON INVIARE PIU', 'DISISCRIVIMI', 'NO PROMO'];
var PAROLE_ATTIVA = ['ATTIVA', 'RIATTIVA', 'ISCRIVIMI'];
var PAROLE_ADESIONE = ['SI', 'SII', 'SIII', 'SI GRAZIE', 'OK', 'INTERESSATO', 'INTERESSATA', 'PRENOTA',
                       'LO VOGLIO', 'LA VOGLIO', 'MI INTERESSA', 'TENETEMELO', 'TENETEMELA'];
var PAROLE_MENU = ['MENU', 'CAMBIA', 'CAMBIA NEGOZIO', 'NEGOZI'];
