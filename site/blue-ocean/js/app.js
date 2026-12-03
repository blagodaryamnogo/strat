/* Blue Ocean Attribute Extractor: page logic. All numbers come from BOE (engine.js). */
{
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f2 = x => (x == null || isNaN(x)) ? '–' : (+x).toFixed(2);
const pct = x => x == null || isNaN(x) ? '–' : Math.round(x * 100) + '%';
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const uid = p => p + '-' + Math.random().toString(36).slice(2, 8);
const CLS_LABEL = { raise: 'Raise', reduce: 'Reduce', eliminate: 'Eliminate', create: 'Create', match: 'Match', watch: 'Watch' };

const S = { project: null, prepared: null, prepKey: '', docsRev: 0, result: null, published: null,
  caps: { sample: undefined, downloads: undefined }, ui: { target: true, errorBars: true, zoom: true, order: 'importance', edit: null, paste: null, browse: '', browseComp: '' } };
window.BOEAPP = S;

/* ---------- helpers ---------- */
function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => { t.style.display = 'none'; }, ms || 4200); }
function dialog(html, buttons) {
  return new Promise(res => {
    const d = $('#dlg'); $('#dlgBody').innerHTML = html; const b = $('#dlgBtns'); b.innerHTML = '';
    buttons.forEach(([label, val, primary]) => { const x = document.createElement('button'); x.className = 'btn' + (primary ? ' primary' : ''); x.type = 'button'; x.textContent = label; x.onclick = () => { d.close(); res(val); }; b.appendChild(x); });
    d.onclose = () => res(null); d.showModal();
  });
}
/* Third-party libraries, pinned, loaded only when needed (MIT licensed). */
const LIB = { jspdf: 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js', autotable: 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js',
  papa: 'https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js', nlp: 'https://cdn.jsdelivr.net/npm/compromise@14.14.0/builds/compromise.js' };
const scripts = {};
function loadScript(src) { return scripts[src] || (scripts[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; no(new Error('Could not load ' + src)); }; document.body.appendChild(s); })); }
function compColor(idx) { return 'var(--s' + ((idx % 8) + 1) + ')'; }
function compById(id) { return S.project.competitors.find(c => c.id === id); }
function compIdx(id) { return S.project.competitors.findIndex(c => c.id === id); }
function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || uid('c'); }

/* ---------- project lifecycle ---------- */
function emptyProject() { return { version: 1, meta: { company: '', industry: '', customer: '', offer: '' }, competitors: [], batches: [], docs: [], attributes: [], settings: {}, overrides: {}, overrideNotes: {}, validation: {}, analystNote: '', attributeLog: [] }; }
function normalize(p) {
  p = p || emptyProject();
  p.meta = Object.assign({ company: '', industry: '', customer: '', offer: '' }, p.meta || {});
  ['competitors', 'batches', 'docs', 'attributes', 'attributeLog'].forEach(k => { if (!Array.isArray(p[k])) p[k] = []; });
  ['settings', 'overrides', 'overrideNotes', 'validation'].forEach(k => { if (!p[k] || typeof p[k] !== 'object') p[k] = {}; });
  p.competitors.forEach(c => { c.aliases = c.aliases || []; });
  if (typeof p.analystNote !== 'string') p.analystNote = '';
  return p;
}
function setProject(p) { S.project = normalize(p); S.docsRev++; S.ui.edit = null; S.ui.paste = null; recompute(); }
function recompute(opts) {
  const P = S.project;
  const key = S.docsRev + '|' + JSON.stringify([P.settings.useSupplement, P.settings.excessValence, P.settings.supplementPack, P.settings.supplementExtra, P.settings.supplementRemoved]);
  if (key !== S.prepKey) { S.prepared = BOE.prepare(P.docs, P.settings); S.prepKey = key; }
  const hasData = P.docs.some(d => d.voice !== 'company') && P.attributes.length && P.competitors.length;
  try { S.result = hasData ? BOE.analyze(P, S.prepared) : null; } catch (e) { console.error(e); S.result = null; toast('Analysis error: ' + e.message); }
  renderAll();
  if (!(opts && opts.noDraft)) saveDraftSoon();
}
const DRAFT = 'boe-draft-v1';
function saveDraftSoon() { clearTimeout(saveDraftSoon.h); saveDraftSoon.h = setTimeout(() => { try { const j = JSON.stringify(S.project); if (j !== S.published) localStorage.setItem(DRAFT, JSON.stringify({ at: new Date().toISOString(), json: j })); else localStorage.removeItem(DRAFT); } catch (e) { /* storage unavailable */ } }, 800); }
function readDraft() { try { return JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) { return null; } }

async function boot() {
  let proj = null;
  try { const r = await fetch('data/project.json', { cache: 'no-cache' }); if (r.ok) { const t = await r.text(); S.published = t; proj = JSON.parse(t); } } catch (e) { /* no published project */ }
  if (proj) S.published = JSON.stringify(normalize(proj));
  setProject(proj || emptyProject());
  S.published = JSON.stringify(S.project);
  const d = readDraft();
  if (d && d.json && d.json !== S.published) {
    $('#bannerSlot').innerHTML = `<div class="banner"><span>You have unsaved changes from ${esc(new Date(d.at).toLocaleString())} in this browser.</span><span class="btns"><button class="btn small primary" data-act="restoreDraft" type="button">Restore my changes</button><button class="btn small" data-act="discardDraft" type="button">Keep the published analysis</button></span></div>`;
  }
  initCaps();
}
async function initCaps() {
  const use = window.claude && typeof window.claude.use === 'function' ? n => window.claude.use(n) : null;
  if (!use) { S.caps.sample = null; S.caps.downloads = null; renderCaps(); return; }
  use('sample').then(x => { S.caps.sample = x || null; renderCaps(); }).catch(() => { S.caps.sample = null; renderCaps(); });
  use('downloads').then(x => { S.caps.downloads = x || null; renderCaps(); }).catch(() => { S.caps.downloads = null; renderCaps(); });
}
function renderCaps() {
  const off = S.caps.sample === null;
  $$('[data-claude]').forEach(b => { b.disabled = off; b.title = off ? 'Claude is not available in this view. Open the tool on claude.ai to use this button.' : ''; });
}
async function needSample() {
  if (S.caps.sample === undefined) { toast('Connecting to Claude…'); for (let i = 0; i < 40 && S.caps.sample === undefined; i++) await new Promise(r => setTimeout(r, 250)); }
  if (!S.caps.sample) throw new Error('Claude is not available in this view. Open the tool on claude.ai to use this.');
  return S.caps.sample;
}
function parseJSON(t) { t = String(t || ''); const m = t.match(/```(?:json)?\s*([\s\S]*?)```/); if (m) t = m[1]; const a = t.search(/[[{]/); if (a < 0) throw new Error('No JSON in reply'); const open = t[a], close = open === '{' ? '}' : ']'; const b = t.lastIndexOf(close); return JSON.parse(t.slice(a, b + 1)); }
async function askJSON(prompt, tier) {
  const s = await needSample();
  const r = await s(prompt, { modelTier: tier || 'default' });
  return parseJSON(r && r.text);
}

/* Save a file: the artifact's downloads capability inside claude.ai, a normal browser download anywhere else (GitHub Pages, a local copy). */
async function saveFile(filename, data, mime) {
  const d = S.caps.downloads;
  if (d) { await d.save({ filename, data }); return 'saved'; }
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'saved';
}

/* ---------- render: everything ---------- */
function renderAll() {
  renderHeader(); renderLegend(); draw(); renderOpenings(); renderStrategy(); renderAttributes(); renderScores(); renderValidation(); renderData(); renderMethod(); renderCaps();
}
function renderHeader() {
  const P = S.project, R = S.result, m = P.meta;
  const missing = P.competitors.filter(c => !(R ? R.summary.byComp[c.id] : P.docs.some(d => d.competitorId === c.id)));
  if (R) {
    $('#headline').textContent = R.headline.charAt(0).toUpperCase() + R.headline.slice(1);
    const withData = P.competitors.length - missing.length;
    $('#subline').innerHTML = esc(`${m.company || 'Our company'}${m.industry ? ' · ' + m.industry : ''}. ${withData} brands scored on ${R.stats.length} attributes extracted from ${R.summary.reviews.toLocaleString()} customer reviews.`) +
      (missing.length ? ` <b>${esc(missing.map(c => c.name).join(', '))} ${missing.length > 1 ? 'have' : 'has'} no reviews yet</b>: <a href="#data" style="color:#fff">add them in Data &amp; setup</a>.` : '');
    const figs = [[R.stats.length, 'attributes extracted'], [R.summary.reviews.toLocaleString(), 'customer reviews'], [pct(R.summary.coverage), 'of reviews mention an attribute'], [R.commoditized.filter(x => x.met).length, 'ties (commoditized)'], [R.gaps.filter(x => x.met).length, R.gaps.filter(x => x.met).length === 1 ? 'gap' : 'gaps']];
    $('#figs').innerHTML = figs.map(f => `<div class="fig1"><b>${esc(f[0])}</b><span>${esc(f[1])}</span></div>`).join('');
  } else {
    $('#headline').textContent = 'Build a Strategy Canvas from what customers actually say';
    $('#subline').textContent = 'Set up your company and 4–5 competitors, add their reviews, extract attributes, and the canvas, openings and recommendation appear here.';
    $('#figs').innerHTML = [[P.competitors.length, 'competitors'], [P.docs.length, 'reviews'], [P.attributes.length, 'attributes']].map(f => `<div class="fig1"><b>${f[0]}</b><span>${f[1]}</span></div>`).join('');
  }
}

/* ---------- canvas ---------- */
let probe;
function resolve(v) { if (!probe) { probe = document.createElement('span'); probe.style.display = 'none'; document.body.appendChild(probe); } probe.style.color = v; return getComputedStyle(probe).color; }
function palette() {
  return { surface: resolve('var(--surface)'), ink: resolve('var(--ink)'), muted: resolve('var(--muted)'), grid: resolve('var(--grid)'), axis: resolve('var(--axis)'),
    tie: resolve('var(--tie)'), tieBg: resolve('var(--tieBg)'), gap: resolve('var(--gap)'), gapBg: resolve('var(--gapBg)'), createBg: resolve('var(--createBg)'), target: resolve('var(--ink)'),
    series: [1, 2, 3, 4, 5, 6, 7, 8].map(i => resolve('var(--s' + i + ')')) };
}
function renderLegend() {
  const P = S.project, R = S.result;
  if (!R) { $('#legend').innerHTML = ''; return; }
  const items = P.competitors.map((c, i) => { const n = R.summary.byComp[c.id] || 0; return `<span${n ? '' : ' class="muted"'}><i style="background:${n ? compColor(i) : 'transparent'};${n ? '' : 'border:2px dashed var(--muted)'}"></i>${esc(c.name)} <span class="muted">(${n ? n + ' reviews' : 'no reviews yet'})</span></span>`; });
  if (S.ui.target) items.push(`<span><i class="tgt"></i>${esc(P.meta.company || 'Our company')} target</span>`);
  items.push(`<span class="muted"><i class="hol"></i>fewer than ${R.settings.minEvidence} opinionated reviews</span>`);
  $('#legend').innerHTML = items.join('');
}
let lastHits = null;
function draw() {
  const svg = $('#svg'), fig = $('#fig');
  if (!S.result) { svg.innerHTML = `<text x="20" y="40" font-size="15" fill="currentColor">The canvas appears once there are reviews and attributes.</text>`; lastHits = null; return; }
  const W = fig.clientWidth, H = fig.clientHeight; if (!W || !H) return;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const m = BOECHART.model(S.project, S.result, S.ui);
  const L = BOECHART.layout(m, W, H, palette(), S.ui, { font: W < 520 ? 12 : 13 });
  svg.innerHTML = BOECHART.toSVG(L.prims) + L.hits.map((h, i) => `<rect data-i="${i}" x="${h.x}" y="0" width="${h.w}" height="${H}" fill="transparent"/>`).join('');
  lastHits = L.hits;
}
function showTip(e) {
  if (!lastHits) return;
  const r = e.target.closest('rect[data-i]'); const tip = $('#tip');
  if (!r) { tip.style.display = 'none'; return; }
  const h = lastHits[+r.dataset.i], c = h.col, P = S.project;
  const errc = S.result.errc.find(x => x.id === c.id);
  let html = `<b>${esc(c.name)}</b>`;
  if (c.stat) {
    html += `<div class="muted">${pct(c.stat.importance)} of a typical brand's reviewers · ${c.kind === 'tie' ? 'Tie' : c.kind === 'gap' ? 'Gap' : 'spread ' + f2(c.stat.spread)}</div><table>`;
    P.competitors.forEach((k, i) => { const b = c.stat.by[k.id]; if (!b || !b.reviews) return; html += `<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${compColor(i)};margin-right:6px"></i>${esc(k.name)}</td><td class="n">${b.n ? f2(b.score) : '–'}</td><td class="n muted">${b.P}+ ${b.N}−</td><td class="n muted">${b.n ? f2(b.lo) + '–' + f2(b.hi) : ''}${b.low ? ' ◦' : ''}</td></tr>`; });
    html += `</table>`;
  }
  if (errc && S.ui.target) html += `<div style="margin-top:6px"><b>${esc(CLS_LABEL[errc.cls])}</b>${errc.target != null ? ' · target ' + f2(errc.target) : ''}</div>`;
  if (c.kind === 'create') html += `<div class="muted">New attribute from wish statements. Target ${f2(c.target)}.</div>`;
  tip.innerHTML = html; tip.style.display = 'block';
  const wrap = $('.chartwrap').getBoundingClientRect(), tw = tip.offsetWidth;
  let x = e.clientX - wrap.left + 14; if (x + tw > wrap.width - 8) x = e.clientX - wrap.left - tw - 14;
  tip.style.left = Math.max(4, x) + 'px'; tip.style.top = (e.clientY - wrap.top + 12) + 'px';
}

/* ---------- openings ---------- */
function stripLo(stats, bar) { let v = []; stats.forEach(s => S.project.competitors.forEach(c => { const b = s.by[c.id]; if (b && b.n) v.push(b.score); })); if (bar != null) v.push(bar); return v.length ? Math.max(1, Math.min(4, Math.floor((Math.min(...v) - 0.25) * 2) / 2)) : 1; }
const pct1 = x => x == null || isNaN(x) ? '–' : (x * 100).toFixed(1) + '%';
function strip(stat, lo, bar) {
  const P = S.project, pos = v => ((v - lo) / (5 - lo) * 100).toFixed(1) + '%';
  let h = `<div class="strip"><div class="tr"></div><small style="left:0;transform:none">${lo}</small><small style="left:100%;transform:translateX(-100%)">5</small>`;
  if (bar != null) h += `<div class="bar" style="left:${pos(bar)}" title="Industry bar ${f2(bar)}"></div>`;
  P.competitors.forEach((c, i) => { const b = stat.by[c.id]; if (!b || !b.n) return; h += `<div class="dot${b.low ? ' low' : ''}" style="left:${pos(Math.max(lo, b.score))};background:${compColor(i)};border-color:${b.low ? compColor(i) : 'var(--surface)'}" title="${esc(c.name)} ${f2(b.score)}"></div>`; });
  return h + '</div>';
}
function renderOpenings() {
  const R = S.result, body = $('#openingsBody');
  if (!R) { body.innerHTML = '<p class="muted">Openings appear once the analysis runs.</p>'; $('#watchBody').innerHTML = ''; return; }
  const byId = {}; R.stats.forEach(s => byId[s.id] = s);
  const ties = R.commoditized, gaps = R.gaps;
  const loT = stripLo(ties.map(x => byId[x.id])), loG = stripLo(gaps.map(x => byId[x.id]), R.gapBar);
  const tieHtml = ties.length ? ties.map(x => { const s = byId[x.id]; return `<div class="item"><div class="t">${esc(x.name)}${x.met ? '' : ' <span class="tag low">closest, not met</span>'}</div><div class="d">All ${s.evaluated} well-evidenced brands within ${f2(x.spread)} points (${f2(s.min)}–${f2(s.max)}). ${pct(x.importance)} of reviewers raise it. Holds in ${x.holds}/9 threshold settings.</div>${strip(s, loT)}</div>`; }).join('') : '<p>No attribute meets the tie rule.</p>';
  const gapHtml = gaps.length ? gaps.map(x => { const s = byId[x.id]; const L = compById(s.leader); return `<div class="item"><div class="t">${esc(x.name)}${x.met ? '' : ' <span class="tag low">closest, not met</span>'}</div><div class="d">Best brand: ${esc(L ? L.name : '–')} at ${f2(x.max)}, below the industry bar of ${f2(R.gapBar)}. ${pct1(x.importance)} of reviewers raise it (median attribute: ${pct1(R.medianImportance)}). Holds in ${x.holds}/9 settings.</div>${strip(s, loG, R.gapBar)}</div>`; }).join('') : '<p>No attribute meets the gap rule.</p>';
  const watch = R.watch && R.watch.length ? `<div style="margin-top:14px;padding-top:12px;border-top:2px solid color-mix(in srgb,var(--ink) 15%,transparent)"><h3>Watch list</h3><p class="note">Low scores that miss the gap rule only for lack of evidence or importance.</p>${R.watch.map(w => `<div class="item"><div class="t">${esc(w.name)}</div><div class="d">The best brand with 5+ opinionated reviews scores ${f2(w.best)}, under the bar of ${f2(R.gapBar)}, but ${w.evaluated < 3 ? 'only ' + w.evaluated + ' brand(s) reach ' + R.settings.minEvidence + ' opinionated reviews' : 'only ' + pct1(w.importance) + ' of reviewers raise it'}.</div>${strip(byId[w.id], stripLo([byId[w.id]], R.gapBar), R.gapBar)}</div>`).join('')}</div>` : '';
  body.innerHTML = `<div class="call tie"><h3><span class="tag tie">Tie</span> Commoditized: ${ties.filter(x => x.met).length}</h3>${tieHtml}</div><div class="call gap"><h3><span class="tag gap">Gap</span> Nobody scores well: ${gaps.filter(x => x.met).length}</h3>${gapHtml}${watch}</div>`;
  $('#watchBody').innerHTML = '';
}

/* ---------- strategy ---------- */
function renderStrategy() {
  const R = S.result, P = S.project;
  $('#recTitle').textContent = 'Recommendation for ' + (P.meta.company || 'our company');
  if (!R) { $('#recBody').innerHTML = '<p class="muted">The recommendation follows from the canvas once it exists.</p>'; $('#errc').innerHTML = ''; $('#overrideBody').innerHTML = ''; return; }
  const rec = R.recommendation;
  $('#recBody').innerHTML = `<div class="prose"><p style="font-size:18px">${esc(rec.paragraphs[0])}</p><ul class="acts">${rec.actions.map(a => `<li>${esc(a.text)}</li>`).join('')}</ul><p class="note">${esc(rec.confidence)}</p>${P.analystNote ? `<div class="panel" style="margin-top:12px"><b>Analyst's note.</b> ${esc(P.analystNote)}</div>` : ''}</div>`;
  const groups = { eliminate: [], reduce: [], raise: [], create: [] }, match = [];
  R.errc.forEach(e => (groups[e.cls] || match).push(e));
  R.creates.forEach(c => groups.create.push({ name: c.term, target: c.target, why: c.n + ' wish statements, e.g. "' + c.ex[0] + '"' }));
  const box = (k, title, sub) => `<div class="${k}"><h3>${title}</h3><p class="note">${sub}</p>${groups[k].length ? groups[k].map(e => `<div style="margin-top:8px"><span class="chip"><b>${esc(e.name)}</b>${e.target != null ? ' · target ' + f2(e.target) : ''}${e.overridden ? ' · override' : ''}</span><div class="small muted">${esc(e.why)}</div></div>`).join('') : '<p class="small muted">Nothing under the current rules.</p>'}</div>`;
  $('#errc').innerHTML = box('eliminate', 'Eliminate', 'Commoditized and almost nobody mentions it.') + box('raise', 'Raise', 'Gaps, and important attributes where brands differ.') + box('reduce', 'Reduce', 'Commoditized and below-median importance.') + box('create', 'Create', 'Asked for in wish statements; no attribute covers it.') +
    `<div style="grid-column:1/-1"><h3>Match (hold at the industry level)</h3>${match.length ? match.map(e => `<span class="chip" title="${esc(e.why)}">${esc(e.name)}${e.target != null ? ' · ' + f2(e.target) : ''}${e.overridden ? ' · override' : ''}</span>`).join('') : '<span class="small muted">None.</span>'}</div>`;
  $('#overrideBody').innerHTML = `<div class="scroll"><table class="t"><thead><tr><th>Attribute</th><th>Rule says</th><th>Your call</th><th>Why (your note)</th></tr></thead><tbody>${R.errc.map(e => { const ruleCls = e.overridden ? (e.why.match(/rule said (\w+)/) || [])[1] : e.cls; const cur = P.overrides[e.id] || ''; return `<tr><td>${esc(e.name)}</td><td>${esc(CLS_LABEL[ruleCls] || ruleCls)}</td><td><select data-ovr="${esc(e.id)}" aria-label="Your call for ${esc(e.name)}"><option value="">Follow the rule</option>${['raise', 'match', 'reduce', 'eliminate'].map(c => `<option value="${c}"${cur === c ? ' selected' : ''}>${CLS_LABEL[c]}</option>`).join('')}</select></td><td><input type="text" data-ovrnote="${esc(e.id)}" value="${esc(P.overrideNotes[e.id] || '')}" placeholder="Required if you override" aria-label="Override note for ${esc(e.name)}"></td></tr>`; }).join('')}</tbody></table></div>
    <label class="f" style="margin-top:14px">Analyst's note (printed under the recommendation)<textarea id="analystNote">${esc(P.analystNote)}</textarea></label><div class="btns" style="margin-top:8px"><button class="btn small primary" data-act="saveOverrides" type="button">Apply</button></div>`;
}

/* ---------- attributes ---------- */
function renderAttributes() {
  const P = S.project, R = S.result, statBy = {}; if (R) R.stats.forEach(s => statBy[s.id] = s);
  const log = P.attributeLog[P.attributeLog.length - 1];
  $('#attrBanner').innerHTML = log ? `<div class="banner"><span><b>${esc(log.by)}</b>, ${esc(log.at)}. ${esc(log.note)}</span></div>` : '';
  if (R) $('#attrNote').textContent = `${R.stats.length} attributes, mined from customer reviews and grouped from the candidate terms below. Together they cover ${pct(R.summary.coverage)} of reviews. Each lists the customer words that define it and the quotes behind every score.`;
  const cards = P.attributes.map(a => {
    if (S.ui.edit === a.id) return attrForm(a);
    const s = statBy[a.id];
    const kws = s && s.keywordHits.length ? s.keywordHits.map(k => `<span class="chip k">${esc(k.kw)} <b>${k.n}</b></span>`).join('') + (a.keywords.filter(k => !s.keywordHits.some(h => h.kw === k.toLowerCase())).map(k => `<span class="chip k muted">${esc(k)} 0</span>`).join('')) : a.keywords.map(k => `<span class="chip k">${esc(k)}</span>`).join('');
    const rows = s ? P.competitors.map((c, i) => { const b = s.by[c.id]; if (!b || !b.reviews) return ''; return `<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${compColor(i)};margin-right:6px"></i>${esc(c.name)}</td><td class="n">${b.n ? f2(b.score) : '–'}${b.low ? ' ◦' : ''}</td><td class="n muted">${b.P}+ ${b.N}− ${b.U}○</td><td class="n muted">${pct(b.share)}</td></tr>`; }).join('') : '';
    const ev = s ? P.competitors.map(c => { const b = s.by[c.id]; if (!b || !b.reviews || (!b.pos.length && !b.neg.length)) return ''; return `<div style="margin-top:8px"><b class="small">${esc(c.name)}</b>${b.pos.slice(0, 1).map(q => `<blockquote class="pos">${esc(q.text)}<cite>${q.rating ? q.rating + '★ · ' : ''}${esc(q.source || '')} · clause sentiment ${f2(q.compound)}</cite></blockquote>`).join('')}${b.neg.slice(0, 1).map(q => `<blockquote class="neg">${esc(q.text)}<cite>${q.rating ? q.rating + '★ · ' : ''}${esc(q.source || '')} · clause sentiment ${f2(q.compound)}</cite></blockquote>`).join('')}</div>`; }).join('') : '';
    let typ = '';
    if (s) { const all = []; P.competitors.forEach(c => { const b = s.by[c.id]; if (b && b.reviews) { b.pos.forEach(q => all.push(Object.assign({ brand: c.name }, q))); b.neg.forEach(q => all.push(Object.assign({ brand: c.name }, q))); } });
      const bp = all.filter(q => q.compound > 0).sort((x, y) => y.compound - x.compound)[0], bn = all.filter(q => q.compound < 0).sort((x, y) => x.compound - y.compound)[0];
      typ = [bp && `<blockquote class="pos">${esc(bp.text)}<cite>${esc(bp.brand)} · ${bp.rating ? bp.rating + '★ · ' : ''}clause sentiment ${f2(bp.compound)}</cite></blockquote>`, bn && `<blockquote class="neg">${esc(bn.text)}<cite>${esc(bn.brand)} · ${bn.rating ? bn.rating + '★ · ' : ''}clause sentiment ${f2(bn.compound)}</cite></blockquote>`].filter(Boolean).join(''); }
    return `<article class="card"><div class="row"><h3>${esc(a.name)}</h3>${s ? `<span class="tag ${R.gaps.some(g => g.met && g.id === a.id) ? 'gap' : R.commoditized.some(g => g.met && g.id === a.id) ? 'tie' : 'low'}">${R.gaps.some(g => g.met && g.id === a.id) ? 'Gap' : R.commoditized.some(g => g.met && g.id === a.id) ? 'Tie' : 'Differentiated'}</span>` : ''}</div>
      <p class="small" style="margin:0">${esc(a.definition || '')}</p>
      ${s ? `<div class="small muted">Raised by ${pct(s.importance)} of a typical brand's reviewers · ${s.mentions} reviews in all</div><div class="meter"><i style="width:${Math.min(100, s.importance * 100 / Math.max(...R.stats.map(x => x.importance)) * 100 / 100)}%"></i></div>` : ''}
      <div><div class="small muted">Customer words that define it (times used in reviews)</div>${kws}</div>
      ${typ}
      ${a.minedFrom && a.minedFrom.length ? `<div class="small muted">Grouped from mined terms: ${esc(a.minedFrom.join(', '))}</div>` : ''}
      ${rows ? `<div class="scroll"><table class="t" style="font-size:14px"><thead><tr><th>Brand</th><th class="n">Score</th><th class="n">Reviews (+ − ○)</th><th class="n">Share</th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}
      ${ev ? `<details><summary>Evidence for every brand: strongest positive and negative mention</summary>${ev}</details>` : ''}
      <div class="btns"><button class="btn small" data-act="editAttr" data-id="${esc(a.id)}" type="button">Edit</button><button class="btn small" data-act="delAttr" data-id="${esc(a.id)}" type="button">Remove</button>${P.attributes.length > 1 ? `<select data-merge="${esc(a.id)}" aria-label="Merge ${esc(a.name)} into another attribute" style="width:auto;min-height:36px;font-size:14px"><option value="">Merge into…</option>${P.attributes.filter(o => o.id !== a.id).map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select>` : ''}</div></article>`;
  });
  if (S.ui.edit === '__new') cards.push(attrForm({ id: '__new', name: '', definition: '', keywords: [] }));
  $('#attrCards').innerHTML = cards.join('') || '<p class="muted">No attributes yet. Mine candidate terms, then group them, or ask Claude to suggest a grouping.</p>';
  renderCandidates();
}
function attrForm(a) {
  return `<article class="card"><label class="f">Name<input type="text" id="afName" value="${esc(a.name)}"></label><label class="f">Definition<input type="text" id="afDef" value="${esc(a.definition || '')}"></label>
  <label class="f">Customer words (comma-separated; end with * to match variants, e.g. crunch*)<textarea id="afKw" style="min-height:80px">${esc((a.keywords || []).join(', '))}</textarea></label>
  <div class="btns"><button class="btn small primary" data-act="saveAttr" data-id="${esc(a.id)}" type="button">Save and re-run</button><button class="btn small" data-act="cancelAttr" type="button">Cancel</button></div></article>`;
}
function renderCandidates() {
  const C = S.project.candidates, body = $('#candBody');
  if (!C || !C.candidates || !C.candidates.length) { body.innerHTML = '<p class="muted">Not mined yet. Click <b>Mine candidate terms</b>.</p>'; $('#candSummary').textContent = 'Candidate terms mined from the reviews'; return; }
  $('#candSummary').textContent = `Candidate terms mined from the reviews (${C.candidates.length}, mined ${C.minedAt || ''})`;
  const used = {}; S.project.attributes.forEach(a => (a.keywords || []).forEach(k => { const ck = BOE.compileKeyword(k); if (ck) used[ck.parts.join(' ')] = a.name; }));
  const attrOpts = S.project.attributes.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  body.innerHTML = `<p class="note">Method: ${C.method === 'pos' ? 'noun phrases found by a part-of-speech tagger (compromise)' : 'content words and word pairs'} in customer reviews, kept if they appear in at least ${C.minDf} reviews and for 2+ brands, ranked by reviews × (0.5 + opinion rate). Opinion rate = share of mentions in a clause that carries sentiment (Hu &amp; Liu, 2004).${C.category && C.category.length ? ' Dropped as category words (in over half of reviews): ' + esc(C.category.map(c => c.term).join(', ')) + '.' : ''}</p>
  <div class="scroll"><table class="t"><thead><tr><th>Term</th><th class="n">Reviews</th><th class="n">Brands</th><th class="n">Opinion rate</th><th>Used in</th><th>Add to</th><th>Example</th></tr></thead><tbody>${C.candidates.map(c => { const u = used[c.key]; return `<tr><td><b>${esc(c.term)}</b></td><td class="n">${c.df}</td><td class="n">${c.compCount}</td><td class="n">${pct(c.opinionRate)}</td><td class="small">${u ? esc(u) : '<span class="muted">–</span>'}</td><td><select data-addterm="${esc(c.term)}" aria-label="Add ${esc(c.term)} to an attribute"><option value="">…</option>${attrOpts}<option value="__new">New attribute</option></select></td><td class="small muted">${esc((c.examples || [])[0] || '')}</td></tr>`; }).join('')}</tbody></table></div>`;
}

/* ---------- scores ---------- */
function renderScores() {
  const R = S.result, P = S.project, tb = $('#scoreTable');
  if (!R) { tb.innerHTML = '<tbody><tr><td class="muted">No scores yet.</td></tr></tbody>'; $('#methodBox').innerHTML = methodBoxHtml(null); renderSettings(); return; }
  const comps = P.competitors.filter(c => R.summary.byComp[c.id]);
  const stats = R.stats.slice().sort((a, b) => b.importance - a.importance);
  tb.innerHTML = `<thead><tr><th>Attribute</th><th class="n">Importance</th>${comps.map(c => `<th class="n">${esc(c.name)}</th>`).join('')}<th class="n">Spread</th><th>Call</th></tr></thead><tbody>${stats.map(s => {
    const isGap = R.gaps.some(g => g.met && g.id === s.id), isTie = R.commoditized.some(g => g.met && g.id === s.id);
    return `<tr><td><b>${esc(s.name)}</b></td><td class="n">${pct(s.importance)}</td>${comps.map(c => { const b = s.by[c.id]; return `<td class="n cell${b.low ? ' low' : ''}"><b>${b.n ? f2(b.score) : '–'}</b><small>${b.P}+ ${b.N}− · ${b.n ? f2(b.lo) + '–' + f2(b.hi) : 'no opinion'}</small></td>`; }).join('')}<td class="n">${s.spread == null ? '–' : f2(s.spread)}</td><td>${isGap ? '<span class="tag gap">Gap</span>' : isTie ? '<span class="tag tie">Tie</span>' : '<span class="small muted">–</span>'}</td></tr>`;
  }).join('')}</tbody>`;
  $('#methodBox').innerHTML = methodBoxHtml(R);
  renderSettings();
}
function methodBoxHtml(R) {
  let ex = '';
  if (R) { outer: for (const s of R.stats) for (const c of S.project.competitors) { const b = s.by[c.id]; if (b && b.n >= 20) { ex = `<p class="small"><b>Worked example.</b> ${esc(c.name)} on ${esc(s.name.toLowerCase())}: ${b.P} positive and ${b.N} negative reviews (${b.U} neutral). Score = 1 + 4 × (${b.P}+1)/(${b.P}+${b.N}+2) = <b>${f2(b.score)}</b>. 80% interval ${f2(b.lo)}–${f2(b.hi)}.</p>`; break outer; } } }
  const st = R ? R.settings : Object.assign({}, BOE.DEFAULTS, S.project.settings);
  return `<h3>How a score is made</h3>
  <ol class="small" style="padding-left:18px;margin:8px 0">
  <li>Each review is split into clauses at sentence breaks and at <i>but, however, although, though</i> and semicolons, so "love the flavor but the jar broke" scores the flavor and the jar separately.</li>
  <li>A review mentions an attribute when one of its clauses contains one of the attribute's customer words.</li>
  <li>Each mention clause gets a VADER sentiment score (−1 to +1). The attribute's own words are muted, so "gift" (VADER +1.9) cannot make every gift mention positive. Several clauses in one review are averaged. ≥ ${st.neutralBand} is positive, ≤ −${st.neutralBand} negative, otherwise neutral. One judgment per review per attribute.</li>
  <li>Per brand and attribute, with P positive and N negative reviews:</li></ol>
  <div class="formula">Score = 1 + 4 × (P + 1) / (P + N + 2)</div>
  <p class="small">This is the Laplace rule of succession: the expected share of positive reviews with no prior lean, mapped to 1–5. 3 means balanced or no evidence; a handful of reviews is pulled toward 3, so one angry review cannot make a 1.0. The 80% interval comes from the Beta(P+1, N+1) distribution. Neutral reviews count toward importance, not the score.</p>
  ${ex}
  <p class="small"><b>Importance</b> = share of each brand's reviews that mention the attribute, averaged across brands with 30+ reviews (each counts equally, whatever its review count; smaller samples are too noisy to set importance).</p>
  <p class="small"><b>Tie</b>: at least 3 brands with ${st.minEvidence}+ opinionated reviews, all within ${st.commodSpread} points, raised by ${pct(st.minImportance)}+ of reviewers, and not a gap. <b>Gap</b>: even the best of those brands scores below the industry bar${R ? ' (' + f2(R.gapBar) + (st.gapRule === 'absolute' ? ', fixed' : ', the median of all well-evidenced scores') + ')' : ''}, and importance is at or above the median attribute.</p>`;
}
function renderSettings() {
  const st = Object.assign({}, BOE.DEFAULTS, S.project.settings), N = BOE.DEFAULT_NOTES;
  const num = (k, label, step) => `<label class="f">${label}<input type="number" step="${step}" id="set_${k}" value="${st[k]}"><span class="note">${esc(N[k] || '')}</span></label>`;
  $('#settingsBody').innerHTML = `<div class="form" style="margin-top:10px">${num('minEvidence', 'Minimum opinionated reviews per score', 1)}${num('commodSpread', 'Tie: maximum spread (points)', 0.05)}
  <label class="f">Gap bar<select id="set_gapRule"><option value="relative"${st.gapRule === 'relative' ? ' selected' : ''}>Relative: median score on the canvas</option><option value="absolute"${st.gapRule === 'absolute' ? ' selected' : ''}>Absolute: fixed value below</option></select><span class="note">${esc(N.gapRule)}</span></label>
  ${num('gapMax', 'Absolute gap bar', 0.1)}${num('minImportance', 'Minimum importance (0–1)', 0.01)}
  <label class="f"><span><input type="checkbox" id="set_useSupplement"${st.useSupplement ? ' checked' : ''}> Domain word additions, excess and wish rules</span><span class="note">${esc(N.excessValence)}</span></label>
  <label class="f"><span><input type="checkbox" id="set_maskAspect"${st.maskAspect ? ' checked' : ''}> Mute the attribute's own words</span><span class="note">${esc(N.maskAspect)}</span></label>
  </div><div class="btns" style="margin-top:12px"><button class="btn small primary" data-act="applySettings" type="button">Apply and re-run</button><button class="btn small" data-act="resetSettings" type="button">Reset to defaults</button></div>`;
}

/* ---------- validation ---------- */
function renderValidation() {
  const R = S.result, P = S.project, st = Object.assign({}, BOE.DEFAULTS, P.settings);
  renderLex();
  if (!R) { $('#valTiles').innerHTML = '<p class="muted">Validation runs once there are reviews and attributes. The domain word list below can be set up first.</p>'; $('#raterBox').innerHTML = ''; return; }
  const v = R.validation;
  const tiles = [
    [pct1(v.reviewAccuracy), `of ${v.decisive.toLocaleString()} 1–2★ and 4–5★ reviews get the sentiment their stars imply${v.baseAccuracy != null ? ' (plain VADER: ' + pct1(v.baseAccuracy) + ')' : ''}`],
    [pct(v.posRecall), '4–5★ reviews scored positive'],
    [pct(v.negRecall), '1–2★ reviews scored negative: the weak spot, so negative scores are if anything understated'],
    [v.spearman == null ? '–' : v.spearman.toFixed(2), 'rank correlation (Spearman ρ) between review sentiment and stars'],
    [pct(v.mentionPosInHigh), `of attribute mentions in 4–5★ reviews scored positive (${v.mentionHighN})`],
    [pct(v.mentionNegInLow), `of attribute mentions in 1–2★ reviews scored negative (${v.mentionLowN}). Low reviews often praise one thing and fault another, so this should be well under 100%`]];
  $('#valTiles').innerHTML = tiles.map(t => `<div class="tile"><b>${esc(t[0])}</b><span>${esc(t[1])}</span></div>`).join('');
  const c = P.validation.claude, live = c && c.items ? BOE.raterCheck(P, c.items) : null;
  $('#raterBox').innerHTML = `<h3>Claude as a second rater</h3><p class="small">Claude labels a fixed sample of attribute mentions (every k-th clause, about 11 per attribute) as positive, negative or neutral <i>for that attribute</i>, without seeing the tool's label. Agreement is recomputed live against the tool's current scoring, so it updates when settings, words or attributes change.</p>
  ${live ? `<div class="tiles" style="margin:10px 0"><div class="tile"><b>${pct(live.agreement)}</b><span>exact agreement on ${live.n} mentions</span></div><div class="tile"><b>${live.kappa.toFixed(2)}</b><span>Cohen's κ (0.21–0.40 fair, 0.41–0.60 moderate)</span></div>${live.direction != null ? `<div class="tile"><b>${pct(live.direction)}</b><span>same direction when both see an opinion (${live.directionN})</span></div>` : ''}</div>
  <p class="small">Labels by ${esc(c.by || 'Claude')}, ${esc(c.at || '')}. Most disagreements: ${esc(live.byClass || 'none')}. A neutral call where the rater sees an opinion drops evidence rather than flipping it.${c.note ? ' ' + esc(c.note) : ''}</p>
  ${c.variants ? `<p class="small"><b>Variants compared when this was set up:</b> ${c.variants.map(v => esc(v.name) + ' κ ' + (+v.kappa).toFixed(2)).join('; ')}.</p>` : ''}
  <details><summary>All ${live.rows.length} labels, side by side</summary><div class="scroll"><table class="t" style="font-size:13px"><thead><tr><th>Attribute</th><th>Clause</th><th>Tool</th><th>Rater</th></tr></thead><tbody>${live.rows.map(x => `<tr${x.tool !== x.claude ? ' style="background:var(--tieBg)"' : ''}><td class="nowrap">${esc(x.attr)}</td><td>${esc(x.text)}</td><td>${esc(x.tool)}</td><td>${esc(x.claude)}</td></tr>`).join('')}</tbody></table></div></details>` : '<p class="small muted">Not run yet for this project.</p>'}
  <button class="btn small" data-act="runRater" data-claude type="button">${live ? 'Run again with a fresh sample' : 'Run the second-rater check'}</button>`;
}
function renderLex() {
  const R = S.result, P = S.project, st = Object.assign({}, BOE.DEFAULTS, P.settings), v = R ? R.validation : null;
  const sup = BOE.supplementList(st), packs = BOE.PACKS, sg = S.ui.wordSugg;
  $('#lexBox').innerHTML = `<h3>Domain word additions</h3><p class="small">VADER (Hutto &amp; Gilbert, 2014) has no entry for some words that matter in a given industry ("buggy", "bland", "cramped"). Each addition borrows the value of an existing VADER word with the same meaning; no value is typed in. ${st.useSupplement ? 'On' : 'Off'} (Scores → Settings)${v ? `: agreement with stars is ${pct1(v.reviewAccuracy)} with them${v.baseAccuracy != null ? ', ' + pct1(v.baseAccuracy) + ' with plain VADER' : ''}. The excess rule ("too small", "too sweet") fired in ${v.excessFired} clauses` : ''}.</p>
  <label class="f" style="margin-top:8px">Starting word pack<select id="packSel">${Object.keys(packs).map(k => `<option value="${k}"${(st.supplementPack || 'general') === k ? ' selected' : ''}>${esc(packs[k].label)} (${packs[k].words.length})</option>`).join('')}</select></label>
  <div style="margin-top:10px">${sup.map(x => `<span class="chip k" title="borrowed from ${esc(x.a)}">${esc(x.w)} <b>${(+x.v).toFixed(2)}</b> <span class="muted">= ${esc(x.a)}${x.added ? ' · added' : ''}</span> <button class="linkx" data-act="rmWord" data-w="${esc(x.w)}" type="button" aria-label="Remove ${esc(x.w)}">✕</button></span>`).join('')}<span class="chip k">too / overly + word <b>${(+st.excessValence).toFixed(2)}</b> <span class="muted">= "not good", 1.9 × −0.74</span></span></div>
  <div class="form" style="margin-top:10px"><label class="f">Word<input type="text" id="dwWord" placeholder="e.g. tiny"></label><label class="f">Borrow the value of (a VADER word)<input type="text" id="dwAnchor" placeholder="e.g. small, dull, faulty"><span class="note" id="dwVal">Type a word VADER scores.</span></label></div>
  <div class="btns" style="margin-top:8px"><label class="small" style="display:inline-flex;gap:6px;align-items:center;min-height:36px"><input type="checkbox" id="dwMirror"> use the opposite of that word</label><button class="btn small primary" data-act="addWord" type="button">Add word</button><button class="btn small" data-act="suggestWords" type="button">Suggest from my reviews</button></div>
  ${sg ? `<div style="margin-top:12px"><p class="small">Words VADER does not score whose reviews lean clearly low or high on stars (|z| ≥ 3, in ${sg.minDf}+ of ${sg.n} rated reviews; average ${sg.mean ? sg.mean.toFixed(2) : '–'}★). <b>Add only words that express an opinion</b> ("tiny", "flimsy"); words that name a thing ("refund", "package") belong in attributes.</p>
    ${[['Lean low', sg.neg], ['Lean high', sg.pos]].map(([h, list]) => `<div class="small" style="margin-top:6px"><b>${h}:</b> ${list.length ? list.map(r => `<button class="chip k" data-act="pickWord" data-w="${esc(r.w)}" type="button" title="${esc(r.ex)}">${esc(r.w)} <span class="muted">${r.stars.toFixed(1)}★ · ${r.n}</span></button>`).join('') : '<span class="muted">none</span>'}</div>`).join('')}</div>` : ''}`;
}
/* ---------- data & setup ---------- */
function renderData() {
  const P = S.project, R = S.result;
  const counts = {}; P.docs.forEach(d => { if (d.voice !== 'company') counts[d.competitorId] = (counts[d.competitorId] || 0) + 1; });
  const st = [[P.competitors.length >= 4 && P.meta.company, 'Set up', `${P.competitors.length} competitors`], [P.competitors.length && P.competitors.every(c => counts[c.id]), 'Add reviews', `${Object.values(counts).reduce((a, b) => a + b, 0)} reviews`], [P.attributes.length >= 7, 'Extract attributes', `${P.attributes.length} attributes`], [!!R, 'Read the canvas', R ? 'ready' : 'waiting']];
  $('#steps').innerHTML = st.map((s, i) => `<div class="${s[0] ? 'ok' : ''}"><b>${i + 1}. ${s[1]}</b>${esc(s[2])}</div>`).join('');
  const m = P.meta, fld = (k, label, ph) => `<label class="f${k === 'offer' || k === 'customer' ? ' full' : ''}">${label}<input type="text" data-meta="${k}" value="${esc(m[k] || '')}" placeholder="${esc(ph)}"></label>`;
  $('#setupForm').innerHTML = fld('company', 'Company', 'e.g. Silk Road Salts') + fld('industry', 'Industry', 'e.g. Luxury finishing salts') + fld('customer', 'Target customer', 'Who buys and why') + fld('offer', 'What you sell', 'Products or service');
  $('#compBody').innerHTML = P.competitors.length ? `<div class="crow chead"><span></span><span>Name</span><span>Why it is on the canvas</span><span>Other names (not mined)</span><span class="n">Reviews</span><span></span></div>` + P.competitors.map((c, i) => `<div class="crow"><i style="width:14px;height:14px;border-radius:50%;background:${compColor(i)}"></i><input type="text" data-comp="${esc(c.id)}" data-f="name" value="${esc(c.name)}" aria-label="Competitor name"><textarea data-comp="${esc(c.id)}" data-f="why" aria-label="Why ${esc(c.name)} is on the canvas" rows="2">${esc(c.why || '')}</textarea><input type="text" data-comp="${esc(c.id)}" data-f="aliases" value="${esc((c.aliases || []).join(', '))}" aria-label="Other names for ${esc(c.name)}"><span class="n nowrap${counts[c.id] ? '' : ' warnc'}">${counts[c.id] || 0}</span><button class="btn small" data-act="delComp" data-id="${esc(c.id)}" type="button" aria-label="Remove ${esc(c.name)}">✕</button></div>`).join('') : '<p class="muted">No competitors yet.</p>';
  if (S.ui.suggestions) $('#compBody').insertAdjacentHTML('beforeend', `<div class="panel" style="margin-top:12px"><b>Claude's suggestions</b> <span class="note">From Claude's training knowledge, which can be out of date. Verify each before adding.</span>${S.ui.suggestions.map((x, i) => `<div class="item"><div class="t">${esc(x.name)} <span class="tag low">${esc(x.tag || '')}</span></div><div class="d">${esc(x.why || '')}${x.reviewSources ? ' Reviews: ' + esc([].concat(x.reviewSources).join(', ')) + '.' : ''}</div><button class="btn small" data-act="addSuggested" data-i="${i}" type="button">Add</button></div>`).join('')}</div>`);
  const max = Math.max(1, ...Object.values(counts));
  $('#balance').innerHTML = P.competitors.map((c, i) => { const n = counts[c.id] || 0; const src = {}; P.docs.forEach(d => { if (d.competitorId === c.id && d.voice !== 'company') src[d.source || 'other'] = (src[d.source || 'other'] || 0) + 1; }); return `<div class="r"><span class="nowrap" style="overflow:hidden;text-overflow:ellipsis">${esc(c.name)}</span><div class="tr" title="${esc(Object.entries(src).map(([k, v]) => k + ': ' + v).join(', '))}">${Object.entries(src).map(([k, v], j) => `<i style="width:${v / max * 100}%;background:${compColor(i)};opacity:${1 - j * 0.3}"></i>`).join('')}</div><span class="n nowrap" style="text-align:right">${n}</span></div>`; }).join('') + (P.competitors.some(c => counts[c.id] && counts[c.id] < max * 0.5) ? '<p class="note">Unbalanced: one brand has under half the reviews of the largest. Scores are shares, so this is allowed, but its intervals will be wider.</p>' : '');
  $('#logTable').innerHTML = P.batches.length ? `<thead><tr><th>Brand</th><th>Source</th><th>Method</th><th class="n">Reviews</th><th>Dates</th><th>Sampling rule</th><th></th></tr></thead><tbody>${P.batches.map(b => { const c = compById(b.competitorId); return `<tr><td>${esc(c ? c.name : b.competitorId)}</td><td>${esc(b.source)}${b.voice === 'company' ? ' <span class="tag low">company voice</span>' : ''}${b.dataset ? `<div class="note">${esc(b.dataset)}</div>` : ''}</td><td>${esc(b.method)}</td><td class="n">${b.count}</td><td class="small nowrap">${b.dateRange ? esc(b.dateRange.join(' to ')) : esc(b.collectedAt || '')}</td><td class="small">${esc(b.rule || '')}</td><td><button class="btn small" data-act="delBatch" data-id="${esc(b.id)}" type="button" aria-label="Delete batch">✕</button></td></tr>`; }).join('')}</tbody>` : '<tbody><tr><td class="muted">No batches yet.</td></tr></tbody>';
  renderAddForm(); renderBrowse(); renderGuide();
}
function renderGuide() {
  const sc = S.ui.script;
  $('#guideBody').innerHTML = `<div class="prose small">
  <p><b>How much.</b> About 75–150 customer reviews per brand, from at least two sources, 4–5 brands. Fewer works, with wider intervals.</p>
  <p><b>How to choose them.</b> Sort by <i>Most recent</i>, never <i>Most relevant</i> (the platform's own curation), take all star ratings, and write the rule down in the sampling rule box before you start. The rule is printed in the report.</p>
  <p><b>Where to look.</b> Consumer products: Amazon, Walmart, Target, the brand's own site. Software: G2, Capterra, the App Store and Google Play. Local services and restaurants: Google Maps, Yelp. Direct-to-consumer brands and services: Trustpilot. Any industry: Reddit threads that compare brands. Many review sites forbid automated scraping in their terms, so copy pages by hand (smart paste cleans them) or use a public research dataset.</p>
  <p><b>Company text.</b> Product pages and press releases can be added with voice set to <i>Company</i>. They are never scored; the tool only counts which attributes each brand talks about.</p>
  <p><b>Consumer products, at scale.</b> The Amazon Reviews 2023 research dataset (McAuley Lab, UC San Diego) covers dozens of product categories through September 2023. The script below pulls any brands from any category with a fixed, logged rule and writes this tool's CSV format; the salt example ran in about two minutes. Edit the config, run <code>python3 amazon_reviews_extract.py config.json</code>, then load the CSV here with brand set to "From a CSV brand column".</p>
  ${sc ? `<p><b>Config for the salt example</b> <button class="btn small" data-act="copyText" data-k="cf" type="button">Copy</button></p><pre style="max-height:260px;overflow:auto;background:var(--panel);border:1px solid var(--rule);border-radius:8px;padding:10px;font-size:12px">${esc(sc.cf)}</pre>
  <p><b>amazon_reviews_extract.py</b> (copy it into a file with that name) <button class="btn small" data-act="copyText" data-k="py" type="button">Copy</button></p><pre style="max-height:360px;overflow:auto;background:var(--panel);border:1px solid var(--rule);border-radius:8px;padding:10px;font-size:12px">${esc(sc.py)}</pre>` : `<button class="btn small" data-act="showScript" type="button">Show the data-pull script and its config</button>`}
  </div>`;
}
function renderAddForm() {
  const P = S.project, ps = S.ui.paste;
  if (ps && ps.rows) {
    const target = ps.competitorId === '__csv' ? (() => { const P = S.project, cnt = {}; let miss = 0; ps.rows.forEach(r => { const nm = String(r.brand || '').trim().toLowerCase(); const c = P.competitors.find(c => c.name.toLowerCase() === nm || (c.aliases || []).some(a => a.toLowerCase() === nm)); if (c) cnt[c.name] = (cnt[c.name] || 0) + 1; else miss++; }); return Object.entries(cnt).map(([k, v]) => esc(k) + ' ' + v).join(', ') + (miss ? `; <b>${miss} rows skipped</b> because their brand matches no competitor (check names or add aliases)` : ''); })() : esc((compById(ps.competitorId) || {}).name || '');
    $('#addBody').innerHTML = `<p><b>${ps.rows.length} reviews ready</b> for ${target} from ${esc(ps.source)}.${ps.dropped ? ` ${ps.dropped} returned by Claude were dropped because their text was not found word for word in what you pasted.` : ''}</p>
    <div style="max-height:320px;overflow:auto;border:1px solid var(--rule);border-radius:8px;padding:0 12px">${ps.rows.slice(0, 40).map(r => `<div class="rev">${r.rating ? '<b>' + r.rating + '★</b> ' : ''}${r.title ? '<b>' + esc(r.title) + '</b> ' : ''}${esc(r.text)}${r.date ? ' <span class="muted small">' + esc(r.date) + '</span>' : ''}</div>`).join('')}${ps.rows.length > 40 ? `<p class="muted small">…and ${ps.rows.length - 40} more</p>` : ''}</div>
    <div class="btns" style="margin-top:10px"><button class="btn primary" data-act="commitPaste" type="button">Add ${ps.rows.length} reviews</button><button class="btn" data-act="cancelPaste" type="button">Back</button></div>`;
    return;
  }
  const f = S.ui.form || {};
  $('#addBody').innerHTML = `<div class="form" style="margin-top:8px">
    <label class="f">Brand<select id="addComp">${P.competitors.map(c => `<option value="${esc(c.id)}"${f.comp === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__csv"${f.comp === '__csv' ? ' selected' : ''}>From a CSV "brand" column</option></select></label>
    <label class="f">Source<input type="text" id="addSource" value="${esc(f.source || '')}" placeholder="e.g. Walmart, brand site, Reddit r/Cooking"></label>
    <label class="f">Voice<select id="addVoice"><option value="customer">Customer (reviews, forum posts)</option><option value="company"${f.voice === 'company' ? ' selected' : ''}>Company (product pages, press releases)</option></select><span class="note">Company text is never scored; it only shows what brands claim.</span></label>
    <label class="f">Products covered<input type="text" id="addProduct" value="${esc(f.product || '')}" placeholder="e.g. flavored salts only"></label>
    <label class="f full">Sampling rule (required)<input type="text" id="addRule" value="${esc(f.rule || '')}" placeholder="e.g. The 100 most recent reviews, sorted by Most recent, all star ratings, collected Dec 2"></label>
    <label class="f full">Paste a whole review page, or reviews separated by blank lines<textarea id="addText" placeholder="Select all on the review page, copy, paste here.">${esc(f.text || '')}</textarea></label>
    <label class="f full">Or upload a CSV<input type="file" id="addCsv" accept=".csv,text/csv"><span class="note">Columns it understands: text (or review, body, comment), rating (or stars), date (YYYY-MM-DD), title, brand, source, product. The data-pull script below writes exactly this format.</span></label></div>
    <div class="btns" style="margin-top:12px"><button class="btn primary" data-act="smartSplit" data-claude type="button">Smart split with Claude</button><button class="btn" data-act="plainSplit" type="button">Split on blank lines</button><button class="btn" data-act="csvParse" type="button">Read the CSV</button></div>`;
}
function renderBrowse() {
  const P = S.project, q = S.ui.browse.trim().toLowerCase(), cc = S.ui.browseComp;
  const hits = P.docs.filter(d => (!cc || d.competitorId === cc) && (!q || ((d.title || '') + ' ' + d.text).toLowerCase().includes(q)));
  const hl = t => { let s = esc(t); if (q) { const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;'), 'gi'); s = s.replace(re, m => `<mark>${m}</mark>`); } return s; };
  $('#browseBody').innerHTML = `<div class="form" style="margin:10px 0"><label class="f">Search<input type="text" id="browseQ" value="${esc(S.ui.browse)}" placeholder="e.g. jar broke"></label><label class="f">Brand<select id="browseC"><option value="">All brands</option>${P.competitors.map(c => `<option value="${esc(c.id)}"${cc === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label></div>
  <p class="small muted">${hits.length.toLocaleString()} reviews match${hits.length > 30 ? '; showing 30' : ''}.</p>${hits.slice(0, 30).map(d => `<div class="rev"><span class="small muted">${esc((compById(d.competitorId) || {}).name || '')} · ${d.rating ? d.rating + '★ · ' : ''}${esc(d.source || '')} · ${esc(d.date || '')}</span><br>${d.title ? '<b>' + hl(d.title) + '</b> ' : ''}${hl(d.text)}</div>`).join('')}`;
}

/* ---------- method & limitations ---------- */
function dataSummary(P) {
  const cust = P.batches.filter(b => b.voice !== 'company'), groups = {};
  cust.forEach(b => { const k = b.dataset || (b.method + '|' + b.source); (groups[k] = groups[k] || []).push(b); });
  return Object.keys(groups).map(k => {
    const bs = groups[k], n = bs.reduce((a, b) => a + (b.count || 0), 0), names = bs.map(b => (compById(b.competitorId) || {}).name || b.competitorId);
    const d = bs.flatMap(b => b.dateRange || []).filter(Boolean).sort(), rules = [...new Set(bs.map(b => b.rule).filter(Boolean))];
    return { label: bs[0].dataset ? bs[0].dataset : bs[0].source + ' (' + bs[0].method + ')', n, brands: names, from: d[0], to: d[d.length - 1], rules, dataset: !!bs[0].dataset };
  });
}
function renderMethod() {
  const P = S.project, R = S.result, st = Object.assign({}, BOE.DEFAULTS, P.settings);
  const ds = dataSummary(P), lims = BOE.limitations(P, R), amazon = P.batches.some(b => /Amazon Reviews 2023/.test(b.dataset || ''));
  const pack = BOE.PACKS[st.supplementPack] || BOE.PACKS.general;
  $('#methodProse').innerHTML = `<h2>Method and limitations</h2>
  <p>The tool never asks anyone to rate a brand. It reads what customers wrote, finds what they talk about, and counts how they feel about it. Every step below is deterministic code except one, which is marked. The same steps run for any industry; only the reviews, the competitor list and the attribute words change.</p>
  <h3>1. Data</h3>${ds.length ? `<ul>${ds.map(g => `<li><b>${esc(g.label)}</b>: ${g.n.toLocaleString()} reviews of ${esc(g.brands.join(', '))}${g.from ? ', ' + esc(g.from) + ' to ' + esc(g.to) : ''}. Rule: ${esc(g.rules.join(' / ') || 'not recorded')}</li>`).join('')}</ul>` : '<p>No reviews yet.</p>'}<p>Every batch carries its source and sampling rule (collection log). Company-voice text (product pages, press releases) is stored separately and never scored.</p>
  <h3>2. Attribute discovery</h3><p>Candidate attributes are the noun phrases customers use most often, kept if they appear for at least two brands and ranked by how often they sit in a clause that carries sentiment (Hu &amp; Liu, 2004). Grouping candidates into 7–10 attributes is the one judgment step: Claude can propose a grouping from the mined list, or the analyst starts from the top terms and merges them; either way the grouping is locked as keyword lists, so every later count is reproducible. Coverage (share of reviews touching at least one attribute)${R ? ' is ' + pct(R.summary.coverage) : ''}.</p>
  <h3>3. Sentiment</h3><p>Clause-level VADER (Hutto &amp; Gilbert, 2014), a lexicon-and-rules model validated on social media and product reviews; this JavaScript port reproduces the reference Python package to four decimal places. Domain words (pack: ${esc(pack.label)}) borrow values from existing VADER words; an excess rule handles "too small" and a wish rule handles "I wish it had…". Validation against star ratings and against a blind second rater is reported above.</p>
  <h3>4. Scores, ties and gaps</h3><p>Laplace-smoothed share of positive opinion mapped to 1–5, with Beta 80% intervals; importance is the average share of reviews mentioning the attribute. Ties need at least three well-evidenced brands within ${st.commodSpread} points. Gaps need even the best brand below the industry bar and at least median importance. Each call is re-tested under nine combinations of looser and stricter thresholds.</p>
  <h3>5. Recommendation</h3><p>Eliminate, Reduce, Raise and Create follow fixed rules from the calls (stated beside each item). Create comes from wish statements no attribute covers. The target curve for ${esc(P.meta.company || 'our company')} is a statement of intent, not a measurement. Analyst overrides are allowed and are labeled.</p>
  <h3>Limitations for this analysis</h3><ul>${lims.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
  <h3>Sources</h3><ul class="small">
  ${amazon ? '<li>Hou, Y., Li, J., He, Z., Yan, A., Chen, X. &amp; McAuley, J. (2024). Bridging Language and Items for Retrieval and Recommendation. Amazon Reviews 2023 dataset, McAuley Lab, UC San Diego. <a href="https://amazon-reviews-2023.github.io/">amazon-reviews-2023.github.io</a></li>' : ''}
  <li>Hutto, C. J. &amp; Gilbert, E. (2014). VADER: A Parsimonious Rule-based Model for Sentiment Analysis of Social Media Text. ICWSM.</li>
  <li>Hu, M. &amp; Liu, B. (2004). Mining and Summarizing Customer Reviews. KDD.</li>
  <li>Kim, W. C. &amp; Mauborgne, R. (2005). Blue Ocean Strategy. Harvard Business School Press.</li></ul>`;
}
window.BOEDATA = dataSummary;

/* ---------- actions ---------- */
function readForm() { S.ui.form = { comp: $('#addComp') && $('#addComp').value, source: ($('#addSource') || {}).value, voice: ($('#addVoice') || {}).value, product: ($('#addProduct') || {}).value, rule: ($('#addRule') || {}).value, text: ($('#addText') || {}).value }; return S.ui.form; }
function plainRows(text) {
  return text.split(/\n\s*\n+/).map(b => b.trim()).filter(b => b.length >= 15).map(b => {
    const r = {}; let t = b;
    const m = t.match(/\b([1-5](?:\.0)?) out of 5 stars?\b/i); if (m) { r.rating = Math.round(+m[1]); t = t.replace(m[0], ''); }
    const d = t.match(/\b(?:Reviewed in [^\n]*? on )?((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4})/); if (d) { const dt = new Date(d[1]); if (!isNaN(dt)) r.date = dt.toISOString().slice(0, 10); t = t.replace(d[0], ''); }
    r.text = t.replace(/\b(Helpful|Report|Verified Purchase|Read more)\b/g, ' ').replace(/[ \t]+/g, ' ').trim(); return r;
  }).filter(r => r.text.length >= 15);
}
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
async function smartSplit(f) {
  const text = f.text || ''; if (text.trim().length < 30) throw new Error('Paste some review text first.');
  const chunks = []; let cur = '';
  text.split(/\n/).forEach(line => { if ((cur + '\n' + line).length > 9000 && cur) { chunks.push(cur); cur = line; } else cur += (cur ? '\n' : '') + line; });
  if (cur) chunks.push(cur);
  const rows = []; let dropped = 0; const src = norm(text);
  for (let i = 0; i < chunks.length; i++) {
    toast(`Claude is splitting part ${i + 1} of ${chunks.length}…`, 60000);
    const out = await askJSON(`You are cleaning a copy-paste of a web page of customer reviews for a research tool.
Split the text between <page> tags into individual customer reviews. Remove page furniture: reviewer names, avatars, "Helpful", "Report", "Verified Purchase", ads, navigation, product descriptions, seller replies.
Copy each review's text WORD FOR WORD. Do not fix spelling, summarize, translate or paraphrase. If a review has a separate headline, put it in "title".
If a star rating (1-5) or a date is shown for a review, include it (date as YYYY-MM-DD).
Reply with JSON only: {"reviews":[{"title":"","text":"","rating":5,"date":"2025-01-31"}]}. Use null for anything missing. If there are no reviews, reply {"reviews":[]}.
<page>
${chunks[i]}
</page>`, 'quick');
    (out.reviews || []).forEach(r => { if (!r || !r.text) return; const ok = src.includes(norm(r.text).slice(0, 80)); if (!ok) { dropped++; return; } rows.push({ title: r.title || '', text: String(r.text).trim(), rating: r.rating >= 1 && r.rating <= 5 ? Math.round(r.rating) : null, date: /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') ? r.date : null }); });
  }
  return { rows, dropped };
}
function commitRows(f, rows, method) {
  const P = S.project, bid = uid('b'); const byComp = {};
  rows.forEach((r, i) => {
    let cid = f.comp;
    if (cid === '__csv') { const nm = String(r.brand || '').trim().toLowerCase(); const c = P.competitors.find(c => c.name.toLowerCase() === nm || (c.aliases || []).some(a => a.toLowerCase() === nm)); if (!c) return; cid = c.id; }
    byComp[cid] = (byComp[cid] || 0) + 1;
    P.docs.push({ id: bid + '-' + i, batchId: bid, competitorId: cid, source: r.source || f.source || 'unspecified', voice: f.voice || 'customer', product: r.product || f.product || '', rating: r.rating || null, date: r.date || null, title: r.title || '', text: r.text });
  });
  const dates = rows.map(r => r.date).filter(Boolean).sort();
  Object.keys(byComp).forEach(cid => P.batches.push({ id: bid + (f.comp === '__csv' ? '-' + cid : ''), competitorId: cid, source: f.source || 'CSV', voice: f.voice || 'customer', method, product: f.product || '', rule: f.rule, collectedAt: today(), count: byComp[cid], dateRange: dates.length ? [dates[0], dates[dates.length - 1]] : null }));
  if (f.comp === '__csv') P.docs.forEach(d => { if (d.batchId === bid) d.batchId = bid + '-' + d.competitorId; });
  S.docsRev++; S.ui.paste = null; S.ui.form = {}; recompute();
  toast(`Added ${Object.values(byComp).reduce((a, b) => a + b, 0)} reviews.${S.project.attributes.length ? ' Scores updated. Mine candidate terms again to see whether new attributes surface.' : ''}`);
}
async function mine() {
  const btn = $('#mineBtn'); btn.disabled = true; btn.textContent = 'Loading the tagger…';
  try {
    await loadScript(LIB.nlp);
    btn.textContent = 'Mining ' + S.project.docs.length.toLocaleString() + ' reviews…';
    await new Promise(r => setTimeout(r, 30));
    const m = BOE.mineCandidates(S.project, S.prepared, { nlp: window.nlp });
    S.project.candidates = { N: m.N, method: m.method, minDf: m.minDf, category: m.category, candidates: m.candidates, minedAt: today() };
    recompute(); $('#candDetails').open = true; $('#candDetails').scrollIntoView({ behavior: 'smooth' });
    toast(`${m.candidates.length} candidate terms mined.`);
  } catch (e) { toast(e.message); } finally { btn.disabled = false; btn.textContent = 'Mine candidate terms'; }
}
async function startFromTerms() {
  const P = S.project, C = P.candidates;
  if (!C || !C.candidates.length) { toast('Mine candidate terms first.'); return; }
  if (P.attributes.length && !(await dialog(`<h3>Start from the top terms?</h3><p>Replaces the current attributes with the 10 highest-ranked mined terms, one attribute each (skipping words that name the industry itself). Then merge the ones that mean the same thing, rename them, and add customer words. No Claude needed.</p>`, [['Cancel', false], ['Replace', true, true]]))) return;
  const used = {}, out = [];
  /* words that name the industry itself ("tax", "software", "salt") are the category, not attributes */
  const ind = new Set(String((P.meta.industry || '') + ' ' + (P.meta.offer || '')).toLowerCase().match(/[a-z]+/g) || []); [...ind].forEach(w => { if (w.endsWith('s')) ind.add(w.slice(0, -1)); });
  C.candidates.forEach(c => { if (out.length >= 10 || ind.has(c.term)) return; const parts = c.key.split(' '); if (parts.some(p => used[p])) return; parts.forEach(p => used[p] = 1); out.push(c); });
  P.attributes = out.map(c => ({ id: slug(c.term), name: c.term.charAt(0).toUpperCase() + c.term.slice(1), definition: '', keywords: [c.term], minedFrom: [c.term], origin: 'top mined terms' }));
  P.attributeLog.push({ at: today(), by: 'Analyst', note: 'Started from the 10 top-ranked mined terms (one attribute each), to be merged and renamed.' });
  P.overrides = {}; recompute(); toast('10 attributes created from the top terms. Merge and rename them next.');
}
async function suggestAttributes() {
  const P = S.project, C = P.candidates;
  if (!C || !C.candidates.length) { toast('Mine candidate terms first.'); return; }
  const ok = await dialog(`<h3>Replace the attributes?</h3><p>Claude will propose 7–10 attributes from the ${C.candidates.length} mined terms. The current attributes are replaced; you can edit any of them afterwards.</p>`, [['Cancel', false], ['Propose attributes', true, true]]);
  if (!ok) return;
  toast('Claude is grouping the mined terms…', 60000);
  try {
    const table = C.candidates.slice(0, 70).map(c => `${c.term} | ${c.df} reviews | ${c.compCount} brands | opinion ${Math.round(c.opinionRate * 100)}% | e.g. "${(c.examples || [])[0] || ''}"`).join('\n');
    const out = await askJSON(`You help a strategy student build a Blue Ocean Strategy Canvas for the ${P.meta.industry || 'given'} industry from customer reviews.
Below are noun phrases mined from ${C.N} customer reviews of ${P.competitors.map(c => c.name).join(', ')}, with how many reviews use each and an example.
Group them into 7 to 10 ATTRIBUTES: dimensions of the offer that customers evaluate (e.g. texture, price/value, packaging), suitable as the x-axis of a strategy canvas.
Rules: every attribute must be built from terms in the list (list them in "minedFrom"); "keywords" are the customer words that signal the attribute, taken from the terms and their examples, lower case, with * at the end to match variants (e.g. "crunch*"); no brand names; no pure sentiment words (great, love, bad); no product names or flavors as attributes unless customers judge them as a dimension; avoid keywords that would match two attributes.
Reply with JSON only: {"attributes":[{"name":"","definition":"one sentence","keywords":[""],"minedFrom":[""]}]}
TERMS:
${table}`, 'default');
    const attrs = (out.attributes || []).filter(a => a && a.name && Array.isArray(a.keywords) && a.keywords.length).slice(0, 12);
    if (attrs.length < 3) throw new Error('Claude did not return usable attributes. Try again.');
    P.attributes = attrs.map(a => ({ id: slug(a.name), name: String(a.name).slice(0, 40), definition: String(a.definition || '').slice(0, 200), keywords: a.keywords.map(k => String(k).toLowerCase().trim()).filter(Boolean).slice(0, 20), minedFrom: (a.minedFrom || []).map(String).slice(0, 20), origin: 'claude' }));
    P.attributeLog.push({ at: today(), by: 'Claude (in the tool), from the mined candidate list', note: `Proposed ${P.attributes.length} attributes. Review and edit them; keywords with 0 matches are greyed out.` });
    P.overrides = {}; recompute(); toast(`${P.attributes.length} attributes proposed. Review them below.`);
  } catch (e) { toast(e.message, 7000); }
}
async function suggestCompetitors() {
  const m = S.project.meta;
  if (!m.company || !m.industry) { toast('Fill in the company and industry first.'); return; }
  toast('Claude is suggesting competitors…', 60000);
  try {
    const out = await askJSON(`A strategy student is building a Blue Ocean Strategy Canvas.
Company: ${m.company}${m.offer ? ' (sells: ' + m.offer + ')' : ''}. Industry: ${m.industry}. Target customer: ${m.customer || 'not given'}.
Suggest 6 to 8 real competitors a customer would compare it with. Only name companies you are confident exist. For each: why it competes for the same customer (one sentence), a tag ("direct", "substitute" or "adjacent"), and where customer reviews of it are likely to be found (e.g. Amazon, Trustpilot, G2, App Store, Reddit).
Reply with JSON only: {"competitors":[{"name":"","why":"","tag":"direct","reviewSources":[""]}]}`, 'default');
    S.ui.suggestions = (out.competitors || []).filter(c => c && c.name).slice(0, 8);
    renderData(); toast(S.ui.suggestions.length + ' suggestions. Verify them before adding.');
  } catch (e) { toast(e.message, 7000); }
}
async function runRater() {
  const P = S.project;
  try {
    await needSample();
    const items = BOE.sampleMentions(P, S.prepared, 11);
    if (!items.length) throw new Error('No mentions to check.');
    const labels = [];
    for (let i = 0; i < items.length; i += 40) {
      toast(`Claude is rating mentions ${i + 1}–${Math.min(items.length, i + 40)} of ${items.length}…`, 60000);
      const batch = items.slice(i, i + 40);
      const out = await askJSON(`Label the sentiment each customer-review clause expresses ABOUT THE NAMED ATTRIBUTE only.
"pos" = favorable about that attribute, "neg" = unfavorable, "neu" = no opinion about it (just mentions it, or the opinion is about something else).
Reply with JSON only: {"labels":["pos","neg",...]} in the same order, one per item.
${batch.map((m, j) => `${j + 1}. [${m.attr}: ${m.definition}] "${m.text}"`).join('\n')}`, 'default');
      const ls = out.labels || []; batch.forEach((m, j) => labels.push(['pos', 'neg', 'neu'].includes(ls[j]) ? ls[j] : null));
    }
    P.validation.claude = { by: 'Claude in the tool', at: today(), items: items.map((m, i) => ({ attrId: m.attrId, attr: m.attr, text: m.text, claude: labels[i] })).filter(x => x.claude) };
    const k = BOE.raterCheck(P, P.validation.claude.items);
    renderValidation(); saveDraftSoon(); toast(`Agreement ${pct(k.agreement)}, κ ${k.kappa.toFixed(2)} on ${k.n} mentions.`);
  } catch (e) { toast(e.message, 7000); }
}
async function saveProject() {
  const name = (S.project.meta.company || 'blue-ocean').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-canvas.json';
  try { await saveFile(name, JSON.stringify(S.project), 'application/json'); toast('Project saved. Open it here later with Open project.'); }
  catch (e) { if (e && e.code === 'declined') return; try { await navigator.clipboard.writeText(JSON.stringify(S.project)); toast('Saving was blocked here, so the project JSON was copied to your clipboard.', 7000); } catch (x) { toast('Saving is not available in this view.', 7000); } }
}
async function pdf() {
  if (!S.result) { toast('Run an analysis first.'); return; }
  const btn = $('#pdfBtn'); btn.disabled = true; btn.textContent = 'Building the report…';
  try {
    await loadScript(LIB.jspdf); await loadScript(LIB.autotable);
    const blob = BOEREPORT.build(S);
    const name = (S.project.meta.company || 'blue-ocean').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-strategy-canvas.pdf';
    if (S.caps.downloads === undefined) await new Promise(r => setTimeout(r, 300));
    await saveFile(name, blob, 'application/pdf');
    toast('PDF report saved.');
  } catch (e) { if (!(e && e.code === 'declined')) { console.error(e); toast('Could not build the PDF: ' + (e.message || e.code)); } }
  finally { btn.disabled = false; btn.textContent = 'Download PDF report'; }
}

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act, id = b.dataset.id, P = S.project;
  if (act === 'restoreDraft') { const d = readDraft(); if (d) setProject(JSON.parse(d.json)); $('#bannerSlot').innerHTML = ''; toast('Your changes are back.'); }
  else if (act === 'discardDraft') { try { localStorage.removeItem(DRAFT); } catch (x) { } $('#bannerSlot').innerHTML = ''; }
  else if (act === 'editAttr') { S.ui.edit = id; renderAttributes(); }
  else if (act === 'cancelAttr') { S.ui.edit = null; renderAttributes(); }
  else if (act === 'saveAttr') {
    const name = $('#afName').value.trim(), kws = $('#afKw').value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    if (!name || !kws.length) { toast('An attribute needs a name and at least one customer word.'); return; }
    if (id === '__new') P.attributes.push({ id: slug(name) + '-' + Math.random().toString(36).slice(2, 5), name, definition: $('#afDef').value.trim(), keywords: kws, origin: 'analyst', minedFrom: [] });
    else { const a = P.attributes.find(x => x.id === id); Object.assign(a, { name, definition: $('#afDef').value.trim(), keywords: kws }); if (a.origin === 'claude') a.origin = 'claude, edited by analyst'; }
    P.attributeLog.push({ at: today(), by: 'Analyst', note: `${id === '__new' ? 'Added' : 'Edited'} "${name}".` });
    S.ui.edit = null; recompute();
  }
  else if (act === 'delAttr') { const a = P.attributes.find(x => x.id === id); if (await dialog(`<h3>Remove "${esc(a.name)}"?</h3><p>Its scores disappear from the canvas and the report.</p>`, [['Cancel', false], ['Remove', true, true]])) { P.attributes = P.attributes.filter(x => x.id !== id); delete P.overrides[id]; P.attributeLog.push({ at: today(), by: 'Analyst', note: `Removed "${a.name}".` }); recompute(); } }
  else if (act === 'saveOverrides') {
    let missing = false;
    $$('[data-ovr]').forEach(s => { const k = s.dataset.ovr, note = $(`[data-ovrnote="${CSS.escape(k)}"]`).value.trim(); if (s.value) { if (!note) missing = true; P.overrides[k] = s.value; } else delete P.overrides[k]; if (note) P.overrideNotes[k] = note; else delete P.overrideNotes[k]; });
    P.analystNote = $('#analystNote').value.trim(); recompute(); toast(missing ? 'Applied. Some overrides have no note; add the reason so the report can show it.' : 'Applied.');
  }
  else if (act === 'applySettings') {
    const g = k => $('#set_' + k);
    const ns = { minEvidence: Math.max(1, Math.round(+g('minEvidence').value || 10)), commodSpread: Math.max(0.05, +g('commodSpread').value || 0.5), gapRule: g('gapRule').value, gapMax: +g('gapMax').value || 3.5, minImportance: Math.max(0, +g('minImportance').value || 0.05), useSupplement: g('useSupplement').checked, maskAspect: g('maskAspect').checked };
    P.settings = Object.assign({}, P.settings, ns); recompute(); toast('Settings applied.');
  }
  else if (act === 'resetSettings') { P.settings = {}; recompute(); toast('Defaults restored.'); }
  else if (act === 'runRater') runRater();
  else if (act === 'addWord') {
    const w = $('#dwWord').value.trim().toLowerCase(), a = $('#dwAnchor').value.trim().toLowerCase(), mirror = $('#dwMirror').checked;
    if (!w || /\s/.test(w)) { toast('Enter one word.'); return; }
    if (VADER.lexicon[a] == null) { toast(`"${a}" is not in VADER, so it has no value to borrow. Try a close synonym.`); return; }
    P.settings.supplementExtra = (P.settings.supplementExtra || []).filter(x => x.w !== w).concat([{ w, a, mirror: mirror ? 1 : 0 }]);
    P.settings.supplementRemoved = (P.settings.supplementRemoved || []).filter(x => x !== w);
    if (P.settings.useSupplement === false) P.settings.useSupplement = true;
    recompute(); toast(`"${w}" now scores ${(mirror ? -1 : 1) * VADER.lexicon[a]}.`);
  }
  else if (act === 'rmWord') { const w = b.dataset.w; const ex = (P.settings.supplementExtra || []); if (ex.some(x => x.w === w)) P.settings.supplementExtra = ex.filter(x => x.w !== w); else P.settings.supplementRemoved = (P.settings.supplementRemoved || []).concat([w]); recompute(); }
  else if (act === 'suggestWords') { S.ui.wordSugg = BOE.suggestDomainWords(P, S.prepared); renderLex(); if (!S.ui.wordSugg.neg.length && !S.ui.wordSugg.pos.length) toast(S.ui.wordSugg.n < 50 ? 'Needs at least 50 reviews with star ratings.' : 'No words lean clearly enough.'); }
  else if (act === 'pickWord') { $('#dwWord').value = b.dataset.w; $('#dwAnchor').focus(); }
  else if (act === 'csvTemplate') {
    const csv = 'brand,source,rating,date,title,text\n' + (P.competitors[0] ? '"' + P.competitors[0].name.replace(/"/g, '""') + '"' : 'Brand name') + ',Amazon,5,2025-01-31,"Example title","Example review text: delete this row"\n';
    try { await saveFile('review-template.csv', csv, 'text/csv'); }
    catch (x) { if (x && x.code === 'declined') return; try { await navigator.clipboard.writeText(csv); toast('Template copied to your clipboard; paste it into a .csv file.'); } catch (y) { toast('Columns: brand, source, rating, date, title, text, product'); } }
  }
  else if (act === 'showScript') {
    try { const [py, cf] = await Promise.all([fetch('tools/amazon_reviews_extract.py.txt').then(r => r.text()), fetch('tools/example_config.json').then(r => r.text())]); S.ui.script = { py, cf }; renderGuide(); } catch (x) { toast('Could not load the script.'); }
  }
  else if (act === 'copyText') { try { await navigator.clipboard.writeText(S.ui.script[b.dataset.k]); toast('Copied.'); } catch (x) { toast('Copy is not available here; select the text instead.'); } }
  else if (act === 'delComp') { const c = compById(id); const n = P.docs.filter(d => d.competitorId === id).length; if (await dialog(`<h3>Remove ${esc(c.name)}?</h3><p>${n} reviews for it are removed too.</p>`, [['Cancel', false], ['Remove', true, true]])) { P.competitors = P.competitors.filter(x => x.id !== id); P.docs = P.docs.filter(d => d.competitorId !== id); P.batches = P.batches.filter(x => x.competitorId !== id); S.docsRev++; recompute(); } }
  else if (act === 'addSuggested') { const x = S.ui.suggestions[+b.dataset.i]; if (!P.competitors.some(c => c.name.toLowerCase() === x.name.toLowerCase())) P.competitors.push({ id: slug(x.name), name: x.name, aliases: [], why: x.why || '' }); S.ui.suggestions.splice(+b.dataset.i, 1); recompute(); }
  else if (act === 'delBatch') { const bt = P.batches.find(x => x.id === id); if (await dialog(`<h3>Delete this batch?</h3><p>${bt.count} reviews from ${esc(bt.source)} are removed.</p>`, [['Cancel', false], ['Delete', true, true]])) { P.batches = P.batches.filter(x => x.id !== id); P.docs = P.docs.filter(d => d.batchId !== id); S.docsRev++; recompute(); } }
  else if (act === 'plainSplit' || act === 'smartSplit' || act === 'csvParse') {
    const f = readForm();
    if (!P.competitors.length) { toast('Add competitors first.'); return; }
    if (!f.rule || f.rule.trim().length < 10) { toast('Write the sampling rule first: how you chose these reviews.'); $('#addRule').focus(); return; }
    if (f.comp === '__csv' && act !== 'csvParse') { toast('Pick a brand for pasted text.'); return; }
    try {
      if (act === 'plainSplit') { const rows = plainRows(f.text || ''); if (!rows.length) throw new Error('No reviews found. Separate reviews with blank lines.'); S.ui.paste = { rows, competitorId: f.comp, source: f.source, method: 'paste' }; }
      else if (act === 'smartSplit') { b.disabled = true; const r = await smartSplit(f); b.disabled = false; if (!r.rows.length) throw new Error('Claude found no reviews in that text.'); S.ui.paste = { rows: r.rows, dropped: r.dropped, competitorId: f.comp, source: f.source, method: 'smart paste (Claude)' }; $('#toast').style.display = 'none'; }
      else {
        const file = $('#addCsv').files[0]; if (!file) throw new Error('Choose a CSV file first.');
        await loadScript(LIB.papa);
        const parsed = await new Promise((ok, no) => Papa.parse(file, { header: true, skipEmptyLines: true, complete: ok, error: no }));
        const pick = (row, names) => { const k = Object.keys(row).find(h => names.includes(h.trim().toLowerCase())); return k ? row[k] : ''; };
        const rows = parsed.data.map(r => ({ text: String(pick(r, ['text', 'review', 'body', 'content', 'comment', 'review text']) || '').trim(), rating: Math.round(+pick(r, ['rating', 'stars', 'score', 'star rating'])) || null, date: (String(pick(r, ['date', 'time', 'review date']) || '').match(/\d{4}-\d{2}-\d{2}/) || [null])[0], title: String(pick(r, ['title', 'headline', 'summary']) || ''), brand: pick(r, ['brand', 'competitor', 'company']), source: pick(r, ['source', 'site', 'platform']), product: String(pick(r, ['product', 'product title', 'item']) || '') })).filter(r => r.text.length >= 15);
        if (!rows.length) throw new Error('No rows with a text column found.');
        S.ui.paste = { rows, competitorId: f.comp, source: f.source || 'CSV', method: 'csv' };
      }
      renderAddForm();
    } catch (err) { b.disabled = false; toast(err.message, 7000); }
  }
  else if (act === 'commitPaste') { const f = S.ui.form || readForm(); commitRows(Object.assign({}, f, { comp: S.ui.paste.competitorId === '__csv' ? '__csv' : S.ui.paste.competitorId }), S.ui.paste.rows, S.ui.paste.method); }
  else if (act === 'cancelPaste') { S.ui.paste = null; renderAddForm(); }
});
document.addEventListener('change', e => { if (e.target.id === 'dwMirror') { e.target.dispatchEvent(new Event('input', { bubbles: true })); }
  const t = e.target, P = S.project;
  if (t.id === 'packSel') { P.settings.supplementPack = t.value; if (P.settings.useSupplement === false) P.settings.useSupplement = true; recompute(); return; }
  if (t.dataset.merge != null && t.value) {
    const src = P.attributes.find(x => x.id === t.dataset.merge), dst = P.attributes.find(x => x.id === t.value);
    dst.keywords = [...new Set(dst.keywords.concat(src.keywords))]; dst.minedFrom = [...new Set((dst.minedFrom || []).concat(src.minedFrom || []))];
    P.attributes = P.attributes.filter(x => x.id !== src.id); delete P.overrides[src.id];
    P.attributeLog.push({ at: today(), by: 'Analyst', note: `Merged "${src.name}" into "${dst.name}".` }); recompute(); toast(`Merged into ${dst.name}.`); return;
  }
  if (t.id === 'tgTarget') { S.ui.target = t.checked; renderLegend(); draw(); }
  else if (t.id === 'tgErr') { S.ui.errorBars = t.checked; draw(); }
  else if (t.id === 'tgZoom') { S.ui.zoom = t.checked; draw(); }
  else if (t.id === 'tgOrder') { S.ui.order = t.checked ? 'importance' : 'list'; draw(); }
  else if (t.dataset.meta) { P.meta[t.dataset.meta] = t.value.trim(); recompute(); }
  else if (t.dataset.comp) { const c = compById(t.dataset.comp); if (t.dataset.f === 'aliases') c.aliases = t.value.split(',').map(s => s.trim()).filter(Boolean); else c[t.dataset.f] = t.value.trim(); recompute(); }
  else if (t.dataset.addterm != null && t.value) {
    const term = t.dataset.addterm;
    if (t.value === '__new') { S.ui.edit = '__new'; renderAttributes(); $('#afKw').value = term; $('#afName').focus(); return; }
    const a = P.attributes.find(x => x.id === t.value); if (!a.keywords.includes(term)) a.keywords.push(term);
    P.attributeLog.push({ at: today(), by: 'Analyst', note: `Added "${term}" to "${a.name}".` }); recompute(); toast(`"${term}" added to ${a.name}.`);
  }
  else if (t.id === 'browseC') { S.ui.browseComp = t.value; renderBrowse(); }
  else if (t.id === 'openFile') {
    const file = t.files[0]; if (!file) return;
    file.text().then(txt => { const p = JSON.parse(txt); if (!p || !Array.isArray(p.docs)) throw new Error('That file is not a project saved by this tool.'); setProject(p); toast('Project opened.'); }).catch(err => toast(err.message)); t.value = '';
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'dwAnchor' || e.target.id === 'dwMirror') { const a = $('#dwAnchor').value.trim().toLowerCase(), v = VADER.lexicon[a]; $('#dwVal').textContent = v == null ? (a ? `"${a}" is not in VADER.` : 'Type a word VADER scores.') : `VADER scores "${a}" ${v}; the new word will score ${($('#dwMirror').checked ? -v : v).toFixed(2)}.`; } if (e.target.id === 'browseQ') { S.ui.browse = e.target.value; clearTimeout(renderBrowse.h); renderBrowse.h = setTimeout(() => { const pos = e.target.selectionStart; renderBrowse(); const q = $('#browseQ'); q.focus(); q.setSelectionRange(pos, pos); }, 250); } });
$('#mineBtn').addEventListener('click', mine);
$('#suggestAttrBtn').setAttribute('data-claude', ''); $('#suggestAttrBtn').addEventListener('click', suggestAttributes);
$('#suggestCompBtn').setAttribute('data-claude', ''); $('#suggestCompBtn').addEventListener('click', suggestCompetitors);
$('#termsBtn').addEventListener('click', startFromTerms);
$('#addAttrBtn').addEventListener('click', () => { S.ui.edit = '__new'; renderAttributes(); $('#afName').focus(); });
$('#addCompBtn').addEventListener('click', () => { S.project.competitors.push({ id: uid('c'), name: 'New competitor', aliases: [], why: '' }); recompute(); });
$('#pdfBtn').addEventListener('click', pdf);
$('#saveBtn').addEventListener('click', saveProject);
$('#newBtn').addEventListener('click', async () => { if (await dialog('<h3>Start a new project?</h3><p>The current analysis stays available: reload the page to get it back, or save it first with Save project.</p>', [['Cancel', false], ['Start new', true, true]])) { setProject(emptyProject()); location.hash = '#data'; $('#data').scrollIntoView(); } });
$('#svg').addEventListener('mousemove', showTip); $('#svg').addEventListener('mouseleave', () => { $('#tip').style.display = 'none'; });
const ro = new ResizeObserver(() => draw()); ro.observe($('#fig'));
new MutationObserver(() => draw()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => draw());
boot();
}
