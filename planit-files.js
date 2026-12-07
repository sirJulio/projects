// Planit file library and mock-up for projects.jdunne.au.
// Main module. Handles a few /planit/ paths, then hands everything else to worker.js.
// (Static files, including planit/naming.html, are served before this runs.)
// Content lives in the R2 bucket "planit-files" (binding PLANIT):
//   <name>            project files, listed at /planit/ and served at /planit/files/<name>
//   mockup/<path>     the mock-up site, served at /planit/mockup/<path>
// Secrets (set in Cloudflare, not in this repo): PLANIT_PASS_SHA256, PLANIT_UPLOAD_SHA256.
import base from "./worker.js";

const DESC = {
  "README.md": ["About", "Index of the project files, as kept in the Google Drive folder."],
  "planit-recommended-direction.md": ["Direction and decisions", "Recommendation (3 Dec 2026): owner side first with a permit-ready pre-check, councils from late 2027."],
  "get-built-name-and-structure.md": ["Direction and decisions", "\"Get Built!\" name, Get Built Pty Ltd, ASIC and domain checks. On hold."],
  "naming-families-2026-12-07.md": ["Direction and decisions", "Name brainstorm (7 Dec 2026): five Atlassian-style families. Recommends Cairnway, Waybook and Ridgewatch."],
  "naming-families-2026-12-07.html": ["Direction and decisions", "The same name brainstorm as a web page."],
  "planit-20261203-transcript.md": ["3 December 2026 meeting", "Full transcript of the recording. Speaker labels are best guesses. Keep among the three of you."],
  "planit-20261203-meeting-summary.md": ["3 December 2026 meeting", "Summary: decisions, actions, the 11 questions and key ideas."],
  "planit-20261203-question-page.html": ["3 December 2026 meeting", "The question page used at the meeting."],
  "planit-20261203-question-page-notes.md": ["3 December 2026 meeting", "Jules's notes typed into the question page."],
  "q01-kates-hub.webm": ["3 December 2026 meeting", "Kate's recorded answer to Q1: a member's first week."],
  "q02-kates-hub.webm": ["3 December 2026 meeting", "Kate's recorded answer to Q2: joining fee and ongoing costs."],
  "buildwise_business_plan_v2.pdf": ["Business plan, proposal and mock-ups", "Kate's business plan, \"The Owner-Builder Pathway\" (July 2026)."],
  "2026-10-31-owner-builder-pathway-proposal.md": ["Business plan, proposal and mock-ups", "Project proposal, draft v0.2 (31 Oct 2026)."],
  "2026-10-31-pilot-readiness-checklist.md": ["Business plan, proposal and mock-ups", "Pilot readiness checklist (31 Oct 2026)."],
  "website-mockup-index.html": ["Business plan, proposal and mock-ups", "First website mock-up (BuildWise), from the GitHub repo."],
};
const GROUP_ORDER = ["About", "Direction and decisions", "3 December 2026 meeting", "Business plan, proposal and mock-ups", "Other files"];

const TYPES = { md: "text/plain; charset=utf-8", html: "text/html; charset=utf-8", pdf: "application/pdf", webm: "audio/webm", m4a: "audio/mp4", txt: "text/plain; charset=utf-8", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", svg: "image/svg+xml", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", json: "application/json" };
const ext = k => (k.split(".").pop() || "").toLowerCase();

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
async function sha256(t) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", ...extra } });
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "PUT, OPTIONS", "access-control-allow-headers": "x-upload-key, content-type" };

// ---------- passcode gate (only when PLANIT_PASS_SHA256 is set) ----------
async function gateCookie(env) { return (await sha256("planit-cookie:" + env.PLANIT_PASS_SHA256)).slice(0, 40); }
async function allowed(req, env) {
  if (!env.PLANIT_PASS_SHA256) return true;
  const c = req.headers.get("cookie") || "";
  const m = c.match(/(?:^|;\s*)planit_ok=([a-f0-9]+)/);
  return !!m && m[1] === await gateCookie(env);
}
const STYLE = `:root{color-scheme:light dark;--bg:#f6f7f4;--paper:#fff;--ink:#20231f;--muted:#5f685c;--line:#dfe3da;--accent:#2f6b4f;--accent-soft:#e6f0ea}
@media (prefers-color-scheme:dark){:root{--bg:#121512;--paper:#1a1e1a;--ink:#eef1ea;--muted:#a6aea2;--line:#2c322c;--accent:#7fc4a0;--accent-soft:#1e2f26}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,'Segoe UI',sans-serif}
.wrap{max-width:860px;margin:0 auto;padding:28px 18px 60px}h1{font-size:28px;margin:0 0 4px}h2{font-size:15px;text-transform:uppercase;letter-spacing:.06em;color:var(--accent);margin:34px 0 10px}
p{margin:0 0 12px}.muted{color:var(--muted)}a{color:inherit}
.feature{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:22px 0 0}
.feature a{display:block;background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:16px 18px;text-decoration:none}
.feature a.main{border:2px solid var(--accent)}.feature b{display:block;font-size:18px;color:var(--accent)}.feature span{display:block;color:var(--muted);font-size:14px;margin-top:4px}
ul.files{list-style:none;margin:0;padding:0;background:var(--paper);border:1px solid var(--line);border-radius:12px;overflow:hidden}
ul.files li{display:flex;gap:14px;align-items:flex-start;padding:12px 16px;border-bottom:1px solid var(--line)}ul.files li:last-child{border-bottom:0}
.ft{flex:none;width:46px;text-align:center;font:600 11px ui-monospace,Consolas,monospace;text-transform:uppercase;background:var(--accent-soft);color:var(--accent);border-radius:6px;padding:5px 0;margin-top:2px}
.fn{flex:1;min-width:0}.fn a{font-weight:600;word-break:break-all}.fn span{display:block;color:var(--muted);font-size:14px}.fm{flex:none;color:var(--muted);font-size:13px;text-align:right;white-space:nowrap}
.gate{max-width:380px;margin:12vh auto;background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:24px}
.gate input{width:100%;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);margin:10px 0}
.gate button{width:100%;font:inherit;font-weight:600;padding:10px;border:0;border-radius:8px;background:var(--accent);color:#fff;cursor:pointer}.err{color:#b3392b;font-size:14px}
footer{margin-top:36px;color:var(--muted);font-size:14px}@media (max-width:600px){.feature{grid-template-columns:1fr}.fm{display:none}}`;
const page = (title, body) => `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`;

function gatePage(next, wrong) {
  return html(page("Planit files", `<form class="gate" method="post" action="/planit/login"><h1 style="font-size:22px">Planit project files</h1>
<p class="muted">Private working files for Kate, Nick and Jules. Enter the passcode.</p>
${wrong ? '<p class="err">That passcode didn\'t work.</p>' : ""}
<input type="hidden" name="next" value="${esc(next)}"><input name="pass" type="password" placeholder="Passcode" autofocus aria-label="Passcode" autocomplete="current-password">
<button type="submit">Open</button>
<p class="muted" style="font-size:13px;margin:14px 0 0">The <a href="/planit/mockup/">mock-up</a> and <a href="/planit/naming.html">name options</a> are open without a passcode.</p></form>`), wrong ? 401 : 200);
}

const size = n => n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(0) + " KB" : (n / 1048576).toFixed(1) + " MB";
const day = d => new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "Australia/Melbourne" });

async function listing(env) {
  const all = [];
  let cursor;
  do { const r = await env.PLANIT.list({ cursor, limit: 1000 }); all.push(...r.objects); cursor = r.truncated ? r.cursor : undefined; } while (cursor);
  const files = all.filter(o => !o.key.startsWith("mockup/"));
  const mock = all.filter(o => o.key.startsWith("mockup/"));
  const groups = {};
  for (const o of files) { const g = (DESC[o.key] || ["Other files"])[0]; (groups[g] ||= []).push(o); }
  const sections = GROUP_ORDER.filter(g => groups[g]).map(g => `<h2>${esc(g)}</h2><ul class="files">${groups[g].map(o => {
    const d = DESC[o.key]; const href = "/planit/files/" + o.key.split("/").map(encodeURIComponent).join("/");
    return `<li><span class="ft">${esc(ext(o.key) || "file")}</span><span class="fn"><a href="${href}">${esc(o.key)}</a>${d ? `<span>${esc(d[1])}</span>` : ""}</span><span class="fm">${size(o.size)}<br>${day(o.uploaded)}</span></li>`;
  }).join("")}</ul>`).join("");
  return html(page("Planit", `<div class="wrap"><h1>Planit</h1>
<p class="muted">Working files for the Victorian owner-builder project (Kate, Nick and Jules). ${files.length} files, copied from the project's Google Drive folder. The full meeting recording stays in Drive only.</p>
<div class="feature"><a class="main" href="/planit/mockup/"><b>Mock-up site</b><span>Clickable mock-up of the owner-builder product, built from the 3 Dec meeting. Working name Waybook by Cairnway. ${mock.length} file${mock.length === 1 ? "" : "s"} in mockup/.</span></a>
<a href="/planit/naming.html"><b>Name options</b><span>Company and product name families, with availability checks. 7 Dec 2026.</span></a></div>
${sections || '<p class="muted" style="margin-top:20px">No files yet.</p>'}
<footer>Files are served from Cloudflare R2 (bucket planit-files). Not indexed by search engines.</footer></div>`));
}

async function serveObject(req, env, key) {
  const obj = await env.PLANIT.get(key, { range: req.headers, onlyIf: req.headers });
  if (obj === null) return new Response("Not found", { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  if (!h.get("content-type") || ext(key) === "md") h.set("content-type", TYPES[ext(key)] || "application/octet-stream");
  h.set("etag", obj.httpEtag);
  h.set("accept-ranges", "bytes");
  h.set("x-robots-tag", "noindex");
  h.set("cache-control", key.startsWith("mockup/") ? "public, max-age=300" : "private, max-age=300");
  if (!("body" in obj)) return new Response(null, { status: 304, headers: h });
  let status = 200;
  if (obj.range && req.headers.has("range")) {
    let { offset, length, suffix } = obj.range;
    if (suffix !== undefined) { offset = obj.size - suffix; length = suffix; }
    offset ??= 0; length ??= obj.size - offset;
    h.set("content-range", `bytes ${offset}-${offset + length - 1}/${obj.size}`);
    h.set("content-length", String(length));
    status = 206;
  } else h.set("content-length", String(obj.size));
  return new Response(req.method === "HEAD" ? null : obj.body, { status, headers: h });
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    const p = u.pathname;
    const read = req.method === "GET" || req.method === "HEAD";

    // upload endpoint (key-protected): PUT /api/planit-files/<key>
    if (p.startsWith("/api/planit-files/")) {
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
      if (req.method !== "PUT") return new Response("method", { status: 405, headers: CORS });
      const key = (req.headers.get("x-upload-key") || "");
      if (key.length < 16 || !env.PLANIT_UPLOAD_SHA256 || await sha256(key) !== env.PLANIT_UPLOAD_SHA256) return new Response("Wrong upload key", { status: 401, headers: CORS });
      const name = decodeURIComponent(p.slice("/api/planit-files/".length));
      if (!/^[A-Za-z0-9][A-Za-z0-9 ._()\-\/]{0,200}$/.test(name) || name.includes("..")) return new Response("bad name", { status: 400, headers: CORS });
      const type = req.headers.get("content-type") || TYPES[ext(name)] || "application/octet-stream";
      await env.PLANIT.put(name, req.body, { httpMetadata: { contentType: type } });
      return new Response(JSON.stringify({ ok: true, key: name }), { headers: { ...CORS, "content-type": "application/json" } });
    }

    if (p === "/planit/login" && req.method === "POST") {
      const f = await req.formData();
      const next = String(f.get("next") || "/planit/");
      const safeNext = next.startsWith("/planit/") ? next : "/planit/";
      if (env.PLANIT_PASS_SHA256 && await sha256(String(f.get("pass") || "").trim()) === env.PLANIT_PASS_SHA256) {
        return new Response(null, { status: 303, headers: { location: safeNext, "set-cookie": `planit_ok=${await gateCookie(env)}; Path=/planit; Max-Age=7776000; HttpOnly; Secure; SameSite=Lax` } });
      }
      return gatePage(safeNext, true);
    }

    if (p === "/planit/mockup") return Response.redirect(u.origin + "/planit/mockup/", 301);
    if (p.startsWith("/planit/mockup/") && read) {
      let k = "mockup/" + decodeURIComponent(p.slice("/planit/mockup/".length));
      if (k.endsWith("/")) k += "index.html";
      return serveObject(req, env, k);
    }

    if ((p === "/planit/" || p === "/planit/index.html") && read) {
      if (!await allowed(req, env)) return gatePage(p, false);
      return listing(env);
    }
    if (p.startsWith("/planit/files/") && read) {
      if (!await allowed(req, env)) return gatePage(p, false);
      return serveObject(req, env, decodeURIComponent(p.slice("/planit/files/".length)));
    }

    return base.fetch(req, env, ctx);
  }
};
