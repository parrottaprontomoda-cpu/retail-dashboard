/**
 * ============================================================
 *  APP COMMESSE – Schede prodotto dal punto vendita
 * ============================================================
 *  La commessa, dal telefono:
 *    1. spara l'EAN (o scrive il codice) → l'app legge marchio, descrizione, colori, taglie e prezzo da BIGDATA
 *    2. fotografa il capo
 *    3. Gemini crea la versione per il catalogo (sfondo pulito, indossato o ambientato)
 *    4. l'intelligenza artificiale scrive descrizione, categoria, materiale
 *    5. "Invia per approvazione": la foto va su Drive e nel foglio di Gestione immagini
 *  Da lì il prodotto compare nel Catalog Manager, nella lista "Da caricare":
 *  il titolare lo approva con "Carica" (o lo scarta con "Ignora").
 *
 *  Le chiavi IA restano SOLO qui, nelle Proprietà dello script. Le commesse entrano con un PIN personale
 *  (foglio UTENTI) che il titolare può disattivare in ogni momento.
 *
 *  Proprietà dello script:
 *    GEMINI_API_KEY        obbligatoria (immagini e testi)
 *    ANTHROPIC_API_KEY     facoltativa: se c'è, i testi li scrive Claude
 *    GEMINI_IMAGE_MODEL    facoltativa, predefinito gemini-2.5-flash-image
 *    GEMINI_TEXT_MODEL     facoltativa, predefinito gemini-2.5-flash
 *    CLAUDE_MODEL          facoltativa, predefinito claude-sonnet-5-5
 *    DB_ID                 la crea setup(): foglio con UTENTI e REGISTRO
 * ============================================================
 */

var VERSIONE_APP = '1.0.0';

var CFG = {
  BIGDATA_ID: '1vrGaAt-XQvXGyQCmlEH22PxOBiGbJQRMGtjvZGv1kEg',      // BIGDATAP, foglio ARCHIVIO
  BIGDATA_FOGLIO: 'ARCHIVIO',
  IMMAGINI_ID: '1hMJEfbDzb6JxFT7vRJIvtPtfnQToRCUTGbxxCeLD4iI',     // "gestionale prodotti e immagini" (Gestione immagini)
  IMMAGINI_FOGLIO: 'Foglio1',
  CARTELLA_IMMAGINI_ID: '1GWJMLBaNt_kiw3leLqI8rWxC8oFb3Dsh',       // cartella principale: MARCHIO > STAGIONE > PRODOTTO
  ORE_SESSIONE: 12,
  LIMITE_IMMAGINI_PREDEFINITO: 30,                                // immagini IA al giorno per commessa
  MAX_LATO_FOTO: 1600
};

// Colonne del foglio ARCHIVIO di BIGDATA (1 = A)
var COL_ARCH = { EAN: 3, CODICE: 4, COLORE: 7, MIS: 8, CODI: 10, DESCR_COLORE: 14, DESCRIZIONE: 15, DESCRIZIONE2: 16,
                 BRAND: 17, DESCR: 23, LIS1: 24, LIS3: 25, LIS5: 26 };

var INTESTAZIONI = {
  UTENTI: ['NOME', 'PIN', 'NEGOZIO', 'RUOLO', 'ATTIVO', 'LIMITE_IMMAGINI_GIORNO'],
  REGISTRO: ['DATA', 'UTENTE', 'NEGOZIO', 'AZIONE', 'CODICE', 'DETTAGLI']
};

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
