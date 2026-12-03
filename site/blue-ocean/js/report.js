/* PDF report: built from the same analysis object the page shows (jsPDF + AutoTable, loaded on demand). */
(function (root) {
  'use strict';
  var PAL = { surface: '#ffffff', ink: '#0c1626', muted: '#566274', grid: '#e9edf3', axis: '#b9c3d0', tie: '#c8371f', tieBg: '#fdebe6', gap: '#0a6fd1', gapBg: '#e1effd', createBg: '#f3f0ff', target: '#0c1626',
    series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'] };
  var OCEAN = '#0a3a86';
  function clean(s) {
    return String(s == null ? '' : s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/−/g, '-').replace(/≤/g, '<=').replace(/≥/g, '>=')
      .replace(/★/g, '*').replace(/○/g, 'o').replace(/◦/g, '(low)').replace(/κ/g, 'kappa').replace(/ρ/g, 'rho')
      .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff–—…•]/g, '');
  }
  function f2(x) { return x == null || isNaN(x) ? '-' : (+x).toFixed(2); }
  function pct(x) { return x == null || isNaN(x) ? '-' : Math.round(x * 100) + '%'; }
  function hex(c) { var m = /^#?([0-9a-f]{6})$/i.exec(c); var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(c, w, t) { var a = hex(c), b = hex(w); return '#' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0'); }).join(''); }

  function build(S) {
    var J = root.jspdf.jsPDF, P = S.project, R = S.result, m = P.meta;
    var doc = new J({ unit: 'pt', format: 'letter', orientation: 'landscape' });
    var page = { w: 792, h: 612, m: 44 }, y = 0;
    var co = m.company || 'Our company';
    function setPage(orient) { page = orient === 'landscape' ? { w: 792, h: 612, m: 44 } : { w: 612, h: 792, m: 48 }; }
    function footer() {
      var n = doc.internal.getNumberOfPages();
      for (var i = 1; i <= n; i++) { doc.setPage(i); var ps = doc.internal.pageSize, W = ps.getWidth(), H = ps.getHeight(); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor('#566274'); doc.text(clean('Blue Ocean Attribute Extractor  |  ' + co + '  |  Strategy Canvas report  |  page ' + i + ' of ' + n), W / 2, H - 20, { align: 'center' }); }
    }
    function newPage(orient) { setPage(orient || 'portrait'); doc.addPage('letter', orient || 'portrait'); y = page.m; }
    function ensure(h) { if (y + h > page.h - page.m - 10) newPage('portrait'); }
    function h1(t) { doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(PAL.ink); var L = doc.splitTextToSize(clean(t), page.w - 2 * page.m); ensure(L.length * 23); doc.text(L, page.m, y + 16); y += L.length * 23 + 4; }
    function h2(t) { ensure(40); y += 8; doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(OCEAN); doc.text(clean(t), page.m, y + 11); y += 20; }
    function h3(t) { ensure(30); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(PAL.ink); doc.text(clean(t), page.m, y + 9); y += 15; }
    function para(t, o) {
      o = o || {}; var size = o.size || 10, lh = size * 1.38;
      doc.setFont('helvetica', o.bold ? 'bold' : o.italic ? 'italic' : 'normal'); doc.setFontSize(size); doc.setTextColor(o.color || PAL.ink);
      var x = page.m + (o.indent || 0), L = doc.splitTextToSize(clean(t), page.w - 2 * page.m - (o.indent || 0));
      L.forEach(function (ln) { ensure(lh); doc.text(ln, x, y + size); y += lh; });
      y += o.after == null ? 5 : o.after;
    }
    function bullet(t, o) { o = o || {}; var size = o.size || 10; ensure(size * 1.4); doc.setFont('helvetica', 'normal'); doc.setFontSize(size); doc.setTextColor(o.color || PAL.ink); doc.text('•', page.m + 2, y + size); para(t, { indent: 12, size: size, color: o.color, after: 3 }); }
    function table(head, body, opts) {
      var extra = Object.assign({}, opts || {}); delete extra.headStyles;
      doc.autoTable(Object.assign({ head: [head.map(clean)], body: body.map(function (r) { return r.map(function (c) { return typeof c === 'object' && c ? Object.assign({}, c, { content: clean(c.content) }) : clean(c); }); }), startY: y, margin: { left: page.m, right: page.m, bottom: 50 },
        styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 4, textColor: PAL.ink, lineColor: '#dce3ec', lineWidth: 0.5, overflow: 'linebreak' },
        headStyles: Object.assign({ fillColor: OCEAN, textColor: '#ffffff', fontStyle: 'bold' }, (opts && opts.headStyles) || {}), alternateRowStyles: { fillColor: '#f5f8fc' }, theme: 'grid' }, extra));
      y = doc.lastAutoTable.finalY + 12;
    }
    function drawChart(x0, y0, W, H, fs) {
      var mo = root.BOECHART.model(P, R, Object.assign({}, S.ui, { target: true, errorBars: true }));
      var L = root.BOECHART.layout(mo, W, H, PAL, { target: true, errorBars: true }, { font: fs });
      L.prims.forEach(function (p) {
        if (p.t === 'rect') { doc.setFillColor(p.fill); doc.rect(x0 + p.x, y0 + p.y, p.w, p.h, 'F'); }
        else if (p.t === 'line') { doc.setDrawColor(p.opacity ? mix(p.stroke, '#ffffff', 1 - p.opacity) : p.stroke); doc.setLineWidth(p.w * 0.7); doc.line(x0 + p.x1, y0 + p.y1, x0 + p.x2, y0 + p.y2); }
        else if (p.t === 'poly') {
          if (p.fill) { doc.setFillColor(p.fill); doc.setDrawColor(p.stroke); doc.setLineWidth(p.w * 0.6); var pts = p.pts; doc.lines(pts.slice(1).map(function (q, i) { return [q[0] - pts[i][0], q[1] - pts[i][1]]; }), x0 + pts[0][0], y0 + pts[0][1], [1, 1], 'FD', true); return; }
          doc.setDrawColor(p.stroke); doc.setLineWidth(p.w * 0.7); if (p.dash) doc.setLineDashPattern([5, 3.5], 0);
          for (var i = 1; i < p.pts.length; i++) doc.line(x0 + p.pts[i - 1][0], y0 + p.pts[i - 1][1], x0 + p.pts[i][0], y0 + p.pts[i][1]);
          if (p.dash) doc.setLineDashPattern([], 0);
        }
        else if (p.t === 'circle') { doc.setFillColor(p.fill); doc.setDrawColor(p.stroke); doc.setLineWidth(p.w * 0.6); doc.circle(x0 + p.x, y0 + p.y, p.r, 'FD'); }
        else if (p.t === 'text') {
          doc.setFont('helvetica', p.weight ? 'bold' : p.italic ? 'italic' : 'normal'); doc.setFontSize(p.size); doc.setTextColor(p.fill);
          var s = clean(p.s);
          if (p.rotate) { var w = doc.getTextWidth(s), a = Math.abs(p.rotate) * Math.PI / 180; doc.text(s, x0 + p.x - w * Math.cos(a), y0 + p.y + w * Math.sin(a), { angle: Math.abs(p.rotate) }); }
          else doc.text(s, x0 + p.x, y0 + p.y, { align: p.anchor === 'middle' ? 'center' : p.anchor === 'end' ? 'right' : 'left' });
        }
      });
      return mo;
    }

    /* ---- page 1: finding + canvas (landscape) ---- */
    y = page.m;
    doc.setFillColor(OCEAN); doc.rect(0, 0, page.w, 92, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor('#cfe0ff'); doc.text(clean('Strategy Canvas  |  ' + co + (m.industry ? '  |  ' + m.industry : '')), page.m, 30);
    doc.setFontSize(20); doc.setTextColor('#ffffff'); var head = R.headline.charAt(0).toUpperCase() + R.headline.slice(1);
    doc.text(doc.splitTextToSize(clean(head), page.w - 2 * page.m), page.m, 56);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor('#cfe0ff');
    var nb = P.competitors.filter(function (c) { return R.summary.byComp[c.id]; }).length;
    doc.text(clean(nb + ' brands scored on ' + R.stats.length + ' attributes extracted from ' + R.summary.reviews.toLocaleString() + ' customer reviews  |  ' + pct(R.summary.coverage) + ' of reviews mention an attribute  |  ' + R.commoditized.filter(function (x) { return x.met; }).length + ' ties, ' + R.gaps.filter(function (x) { return x.met; }).length + ' gap(s)  |  generated ' + (function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })()), page.m, 80);
    y = 108;
    var mo = drawChart(page.m, y + 16, page.w - 2 * page.m, 390, 8.5);
    /* legend */
    var lx = page.m, ly = y + 6; doc.setFontSize(8.5); doc.setFont('helvetica', 'normal');
    mo.comps.forEach(function (c) { doc.setFillColor(PAL.series[c.idx % 8]); doc.circle(lx + 4, ly - 3, 3.5, 'F'); doc.setTextColor(PAL.ink); var t = clean(c.name + ' (' + R.summary.byComp[c.id] + ')'); doc.text(t, lx + 11, ly); lx += doc.getTextWidth(t) + 24; });
    doc.setDrawColor(PAL.target); doc.setLineWidth(2); doc.setLineDashPattern([5, 3.5], 0); doc.line(lx, ly - 3, lx + 18, ly - 3); doc.setLineDashPattern([], 0); doc.text(clean(co + ' target'), lx + 22, ly); lx += doc.getTextWidth(co + ' target') + 36;
    doc.setDrawColor(PAL.muted); doc.setLineWidth(1); doc.setFillColor('#ffffff'); doc.circle(lx + 4, ly - 3, 3.5, 'FD'); doc.setTextColor(PAL.muted); doc.text(clean('fewer than ' + R.settings.minEvidence + ' opinionated reviews; bars = 80% intervals'), lx + 11, ly);
    var missing = P.competitors.filter(function (c) { return !R.summary.byComp[c.id]; });
    y = y + 16 + 392;
    doc.setFontSize(8.5); doc.setTextColor(PAL.muted);
    var cap = 'Score = 1 + 4 x (positive + 1) / (positive + negative + 2), from clause-level sentiment in customer reviews (method on page 3). Red columns: ties (commoditized). Blue: gaps. "New" columns: attributes customers ask for that no brand offers.' + (missing.length ? ' ' + missing.map(function (c) { return c.name; }).join(', ') + ': no reviews in this analysis.' : '');
    doc.text(doc.splitTextToSize(clean(cap), page.w - 2 * page.m), page.m, y + 8);

    /* ---- page 2: openings + recommendation ---- */
    newPage('portrait');
    h1('Openings and recommendation for ' + co);
    para(R.recommendation.paragraphs[0], { size: 11 });
    var byId = {}; R.stats.forEach(function (s) { byId[s.id] = s; });
    h2('Ties (commoditized): every brand scores about the same');
    table(['Attribute', 'Spread', 'Range', 'Importance', 'Holds in', 'Status'], R.commoditized.map(function (x) { var s = byId[x.id]; return [x.name, f2(x.spread), f2(s.min) + ' - ' + f2(s.max), pct(x.importance), x.holds + ' / 9 settings', x.met ? 'Meets rule' : 'Closest case']; }));
    h2('Gaps: nobody scores well on something customers raise');
    table(['Attribute', 'Best brand', 'Best score', 'Industry bar', 'Importance', 'Holds in', 'Status'], R.gaps.map(function (x) { var s = byId[x.id], L = P.competitors.filter(function (c) { return c.id === s.leader; })[0]; return [x.name, L ? L.name : '-', f2(x.max), f2(R.gapBar), pct(x.importance), x.holds + ' / 9 settings', x.met ? 'Meets rule' : 'Closest case']; }));
    if (R.watch && R.watch.length) { h3('Watch list (weak scores, too little evidence or importance to call)'); R.watch.forEach(function (w) { bullet(w.name + ': best well-evidenced score ' + f2(w.best) + '; ' + (w.evaluated < 3 ? 'only ' + w.evaluated + ' brand(s) have enough reviews.' : 'raised by ' + pct(w.importance) + ' of reviewers.')); }); }
    h2('Eliminate - Reduce - Raise - Create');
    var G = { eliminate: [], reduce: [], raise: [], create: [], match: [] };
    R.errc.forEach(function (e) { G[e.cls].push(e.name + (e.target != null ? ' (target ' + f2(e.target) + ')' : '') + (e.overridden ? ' [analyst override]' : '')); });
    R.creates.forEach(function (c) { G.create.push('"' + c.term + '" (' + c.n + ' wish statements)'); });
    var cell = function (a) { return a.length ? a.join('\n') : '-'; };
    table(['Eliminate', 'Raise'], [[cell(G.eliminate), cell(G.raise)]], { columnStyles: { 0: { cellWidth: (page.w - 2 * page.m) / 2 } } });
    table(['Reduce', 'Create'], [[cell(G.reduce), cell(G.create)]], { columnStyles: { 0: { cellWidth: (page.w - 2 * page.m) / 2 } } });
    para('Match (hold at the industry level): ' + (G.match.length ? G.match.join('; ') : 'none') + '.', { size: 9.5 });
    h3('Actions');
    R.recommendation.actions.forEach(function (a) { bullet(a.text); });
    para(R.recommendation.confidence, { size: 9, color: PAL.muted });
    var ov = R.errc.filter(function (e) { return e.overridden; });
    if (ov.length) { h3('Analyst overrides'); ov.forEach(function (e) { bullet(e.name + ': ' + e.why); }); }
    if (P.analystNote) { h3("Analyst's note"); para(P.analystNote); }
    h3('Why each call (rules)');
    R.errc.forEach(function (e) { bullet(e.name + ' - ' + e.cls.charAt(0).toUpperCase() + e.cls.slice(1) + ': ' + e.why, { size: 9 }); });

    /* ---- page 3: score table + method ---- */
    newPage('portrait');
    h1('Score table');
    var comps = P.competitors.filter(function (c) { return R.summary.byComp[c.id]; });
    var stats = R.stats.slice().sort(function (a, b) { return b.importance - a.importance; });
    table(['Attribute', 'Importance'].concat(comps.map(function (c) { return c.name; })).concat(['Spread', 'Call']), stats.map(function (s) {
      var isGap = R.gaps.some(function (g) { return g.met && g.id === s.id; }), isTie = R.commoditized.some(function (g) { return g.met && g.id === s.id; });
      return [s.name, pct(s.importance)].concat(comps.map(function (c) { var b = s.by[c.id]; return { content: (b.n ? f2(b.score) : '-') + '\n' + b.P + '+ ' + b.N + '-' + (b.low ? ' (low)' : ''), styles: b.low ? { textColor: '#8a94a3' } : {} }; })).concat([s.spread == null ? '-' : f2(s.spread), isGap ? 'Gap' : isTie ? 'Tie' : '']);
    }), { styles: { fontSize: 8, cellPadding: 3.5, halign: 'center' }, columnStyles: { 0: { halign: 'left', cellWidth: 92 } } });
    para('Cells show the score and the counts of positive (+) and negative (-) reviews about that attribute. "(low)": fewer than ' + R.settings.minEvidence + ' opinionated reviews; shown but left out of tie and gap calls.', { size: 8.5, color: PAL.muted });
    h2('Scoring method');
    para('1. Each review is split into clauses at sentence breaks and at "but", "however", "although", "though" and semicolons, so "love the flavor but the jar broke" scores the flavor and the jar separately.', { size: 9.5 });
    para('2. A review mentions an attribute when a clause contains one of its customer words (listed with each attribute).', { size: 9.5 });
    para('3. Each mention clause gets a VADER sentiment score from -1 to +1 (Hutto & Gilbert, 2014), with the attribute\'s own words muted. Clauses in one review are averaged; >= ' + R.settings.neutralBand + ' counts as positive, <= -' + R.settings.neutralBand + ' as negative, otherwise neutral. One judgment per review per attribute.', { size: 9.5 });
    para('4. Score = 1 + 4 x (P + 1) / (P + N + 2), where P and N are the positive and negative reviews. This is the Laplace rule of succession mapped to 1-5: 3 means balanced or no evidence, and small samples are pulled toward 3. The 80% interval is from Beta(P+1, N+1).', { size: 9.5, bold: true });
    var ex = null; stats.some(function (s) { return comps.some(function (c) { var b = s.by[c.id]; if (b.n >= 20) { ex = { s: s, c: c, b: b }; return true; } return false; }); });
    if (ex) para('Worked example: ' + ex.c.name + ' on ' + ex.s.name.toLowerCase() + ': ' + ex.b.P + ' positive, ' + ex.b.N + ' negative (' + ex.b.U + ' neutral). Score = 1 + 4 x ' + (ex.b.P + 1) + '/' + (ex.b.P + ex.b.N + 2) + ' = ' + f2(ex.b.score) + '; 80% interval ' + f2(ex.b.lo) + ' to ' + f2(ex.b.hi) + '.', { size: 9.5 });
    para('5. Importance = the share of each brand\'s reviews that mention the attribute, averaged across brands with 30+ reviews so each counts equally (smaller samples are too noisy to set importance).', { size: 9.5 });
    para('6. Tie: at least 3 brands with ' + R.settings.minEvidence + '+ opinionated reviews, all within ' + R.settings.commodSpread + ' points, raised by ' + pct(R.settings.minImportance) + '+ of reviewers, and not a gap. Gap: even the best of those brands is below the industry bar (' + f2(R.gapBar) + (R.settings.gapRule === 'absolute' ? ', fixed' : ', the median of all well-evidenced scores on the canvas') + '), and at least median importance (' + pct(R.medianImportance) + '). Each call is re-run under 9 combinations of thresholds (spread +/-0.1 or bar +/-0.2, and minimum evidence 5/10/20); "holds in" counts the combinations where it survives.', { size: 9.5 });
    para('Why a relative gap bar: reviews skew positive (most are 4-5 stars), so a fixed bar like 3.0 almost never fires. "Nobody scores well" is judged against what scoring well means in this industry.', { size: 9.5, color: PAL.muted });

    /* ---- attributes and evidence ---- */
    newPage('portrait');
    h1('The ' + R.stats.length + ' attributes, and the data behind each');
    para('Attributes are mined from customer language, not assumed: noun phrases customers use most often (Hu & Liu, 2004) were grouped into attributes, each defined by the customer words below. Coverage: ' + pct(R.summary.coverage) + ' of reviews mention at least one attribute.', { size: 9.5, color: PAL.muted });
    var log = P.attributeLog[P.attributeLog.length - 1]; if (log) para('Attribute log: ' + log.by + ', ' + log.at + '. ' + log.note, { size: 8.5, color: PAL.muted });
    stats.forEach(function (s, idx) {
      var a = P.attributes.filter(function (x) { return x.id === s.id; })[0] || {};
      ensure(120); h2((idx + 1) + '. ' + s.name);
      para(s.definition || '', { size: 9.5, italic: true, after: 2 });
      para('Raised by ' + pct(s.importance) + ' of a typical brand\'s reviewers; ' + s.mentions + ' reviews in all. Customer words (reviews matched): ' + s.keywordHits.map(function (k) { return k.kw + ' ' + k.n; }).join(', ') + '.', { size: 9, after: 2 });
      if (a.minedFrom && a.minedFrom.length) para('Grouped from mined terms: ' + a.minedFrom.join(', ') + '.', { size: 9, color: PAL.muted, after: 4 });
      var rows = [];
      comps.forEach(function (c) { var b = s.by[c.id]; var q1 = b.pos[0], q2 = b.neg[0]; rows.push([c.name, (b.n ? f2(b.score) : '-') + '\n' + b.P + '+ ' + b.N + '-' + (b.low ? ' (low)' : ''), q1 ? '"' + q1.text + '"' + (q1.rating ? ' (' + q1.rating + '*)' : '') : '-', q2 ? '"' + q2.text + '"' + (q2.rating ? ' (' + q2.rating + '*)' : '') : '-']); });
      table(['Brand', 'Score', 'Strongest positive mention', 'Strongest negative mention'], rows, { styles: { fontSize: 7.8, cellPadding: 3 }, columnStyles: { 0: { cellWidth: 70 }, 1: { cellWidth: 46, halign: 'center' } } });
    });

    /* ---- data, validation, settings ---- */
    newPage('portrait');
    h1('Data and validation');
    h2('Company and competitors');
    para(co + (m.offer ? ' sells ' + m.offer + '.' : '.') + (m.customer ? ' Target customer: ' + m.customer + '.' : ''), { size: 9.5 });
    table(['Competitor', 'Reviews', 'Why it is on the canvas'], P.competitors.map(function (c) { return [c.name, String(R.summary.byComp[c.id] || 0), c.why || '']; }), { columnStyles: { 0: { cellWidth: 90 }, 1: { cellWidth: 50, halign: 'right' } } });
    h2('Collection log');
    table(['Brand', 'Source', 'Method', 'Reviews', 'Dates', 'Sampling rule'], P.batches.map(function (b) { var c = P.competitors.filter(function (x) { return x.id === b.competitorId; })[0]; return [c ? c.name : b.competitorId, b.source + (b.dataset ? '\n' + b.dataset : '') + (b.voice === 'company' ? '\n(company voice, not scored)' : ''), b.method, String(b.count), b.dateRange ? b.dateRange.join(' to ') : (b.collectedAt || ''), b.rule || '']; }), { styles: { fontSize: 7.8, cellPadding: 3 }, columnStyles: { 3: { halign: 'right' } } });
    var v = R.validation, C = P.validation.claude || {}, rc = C.items ? root.BOE.raterCheck(P, C.items) : null;
    h2('Validation');
    table(['Check', 'Result'], [
      ['Review sentiment vs. star rating (1-2* and 4-5* reviews)', pct(v.reviewAccuracy) + ' agree (' + v.decisive + ' reviews); plain VADER without food-review additions: ' + pct(v.baseAccuracy)],
      ['4-5* reviews scored positive', pct(v.posRecall)], ['1-2* reviews scored negative', pct(v.negRecall) + ' (the weak spot: negative opinion is understated, for every brand alike)'],
      ['Rank correlation, review sentiment vs. stars (Spearman rho)', v.spearman == null ? '-' : v.spearman.toFixed(2)],
      ['Attribute mentions in 4-5* reviews scored positive', pct(v.mentionPosInHigh) + ' of ' + v.mentionHighN],
      ['Attribute mentions in 1-2* reviews scored negative', pct(v.mentionNegInLow) + ' of ' + v.mentionLowN + ' (low reviews often praise one thing and fault another)'],
      ['Blind second rater (clause level)', rc ? pct(rc.agreement) + ' exact agreement, kappa ' + rc.kappa.toFixed(2) + ' on ' + rc.n + ' mentions' + (rc.direction != null ? '; same direction in ' + pct(rc.direction) + ' of the ' + rc.directionN + ' where both see an opinion' : '') + '. Labels by ' + (C.by || 'Claude') + ', ' + (C.at || '') + '; most misses: ' + (rc.byClass || 'none') + '. ' + (C.variants ? 'Variants compared: ' + C.variants.map(function (v) { return v.name + ' ' + (+v.kappa).toFixed(2); }).join('; ') + '. ' : '') + (C.note || '') : 'Not run for this project'],
      ['Excess rule ("too small", "too sweet") applied', v.excessFired + ' clauses']], { columnStyles: { 0: { cellWidth: 230 } } });
    var pk = root.BOE.PACKS[R.settings.supplementPack] || root.BOE.PACKS.general;
    h3('Domain word additions to VADER (' + pk.label + (R.settings.useSupplement ? '' : ', switched off') + '); each value is borrowed from an existing VADER word');
    var sup = root.BOE.supplementList(R.settings);
    para(sup.map(function (x) { return x.w + ' ' + (+x.v).toFixed(2) + ' (' + x.a + (x.added ? ', analyst-added' : '') + ')'; }).join('; ') + '; too/overly + word, and "wish it had...", ' + (+R.settings.excessValence).toFixed(2) + ' ("not good").', { size: 8.5 });
    h3('Settings used');
    table(['Setting', 'Value', 'Reason'], [
      ['Minimum opinionated reviews', String(R.settings.minEvidence), root.BOE.DEFAULT_NOTES.minEvidence], ['Tie: maximum spread', String(R.settings.commodSpread), root.BOE.DEFAULT_NOTES.commodSpread],
      ['Gap bar', R.settings.gapRule === 'absolute' ? 'absolute ' + R.settings.gapMax : 'relative, ' + f2(R.gapBar), root.BOE.DEFAULT_NOTES.gapRule], ['Minimum importance', pct(R.settings.minImportance), root.BOE.DEFAULT_NOTES.minImportance],
      ['Neutral band', '+/-' + R.settings.neutralBand, root.BOE.DEFAULT_NOTES.neutralBand]], { styles: { fontSize: 7.8 }, columnStyles: { 0: { cellWidth: 110 }, 1: { cellWidth: 70 } } });

    /* ---- method & limitations ---- */
    newPage('portrait');
    h1('Method and limitations');
    var ds = root.BOEDATA ? root.BOEDATA(P) : [];
    para('Data. ' + (ds.length ? ds.map(function (g) { return g.label + ': ' + g.n + ' reviews of ' + g.brands.join(', ') + (g.from ? ', ' + g.from + ' to ' + g.to : '') + '. Rule: ' + (g.rules.join(' / ') || 'not recorded') + '.'; }).join(' ') : 'No reviews.') + ' Every batch carries its source and sampling rule. Company-voice text is never scored.', { size: 9.5 });
    para('Attributes. Candidates are the noun phrases customers use most, kept if they appear for 2+ brands and ranked by how often they sit in a clause carrying sentiment (Hu & Liu, 2004). Grouping candidates into attributes is the one judgment step (Claude proposes, or the analyst starts from the top terms and merges); the grouping is then locked as keyword lists, so every count is reproducible.', { size: 9.5 });
    para('Sentiment. Clause-level VADER, a lexicon-and-rules model validated on social media and product reviews. The tool\'s JavaScript port reproduces the reference Python package to four decimals. Domain words borrow values from existing VADER words.', { size: 9.5 });
    para('Recommendation. Eliminate, Reduce, Raise and Create follow fixed rules from the calls; Create comes from wish statements ("I wish...", "would be nice if...") no attribute covers. The target curve is a statement of intent, not a measurement.', { size: 9.5 });
    h3('Limitations for this analysis');
    root.BOE.limitations(P, R).forEach(function (t) { bullet(t, { size: 9.5 }); });
    h3('Sources');
    (P.batches.some(function (b) { return /Amazon Reviews 2023/.test(b.dataset || ''); }) ? ['Hou, Y., Li, J., He, Z., Yan, A., Chen, X. & McAuley, J. (2024). Bridging Language and Items for Retrieval and Recommendation (Amazon Reviews 2023). McAuley Lab, UC San Diego. https://amazon-reviews-2023.github.io/'] : []).concat([
     'Hutto, C. J. & Gilbert, E. (2014). VADER: A Parsimonious Rule-based Model for Sentiment Analysis of Social Media Text. ICWSM.',
     'Hu, M. & Liu, B. (2004). Mining and Summarizing Customer Reviews. Proceedings of KDD.',
     'Kim, W. C. & Mauborgne, R. (2005). Blue Ocean Strategy. Harvard Business School Press.']).forEach(function (t) { bullet(t, { size: 8.5 }); });
    footer();
    return doc.output('blob');
  }
  root.BOEREPORT = { build: build };
})(typeof window !== 'undefined' ? window : globalThis);
