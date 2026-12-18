# App Commesse – schede prodotto dal punto vendita

App da telefono per le commesse. Unisce Gestione immagini, la creazione delle immagini con Gemini e il Catalog Manager.

## Come funziona
1. **Prodotto**: la commessa spara l'EAN con la fotocamera (o scrive codice interno / codice fornitore).
   L'app legge da BIGDATA (foglio ARCHIVIO): marchio, descrizione, colori, taglie, prezzo al pubblico, e avvisa se ci sono già foto.
2. **Foto** del capo.
3. **Versione per il catalogo** con Gemini: sfondo bianco, indossato (età presa dalle taglie) o ambientato. Si scelgono le foto da usare, la prima è la copertina.
4. **Testi** scritti dall'IA (Claude se c'è la chiave Anthropic, altrimenti Gemini): prodotto, sottocategoria, per chi, materiale, descrizione. Tutto modificabile.
5. **Invia per approvazione**: foto su Drive (cartella MARCHIO > STAGIONE > PRODOTTO, come Gestione immagini) e riga nel foglio
   "gestionale prodotti e immagini". Il prodotto compare nel **Catalog Manager → Carica → "Da caricare"**: il titolare preme **Carica** per pubblicarlo o **Ignora** per scartarlo.

## Sicurezza
- Le chiavi di Gemini e Claude stanno solo nelle Proprietà dello script: le commesse non le vedono.
- Ogni commessa entra con un **PIN personale** (foglio UTENTI). Per togliere l'accesso: `ATTIVO = NO` (vale subito).
- Limite di immagini IA al giorno per persona (`LIMITE_IMMAGINI_GIORNO`, predefinito 30) per tenere i costi sotto controllo.
- Ogni azione è nel foglio REGISTRO (chi, negozio, cosa, quando).

## Messa in funzione
1. Nuovo progetto su script.google.com "App Commesse" → copia l'ID script.
2. GitHub, segreti: `APP_COMMESSE_SCRIPT_ID` (e `CLASPRC_JSON`, lo stesso del bot WhatsApp). Actions → "App Commesse → Apps Script" → Run.
3. Nell'editor esegui **setup()**: crea il foglio "App Commesse – Utenti e registro" e il tuo PIN da titolare (nel registro di esecuzione e nel foglio).
4. Proprietà dello script: `GEMINI_API_KEY` (obbligatoria), `ANTHROPIC_API_KEY` (facoltativa).
5. Distribuisci → Nuova distribuzione → App web: esegui come **Me**, accesso **Chiunque**. L'indirizzo è quello da dare alle commesse
   (salvalo come icona sulla schermata del telefono). Copia l'ID distribuzione nel segreto `APP_COMMESSE_DEPLOYMENT_ID`.
6. Nel foglio UTENTI aggiungi una riga per commessa: NOME, PIN (4-8 cifre), NEGOZIO, RUOLO (COMMESSA), ATTIVO (SI), LIMITE.

## File
`Config.gs` (ID dei fogli e cartelle), `Code.gs` (accesso, ricerca BIGDATA, salvataggio), `IA.gs` (Gemini e Claude),
`Setup.gs`, `Index.html` (pagina per il telefono).
