# Assistente AI (Analisi Store)
- `motore.js`: calcoli (tipologie, brand, previsioni, ordini, temperature, report). Per cambiare a quale tipologia va un articolo si modifica l'elenco `REGOLE`.
- `assistente.js`: riquadro e finestra dentro `analisistorepos.html`.
- `storico.json`: totali del vecchio gestionale fino al 31/12/2025 per negozio, settimana, tipologia e brand. Nessun dato cliente, nessun costo d'acquisto.
- `anagrafica.json`: abbinamento codice articolo -> brand (da BIGDATAP e foglio note, 22/12/2026).
- `report.js`: stesso report da riga di comando, usato dalle attività pianificate: `node analisi-ai/report.js vendite.json`.
