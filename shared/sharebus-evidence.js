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

  // The SB fill bookmark: one code fills both Zoho forms. Built from this function's source,
  // so keep it free of comments and end every statement with a semicolon.
  function sbFill(){
    var t = prompt('Paste from your Share Bus page');
    if (!t) { alert('Nothing was pasted. Long-press the box, tap Paste, then OK.'); return; }
    var d;
    try { d = JSON.parse(t.slice(t.indexOf('{')).trim()); } catch (e) { alert('That paste did not work (' + t.length + ' characters arrived, starting ' + t.slice(0, 12) + '). Tell Claude what this says.'); return; }
    var n = 0, miss = 0, si = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set, st = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    function put(el, v) { (el.tagName == 'TEXTAREA' ? st : si).call(el, v); ['input', 'keyup', 'change', 'blur'].forEach(function (x) { el.dispatchEvent(new Event(x, {bubbles: true})); }); n++; }
    function byId(id, v) { var el = document.getElementById(id); if (!el) { miss++; return; } put(el, v); }
    (d.g || []).forEach(function (g) { g[1].forEach(function (q, i) { if (q !== null) byId(g[0] + '_row' + (i + 1) + '_column1', String(q)); }); var ns = g[2] || {}; for (var r in ns) byId(g[0] + '_row' + r + '_column2', ns[r]); });
    var c = d.c || {};
    for (var f in c) { var els = document.getElementsByName(f); c[f].forEach(function (i) { var el = els[i]; if (el && !el.checked) { el.click(); n++; } }); }
    var N = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); };
    var lis = [].slice.call(document.querySelectorAll('li[elname=livefield-elem]'));
    (d.f || []).forEach(function (x) {
      var li = lis.filter(function (l) { var lb = l.querySelector('.labelName'); return lb && N(lb.textContent).indexOf(x[0]) == 0; })[0];
      if (!li) { miss++; return; }
      var bs = li.querySelectorAll('input[type=checkbox],input[type=radio]');
      if (bs.length) {
        var want = [].concat(x[1]).map(N);
        [].forEach.call(bs, function (b) { var v = N(b.value), on = want.some(function (w) { return v == w || (v.length > 20 && w.length > 20 && (v.indexOf(w.slice(0, 20)) == 0 || w.indexOf(v.slice(0, 20)) == 0)); }); if (b.checked != on && (on || b.type == 'checkbox')) { b.click(); n++; } });
        return;
      }
      var tx = li.querySelector('textarea,input[type=text],input[type=email],input:not([type])');
      if (tx) put(tx, [].concat(x[1]).join(', ')); else miss++;
    });
    alert('Filled ' + n + ' boxes' + (miss ? '. ' + miss + ' are not on this page' : '') + '. Check it over before you submit.');
  }
  const BOOKMARKLET = 'javascript:(' + sbFill.toString().replace(/\n\s*/g, '') + ')();';
  // Key for matching a Zoho question by its label: letters and digits only, first 40.
  const labelKey = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
  return {store, shrink, newId, ymd, when, getKey, setKey, publish, BOOKMARKLET, labelKey};
})();
