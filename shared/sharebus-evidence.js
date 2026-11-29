// Shared by /condition-report/ and /equipment-list/: photos saved on the phone (IndexedDB),
// and publishing them as an evidence page at /evidence/<yyyymmdd><kind>evidence.html.
'use strict';
window.SBEvidence = (() => {
  const KEY_STORE = 'sharebus-upload-key';
  function store(dbName){
    let dbp;
    const db = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open(dbName, 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('photos')) r.result.createObjectStore('photos', {keyPath:'id'}); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => {
      const t = d.transaction('photos', mode); const req = fn(t.objectStore('photos'));
      t.oncomplete = () => res(req && 'result' in req ? req.result : undefined); t.onerror = () => rej(t.error); }); };
    return {
      all: async () => ((await tx('readonly', s => s.getAll())) || []).sort((a, b) => a.ts - b.ts),
      put: p => tx('readwrite', s => s.put(p)),
      del: id => tx('readwrite', s => s.delete(id)),
      clear: () => tx('readwrite', s => s.clear()),
    };
  }
  async function shrink(file){
    if (file.size < 1200000) return file; // already small: store as is
    try {
      // Decode straight to a reduced size so a 50 MP photo never sits in memory at full size
      let bmp;
      try { bmp = await createImageBitmap(file, {imageOrientation:'from-image', resizeWidth:1600, resizeQuality:'medium'}); }
      catch(e){ bmp = await createImageBitmap(file, {imageOrientation:'from-image'}); }
      const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close && bmp.close();
      const out = await new Promise(r => c.toBlob(b => r(b || file), 'image/jpeg', 0.8)); c.width = c.height = 0; return out;
    } catch(e){ return file; }
  }
  const newId = () => Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  function ymd(d = new Date()){
    // Melbourne date, whatever the phone's time zone
    const parts = new Intl.DateTimeFormat('en-AU', {timeZone:'Australia/Melbourne', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(d);
    const g = t => parts.find(p => p.type === t).value;
    return g('year') + g('month') + g('day');
  }
  const when = ts => new Date(ts).toLocaleString('en-AU', {timeZone:'Australia/Melbourne', day:'numeric', month:'short', hour:'numeric', minute:'2-digit'});
  const getKey = () => { try { return localStorage.getItem(KEY_STORE) || ''; } catch(e){ return ''; } };
  const setKey = k => { try { localStorage.setItem(KEY_STORE, k.trim()); } catch(e){} };

  async function put(url, body, type, key, tries = 3){
    for (let i = 0; i < tries; i++) {
      try {
        const r = await fetch(url, {method:'PUT', body, headers:{'content-type':type, 'x-upload-key':key}});
        if (r.status === 401) throw Object.assign(new Error('Wrong upload key'), {fatal:true});
        if (r.ok) return r.json();
        if (i === tries - 1) throw new Error('Upload failed (' + r.status + ')');
      } catch(e){ if (e.fatal || i === tries - 1) throw e; }
      await new Promise(r => setTimeout(r, 1200 * (i + 1)));
    }
  }
  // rows: [{desc, detail, photos:[photo objects]}]. Returns the page URL.
  async function publish({kind, title, subtitle, rows, onProgress}){
    const key = getKey(); if (!key) throw new Error('Enter the upload key first');
    if (!navigator.onLine) throw new Error('No signal right now. Your photos are safe on the phone; try again when you have reception.');
    const name = ymd() + kind + 'evidence';
    const all = rows.flatMap(r => r.photos);
    let done = 0;
    for (const p of all) {
      onProgress && onProgress(`Uploading photo ${done + 1} of ${all.length}`);
      await put(`/api/evidence/${name}/${p.id}.jpg`, p.blob, 'image/jpeg', key);
      done++;
    }
    onProgress && onProgress('Building the page');
    const data = {title, subtitle, rows: rows.map(r => ({desc:r.desc, detail:r.detail || '', note:r.note || '', when: r.photos.length ? when(r.photos[0].ts) : '', photos:r.photos.map(p => p.id + '.jpg')}))};
    const res = await put(`/api/evidence/${name}.html`, JSON.stringify(data), 'application/json', key);
    return res.url;
  }
  return {store, shrink, newId, ymd, when, getKey, setKey, publish};
})();
