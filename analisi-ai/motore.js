/* =====================================================================
   ASSISTENTE AI — MOTORE DI ANALISI
   Usato sia dalla pagina Analisi Store (browser) sia dal report automatico
   (node analisi-ai/report.js). Nessun accesso alla rete e nessun dato cliente.
   ===================================================================== */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.MotoreAI = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // ---------------- TIPOLOGIE DI PRODOTTO (si riconoscono dalla descrizione, vale la prima regola che combacia) ----------------
    const VARIE = 'Acconti e varie';
    const REGOLE = [
        [VARIE, /^(0|CASSA|ACCONTO.*|SALDO.*|BUONO.*|GIFT ?CARD.*|VARIE?|SPEDIZ.*|)$/],
        ['Scuola', /GREMBIUL|SCOLASTIC|CINQUE MARTIRI|ASILO|\bZAIN/],
        ['Mare', /BIKINI|COSTUM|\bMARE\b|BEACH|SWIM|BOARD ?SHORT|WALK ?SHORT|TANKINI|TRIKINI|PAREO|SUNDEK|\bINTERO\b|C?KAFTAN|CAFTAN|VACANZE ITALIANE/],
        ['Cerimonia', /ATTESIM|\bBATT\b|CERIMON|COMUNION|CILINDRO|PAPILLON|BOLERIN|COPRISPALL|SCALDASPALL|\bSTOLA|LES ETOILES|CARAMELLO CHIC|\bENYLO|\bENIL|DUANTE|DAMIGELL/],
        ['Scarpe', /SCARP|SANDAL|CIABATT|SNEAKER|AIRE? FORCE|\bAF1\b|SUPERGA|FLIP FLOP|JORDAN|\bDUNK|BALL?E+RIN|SHOES|STIVAL|PANTOFOL|INFRADITO/],
        ['Calze e collant', /CALZ|COLLANT|GAMBALETT|FANTASMIN|SALVAPIED|SOTTOPIED|SOCK|PARIGAMB|AUTOREGG|(LUNGO|CORTO) (CO|CA|LA|WS)\b/],
        ['Neonato', /NEON|NASCITA|\bBABY\b|\bBEBE\b|BAVETT|TUTINA|LETTINO|CARROZZ|LENZUOLIN|COPERTIN|GHETTIN|ROMPER|COMPLETINO|VESTINA|BLANKET|INFANT|CULLA|JUJUBEBE/],
        ['Pigiami e homewear', /PIGIAM|\bPIG\b|PIJAMA|\bPJ|VESTAGL|CAMICIA (DA )?NOTTE|\bCAMIC\b|LOUNGEWEAR|HOMEWEAR|PAJAMA/],
        ['Casa', /LENZUOL|COPERT|TOVAGL|ASCIUGAM|ACCAPPAT|STROFIN|\bTELO|CUSCIN|FEDER[AE]|TRAPUNT|PLAID|MATERASS|PIUMONE|\bTENDA|\bTOV\b|CENTRIN|\bLETTO\b|TOWEL/],
        ['Intimo', /REGG|SLIP|BOXER|\bBRA\b|BRASIL|BRASSIER|CULOTT|PERIZOM|\bCORPO\b|CAMICIOL|CANOTT|GUAIN|SOTTOVEST|FERRETTO|FASCETTA|UNDERWEAR|COORDINATO|BALCONETT|PUSH ?UP|MUTAND|PACK BOTTOM|TRUNK|BRIEF|IMBOTTIT|MODELLAT|\bBODY\b|TRIANG|BUSTIN|\bINTIMO|MINIMIZER|TANGA|PANCERA|STRINGIVITA|\bIMB\b|\bFERR?\b|GHOST|RAGNO|SPADACCINO|MICROFIBRA/],
        ['Tute', /\bTUT[AE]\b|TRACKSUIT|JOGGER/],
        ['Capispalla', /GIUBB|PIUMIN|CAPPOTT|GIACCON|BOMBER|PARKA|TRENCH|SPOLVERIN|\bGILET|JACKET|PELLICC|MANTELL|GIACCHIN|(?<!ABIT.{0,30})SMANICAT|K-WAY|PUFFER|MONTGOMERY|MONTONCIN|\bVEST\b|DOWN JACK/],
        ['Maglieria e felpe', /MAXIMAGL|MAGLI|FELP|CARDIGAN|LUPETT|GIROCOLL|HOODIE|PULLOVER|SWEAT|\bCREW|DOLCEVITA|COPRICAPO/],
        ['T-shirt, polo, camicie', /T.{0,2}SHIRT|\bPOLO\b|CAMICI|BLUS|\bTOP\b|\bTEE\b|CASACC|SHIRT|CAMISET/],
        ['Pantaloni, jeans, gonne', /PANT|JEAN|BERMUD|SHORT|LEGGI?N|FUSEAU|GONN|CARGO|SALOPETT|SKIRT|\bCHINO|SKINNY|BAGGY|WIDE LEG|HIGH RISE|GAUCHO|CICLIST/],
        ['Abiti e completi', /ABIT|VESTIT|COMPL|COMPETO|DRESS|VESTIDO|GIACC|TAILLEUR|SCAMICIAT|\bSET\b|\bKIT\b/],
        ['Accessori', /CAPPELL|BORS|CINTUR|SCIARP|GUANT|FAZZOL|BERRETT|OCCHIAL|PORTAFOG|PELLETT|OMBRELL|CRAVATT|PROFUM|PEPLO ESSENCE|PINAKES|SCALDACOLL|\bBAG\b|BRETELL|FASCIA|CERCHIETT|MASCHERIN/]
    ];
    const TIPOLOGIE = REGOLE.map(r => r[0]).concat('Altro');
    const pulisci = d => String(d || '').toUpperCase().replace(/[\u00a0\s]+/g, ' ').replace(/[.:,]/g, ' ').replace(/ +/g, ' ').trim()
        .replace(/^(PROMO|CAPO MANIA) ?/, '');
    const cacheTip = new Map();
    function tipologia(desc) {
        const raw = String(desc || '');
        let t = cacheTip.get(raw);
        if (t === undefined) {
            const s = pulisci(raw);
            const r = REGOLE.find(x => x[1].test(s));
            t = r ? r[0] : 'Altro';
            cacheTip.set(raw, t);
        }
        return t;
    }
    // A chi è destinato il capo (solo se la descrizione lo dice)
    function pubblico(desc) {
        const s = ' ' + String(desc || '').toUpperCase().replace(/\s+/g, ' ') + ' ';
        if (/NEON|\bBABY\b|NASCITA|BATTES|TUTINA|BAVETT/.test(s)) return 'Neonato';
        if (/B\.? ?N[OA]\b|BIMB|BAMB|JUNIOR|RAGAZZ|R\.ZZ|\bLV[BG]\b|\bKIDS?\b|\bBOY|\bGIRL|\bJ\.|TEEN/.test(s)) return 'Bambino e ragazzo';
        if (/\bD\. ?|DONNA|WOMAN|LADIES|REGG|COLLANT|\bBRA\b|BIKINI/.test(s)) return 'Donna';
        if (/\bU\. ?|UOMO|\bMAN\b/.test(s)) return 'Uomo';
        return 'Non indicato';
    }

    // ---------------- BRAND ----------------
    const ALIAS = { 'HANGAR-93': 'HANGAR93', 'BIRBA-TRYBEYOND': 'BIRBA TRYBEYOND', 'BIRBA': 'BIRBA TRYBEYOND', 'NAÌDA': 'NAIDA', 'MON SOURIRE': 'MONSOURIRE', 'GIVOVA 2SO10': 'GIVOVA',
        'CHIARINA_ZERODIFETTI': 'CHIARINA', 'DISNEY 28': 'DISNEY', 'KAPPA SPORT': 'KAPPA', 'KAPPA K': 'KAPPA', 'CALVIN KLEIN K': 'CALVIN KLEIN', 'TOMMY HILFIGER K': 'TOMMY HILFIGER',
        'ADMAS CLASSIC': 'ADMAS', 'SANTORO GORJUSS': 'SANTORO', "JUJUBEBE'": 'JUJUBEBE', "LEVI'S": 'LEVIS', 'VARI': '', 'SCATOLE 1': '' };
    const canonBrand = b => { const u = String(b || '').trim().toUpperCase(); return u in ALIAS ? ALIAS[u] : u; };
    const NESSUN_BRAND = 'Senza brand';
    function normCod(v) {
        let s = String(v == null ? '' : v).trim().toUpperCase().replace(/^'+/, '').replace(/\s+/g, '');
        if (/^\d+[.,]0+$/.test(s)) s = s.replace(/[.,]0+$/, '');
        if (/^\d+$/.test(s)) s = s.replace(/^0+(?=\d)/, '');
        return s;
    }
    // anag = { brand:[nomi], cod:{codice:indice}, pre:{prefisso:indice} }
    function creaBrandDi(anag) {
        const names = anag.brand.map((b, i) => ({ b, i })).filter(o => o.b.length >= 4 && !/^(PEPLO|VARI|STELLA|OPERA|GLOB)$/.test(o.b)).sort((a, b) => b.b.length - a.b.length);
        const cache = new Map();
        return function (cod, desc) {
            const k = cod + '|' + desc;
            if (cache.has(k)) return cache.get(k);
            const c = normCod(cod);
            let i = anag.cod[c];
            if (i === undefined) { const d = String(desc || '').toUpperCase(); const n = names.find(o => d.includes(o.b)); if (n) i = n.i; }
            if (i === undefined) for (let n = 5; n >= 2 && i === undefined; n--) if (c.length > n) i = anag.pre[c.slice(0, n)];
            const r = i === undefined ? NESSUN_BRAND : anag.brand[i];
            cache.set(k, r);
            return r;
        };
    }

    // ---------------- DATE ----------------
    const DAY = 86400000;
    const toN = iso => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY);
    const toIso = n => new Date(n * DAY).toISOString().slice(0, 10);
    const dow = n => (n + 3) % 7;                       // 0 = lunedì
    const cacheW = new Map();
    function isoWeek(n) {                               // -> { y, w }
        let r = cacheW.get(n);
        if (!r) {
            const thu = n - dow(n) + 3, y = +toIso(thu).slice(0, 4);
            r = { y, w: Math.floor((thu - toN(y + '-01-01')) / 7) + 1 };
            cacheW.set(n, r);
        }
        return r;
    }
    const lunedi = n => n - dow(n);
    // Accetta "2/1/2026 9.40.10", "02/01/2026", "2026-01-02 ..."
    function parseData(s) {
        s = String(s || '').trim();
        let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
        m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
        return m ? m[0] : null;
    }
    function num(v) {
        let s = String(v == null ? '' : v).replace('€', '').trim();
        if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
        const f = parseFloat(s); return isFinite(f) ? f : 0;
    }

    // ---------------- RIGHE DELLA CASSA -> RIGHE DI ANALISI ----------------
    // rows: array di array nell'ordine delle colonne del foglio Vendite (A..Y)
    function righeCassa(rows, brandDi) {
        const out = [];
        rows.forEach(r => {
            const tipo = String(r[2] || '').trim().toUpperCase();
            if (tipo === 'MOV_CASSA' || tipo === 'SALDO_CREDITO') return;
            const d = parseData(r[1]), store = String(r[16] || '').trim().toUpperCase();
            if (!d || !store) return;
            const q = num(r[7]) || 1, desc = String(r[4] || '').trim();
            const tRaw = String(r[22] == null ? '' : r[22]).trim();
            out.push({
                n: toN(d), store, desc, cod: normCod(r[3]), tip: tipo === 'ACCONTO' ? VARIE : tipologia(desc), pub: pubblico(desc), brand: brandDi(r[3], desc),
                q, val: num(r[9]) * q, lis: Math.max(num(r[8]), num(r[9])) * q, id: String(r[0] || ''),
                temp: tRaw === '' ? null : num(tRaw), pioggia: tRaw === '' ? null : num(r[23])
            });
        });
        return out;
    }

    // ---------------- CUBO: storico + cassa ----------------
    // storico = { stores, tip, giorni:[[iNegozio, giorno, €, pz]], sett:[[iNeg, anno, sett, iTip, €, pz]], mesi:[[iNeg, aaaamm, iBrand, iTip, iPub, €, listino, pz]], brand, pub }
    // oggi = numero del giorno corrente: il giorno in corso è parziale e non entra nei report
    function cubo(storico, righe, oggi) {
        const C = { stores: [], tot: {}, wk: {}, mesi: [], righe, max: 0, primo: {} };
        const seen = new Set();
        const T = (s, n, v, q) => { const o = C.tot[s] || (C.tot[s] = {}); const d = o[n] || (o[n] = [0, 0]); d[0] += v; d[1] += q; seen.add(s); if (!(s in C.primo) || n < C.primo[s]) C.primo[s] = n; };
        const Wk = (s, t, y, w, v, q) => { const k = s + '|' + t; const o = C.wk[k] || (C.wk[k] = {}); const kk = y * 100 + w; const d = o[kk] || (o[kk] = [0, 0]); d[0] += v; d[1] += q; };
        storico.giorni.forEach(g => T(storico.stores[g[0]], g[1], g[2], g[3]));
        storico.sett.forEach(g => Wk(storico.stores[g[0]], storico.tip[g[3]], g[1], g[2], g[4], g[5]));
        storico.mesi.forEach(g => C.mesi.push({ s: storico.stores[g[0]], ym: g[1], b: storico.brand[g[2]], t: storico.tip[g[3]], p: storico.pub[g[4]], v: g[5], l: g[6], q: g[7] }));
        const mm = {};
        righe.forEach(r => {
            T(r.store, r.n, r.val, r.q);
            const w = isoWeek(r.n); Wk(r.store, r.tip, w.y, w.w, r.val, r.q);
            const ym = +toIso(r.n).slice(0, 7).replace('-', ''), k = [r.store, ym, r.brand, r.tip, r.pub].join('|');
            const o = mm[k] || (mm[k] = { s: r.store, ym, b: r.brand, t: r.tip, p: r.pub, v: 0, l: 0, q: 0 });
            o.v += r.val; o.l += r.lis; o.q += r.q;
            if (r.n > C.max) C.max = r.n;
        });
        C.mesi = C.mesi.concat(Object.values(mm));
        C.stores = Array.from(seen).sort();
        const rif = Math.min(oggi || C.max + 1, C.max + 1);
        C.chiuso = 0; righe.forEach(x => { if (x.n < rif && x.n > C.chiuso) C.chiuso = x.n; });
        C.a = lunedi(rif);                               // lunedì della settimana in corso
        return C;
    }

    const somma = (C, s, a, b) => { let v = 0, q = 0; (s ? [s] : C.stores).forEach(x => { const o = C.tot[x] || {}; for (let n = a; n <= b; n++) if (o[n]) { v += o[n][0]; q += o[n][1]; } }); return { v, q }; };
    const pct = (a, b) => b > 0 ? (a / b - 1) * 100 : null;
    const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

    // ---------------- PREVISIONI SETTIMANALI ----------------
    // Media degli ultimi 3 anni nella stessa settimana (smussata sulle settimane vicine), corretta per la tendenza recente.
    function wkVal(C, s, t, lun, i) { const w = isoWeek(lun); const o = C.wk[s + '|' + t]; const d = o && o[w.y * 100 + w.w]; return d ? d[i] : 0; }
    function baseStorica(C, s, t, lun, i) {
        const pesi = [0.5, 0.3, 0.2]; let v = 0, p = 0;
        for (let k = 1; k <= 3; k++) {
            const l = lunedi(lun - 364 * k);
            if (l - 7 < C.primo[s]) continue;
            v += pesi[k - 1] * (0.25 * wkVal(C, s, t, l - 7, i) + 0.5 * wkVal(C, s, t, l, i) + 0.25 * wkVal(C, s, t, l + 7, i)); p += pesi[k - 1];
        }
        return p ? v / p : 0;
    }
    // a = primo lunedì NON ancora concluso: la tendenza usa solo settimane già chiuse
    function tendenza(C, s, t, a, i, nSett) {
        const f = tt => { let cur = 0, old = 0; for (let k = 1; k <= nSett; k++) { cur += wkVal(C, s, tt, a - 7 * k, i); old += baseStorica(C, s, tt, a - 7 * k, i); } return { cur, old }; };
        const all = TIPOLOGIE.reduce((x, tt) => { const r = f(tt); x.cur += r.cur; x.old += r.old; return x; }, { cur: 0, old: 0 });
        const store = all.old > 0 ? clamp(all.cur / all.old, 0.5, 1.6) : 1;
        if (t === null) return store;
        const x = f(t), k = 40;                          // più la tipologia vende, più conta la sua tendenza
        const rif = i === 1 ? k : k * 15;
        return clamp((x.cur + rif * store) / (x.old + rif), 0.4, 1.8);
    }
    function previsione(C, s, a, settimane) {
        const tips = TIPOLOGIE.filter(t => t !== VARIE).map(t => {
            const fv = tendenza(C, s, t, a, 0, 10), fq = tendenza(C, s, t, a, 1, 10);
            const val = [], pz = [];
            for (let k = 0; k < settimane; k++) { val.push(Math.max(0, baseStorica(C, s, t, a + 7 * k, 0) * fv)); pz.push(Math.max(0, baseStorica(C, s, t, a + 7 * k, 1) * fq)); }
            return { t, f: fv, val, pz, totV: val.reduce((x, y) => x + y, 0), totQ: pz.reduce((x, y) => x + y, 0) };
        }).filter(o => o.totQ >= 1).sort((x, y) => y.totV - x.totV);
        const sett = []; for (let k = 0; k < settimane; k++) sett.push({ lun: a + 7 * k, v: tips.reduce((x, o) => x + o.val[k], 0) });
        return { tips, sett, totV: tips.reduce((x, o) => x + o.totV, 0) };
    }
    // Prova sul passato: quanto avrebbe sbagliato la previsione a 4 settimane, ripetuta negli ultimi mesi
    function affidabilita(C, s, a) {
        let err = 0, reale = 0, segno = 0, n = 0;
        for (let j = 1; j <= 8; j++) {
            const inizio = a - 28 * j;
            if (inizio - 80 - 364 < C.primo[s]) break;
            const p = previsione(C, s, inizio, 4).totV; let r = 0;
            TIPOLOGIE.forEach(t => { if (t !== VARIE) for (let k = 0; k < 4; k++) r += wkVal(C, s, t, inizio + 7 * k, 0); });
            err += Math.abs(p - r); segno += p - r; reale += r; n++;
        }
        return reale > 0 ? { errore: err / reale * 100, scarto: segno / reale * 100, prove: n } : null;
    }

    // ---------------- PERIODI DI VENDITA ----------------
    // Indice mensile (100 = mese medio) sugli ultimi 3 anni + quando la stagione parte e quando avere la merce
    const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
    function periodi(C, s, a) {
        const acc = {}, ymA = +toIso(a).slice(0, 7).replace('-', '');
        const lim = ymA - 300;
        C.mesi.forEach(m => { if ((s && m.s !== s) || m.t === VARIE || m.ym < lim || m.ym >= ymA) return; const o = acc[m.t] || (acc[m.t] = Array(12).fill(0)); o[m.ym % 100 - 1] += m.q; });
        return Object.keys(acc).map(t => {
            const x = acc[t], tot = x.reduce((p, q) => p + q, 0);
            const idx = x.map(v => tot ? v / tot * 1200 : 0);
            // finestra di 3 mesi consecutivi con più vendite
            let best = 0, bs = -1; for (let m = 0; m < 12; m++) { const v = x[m] + x[(m + 1) % 12] + x[(m + 2) % 12]; if (v > bs) { bs = v; best = m; } }
            const quota = tot ? bs / tot * 100 : 0;
            return { t, pz: tot, idx, inizio: best, fine: (best + 2) % 12, quota, stagionale: quota >= 38, ordinaEntro: (best + 10) % 12 };
        }).filter(o => o.pz >= 30 && o.t !== 'Altro').sort((p, q) => q.pz - p.pz);
    }

    // ---------------- BRAND PER NEGOZIO ----------------
    // Ultimi 12 mesi chiusi contro i 12 precedenti
    function mesiIndietro(ym, k) { let y = Math.floor(ym / 100), m = ym % 100 - k; while (m < 1) { m += 12; y--; } return y * 100 + m; }
    function brandNegozio(C, s, a) {
        const fine = mesiIndietro(+toIso(a).slice(0, 7).replace('-', ''), 1);      // ultimo mese chiuso
        const da1 = mesiIndietro(fine, 11), da2 = mesiIndietro(fine, 23);
        const m = {}; let tot = 0, totP = 0;
        C.mesi.forEach(r => {
            if ((s && r.s !== s) || r.t === VARIE || r.ym > fine || r.ym < da2) return;
            const o = m[r.b] || (m[r.b] = { b: r.b, v: 0, l: 0, q: 0, vp: 0, qp: 0, tip: {} });
            if (r.ym >= da1) { o.v += r.v; o.l += r.l; o.q += r.q; tot += r.v; o.tip[r.t] = (o.tip[r.t] || 0) + r.v; } else { o.vp += r.v; o.qp += r.q; totP += r.v; }
        });
        const crescitaRete = pct(tot, totP);
        const list = Object.values(m).filter(o => o.v > 0 || o.vp > 0).map(o => {
            o.quota = tot ? o.v / tot * 100 : 0; o.delta = pct(o.v, o.vp); o.sconto = o.l > 0 ? (1 - o.v / o.l) * 100 : 0; o.medio = o.q > 0 ? o.v / o.q : 0;
            o.top = Object.keys(o.tip).sort((x, y) => o.tip[y] - o.tip[x]).slice(0, 2);
            const rel = o.delta === null ? null : o.delta - (crescitaRete || 0);
            const piccolo = Math.max(o.v, o.vp) < Math.max(400, tot * 0.005);
            if (o.b === NESSUN_BRAND) { o.g = 'ND'; o.perche = 'articoli senza marca in anagrafica'; }
            else if (piccolo) { o.g = 'MARGINALE'; o.perche = 'volumi troppo bassi per dare un giudizio'; }
            else if (o.vp < o.v * 0.1) { o.g = 'NUOVO'; o.perche = 'entrato nell\'ultimo anno: riordina solo ciò che ha girato'; }
            else if (rel >= 10 && o.sconto <= 30) { o.g = 'PUNTA'; o.perche = 'va meglio del negozio e senza sconti eccessivi'; }
            else if (rel >= 10) { o.g = 'MANTIENI'; o.perche = 'cresce, ma grazie a sconti alti (' + Math.round(o.sconto) + '%)'; }
            else if (rel <= -25) { o.g = 'RIDUCI'; o.perche = o.v <= 0 || o.v < o.vp * 0.1 ? 'quasi non venduto negli ultimi 12 mesi' : 'perde molto più del negozio'; }
            else { o.g = 'MANTIENI'; o.perche = rel === null || Math.abs(rel) < 10 ? 'in linea con il negozio' : 'sotto l\'andamento del negozio: riordina con prudenza'; }
            return o;
        }).sort((x, y) => y.v - x.v);
        return { list, da: da1, a: fine, tot, totP, crescita: crescitaRete };
    }
    function pubblicoNegozio(C, s, a) {
        const fine = mesiIndietro(+toIso(a).slice(0, 7).replace('-', ''), 1), da1 = mesiIndietro(fine, 11), da2 = mesiIndietro(fine, 23), m = {};
        C.mesi.forEach(r => { if ((s && r.s !== s) || r.t === VARIE || r.ym > fine || r.ym < da2) return; const o = m[r.p] || (m[r.p] = { p: r.p, v: 0, vp: 0 }); if (r.ym >= da1) o.v += r.v; else o.vp += r.v; });
        return Object.values(m).map(o => (o.delta = pct(o.v, o.vp), o)).sort((x, y) => y.v - x.v);
    }

    // ---------------- PREVISIONE D'ORDINE ----------------
    // Pezzi e valore al pubblico per tipologia, divisi tra i brand del negozio, meno la giacenza (se disponibile).
    // giac = { "NEGOZIO|TIPOLOGIA|BRAND": pezzi } ; se il venduto supera la merce inviata la giacenza è "da verificare"
    function ordine(C, s, a, daSett, nSett, giac) {
        const P = previsione(C, s, a, daSett + nSett), B = brandNegozio(C, s, a), info = {};
        B.list.forEach(o => { info[o.b] = o; });
        const fine = B.a, da1 = B.da, mix = {};
        C.mesi.forEach(r => { if (r.s !== s || r.ym < da1 || r.ym > fine || r.q <= 0) return; const o = mix[r.t] || (mix[r.t] = {}); const z = o[r.b] || (o[r.b] = { q: 0, v: 0 }); z.q += r.q; z.v += r.v; });
        const PESO = { PUNTA: 1.25, NUOVO: 1, MANTIENI: 1, RIDUCI: 0.5, MARGINALE: 0.5, ND: 0.8 };
        return P.tips.map(o => {
            const pz = o.pz.slice(daSett).reduce((x, y) => x + y, 0), val = o.val.slice(daSett).reduce((x, y) => x + y, 0);
            const pesi = Object.keys(mix[o.t] || {}).map(b => ({ b, g: (info[b] || {}).g || 'MARGINALE', q: mix[o.t][b].q, v: mix[o.t][b].v })).filter(x => x.q > 0);
            const sw = pesi.reduce((x, y) => x + y.q * PESO[y.g], 0) || 1;
            const brand = pesi.map(x => {
                const q = pz * x.q * PESO[x.g] / sw, k = s + '|' + o.t + '|' + x.b, gi = giac && giac[k] >= 0 ? giac[k] : null;   // negativa o assente = non attendibile
                return { b: x.b, g: x.g, previsti: q, giacenza: gi, ordina: gi === null ? null : Math.max(0, q - gi), prezzo: x.v / x.q };
            }).sort((x, y) => y.previsti - x.previsti);
            let gt = null; if (giac) { gt = 0; Object.keys(giac).forEach(k => { if (k.startsWith(s + '|' + o.t + '|') && giac[k] > 0) gt += giac[k]; }); }
            return { t: o.t, pz, val, giacenza: gt, ordina: giac ? brand.reduce((x, y) => x + (y.ordina || 0), 0) : null, incerti: giac ? brand.reduce((x, y) => x + (y.giacenza === null ? y.previsti : 0), 0) : 0, brand };
        }).filter(o => o.pz >= 1).sort((x, y) => y.val - x.val);
    }

    // ---------------- TEMPERATURE ----------------
    // Usa le temperature registrate in cassa. Confronta, per ogni tipologia, i giorni più freddi con i più miti.
    function temperature(C, s) {
        const g = {};
        C.righe.forEach(r => {
            if (r.temp === null || r.tip === VARIE || (s && r.store !== s)) return;
            const d = g[r.n] || (g[r.n] = { n: r.n, ts: 0, c: 0, p: 0, tip: {}, v: 0, q: 0 });
            d.ts += r.temp; d.c++; d.p = Math.max(d.p, r.pioggia || 0); d.tip[r.tip] = (d.tip[r.tip] || 0) + r.q; d.v += r.val; d.q += r.q;
        });
        const days = Object.values(g).map(d => (d.t = d.ts / d.c, d)).sort((x, y) => x.t - y.t);
        if (days.length < 15) return { giorni: days.length, min: null, max: null, tip: [] };
        const k = Math.floor(days.length / 3), F = days.slice(0, k), M = days.slice(-k);
        const tot = (L, t) => L.reduce((x, d) => x + (t ? (d.tip[t] || 0) : d.q), 0);
        const qF = tot(F), qM = tot(M);
        const tip = TIPOLOGIE.map(t => ({ t, f: tot(F, t), m: tot(M, t) })).filter(o => o.f + o.m >= 40 && o.t !== 'Altro').map(o => {
            // quota sul venduto: così non pesa il fatto che dicembre vende più di ottobre
            o.qf = o.f / qF * 100; o.qm = o.m / qM * 100;
            const p = (o.f + o.m) / (qF + qM), se = Math.sqrt(p * (1 - p) * (1 / qF + 1 / qM));
            o.z = se > 0 ? (o.qf - o.qm) / 100 / se : 0;
            o.effetto = Math.abs(o.z) < 2.5 ? 'nessuno' : (o.z > 0 ? 'freddo' : 'caldo');
            return o;
        }).sort((x, y) => y.z - x.z);
        return { giorni: days.length, da: Math.min(...days.map(d => d.n)), a: Math.max(...days.map(d => d.n)), min: days[0].t, max: days[days.length - 1].t, sogliaF: F[k - 1].t, sogliaM: M[0].t, tip };
    }

    // ---------------- REPORT DEL GIORNO E DELLA SETTIMANA ----------------
    const topDi = (righe, campo, n) => { const m = {}; righe.forEach(r => { if (r.tip === VARIE) return; const k = r[campo]; m[k] = (m[k] || 0) + r.val; }); return Object.keys(m).map(k => ({ k, v: m[k] })).sort((x, y) => y.v - x.v).slice(0, n); };
    function periodo(C, s, a, b) {
        const R = C.righe.filter(r => r.n >= a && r.n <= b && (!s || r.store === s));
        const val = R.reduce((x, r) => x + r.val, 0), lis = R.reduce((x, r) => x + r.lis, 0), q = R.reduce((x, r) => x + r.q, 0);
        const sc = new Set(R.filter(r => r.id).map(r => r.store + r.id)).size;
        return { val, q, scontrini: sc, medio: sc ? val / sc : 0, sconto: lis > 0 ? (1 - val / lis) * 100 : 0, tip: topDi(R, 'tip', 5), brand: topDi(R.filter(r => r.brand !== NESSUN_BRAND), 'brand', 5) };
    }
    function reportGiorno(C, n) {
        return { tipo: 'giorno', n, data: toIso(n), negozi: C.stores.map(s => {
            const p = periodo(C, s, n, n);
            let t = 0, c = 0; for (let k = 1; k <= 4; k++) { const v = somma(C, s, n - 7 * k, n - 7 * k).v; if (v > 0) { t += v; c++; } }
            p.store = s; p.media4 = c ? t / c : 0; p.anno = somma(C, s, n - 364, n - 364).v; p.dMedia = pct(p.val, p.media4); p.dAnno = pct(p.val, p.anno);
            return p;
        }) };
    }
    // lun = lunedì della settimana da analizzare
    function reportSettimana(C, lun) {
        const w = isoWeek(lun);
        return { tipo: 'settimana', n: lun, anno: w.y, sett: w.w, da: toIso(lun), a: toIso(lun + 6), negozi: C.stores.map(s => {
            const p = periodo(C, s, lun, lun + 6);
            p.store = s; p.prec = somma(C, s, lun - 7, lun - 1).v; p.anno = somma(C, s, lun - 364, lun - 358).v;
            p.dPrec = pct(p.val, p.prec); p.dAnno = pct(p.val, p.anno);
            const f = previsione(C, s, lun + 7, 4); p.prossime4 = f.totV; p.prossimeTip = f.tips.slice(0, 4).map(o => ({ t: o.t, pz: Math.round(o.totQ), v: Math.round(o.totV) }));
            let an = 0; for (let k = 1; k <= 4; k++) an += somma(C, s, lun + 7 * k - 364, lun + 7 * k - 358).v; p.prossime4Anno = an;
            return p;
        }) };
    }

    // ---------------- STRATEGIE ----------------
    function strategie(C, s, a, giac) {
        const out = [], P = previsione(C, s, a, 8), B = brandNegozio(C, s, a), per = periodi(C, s, a);
        const meseOra = +toIso(a).slice(5, 7) - 1, e = v => Math.round(v).toLocaleString('it-IT', { useGrouping: 'always' }) + ' €';
        const punta = B.list.filter(o => o.g === 'PUNTA').slice(0, 3), riduci = B.list.filter(o => o.g === 'RIDUCI').sort((x, y) => (y.vp - y.v) - (x.vp - x.v)).slice(0, 3);
        if (punta.length) out.push({ tipo: 'investi', titolo: 'Investi su ' + punta.map(o => o.b).join(', '), testo: punta.map(o => `${o.b}: ${e(o.v)} negli ultimi 12 mesi (${o.delta >= 0 ? '+' : ''}${Math.round(o.delta)}%), sconto medio ${Math.round(o.sconto)}%`).join('; ') + '. Dai a questi brand la prima scelta di budget e vetrina.' });
        if (riduci.length) out.push({ tipo: 'riduci', titolo: 'Taglia gli ordini di ' + riduci.map(o => o.b).join(', '), testo: riduci.map(o => `${o.b}: da ${e(o.vp)} a ${e(o.v)}`).join('; ') + '. Prima di riordinare smaltisci quello che resta. Se però la merce non è stata più comprata, il calo dipende da quello e non dai clienti.' });
        const su = P.tips.filter(o => o.t !== 'Altro').slice(0, 4);
        if (su.length) out.push({ tipo: 'periodo', titolo: 'Prossime 8 settimane: ' + su.slice(0, 2).map(o => o.t.toLowerCase()).join(' e '), testo: 'Vendite attese: ' + su.map(o => `${o.t} ${e(o.totV)} (circa ${Math.round(o.totQ)} pezzi)`).join('; ') + '.' });
        const ord = per.filter(o => o.stagionale && [0, 1, 2].includes((o.ordinaEntro - meseOra + 12) % 12)).slice(0, 4);
        if (ord.length) out.push({ tipo: 'ordina', titolo: 'Ordini da chiudere adesso', testo: ord.map(o => `${o.t}: picco ${MESI[o.inizio]}–${MESI[o.fine]} (${Math.round(o.quota)}% dell'anno), ordina entro ${MESI[o.ordinaEntro]}`).join('; ') + '.' });
        const fin = per.filter(o => o.stagionale && (o.fine - meseOra + 12) % 12 <= 1).slice(0, 3);
        if (fin.length) out.push({ tipo: 'smaltisci', titolo: 'Fine stagione: ' + fin.map(o => o.t.toLowerCase()).join(', '), testo: 'Il periodo forte si chiude entro ' + MESI[(meseOra + 1) % 12] + ': niente riordini, meglio promuovere ciò che è rimasto prima che la richiesta cali.' });
        const T = temperature(C, s), fr = T.tip.filter(o => o.effetto === 'freddo').slice(0, 3);
        if (fr.length) out.push({ tipo: 'meteo', titolo: 'Quando scende la temperatura', testo: `Nei giorni sotto i ${T.sogliaF.toFixed(0)}° pesano di più ${fr.map(o => `${o.t.toLowerCase()} (${o.qf.toFixed(0)}% del venduto contro ${o.qm.toFixed(0)}% nei giorni miti)`).join(', ')}. Guarda le previsioni meteo e spostali in vetrina prima dell'arrivo del freddo.` });
        const sc = B.list.reduce((x, o) => { x.v += o.v; x.l += o.l; return x; }, { v: 0, l: 0 }), sp = sc.l > 0 ? (1 - sc.v / sc.l) * 100 : 0;
        if (sp > 20) out.push({ tipo: 'margine', titolo: `Sconto medio del ${Math.round(sp)}%`, testo: 'È alto: prova a limitare le promozioni ai soli articoli fermi e a tenere a prezzo pieno i brand che crescono.' });
        return out;
    }

    // Sintesi compatta per Claude / Gemini: solo numeri aggregati, nessun cliente
    function sintesi(C, stores, giac) {
        const a = C.a;
        const r = v => Math.round(v);
        const RS = reportSettimana(C, a - 7), RG = reportGiorno(C, C.chiuso);
        return { ultimo_giorno_chiuso: toIso(C.chiuso), settimana_chiusa: RS.da + ' / ' + RS.a, negozi: stores.map(s => {
            const B = brandNegozio(C, s, a), P = previsione(C, s, a, 8), W = RS.negozi.find(x => x.store === s), D = RG.negozi.find(x => x.store === s), T = temperature(C, s), aff = affidabilita(C, s, a);
            return { negozio: s,
                ultimi_12_mesi: { incasso: r(B.tot), variazione_pct: B.crescita === null ? null : r(B.crescita) },
                ultimo_giorno: { incasso: r(D.val), media_stesso_giorno_ultime_4_settimane: r(D.media4), un_anno_fa: r(D.anno) },
                ultima_settimana_chiusa: { incasso: r(W.val), settimana_prima: r(W.prec), un_anno_fa: r(W.anno), sconto_medio_pct: r(W.sconto), tipologie: W.tip.map(x => [x.k, r(x.v)]), brand: W.brand.map(x => [x.k, r(x.v)]) },
                previsione_8_settimane: { incasso: r(P.totV), errore_medio_pct: aff ? r(aff.errore) : null, tipologie: P.tips.slice(0, 8).map(o => ({ tipologia: o.t, euro: r(o.totV), pezzi: r(o.totQ) })) },
                brand: B.list.filter(o => o.g !== 'MARGINALE').slice(0, 15).map(o => ({ brand: o.b, euro_12m: r(o.v), euro_12m_prec: r(o.vp), sconto_pct: r(o.sconto), giudizio: o.g, tipologie: o.top })),
                periodi: periodi(C, s, a).slice(0, 10).map(o => ({ tipologia: o.t, picco: MESI[o.inizio] + '-' + MESI[o.fine], quota_picco_pct: r(o.quota) })),
                temperatura: T.tip.filter(o => o.effetto !== 'nessuno').map(o => ({ tipologia: o.t, vende_di_piu_con: o.effetto })),
                giacenza_teorica_minima_pezzi: giac ? Object.keys(giac).filter(k => k.startsWith(s + '|')).reduce((m, k) => { const t = k.split('|')[1]; m[t] = r((m[t] || 0) + Math.max(0, giac[k])); return m; }, {}) : 'non disponibile'
            };
        }) };
    }

    return { VARIE, TIPOLOGIE, NESSUN_BRAND, MESI, tipologia, pubblico, canonBrand, normCod, creaBrandDi, toN, toIso, dow, isoWeek, lunedi, parseData, num, righeCassa, cubo, somma, pct, previsione, affidabilita, periodi, brandNegozio, pubblicoNegozio, ordine, temperature, periodo, reportGiorno, reportSettimana, strategie, sintesi };
});
