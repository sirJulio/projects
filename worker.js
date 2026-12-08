// Serves the static site, plus Share Bus photo evidence pages stored in R2.
//   PUT /api/evidence/<name>/<file>.jpg   upload one photo        (needs X-Upload-Key)
//   PUT /api/evidence/<name>.html         build the evidence page (needs X-Upload-Key, JSON body)
//   GET /evidence/<name>.html             the evidence page
//   GET /evidence/<name>/<file>.jpg       a photo
// <name> is yyyymmdd + "condition" or "equipment" + "evidence", e.g. 20261129conditionevidence.

const NAME = /^\d{8}(condition|equipment|handover-[0-9a-f]{16}-)evidence$/;
const FILE = /^[a-z0-9-]{1,80}\.jpg$/;
const MAX_PHOTO = 8 * 1024 * 1024;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function authorised(req, env) {
  const key = req.headers.get('x-upload-key') || '';
  return key.length >= 8 && env.UPLOAD_KEY_SHA256 && (await sha256(key)) === env.UPLOAD_KEY_SHA256;
}

function page(name, data) {
  const title = esc(data.title || 'Photo evidence');
  const hasNotes = (data.rows || []).some(r => r.note);
  const rows = (data.rows || []).map(r => {
    const pics = (r.photos || []).filter(f => FILE.test(f)).map(f =>
      `<a href="${esc(name)}/${esc(f)}"><img src="${esc(name)}/${esc(f)}" alt="${esc(r.desc)}" loading="lazy"></a>`).join('');
    const extra = r.detail ? `<div class="d">${esc(r.detail).replace(/\n/g, '<br>')}</div>` : '';
    const when = r.when ? `<div class="w">${esc(r.when)}</div>` : '';
    const note = hasNotes ? `<td>${r.note ? esc(r.note).replace(/\n/g, '<br>') : ''}</td>` : '';
    return `<tr><td><b>${esc(r.desc)}</b>${extra}${when}</td><td>${pics}</td>${note}</tr>`;
  }).join('');
  return `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${title}</title>
<style>:root{color-scheme:light dark;--bg:#f6f7f4;--paper:#fff;--ink:#20231f;--muted:#5f685c;--line:#dfe3da}
@media (prefers-color-scheme:dark){:root{--bg:#121512;--paper:#1a1e1a;--ink:#eef1ea;--muted:#a6aea2;--line:#2c322c}}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif}
.wrap{max-width:900px;margin:0 auto;padding:20px 16px 40px}h1{font-size:22px;margin:0 0 4px}p{color:var(--muted);margin:0 0 16px}
table{width:100%;border-collapse:collapse;background:var(--paper);border:1px solid var(--line);border-radius:12px;overflow:hidden}
th,td{text-align:left;vertical-align:top;padding:10px 12px;border-bottom:1px solid var(--line)}th{font-size:12px;text-transform:uppercase;letter-spacing:.5px;color:var(--muted)}
td:first-child{width:34%}.d{color:var(--muted);font-size:14px;margin-top:4px}.w{color:var(--muted);font-size:12px;margin-top:4px}
img{display:block;width:100%;max-width:420px;border-radius:8px;margin:0 0 8px}
@media (max-width:560px){tr{display:block;border-bottom:1px solid var(--line)}td{display:block;width:auto!important;border:0}thead{display:none}}</style></head>
<body><div class="wrap"><h1>${title}</h1><p>${esc(data.subtitle || '')}</p>
<table><thead><tr><th>Description</th><th>Photo</th>${hasNotes ? '<th>Notes</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div></body></html>`;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;

    if (p.startsWith('/api/evidence/')) {
      if (req.method !== 'PUT') return json({ error: 'method' }, 405);
      if (!(await authorised(req, env))) return json({ error: 'Wrong upload key' }, 401);
      const rest = p.slice('/api/evidence/'.length);
      const [name, file] = rest.split('/');
      if (file !== undefined) {
        if (!NAME.test(name) || !FILE.test(file)) return json({ error: 'bad path' }, 400);
        const len = Number(req.headers.get('content-length') || 0);
        if (len > MAX_PHOTO) return json({ error: 'photo too big' }, 413);
        await env.EVIDENCE.put(`evidence/${name}/${file}`, req.body, { httpMetadata: { contentType: 'image/jpeg' } });
        return json({ ok: true });
      }
      const base = rest.replace(/\.html$/, '');
      if (!NAME.test(base)) return json({ error: 'bad name' }, 400);
      let data; try { data = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
      await env.EVIDENCE.put(`evidence/${base}.html`, page(base, data), { httpMetadata: { contentType: 'text/html; charset=utf-8' } });
      return json({ ok: true, url: `${url.origin}/evidence/${base}.html` });
    }

    if (p.startsWith('/evidence/') && (req.method === 'GET' || req.method === 'HEAD')) {
      const key = p.slice(1);
      if (!/^evidence\/\d{8}(condition|equipment)evidence(\.html|\/[a-z0-9-]{1,80}\.jpg)$/.test(key)) return new Response('Not found', { status: 404 });
      const obj = await env.EVIDENCE.get(key);
      if (!obj) return new Response('Not found', { status: 404 });
      const h = new Headers();
      obj.writeHttpMetadata(h);
      h.set('cache-control', key.endsWith('.html') ? 'no-cache' : 'public, max-age=86400');
      h.set('x-robots-tag', 'noindex');
      return new Response(req.method === 'HEAD' ? null : obj.body, { headers: h });
    }

    return env.ASSETS.fetch(req);
  },
};
