/* Strategy Canvas layout: turns the analysis into drawing primitives that both the SVG on the page
   and the PDF report render, so the two always show the same chart. */
(function (root) {
  'use strict';
  function model(project, result, ui) {
    if (!result) return null;
    var stats = result.stats.slice();
    if (ui.order === 'importance') stats.sort(function (a, b) { return b.importance - a.importance; });
    var comps = project.competitors.map(function (c, i) { return Object.assign({}, c, { idx: i }); })
      .filter(function (c) { return (result.summary.byComp[c.id] || 0) > 0; });
    var errc = {}; result.errc.forEach(function (e) { errc[e.id] = e; });
    var com = {}, gap = {};
    result.commoditized.forEach(function (x) { if (x.met) com[x.id] = 1; });
    result.gaps.forEach(function (x) { if (x.met) gap[x.id] = 1; });
    var cols = stats.map(function (s) { return { id: s.id, name: s.name, kind: gap[s.id] ? 'gap' : com[s.id] ? 'tie' : '', stat: s, target: errc[s.id] ? errc[s.id].target : null }; });
    if (ui.target) result.creates.forEach(function (c) { cols.push({ id: 'create:' + c.term, name: 'New: ' + c.term, kind: 'create', stat: null, target: c.target }); });
    var vals = [];
    cols.forEach(function (c) {
      if (c.stat) comps.forEach(function (k) { var b = c.stat.by[k.id]; if (b && b.n > 0) { vals.push(ui.errorBars ? b.lo : b.score); vals.push(ui.errorBars ? b.hi : b.score); } });
      if (ui.target && c.target != null) vals.push(c.target);
    });
    var lo = 1;
    if (ui.zoom && vals.length) lo = Math.max(1, Math.floor((Math.min.apply(null, vals) - 0.2) * 2) / 2);
    return { cols: cols, comps: comps, lo: lo, hi: 5, company: (project.meta && project.meta.company) || 'Our company' };
  }

  function wrap(text, maxChars) {
    var words = String(text).split(/\s+/), lines = [], cur = '';
    words.forEach(function (w) { if (!cur) cur = w; else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w; else { lines.push(cur); cur = w; } });
    if (cur) lines.push(cur);
    return lines;
  }

  /* pal: { surface, ink, muted, grid, axis, tie, tieBg, gap, gapBg, series: [..], target }  opts: { font, small } */
  function layout(m, W, H, pal, ui, opts) {
    opts = opts || {}; var fs = opts.font || 13, P = [];
    var n = m.cols.length; if (!n) return { prims: P, hits: [] };
    var left = fs * 3.2, right = fs * 1.2, top = fs * 2.2;
    var colW0 = (W - left - right) / n;
    var rotate = colW0 < fs * 5.2;
    var maxChars = Math.max(6, Math.floor(colW0 / (fs * 0.55)));
    var labels = m.cols.map(function (c) { return rotate ? [c.name.length > 22 ? c.name.slice(0, 21) + '…' : c.name] : wrap(c.name, maxChars).slice(0, 3); });
    var maxLines = Math.max.apply(null, labels.map(function (l) { return l.length; }));
    if (rotate) { var need = labels[0][0].length * fs * 0.85 * 0.55 * Math.cos(40 * Math.PI / 180) - colW0 / 2 + 6; if (need > left) left = need; }
    var bottom = rotate ? fs * 8.5 : fs * 1.1 + maxLines * fs * 1.2 + fs * 0.6;
    var ph = H - top - bottom, pw = W - left - right, colW = pw / n;
    function x(i) { return left + colW * (i + 0.5); }
    function y(v) { return top + ph * (1 - (v - m.lo) / (m.hi - m.lo)); }
    /* column shading for ties and gaps */
    m.cols.forEach(function (c, i) {
      if (c.kind === 'tie' || c.kind === 'gap' || c.kind === 'create') {
        var col = c.kind === 'tie' ? pal.tieBg : c.kind === 'gap' ? pal.gapBg : pal.createBg;
        P.push({ t: 'rect', x: left + colW * i + 1, y: top - fs * 1.6, w: colW - 2, h: ph + fs * 1.6, fill: col });
        P.push({ t: 'text', x: x(i), y: top - fs * 0.55, s: c.kind === 'tie' ? 'Tie' : c.kind === 'gap' ? 'Gap' : 'Create', size: fs * 0.85, fill: c.kind === 'tie' ? pal.tie : c.kind === 'gap' ? pal.gap : pal.ink, anchor: 'middle', weight: 'bold' });
      }
    });
    /* grid */
    var step = (m.hi - m.lo) > 2.5 ? 1 : 0.5;
    for (var v = m.lo; v <= m.hi + 1e-9; v += step) {
      P.push({ t: 'line', x1: left, y1: y(v), x2: W - right, y2: y(v), stroke: Math.abs(v - m.lo) < 1e-9 ? pal.axis : pal.grid, w: 1 });
      P.push({ t: 'text', x: left - fs * 0.5, y: y(v) + fs * 0.35, s: v % 1 ? v.toFixed(1) : String(v), size: fs * 0.85, fill: pal.muted, anchor: 'end' });
    }
    if (m.lo > 1) P.push({ t: 'text', x: left - fs * 0.5, y: top + ph + fs * 1.3, s: '(axis starts at ' + m.lo + ')', size: fs * 0.7, fill: pal.muted, anchor: 'end' });
    /* x labels */
    m.cols.forEach(function (c, i) {
      if (rotate) P.push({ t: 'text', x: x(i) + fs * 0.3, y: top + ph + fs * 0.9, s: labels[i][0], size: fs * 0.85, fill: c.kind === 'create' ? pal.muted : pal.ink, anchor: 'end', rotate: -40 });
      else labels[i].forEach(function (ln, k) { P.push({ t: 'text', x: x(i), y: top + ph + fs * 1.3 + k * fs * 1.2, s: ln, size: fs * 0.9, fill: c.kind === 'create' ? pal.muted : pal.ink, anchor: 'middle', italic: c.kind === 'create' }); });
    });
    /* error bars, then lines, then markers */
    var off = Math.min(colW * 0.22, fs * 1.2), k = m.comps.length;
    function dx(j) { return k > 1 ? (j - (k - 1) / 2) * (off * 2 / (k - 1)) : 0; }
    if (ui.errorBars) m.comps.forEach(function (comp, j) {
      m.cols.forEach(function (c, i) { if (!c.stat) return; var b = c.stat.by[comp.id]; if (!b || b.n === 0) return; P.push({ t: 'line', x1: x(i) + dx(j), y1: y(b.lo), x2: x(i) + dx(j), y2: y(b.hi), stroke: pal.series[comp.idx % pal.series.length], w: 1.25, opacity: 0.55 }); });
    });
    m.comps.forEach(function (comp, j) {
      var color = pal.series[comp.idx % pal.series.length], seg = [];
      m.cols.forEach(function (c, i) {
        var b = c.stat && c.stat.by[comp.id];
        if (b && b.n > 0) seg.push([x(i) + dx(j), y(b.score)]);
        else { if (seg.length > 1) P.push({ t: 'poly', pts: seg, stroke: color, w: 2 }); seg = []; }
      });
      if (seg.length > 1) P.push({ t: 'poly', pts: seg, stroke: color, w: 2 });
    });
    if (ui.target) {
      var seg = [];
      m.cols.forEach(function (c, i) { if (c.target != null) seg.push([x(i), y(c.target)]); else { if (seg.length > 1) P.push({ t: 'poly', pts: seg, stroke: pal.target, w: 3, dash: [7, 5] }); seg = []; } });
      if (seg.length > 1) P.push({ t: 'poly', pts: seg, stroke: pal.target, w: 3, dash: [7, 5] });
    }
    m.comps.forEach(function (comp, j) {
      var color = pal.series[comp.idx % pal.series.length];
      m.cols.forEach(function (c, i) {
        var b = c.stat && c.stat.by[comp.id]; if (!b || b.n === 0) return;
        P.push({ t: 'circle', x: x(i) + dx(j), y: y(b.score), r: fs * 0.36, fill: b.low ? pal.surface : color, stroke: b.low ? color : pal.surface, w: b.low ? 1.75 : 1.5 });
      });
    });
    if (ui.target) m.cols.forEach(function (c, i) { if (c.target == null) return; var s = fs * 0.45; P.push({ t: 'poly', pts: [[x(i), y(c.target) - s], [x(i) + s, y(c.target)], [x(i), y(c.target) + s], [x(i) - s, y(c.target)], [x(i), y(c.target) - s]], stroke: pal.surface, fill: pal.target, w: 1.25 }); });
    var hits = m.cols.map(function (c, i) { return { x: left + colW * i, w: colW, col: c, cx: x(i) }; });
    return { prims: P, hits: hits, top: top, ph: ph, y: y };
  }

  function toSVG(prims) {
    function e(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    return prims.map(function (p) {
      if (p.t === 'rect') return '<rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" fill="' + p.fill + '"/>';
      if (p.t === 'line') return '<line x1="' + p.x1 + '" y1="' + p.y1 + '" x2="' + p.x2 + '" y2="' + p.y2 + '" stroke="' + p.stroke + '" stroke-width="' + p.w + '"' + (p.opacity ? ' stroke-opacity="' + p.opacity + '"' : '') + '/>';
      if (p.t === 'poly') return '<polyline points="' + p.pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="' + (p.fill || 'none') + '" stroke="' + p.stroke + '" stroke-width="' + p.w + '" stroke-linejoin="round" stroke-linecap="round"' + (p.dash ? ' stroke-dasharray="' + p.dash.join(' ') + '"' : '') + '/>';
      if (p.t === 'circle') return '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + p.r + '" fill="' + p.fill + '" stroke="' + p.stroke + '" stroke-width="' + p.w + '"/>';
      if (p.t === 'text') return '<text x="' + p.x.toFixed(1) + '" y="' + p.y.toFixed(1) + '" font-size="' + p.size + '" fill="' + p.fill + '" text-anchor="' + p.anchor + '"' + (p.weight ? ' font-weight="700"' : '') + (p.italic ? ' font-style="italic"' : '') + (p.rotate ? ' transform="rotate(' + p.rotate + ' ' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ')"' : '') + '>' + e(p.s) + '</text>';
      return '';
    }).join('');
  }

  root.BOECHART = { model: model, layout: layout, toSVG: toSVG };
})(typeof window !== 'undefined' ? window : globalThis);
