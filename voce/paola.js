/* Voce "Paola" (Piper, it_IT-paola-medium): gira dentro il tablet, nessun testo esce e nessun costo a consumo.
   Riceve {id, testo, durata} e risponde {id, wav, calcolo, audio}. Modello e audio restano nella memoria del browser. */
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const FON = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/';
const CACHE = 'voce-paola-1', HZ = 22050;
let pronto = null, fonemi = null, sess = null;
async function preso(url) {   // scaricato una volta sola, poi resta sul tablet
  let c = null; try { c = await caches.open(CACHE); const r = await c.match(url); if (r) return r.arrayBuffer(); } catch (e) {}
  const r = await fetch(url); if (!r.ok) throw new Error('scaricamento non riuscito (' + r.status + ')');
  const b = await r.arrayBuffer(); try { await c.put(url, new Response(b)); } catch (e) {}
  return b;
}
async function prepara() {
  importScripts(ORT + 'ort.wasm.min.js', FON + 'piper_phonemize.js');
  const [modello, dati, wasm] = await Promise.all([preso(new URL('paola.onnx', self.location.href).href), preso(FON + 'piper_phonemize.data'), preso(FON + 'piper_phonemize.wasm')]);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = ORT;
  sess = await ort.InferenceSession.create(modello, { executionProviders: ['wasm'] });
  const modulo = await WebAssembly.compile(wasm);
  fonemi = testo => new Promise(async (ok, no) => {
    try {
      const M = await createPiperPhonemize({
        print: r => { try { ok(JSON.parse(r).phoneme_ids); } catch (e) { no(e); } }, printErr: r => no(new Error(r)),
        getPreloadedPackage: () => dati, locateFile: f => FON + f,
        instantiateWasm: (imp, cb) => { WebAssembly.instantiate(modulo, imp).then(i => cb(i, modulo), no); return {}; }
      });
      M.callMain(['-l', 'it', '--input', JSON.stringify([{ text: testo }]), '--espeak_data', '/espeak-ng-data']);
    } catch (e) { no(e); }
  });
}
function wav(a) {
  const b = new ArrayBuffer(44 + a.length * 2), v = new DataView(b), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + a.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, HZ, true); v.setUint32(28, HZ * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, a.length * 2, true);
  for (let i = 0; i < a.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, a[i])) * 32767, true);
  return b;
}
self.onmessage = async ({ data }) => {
  try {
    await (pronto = pronto || prepara());
    if (!data.testo) return postMessage({ id: data.id, pronta: true });
    const t0 = performance.now(), ids = await fonemi(data.testo);
    const r = await sess.run({ input: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]), input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)])), scales: new ort.Tensor('float32', Float32Array.from([.667, data.durata || 1, .8])) });
    const a = Object.values(r)[0].data, b = wav(a);
    postMessage({ id: data.id, wav: b, calcolo: (performance.now() - t0) / 1000, audio: a.length / HZ }, [b]);
  } catch (e) { if (!sess || !fonemi) pronto = null; postMessage({ id: data.id, errore: String(e && e.message || e) }); }
};
