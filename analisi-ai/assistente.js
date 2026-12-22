/* =====================================================================
   ASSISTENTE AI — interfaccia dentro Analisi Store
   Legge le vendite già caricate dalla pagina (rawData), lo storico in
   storico.json e, per gli ordini, le giacenze del modulo Posizione Codici.
   ===================================================================== */
(function () {
    'use strict';
    const M = window.MotoreAI, BASE = 'analisi-ai/';
    const $ = id => document.getElementById(id);
    const S = { C: null, st: null, an: null, brandDi: null, giac: null, giacInfo: '', nRighe: -1, giorno: '', store: null, tab: 'report', busy: false };
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const eur = v => '€ ' + Math.round(v || 0).toLocaleString('it-IT', { useGrouping: 'always' });
    const pz = v => Math.round(v || 0).toLocaleString('it-IT', { useGrouping: 'always' });
    const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch (e) { return ''; } };
    const dIt = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
    const GG = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
    const ymIt = ym => M.MESI[ym % 100 - 1] + ' ' + Math.floor(ym / 100);
    const nome = s => String(s).toLowerCase().replace(/(^|[\s.\-])\p{L}/gu, x => x.toUpperCase());
    const delta = d => d === null || d === undefined ? '<span class="text-muted">–</span>' : `<span class="${d > 5 ? 'text-success' : d < -5 ? 'text-danger' : 'text-secondary'} fw-bold">${d > 0 ? '+' : ''}${Math.round(d)}%</span>`;
    const G = { PUNTA: ['success', 'Punta'], NUOVO: ['info', 'Nuovo'], MANTIENI: ['secondary', 'Mantieni'], RIDUCI: ['danger', 'Riduci'], MARGINALE: ['light text-dark border', 'Marginale'], ND: ['light text-dark border', 'Da classificare'] };
    const badge = g => `<span class="badge bg-${G[g][0]}">${G[g][1]}</span>`;
    const oggiIso = () => moment().format('YYYY-MM-DD');
    const tab = (head, rows) => `<div class="table-responsive"><table class="table table-sm table-hover align-middle ai-t"><thead class="table-light"><tr>${head.map((h, i) => `<th class="${i ? 'text-end' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('') || '<tr><td class="text-muted">Nessun dato.</td></tr>'}</tbody></table></div>`;
    const riga = c => `<tr>${c.map((x, i) => `<td class="${i ? 'text-end' : ''}">${x}</td>`).join('')}</tr>`;

    // ---------------- calcolo ----------------
    async function prepara() {
        if (typeof rawData === 'undefined' || !rawData.length) return false;
        if (!S.st) {
            const g = f => fetch(BASE + f).then(r => { if (!r.ok) throw new Error(f + ' non disponibile (' + r.status + ')'); return r.json(); });
            [S.st, S.an] = await Promise.all([g('storico.json'), g('anagrafica.json')]);
            S.brandDi = M.creaBrandDi(S.an);
        }
        if (S.C && S.nRighe === rawData.length && S.giorno === oggiIso() && S.rif === rawData) return true;
        const righe = M.righeCassa(rawData.map(r => columns.map(c => r[c])), S.brandDi);
        if (!righe.length) return false;
        S.C = M.cubo(S.st, righe, M.toN(oggiIso())); S.nRighe = rawData.length; S.giorno = oggiIso(); S.rif = rawData;
        if (!S.C.stores.includes(S.store)) S.store = S.C.stores.includes(ls('aiStore')) ? ls('aiStore') : S.C.stores[0];
        return true;
    }
    // Giacenze teoriche per negozio/tipologia/brand: merce inviata (foglio NOTE) meno tutto il venduto dallo stesso mese,
    // compresi gli anni del vecchio gestionale: il foglio Vendite da solo parte dal 2026 e la giacenza verrebbe gonfiata
    async function giacenze() {
        const PC = window.PC_TEST; if (!PC) throw new Error('modulo Posizione Codici non presente');
        const url = (ls('pcNoteUrl') || 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQTqBOs64MuHXcttnnLWFWs9QMCoIczq7IvOd0LrgUq3Lj9LRCy9PYamHUAoIiU-ehq42zylJD_13_0/pub?gid=863826375&single=true&output=csv').trim();
        let c = null; try { c = await localforage.getItem('note_cache_v1'); } catch (e) {}
        if (!c || !c.csv || c.url !== url || Date.now() - c.ts > 86400000) {
            const r = await fetch(url + (url.includes('?') ? '&' : '?') + '_t=' + Date.now());
            if (!r.ok) throw new Error('foglio NOTE non scaricato (' + r.status + ')');
            c = { csv: await r.text(), ts: Date.now(), url };
            try { await localforage.setItem('note_cache_v1', c); } catch (e) {}
        }
        const al = {}; ls('pcAliases').split(/\r?\n/).forEach(l => { const i = l.indexOf('='); if (i > 0) al[l.slice(0, i).trim().toUpperCase()] = l.slice(i + 1).trim().toUpperCase(); });
        const p = PC.parseNoteCsv(c.csv), d = PC.pcBuild(p.rows, PC.getSalesRows(), { aliases: al, fromDate: '' }), g = {};
        const da = +p.minDate.slice(0, 7).replace('-', '');
        Object.values(d.codes).forEach(x => { const t = M.tipologia(x.desc), b = S.brandDi(x.cod, x.desc); Object.keys(x.inS).forEach(s => { const k = s + '|' + t + '|' + b; g[k] = (g[k] || 0) + x.inS[s]; }); });
        S.C.mesi.forEach(m => { if (m.ym >= da) { const k = m.s + '|' + m.t + '|' + m.b; if (k in g) g[k] -= m.q; } });
        S.giac = g; S.giacInfo = 'Giacenze dal foglio NOTE del ' + moment(c.ts).format('DD/MM/YYYY HH:mm');
    }

    // ---------------- report ----------------
    function htmlGiorno(R) {
        const T = R.negozi.reduce((x, n) => ({ v: x.v + n.val, m: x.m + n.media4, a: x.a + n.anno }), { v: 0, m: 0, a: 0 });
        return `<h6 class="fw-bold">${GG[M.dow(R.n)]} ${dIt(R.data)} <span class="text-muted fw-normal">– rete ${eur(T.v)}</span></h6>` +
            tab(['Negozio', 'Incasso', 'Media ultimi 4 ' + GG[M.dow(R.n)], 'Diff.', 'Un anno fa*', 'Diff.', 'Scontrini', 'Scontrino medio', 'Sconto', 'Cosa ha tirato'],
                R.negozi.map(n => riga([esc(nome(n.store)), `<b>${eur(n.val)}</b>`, eur(n.media4), delta(n.dMedia), eur(n.anno), delta(n.dAnno), n.scontrini, eur(n.medio), Math.round(n.sconto) + '%', esc(n.tip.slice(0, 2).map(x => x.k).join(', ')) || '–']))
                    .concat(riga(['<b>Totale</b>', `<b>${eur(T.v)}</b>`, eur(T.m), delta(M.pct(T.v, T.m)), eur(T.a), delta(M.pct(T.v, T.a)), '', '', '', '']))) +
            '<div class="small text-muted">* stesso giorno della settimana, 52 settimane prima.</div>';
    }
    function htmlSett(R) {
        const T = R.negozi.reduce((x, n) => ({ v: x.v + n.val, p: x.p + n.prec, a: x.a + n.anno, f: x.f + n.prossime4, fa: x.fa + n.prossime4Anno }), { v: 0, p: 0, a: 0, f: 0, fa: 0 });
        return `<h6 class="fw-bold">Settimana ${R.sett} <span class="text-muted fw-normal">(${dIt(R.da)} – ${dIt(R.a)}) – rete ${eur(T.v)}</span></h6>` +
            tab(['Negozio', 'Incasso', 'Settimana prima', 'Diff.', 'Un anno fa', 'Diff.', 'Prossime 4 sett. (previsione)', 'Stesse sett. anno prima', 'Tipologie migliori', 'Brand migliori'],
                R.negozi.map(n => riga([esc(nome(n.store)), `<b>${eur(n.val)}</b>`, eur(n.prec), delta(n.dPrec), eur(n.anno), delta(n.dAnno), eur(n.prossime4), eur(n.prossime4Anno), esc(n.tip.slice(0, 3).map(x => x.k).join(', ')), esc(n.brand.slice(0, 3).map(x => x.k).join(', '))]))
                    .concat(riga(['<b>Totale</b>', `<b>${eur(T.v)}</b>`, eur(T.p), delta(M.pct(T.v, T.p)), eur(T.a), delta(M.pct(T.v, T.a)), eur(T.f), eur(T.fa), '', ''])));
    }

    // ---------------- schede ----------------
    const V = {
        report() {
            const C = S.C;
            return htmlGiorno(M.reportGiorno(C, C.chiuso)) + '<hr>' + htmlSett(M.reportSettimana(C, C.a - 7)) +
                `<hr><h6 class="fw-bold"><i class="fas fa-robot me-1 text-primary"></i>Commento dell'AI</h6><div id="aiCommenti"></div>`;
        },
        strategie() {
            const ico = { investi: 'arrow-trend-up text-success', riduci: 'arrow-trend-down text-danger', periodo: 'calendar-check text-primary', ordina: 'cart-plus text-success', smaltisci: 'tags text-warning', meteo: 'temperature-low text-info', margine: 'percent text-danger' };
            return M.strategie(S.C, S.store, S.C.a).map(x => `<div class="border rounded p-3 mb-2 bg-white"><div class="fw-bold"><i class="fas fa-${ico[x.tipo]} me-2"></i>${esc(x.titolo)}</div><div class="small mt-1">${esc(x.testo)}</div></div>`).join('') || '<p class="text-muted">Servono più dati per dare indicazioni.</p>';
        },
        brand() {
            const B = M.brandNegozio(S.C, S.store, S.C.a);
            return `<p class="small text-muted">Ultimi 12 mesi chiusi (${ymIt(B.da)} – ${ymIt(B.a)}) contro i 12 precedenti. Il negozio nel complesso: ${delta(B.crescita)}. Il giudizio confronta ogni brand con l'andamento del negozio e guarda lo sconto; non considera il costo d'acquisto.</p>` +
                tab(['Brand', 'Giudizio', 'Venduto', 'Quota', '12 mesi prima', 'Diff.', 'Pezzi', 'Prezzo medio', 'Sconto', 'Tipologie', 'Perché'],
                    B.list.filter(o => o.g !== 'MARGINALE').map(o => riga([`<b>${esc(o.b)}</b>`, badge(o.g), eur(o.v), o.quota.toFixed(1) + '%', eur(o.vp), o.g === 'NUOVO' ? '–' : delta(o.delta), pz(o.q), eur(o.medio), Math.round(o.sconto) + '%', esc(o.top.join(', ')), `<span class="small text-muted">${esc(o.perche)}</span>`]))) +
                `<p class="small text-muted">Brand marginali non mostrati: ${B.list.filter(o => o.g === 'MARGINALE').length}.</p>`;
        },
        periodi() {
            const P = M.periodi(S.C, S.store, S.C.a), pub = M.pubblicoNegozio(S.C, S.store, S.C.a);
            const col = v => `background:rgba(13,110,253,${Math.min(0.75, v / 400).toFixed(2)});${v > 260 ? 'color:#fff' : ''}`;
            return '<p class="small text-muted">Ultimi 3 anni. 100 = mese medio per quella tipologia; più la casella è scura, più si vende.</p>' +
                `<div class="table-responsive"><table class="table table-sm text-center align-middle ai-t"><thead class="table-light"><tr><th class="text-start">Tipologia</th>${M.MESI.map(m => `<th>${m}</th>`).join('')}<th>Periodo forte</th><th>Ordina entro</th></tr></thead><tbody>${P.map(o => `<tr><td class="text-start fw-semibold">${esc(o.t)}</td>${o.idx.map(v => `<td style="${col(v)}">${Math.round(v)}</td>`).join('')}<td>${M.MESI[o.inizio]}–${M.MESI[o.fine]} (${Math.round(o.quota)}%)</td><td>${o.stagionale ? M.MESI[o.ordinaEntro] : '<span class="text-muted">tutto l\'anno</span>'}</td></tr>`).join('')}</tbody></table></div>` +
                '<h6 class="fw-bold mt-3">A chi vende il negozio (ultimi 12 mesi)</h6>' + tab(['Pubblico', 'Venduto', 'Diff. sull\'anno prima'], pub.map(o => riga([esc(o.p), eur(o.v), delta(o.delta)]))) +
                '<p class="small text-muted">Il pubblico si ricava dalla descrizione dell\'articolo: "Non indicato" raccoglie le descrizioni che non lo dicono.</p>';
        },
        ordini() {
            const da = +ls('aiDa') || 0, n = +ls('aiPer') || 8, O = M.ordine(S.C, S.store, S.C.a, da, n, S.giac), A = M.affidabilita(S.C, S.store, S.C.a);
            const inizio = S.C.a + 7 * da, sel = (id, v, L) => `<select id="${id}" class="form-select form-select-sm w-auto d-inline-block mx-1">${L.map(x => `<option value="${x[0]}"${x[0] === v ? ' selected' : ''}>${x[1]}</option>`).join('')}</select>`;
            return `<div class="mb-2">Merce che serve ${sel('aiDa', da, [[0, 'da questa settimana'], [4, 'tra 4 settimane'], [8, 'tra 8 settimane'], [13, 'tra 3 mesi'], [26, 'tra 6 mesi']])} per ${sel('aiPer', n, [[4, '4 settimane'], [8, '8 settimane'], [13, '3 mesi'], [26, '6 mesi']])}
                <button class="btn btn-sm btn-outline-primary" id="aiGiac"><i class="fas fa-boxes me-1"></i>${S.giac ? 'Aggiorna' : 'Togli la merce già in negozio'}</button> <span class="small text-muted" id="aiGiacInfo">${esc(S.giacInfo)}</span></div>
                <p class="small text-muted">Dal ${dIt(M.toIso(inizio))} al ${dIt(M.toIso(inizio + 7 * n - 1))}. Previsione dallo stesso periodo degli ultimi 3 anni, corretta con l'andamento delle ultime 10 settimane.
                ${A ? `Provata sulle ultime ${A.prove * 4} settimane, sull'incasso di 4 settimane ha sbagliato in media del <b>${Math.round(A.errore)}%</b>; sui singoli brand l'incertezza è maggiore, usala come traccia.` : ''}</p>` +
                O.filter(o => o.t !== 'Altro').map(o => `<details class="border rounded bg-white mb-1"><summary class="p-2"><b>${esc(o.t)}</b> – circa ${pz(o.pz)} pezzi, ${eur(o.val)} al pubblico${o.ordina !== null ? ` · in negozio ${pz(o.giacenza)} · <b class="text-success">da ordinare ${pz(o.ordina)}</b>${o.incerti >= 1 ? ` + ${pz(o.incerti)} da verificare` : ''}` : ''}</summary><div class="px-2">` +
                    tab(['Brand', 'Giudizio', 'Pezzi previsti'].concat(S.giac ? ['In negozio', 'Da ordinare'] : [], ['Prezzo medio']), o.brand.filter(b => b.previsti >= 0.5).slice(0, 15).map(b => riga([esc(b.b), badge(b.g), pz(b.previsti)].concat(S.giac ? b.giacenza === null ? ['<span class="text-warning">da verificare</span>', '–'] : [pz(b.giacenza), `<b>${pz(b.ordina)}</b>`] : [], [eur(b.prezzo)])))) + '</div></details>').join('') +
                (S.giac ? '<p class="small text-muted mt-2">La giacenza è teorica (merce inviata meno venduta, dal foglio NOTE) e non distingue taglie o merce di stagioni passate: controlla lo scaffale prima di ordinare. "Da verificare": in cassa risultano venduti più pezzi di quelli inviati con le note, quindi la giacenza non è attendibile.</p>' : '');
        },
        temperature() {
            const T = M.temperature(S.C, S.store);
            if (T.giorni < 15) return `<p class="text-muted">Per ora ci sono ${T.giorni} giorni con la temperatura: ne servono almeno 15.</p>`;
            return `<p class="small text-muted">${T.giorni} giorni con temperatura registrata in cassa (${dIt(M.toIso(T.da))} – ${dIt(M.toIso(T.a))}), da ${T.min.toFixed(0)}° a ${T.max.toFixed(0)}°. Quota di ogni tipologia sui pezzi venduti nel terzo di giorni più freddi (fino a ${T.sogliaF.toFixed(0)}°) e più miti (da ${T.sogliaM.toFixed(0)}°).</p>` +
                tab(['Tipologia', 'Giorni freddi', 'Giorni miti', 'Effetto'], T.tip.map(o => riga([esc(o.t), o.qf.toFixed(1) + '%', o.qm.toFixed(1) + '%', o.effetto === 'freddo' ? '<span class="badge bg-info">vende col freddo</span>' : o.effetto === 'caldo' ? '<span class="badge bg-warning text-dark">vende col caldo</span>' : '<span class="text-muted">nessun effetto chiaro</span>']))) +
                '<div class="alert alert-warning small py-2">Le temperature sono registrate da poche settimane: da ottobre a oggi freddo e avvicinarsi del Natale vanno insieme, quindi parte dell\'effetto può essere del calendario. Il confronto diventa solido con un anno intero di dati. Per ora le temperature non entrano nella previsione.</div>';
        },
        chiedi() {
            return `<div class="row g-3"><div class="col-lg-8"><textarea id="aiDomanda" class="form-control" rows="3" placeholder="Es. Su quali brand punto per la primavera a Peplo e con che budget?"></textarea>
                <div class="mt-2 d-flex gap-2 flex-wrap"><button class="btn btn-primary" id="aiInvia"><i class="fas fa-paper-plane me-1"></i>Chiedi</button><button class="btn btn-outline-primary" id="aiPiano">Piano d'acquisto per questo negozio</button><button class="btn btn-outline-primary" id="aiRete">Confronto tra i negozi</button></div>
                <div id="aiRisposta" class="mt-3"></div></div>
                <div class="col-lg-4"><div class="border rounded p-3 bg-white"><div class="fw-bold mb-2">Collegamento AI</div>
                <select id="aiProv" class="form-select form-select-sm mb-2"><option value="claude">Claude (Anthropic)</option><option value="gemini">Google Gemini</option></select>
                <input type="password" id="aiKey" class="form-control form-control-sm mb-2" placeholder="Chiave API Claude" autocomplete="off">
                <div class="form-check mb-2"><input class="form-check-input" type="checkbox" id="aiAuto"><label class="form-check-label small" for="aiAuto">Commento automatico ogni giorno e ogni settimana</label></div>
                <button class="btn btn-sm btn-success" id="aiSalva">Salva</button> <span id="aiSalvato" class="small text-success"></span>
                <p class="small text-muted mt-2 mb-0">La chiave Claude si crea su platform.claude.com, è a consumo e resta solo su questo dispositivo. All'AI vanno solo totali per negozio, brand e tipologia: nessun nome o tessera cliente. Per Gemini si usa la chiave già inserita nelle impostazioni.</p></div></div></div>`;
        }
    };

    // ---------------- AI (Claude o Gemini) ----------------
    const prov = () => ls('aiProv') || (ls('claudeApiKey') || !ls('geminiApiKey') ? 'claude' : 'gemini');
    const chiave = () => prov() === 'claude' ? ls('claudeApiKey') : ls('geminiApiKey');
    const ISTR = 'Sei il consulente vendite di una rete di 4 negozi di abbigliamento e intimo in Calabria. Rispondi in italiano semplice, con frasi brevi e numeri presi SOLO dai dati forniti: se un dato manca, dillo. ' +
        'I valori sono al prezzo di vendita, il costo d\'acquisto non è noto: non parlare di margini in euro. Un brand in calo può esserlo perché non è stato riordinato: segnalalo quando rilevante. ' +
        'Contesto: Caramello è soprattutto cerimonia e neonato; Parrotta Point Chiaravalle è soprattutto intimo; Peplo dà visibilità a Hangar93. Usa titoletti con ## ed elenchi con -. Niente tabelle.';
    async function chiama(testo) {
        const k = chiave(); if (!k) throw new Error('Manca la chiave API: inseriscila nella scheda "Chiedi all\'AI".');
        if (prov() === 'gemini') return callGeminiWithFallback(k, ISTR + '\n\n' + testo, null);
        const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
            headers: { 'content-type': 'application/json', 'x-api-key': k, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
            body: JSON.stringify({ model: 'claude-sonnet-5-6', max_tokens: 6000, system: ISTR, messages: [{ role: 'user', content: testo }] }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(r.status === 401 ? 'chiave Claude non valida' : (d.error && d.error.message) || 'errore ' + r.status);
        const t = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
        if (!t) throw new Error('risposta vuota');
        return t;
    }
    function md(t) {
        let ul = false, h = '';
        const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
        String(t).split('\n').forEach(l => {
            const li = l.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)/), hd = l.match(/^#+\s*(.*)/);
            if (li) { if (!ul) { h += '<ul>'; ul = true; } h += '<li>' + inl(li[1]) + '</li>'; return; }
            if (ul) { h += '</ul>'; ul = false; }
            if (hd) h += '<h6 class="fw-bold text-primary mt-3">' + inl(hd[1]) + '</h6>'; else if (l.trim()) h += '<p class="mb-2">' + inl(l) + '</p>';
        });
        return h + (ul ? '</ul>' : '');
    }
    const dati = stores => '\n\nDATI (JSON):\n' + JSON.stringify(M.sintesi(S.C, stores, S.giac));
    async function chiedi(testo, stores) {
        const box = $('aiRisposta'); box.innerHTML = '<div class="text-muted"><i class="fas fa-spinner fa-spin me-2"></i>Sto analizzando i dati...</div>';
        try { const t = await chiama(testo + dati(stores)); if ($('aiRisposta')) $('aiRisposta').innerHTML = '<div class="border rounded p-3 bg-white">' + md(t) + '</div>'; }
        catch (e) { if ($('aiRisposta')) $('aiRisposta').innerHTML = `<div class="alert alert-danger small">Non riesco a rispondere: ${esc(e.message)}</div>`; }
    }

    // Commenti automatici: uno per giorno chiuso e uno per settimana chiusa, conservati sul dispositivo
    const KEY = 'ai_commenti_v1';
    const leggiCom = async () => { try { return (await localforage.getItem(KEY)) || []; } catch (e) { return []; } };
    async function automatici() {
        if (S.busy || !S.C || ls('aiAuto') === '0' || !chiave()) return;
        S.busy = true;
        try {
            const C = S.C, lista = [{ id: 'G' + M.toIso(C.chiuso), titolo: 'Giorno ' + dIt(M.toIso(C.chiuso)), p: 'Commenta l\'ultimo giorno chiuso, negozio per negozio, in massimo 150 parole, e chiudi con 3 azioni da fare oggi.' },
                { id: 'S' + M.toIso(C.a - 7), titolo: 'Settimana dal ' + dIt(M.toIso(C.a - 7)), p: 'Scrivi l\'analisi della settimana chiusa. Per ogni negozio: andamento, tipologie, 2-3 brand su cui puntare e quelli da ridurre, cosa ordinare per le prossime 8 settimane. Massimo 500 parole, poi le 5 priorità della settimana.' }];
            for (const x of lista) {
                let com = await leggiCom(); if (com.some(c => c.id === x.id)) continue;
                const t = await chiama(x.p + dati(C.stores));
                com = (await leggiCom()).filter(c => c.id !== x.id); com.unshift({ id: x.id, titolo: x.titolo, t, ts: Date.now(), da: prov() });
                try { await localforage.setItem(KEY, com.slice(0, 40)); } catch (e) {}
            }
            S.err = '';
        } catch (e) { S.err = e.message; }
        S.busy = false; mostraCommenti();
    }
    async function mostraCommenti() {
        const el = $('aiCommenti'); if (!el) return;
        const com = await leggiCom();
        el.innerHTML = (S.err ? `<div class="alert alert-danger small py-2">Commento automatico non riuscito: ${esc(S.err)}</div>` : '') +
            (com.map((c, i) => `<details class="border rounded bg-white mb-1"${i < 2 ? ' open' : ''}><summary class="p-2 fw-bold">${esc(c.titolo)} <span class="small text-muted fw-normal">– ${c.da === 'claude' ? 'Claude' : 'Gemini'}, ${moment(c.ts).format('DD/MM HH:mm')}</span></summary><div class="px-3 pb-2">${md(c.t)}</div></details>`).join('') ||
            (chiave() ? '<p class="text-muted small">' + (S.busy ? '<i class="fas fa-spinner fa-spin me-1"></i>In preparazione...' : 'Nessun commento ancora.') + '</p>' : '<p class="text-muted small">I numeri qui sopra si aggiornano da soli. Per avere anche il commento scritto, inserisci la chiave nella scheda "Chiedi all\'AI".</p>'));
    }

    // ---------------- interfaccia ----------------
    const TAB = [['report', 'Report automatici'], ['strategie', 'Strategie'], ['brand', 'Brand'], ['periodi', 'Tipologie e periodi'], ['ordini', 'Previsioni e ordini'], ['temperature', 'Temperature'], ['chiedi', 'Chiedi all\'AI']];
    function disegna() {
        if (!S.C) return;
        $('aiStore').innerHTML = S.C.stores.map(s => `<option value="${esc(s)}"${s === S.store ? ' selected' : ''}>${esc(nome(s))}</option>`).join('');
        $('aiStore').style.display = S.tab === 'report' ? 'none' : '';
        $('aiTabs').innerHTML = TAB.map(t => `<li class="nav-item"><button class="nav-link${t[0] === S.tab ? ' active' : ''}" data-t="${t[0]}">${t[1]}</button></li>`).join('');
        $('aiBody').innerHTML = V[S.tab]();
        if (S.tab === 'report') mostraCommenti();
        if (S.tab === 'ordini') {
            ['aiDa', 'aiPer'].forEach(i => $(i).onchange = e => { ls(i, e.target.value); disegna(); });
            $('aiGiac').onclick = async () => { $('aiGiac').disabled = true; $('aiGiacInfo').textContent = 'Carico le giacenze...'; await new Promise(r => setTimeout(r, 30)); try { await giacenze(); } catch (e) { S.giacInfo = 'Giacenze non caricate: ' + e.message; } if (S.tab === 'ordini') disegna(); };
        }
        if (S.tab === 'chiedi') {
            const k = () => { $('aiKey').style.display = $('aiProv').value === 'claude' ? '' : 'none'; };
            $('aiProv').value = prov(); $('aiKey').value = ls('claudeApiKey'); $('aiAuto').checked = ls('aiAuto') !== '0'; k(); $('aiProv').onchange = k;
            $('aiSalva').onclick = () => { ls('aiProv', $('aiProv').value); ls('claudeApiKey', $('aiKey').value.trim()); ls('aiAuto', $('aiAuto').checked ? '1' : '0'); $('aiSalvato').textContent = 'Salvato'; automatici(); };
            $('aiInvia').onclick = () => { const d = $('aiDomanda').value.trim(); if (d) chiedi('Domanda del titolare: ' + d, S.C.stores); };
            $('aiPiano').onclick = () => chiedi(`Prepara il piano d'acquisto per ${S.store}: tipologie e pezzi per le prossime 8 settimane, brand su cui investire e da ridurre con il motivo, rischi. Poi indica cosa preparare per la stagione successiva.`, [S.store]);
            $('aiRete').onclick = () => chiedi('Confronta i negozi: dove conviene investire, dove rallentare, quali tipologie e brand spostare da un negozio all\'altro.', S.C.stores);
        }
    }
    async function apri(t) {
        if (t) S.tab = t;
        bootstrap.Modal.getOrCreateInstance($('aiModal')).show();
        try { if (await prepara()) disegna(); else $('aiBody').innerHTML = '<p class="text-muted">Le vendite non sono ancora caricate: attendi un momento e riapri.</p>'; }
        catch (e) { $('aiBody').innerHTML = `<div class="alert alert-danger">Assistente non disponibile: ${esc(e.message)}</div>`; }
    }
    window.openAssistenteAI = apri;

    async function scheda() {   // riquadro automatico in cima alla dashboard
        try { if (!(await prepara())) return; } catch (e) { console.error('Assistente AI:', e); return; }
        const C = S.C, D = M.reportGiorno(C, C.chiuso), W = M.reportSettimana(C, C.a - 7), t = (L, k) => L.reduce((x, n) => x + n[k], 0);
        const dv = t(D.negozi, 'val'), wv = t(W.negozi, 'val');
        $('aiCard').style.display = '';
        $('aiCard').innerHTML = `<div class="card-body py-3"><div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2"><h6 class="fw-bold mb-0" style="color:#8a2be2"><i class="fas fa-robot me-2"></i>Assistente AI – report automatico</h6><button class="btn btn-sm btn-outline-primary" id="aiApri">Apri l'analisi completa</button></div>
            <div class="small mb-2"><b>${GG[M.dow(D.n)]} ${dIt(D.data)}</b>: ${eur(dv)} (${delta(M.pct(dv, t(D.negozi, 'media4')))} sulla media, ${delta(M.pct(dv, t(D.negozi, 'anno')))} sull'anno scorso) &nbsp;·&nbsp; <b>Settimana ${W.sett}</b>: ${eur(wv)} (${delta(M.pct(wv, t(W.negozi, 'prec')))} sulla precedente, ${delta(M.pct(wv, t(W.negozi, 'anno')))} sull'anno scorso)</div>
            <div class="row g-2">${C.stores.map(s => { const x = M.strategie(C, s, C.a).filter(y => ['investi', 'riduci', 'periodo'].includes(y.tipo)); return `<div class="col-lg-3 col-md-6"><div class="border rounded p-2 h-100 small ai-neg" data-s="${esc(s)}" role="button"><div class="fw-bold">${esc(nome(s))}</div>${x.map(y => `<div>${esc(y.titolo)}</div>`).join('')}</div></div>`; }).join('')}</div></div>`;
        $('aiApri').onclick = () => apri('report');
        $('aiCard').querySelectorAll('.ai-neg').forEach(e => e.onclick = () => { S.store = e.dataset.s; ls('aiStore', S.store); apri('strategie'); });
        if ($('aiModal').classList.contains('show') && S.tab !== 'chiedi') disegna();
        automatici();
    }
    function init() {
        document.head.insertAdjacentHTML('beforeend', '<style>.ai-t td,.ai-t th{font-size:.85rem}.ai-t td.text-end{white-space:nowrap}.ai-t td.text-end .small{white-space:normal;display:inline-block;min-width:180px}.ai-neg:hover{background:#f1f5ff}#aiTabs{flex-wrap:nowrap;overflow-x:auto;white-space:nowrap}#aiTabs .nav-link{color:#0d6efd}#aiTabs .nav-link.active{color:#212529}</style>');
        document.body.insertAdjacentHTML('beforeend', `<div class="modal fade" id="aiModal" tabindex="-1" aria-hidden="true"><div class="modal-dialog modal-fullscreen"><div class="modal-content"><div class="modal-header" style="background:linear-gradient(135deg,#8a2be2,#0d6efd);color:#fff"><h5 class="modal-title fw-bold"><i class="fas fa-robot me-2"></i>Assistente AI</h5><button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Chiudi"></button></div>
            <div class="modal-body bg-light"><select id="aiStore" class="form-select mb-3" style="max-width:360px" aria-label="Punto vendita"></select><ul class="nav nav-tabs mb-3" id="aiTabs"></ul><div id="aiBody"><p class="text-muted"><i class="fas fa-spinner fa-spin me-2"></i>Preparo l'analisi...</p></div></div></div></div></div>`);
        $('aiStore').onchange = e => { S.store = e.target.value; ls('aiStore', S.store); disegna(); };
        $('aiTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { S.tab = b.dataset.t; disegna(); } };
        const an = $('btnRotazione') || $('btnPosCodici') || $('btnStorico');
        if (an) { an.insertAdjacentHTML('afterend', '<button id="btnAssistenteAI" class="btn btn-light fw-bold mt-2 ms-2" style="color:#8a2be2"><i class="fas fa-robot me-2"></i>Assistente AI</button>'); $('btnAssistenteAI').onclick = () => apri(); }
        const acc = $('accordionDataSources'); if (acc) acc.insertAdjacentHTML('beforebegin', '<div class="card mb-3 shadow-sm" id="aiCard" style="display:none"></div>');
        // si ricalcola da solo quando la pagina carica o aggiorna le vendite, o cambia il giorno
        let ult = '';
        setInterval(() => { if (typeof rawData === 'undefined' || !rawData.length || typeof refreshBusy !== 'undefined' && refreshBusy) return; const k = rawData.length + '|' + oggiIso(); if (k !== ult || S.rif !== rawData) { if (k === ult && !S.C) return; ult = k; scheda(); } }, 2000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
