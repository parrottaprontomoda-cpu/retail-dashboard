# Bot WhatsApp – Negozi e Ingrosso

Un solo numero aziendale (**0964 21546**) per tutti: Peplo Shop Locri, Parrotta Point Locri, Caramello,
Parrotta Point Chiaravalle e Ingrosso. Gira su Google Apps Script e usa un foglio Google come archivio.

## Cosa fa

| Il cliente… | Il bot… |
|---|---|
| scrive per la prima volta | manda il menu 1–5 per scegliere il negozio (se nel messaggio nomina il negozio, lo riconosce da solo) |
| scrive ORARI, DOVE, CATALOGO, ORDINE… | risponde da solo con i testi del foglio RISPOSTE |
| fa una domanda che il bot non sa gestire | gli conferma la ricezione e gira la domanda all'operatore (foglio DA_GESTIRE, numero #) |
| manda un **vocale** | lo trascrive con Gemini (anche il dialetto) e lo tratta come un messaggio scritto |
| manda una **foto** | Gemini descrive il prodotto e legge i codici; foto salvata su Drive e inoltrata all'operatore. Se non c'è un codice leggibile chiede la foto dell'etichetta |
| risponde SÌ (o tocca il pulsante) a una promo | registra l'adesione (foglio ADESIONI) e avvisa il negozio |
| scrive STOP | non riceve più promozioni |

**A chi arriva la domanda**
- Negozi: alla collaboratrice che ha servito quel cliente l'ultima volta (colonna OPERATORE del foglio Vendite della cassa → numero nel foglio COLLABORATORI). Se non la trova, all'operatore del negozio (foglio LINEE).
- Ingrosso: all'operatore dell'ingrosso.

**Come risponde l'operatore**: scrive al numero del bot. Scorre a destra sull'avviso e scrive la risposta,
oppure `#12 testo`. Il bot la inoltra al cliente a nome del negozio. Altri comandi: `#12 FATTO` (chiude),
`#12` (rivede), `APERTE` (elenco). Funziona anche a voce: "cancelletto 12, sì l'abbiamo in taglia 8".

## File

| File | Contenuto |
|---|---|
| `Config.gs` | impostazioni, nomi dei fogli e delle colonne |
| `Webhook.gs` | `doGet` / `doPost`: collegamento con Meta |
| `Router.gs` | smistamento dei messaggi dei clienti |
| `Operatori.gs` | richieste, avvisi e comandi degli operatori |
| `Collaboratori.gs` | ricerca della collaboratrice del cliente nella cassa |
| `Media.gs` | vocali e foto con Gemini |
| `Promo.gs` | invio promozioni dal foglio INVII e stati di consegna |
| `WhatsApp.gs` | chiamate alle API di Meta |
| `Setup.gs` | `setup()`, `mostraConfigurazione()`, `provaMessaggio()` |

## Messa in funzione (una volta sola)

### 1. Apps Script
1. Su script.google.com crea un **nuovo progetto** "WhatsApp Bot". Da *Impostazioni progetto* copia l'**ID script**.
2. Attiva l'API di Apps Script: https://script.google.com/home/usersettings → *Google Apps Script API* → **On**.

### 2. CLASP (collegamento GitHub → Apps Script)
Sul PC (serve Node.js):
```
npm install -g @google/clasp@2.4.2
clasp login
```
Si apre il browser: accedi con l'account Google del progetto. Viene creato il file `.clasprc.json`
nella tua cartella utente (`C:\Users\<nome>\.clasprc.json` su Windows).

Su GitHub, repo **retail-dashboard** → *Settings → Secrets and variables → Actions → New repository secret*:
- `CLASPRC_JSON` = tutto il contenuto del file `.clasprc.json`
- `APPS_SCRIPT_ID` = l'ID script del punto 1

Poi in *Actions → WhatsApp bot → Apps Script → Run workflow*: il codice compare nel progetto Apps Script.
Da lì in poi ogni modifica caricata su GitHub arriva da sola.

### 3. Primo avvio
1. Nell'editor Apps Script esegui **setup()** (autorizza i permessi). Crea il foglio "WhatsApp Bot – Negozi e Ingrosso".
2. *Distribuisci → Nuova distribuzione → App web*: esegui come **Me**, accesso **Chiunque**. Copia l'URL.
3. Copia anche l'**ID distribuzione** e aggiungilo su GitHub come segreto `APPS_SCRIPT_DEPLOYMENT_ID`:
   così ogni aggiornamento resta sullo stesso URL.
4. *Impostazioni progetto → Proprietà dello script*, aggiungi:
   - `WA_TOKEN` = token permanente di Meta (utente di sistema del Business Manager)
   - `GEMINI_API_KEY` = la chiave Gemini che usi già
   - `VENDITE_SPREADSHEET_ID` = ID del file Google della cassa (quello con Vendite e dbcli)
   - `WABA_ID` = ID dell'account WhatsApp Business (consigliato)
5. Esegui **mostraConfigurazione()**: nel registro trovi URL e *verify token* da dare a Meta.

### 4. Meta (WhatsApp Cloud API)
1. In Meta Business Suite / developers.facebook.com: app di tipo Business → prodotto **WhatsApp**.
2. Aggiungi il numero **0964 21546** (è un fisso: verifica con **chiamata vocale**).
   Se il numero è già sull'app WhatsApp Business, scegli la procedura di **coesistenza** per tenerlo anche sull'app.
3. *Configurazione webhook*: Callback URL = URL della web app, Verify token = quello del punto 3.5.
   Iscriviti ai campi **messages** (e **smb_message_echoes** se usi la coesistenza).
4. Copia il **Phone number ID** nella colonna `PHONE_NUMBER_ID` del foglio **NUMERI**.
   (Se lo dimentichi, al primo messaggio il bot lo scrive nel foglio ERRORI.)

### 5. Fogli da compilare
- **LINEE**: per ogni negozio `ORARI_TESTO`, `FASCE_APERTURA` (es. `09:00-13:00, 16:30-20:00`), `GIORNI_CHIUSURA` (es. `DOM`),
  `INDIRIZZO`, `LINK_MAPS`, `OPERATORE_WHATSAPP` (es. `3401234567`, anche più numeri separati da virgola), `EMAIL_AVVISI`.
  `NEGOZIO_CASSA` = parola con cui il negozio compare nella colonna NEGOZIO del foglio Vendite.
- **COLLABORATORI**: `NOME_CASSA` scritto come nella colonna OPERATORE della cassa, `WHATSAPP`, `LINEA` (codice del negozio).
- **RISPOSTE**: tutti i testi del bot, modificabili. Segnaposto: `{NOME_CLIENTE}` `{NEGOZIO}` `{ORARI}` `{INDIRIZZO}` `{MAPS}` `{CATALOGO}`.
  Se un orario o un indirizzo non è compilato, il bot non risponde vuoto: gira la domanda all'operatore.

## Regola delle 24 ore di WhatsApp
- Al cliente il bot e l'operatore possono rispondere liberamente entro 24 ore dal suo ultimo messaggio. Dopo, l'operatore
  riceve un avviso con il link per scrivergli dal proprio telefono.
- Gli avvisi agli operatori arrivano come messaggio normale se l'operatore ha scritto al bot nelle ultime 24 ore
  (basta un "ciao" la mattina). Altrimenti serve un modello approvato: crealo in Meta (categoria *Utility*) con
  4 variabili `{{1}}` n. richiesta, `{{2}}` negozio, `{{3}}` cliente, `{{4}}` messaggio, e scrivi il suo nome nella
  proprietà `TEMPLATE_AVVISO_OPERATORE`. L'e-mail (`EMAIL_AVVISI`) arriva sempre come riserva.

## Promozioni
1. Crea il modello della promo in Meta (categoria *Marketing*), magari con un pulsante "Mi interessa".
2. Nel foglio **INVII** una riga per cliente: `TELEFONO`, `NOME`, `LINEA`, `TEMPLATE`, `PARAMETRI` (separati da `|`), `PROMO_RIF`.
3. Esegui **inviaPromozioniInCoda()**. Chi ha scritto STOP viene saltato; consegna e lettura si aggiornano da sole.

## Prove senza Meta
Proprietà `MODALITA_TEST` = `SI`, un ID qualsiasi (es. `111`) in NUMERI, poi esegui **provaMessaggio()**.
I messaggi non partono: finiscono nel registro e nel foglio CONVERSAZIONI.

## Limiti da sapere
- Apps Script non può leggere la firma di sicurezza di Meta: per questo c'è il controllo su `WABA_ID` e sul Phone number ID.
- Le foto inoltrate restano private su Drive (cartella "WhatsApp Bot – Foto clienti").
