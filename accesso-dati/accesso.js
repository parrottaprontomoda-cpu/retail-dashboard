/* Accesso protetto ai dati. Va caricato PRIMA degli altri script della pagina.
   Finché INDIRIZZO è vuoto non fa nulla e la pagina funziona come prima. */
(function () {
    'use strict';
    const INDIRIZZO = '';                       // indirizzo /exec della web app "Accesso Dati"
    const url0 = window.ACCESSO_TEST || INDIRIZZO;
    if (!url0) return;
    const PUB = { 'RSwk2BhmMriyZotR2gLYtOkHic0lM3': { 1352769388: 'vendite' }, 'QV21qGAaTgxM8CSrpkGWxazYoumArELFHobCdJ3r_yPgVFJjldtcYxdeaCnjecpQSomxzTalrcQJUg': { 1650500047: 'clienti' }, 'QTqBOs64MuHXcttnnLWFWs9QMCoIczq7IvOd0LrgUq3Lj9LRCy9PYamHUAoIiU': { 863826375: 'note' } };
    const KEY = 'accessoDati', vero = window.fetch.bind(window);
    let token = '', attesa = null, sblocca = null;
    try { token = localStorage.getItem(KEY) || ''; } catch (e) {}
    if (!(Number(token.split('.')[0]) > Date.now())) token = '';

    function nomeDi(u) {
        const s = String(u);
        const j = s.match(/analisi-ai\/(storico|anagrafica|storico_mesi)\.json/); if (j) return j[1];
        const m = s.match(/spreadsheets\/d\/e\/2PACX-1v([^/]+)\/pub\?.*?gid=(\d+)/); if (!m) return null;
        const k = Object.keys(PUB).find(x => m[1].startsWith(x));
        return k ? PUB[k][m[2]] || null : null;
    }
    async function manda(o) {
        const r = await vero(url0, { method: 'POST', headers: { 'content-type': 'text/plain;charset=utf-8' }, body: JSON.stringify(o) });
        if (!r.ok) throw new Error('servizio dati non raggiungibile (' + r.status + ')');
        return r.json();
    }
    async function dati(nome) {
        for (let giro = 0; giro < 3; giro++) {
            await accesso();
            const usato = token, r = await manda({ azione: 'dati', token: usato, nome });
            if (r.ok) {
                const b = Uint8Array.from(atob(r.gz), c => c.charCodeAt(0));
                return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')), { status: 200 });
            }
            if (r.errore !== 'accesso') throw new Error(r.errore);
            if (token === usato) { token = ''; try { localStorage.removeItem(KEY); } catch (e) {} }
        }
        throw new Error('accesso non riuscito');
    }
    window.fetch = function (u, o) { const n = nomeDi(u && u.url ? u.url : u); return n ? dati(n) : vero(u, o); };

    function accesso() {
        if (token) return Promise.resolve();
        if (!attesa) { attesa = new Promise(r => { sblocca = r; }); if (document.body) mostra(); else document.addEventListener('DOMContentLoaded', mostra); }
        return attesa;
    }
    function mostra() {
        if (document.getElementById('accVelo') || token) return;
        const v = document.createElement('div'); v.id = 'accVelo';
        v.innerHTML = '<form style="background:#fff;border-radius:14px;padding:28px;width:min(360px,calc(100vw - 32px));box-shadow:0 10px 40px rgba(0,0,0,.3);font-family:Segoe UI,Tahoma,sans-serif;color:#212529">' +
            '<h2 style="font-size:1.25rem;margin:0 0 6px;font-weight:700">Dati riservati</h2><p style="margin:0 0 14px;font-size:.9rem;color:#5c636a">Inserisci la password per vedere vendite e clienti.</p>' +
            '<label for="accPw" style="font-size:.85rem;font-weight:600">Password</label><input id="accPw" type="password" autocomplete="current-password" required style="width:100%;box-sizing:border-box;padding:10px;font-size:1rem;border:1px solid #adb5bd;border-radius:8px;margin:4px 0 10px">' +
            '<label style="font-size:.85rem;display:block;margin-bottom:12px"><input id="accRic" type="checkbox"> Ricorda per 30 giorni su questo dispositivo</label>' +
            '<div id="accErr" role="alert" style="color:#b02a37;font-size:.85rem;min-height:1.2em;margin-bottom:6px"></div><button style="width:100%;padding:11px;border:0;border-radius:8px;background:#0d6efd;color:#fff;font-weight:700;font-size:1rem">Entra</button></form>';
        v.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#1f2937;display:flex;align-items:center;justify-content:center';
        document.body.appendChild(v);
        const f = v.querySelector('form'), b = f.querySelector('button'), er = v.querySelector('#accErr'); v.querySelector('#accPw').focus();
        f.addEventListener('submit', async ev => {
            ev.preventDefault(); b.disabled = true; b.textContent = 'Controllo...'; er.textContent = '';
            try {
                const r = await manda({ azione: 'entra', password: v.querySelector('#accPw').value });
                if (!r.ok) throw new Error(r.errore);
                token = r.token;
                if (v.querySelector('#accRic').checked) try { localStorage.setItem(KEY, token); } catch (e) {}
                v.remove(); const s = sblocca; attesa = sblocca = null; if (s) s();
            } catch (e) { er.textContent = 'Non entro: ' + e.message; b.disabled = false; b.textContent = 'Entra'; }
        });
    }
    accesso();
})();
