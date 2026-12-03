/* Blue Ocean Attribute Extractor: analysis engine.
   Pure functions, no DOM. Every number on the page and in the PDF comes from here.
   Method references: Hu & Liu (2004) frequent opinion-bearing noun phrases as aspect candidates;
   VADER (Hutto & Gilbert, 2014) for clause sentiment; Laplace rule of succession / Beta(1,1)
   posterior for scores. */
(function (root) {
  'use strict';
  var VADER = root.VADER || (typeof require === 'function' ? require('./vader.js') : null);

  /* ---------- defaults (each one is explained in DEFAULT_NOTES) ---------- */
  var DEFAULTS = {
    minEvidence: 10, commodSpread: 0.5, gapRule: 'relative', gapMax: 3.5, minImportance: 0.05,
    categoryDfMax: 0.5, candidateMinDf: 5, candidateMinComps: 2, maxCandidates: 80,
    neutralBand: 0.05, extraStop: [], useSupplement: true, excessValence: -1.41, maskAspect: true,
    supplementPack: 'general', supplementExtra: [], supplementRemoved: []
  };
  /* Domain word packs: words VADER has no entry for that carry clear sentiment in reviews of a given kind.
     No value is typed in: each word names a VADER word ("a") and takes its valence at run time
     (mirror: the opposite of that word; ex: the excess rule's value, "not good" = 1.9 x -0.74). */
  var GENERAL = [
    { w: 'overpriced', a: 'not good', ex: 1 }, { w: 'pricey', a: 'costly' }, { w: 'expensive', a: 'costly' }, { w: 'affordable', a: 'bargain' },
    { w: 'flimsy', a: 'faulty' }, { w: 'unreliable', a: 'faulty' }, { w: 'sturdy', a: 'solid' }, { w: 'durable', a: 'solid' }, { w: 'leaky', a: 'leak' },
    { w: 'overrated', a: 'disappointing' }, { w: 'underwhelming', a: 'disappointing' }, { w: 'hassle', a: 'annoying' },
    { w: 'unhelpful', a: 'helpful', mirror: 1 }, { w: 'convenient', a: 'inconvenient', mirror: 1 }, { w: 'straightforward', a: 'easy' }, { w: 'intuitive', a: 'easy' }];
  var PACKS = {
    none: { label: 'None (plain VADER)', words: [] },
    general: { label: 'General product and service reviews', words: GENERAL },
    food: { label: 'Food & drink', words: GENERAL.concat([
      { w: 'bland', a: 'dull' }, { w: 'flavorless', a: 'dull' }, { w: 'tasteless', a: 'dull' }, { w: 'stale', a: 'fresh', mirror: 1 }, { w: 'soggy', a: 'fresh', mirror: 1 },
      { w: 'tasty', a: 'yummy' }, { w: 'flavorful', a: 'yummy' }, { w: 'delish', a: 'yummy' }, { w: 'artificial', a: 'fake' }, { w: 'overpowering', a: 'harsh' },
      { w: 'clumpy', a: 'messy' }, { w: 'clumped', a: 'messy' }, { w: 'clumps', a: 'messy' }, { w: 'greasy', a: 'messy' }]) },
    software: { label: 'Software & apps', words: GENERAL.concat([
      { w: 'buggy', a: 'faulty' }, { w: 'glitchy', a: 'faulty' }, { w: 'crashes', a: 'crash' }, { w: 'crashed', a: 'crash' }, { w: 'crashing', a: 'crash' },
      { w: 'laggy', a: 'sluggish' }, { w: 'slow', a: 'delayed' }, { w: 'unresponsive', a: 'responsive', mirror: 1 }, { w: 'clunky', a: 'messy' },
      { w: 'seamless', a: 'easy' }, { w: 'seamlessly', a: 'easy' }, { w: 'user-friendly', a: 'friendly' }, { w: 'outdated', a: 'obsolete' }]) },
    services: { label: 'Services & hospitality', words: GENERAL.concat([
      { w: 'attentive', a: 'helpful' }, { w: 'knowledgeable', a: 'helpful' }, { w: 'spotless', a: 'dirty', mirror: 1 }, { w: 'filthy', a: 'dirty' },
      { w: 'cramped', a: 'uncomfortable' }, { w: 'comfy', a: 'comfortable' }, { w: 'cozy', a: 'comfortable' }, { w: 'dismissive', a: 'rude' }, { w: 'late', a: 'delayed' }]) }
  };
  function anchorValue(x, st) {
    if (x.ex) return +st.excessValence;
    var v = VADER.lexicon[String(x.a).toLowerCase()]; if (v == null) return null;
    return x.mirror ? -v : v;
  }
  /* the effective list: pack + analyst additions - analyst removals, each with its value and where it came from */
  function supplementList(st) {
    st = Object.assign({}, DEFAULTS, st || {});
    var pack = PACKS[st.supplementPack] || PACKS.general, removed = {}; (st.supplementRemoved || []).forEach(function (w) { removed[String(w).toLowerCase()] = 1; });
    var seen = {}, out = [];
    pack.words.concat((st.supplementExtra || []).map(function (x) { return Object.assign({ added: 1 }, x); })).forEach(function (x) {
      var w = String(x.w).toLowerCase(); if (!w || removed[w]) return;
      var v = anchorValue(x, st); if (v == null) return;
      if (seen[w] != null) out.splice(seen[w], 1);
      seen[w] = out.length; out.push({ w: w, v: v, a: x.ex ? '"not good" (excess rule)' : (x.mirror ? 'opposite of ' : '') + x.a, added: !!x.added });
    });
    return out;
  }
  function supplementLex(st) {
    if (!st.useSupplement) return null;
    var list = supplementList(st), key = JSON.stringify(list);
    if (supplementLex.k !== key) { var o = {}; list.forEach(function (x) { o[x.w] = x.v; }); supplementLex.k = key; supplementLex.o = o; }
    return supplementLex.o;
  }
  function vaderOpts(st, mask) { return { lex: supplementLex(st), excess: st.useSupplement ? st.excessValence : 0, wish: st.useSupplement ? st.excessValence : 0, mask: mask || null }; }
  var DEFAULT_NOTES = {
    minEvidence: 'Fewer than 10 opinionated reviews (positive + negative) and the 80% interval is wider than about ±0.8 points, so the score is shown but flagged and left out of the commoditized/gap calls.',
    commodSpread: 'Half a point on a 1–5 scale is about the width of one score\'s own 80% interval at 30 reviews; inside that, the brands cannot be told apart.',
    gapRule: 'Reviews skew positive (most are 4–5 stars), so a fixed bar like 3.0 or 3.5 almost never fires. "Nobody scores well" is judged against this industry: the gap bar is the median of all well-evidenced scores on the canvas, so an attribute is a gap when even its best brand is below the industry\'s typical score. The robustness check moves the bar ±0.2.',
    gapMax: 'Only used when the gap rule is set to absolute: 3.5 means no brand gets more than 62.5% of opinionated mentions positive.',
    minImportance: 'An attribute mentioned in under 5% of a typical brand\'s reviews is too rare to build a strategy on.',
    categoryDfMax: 'A term in more than half of all reviews names the category (e.g. "salt"), not an attribute.',
    neutralBand: 'VADER\'s published thresholds: compound ≥ 0.05 is positive, ≤ −0.05 negative, otherwise neutral.',
    supplementPack: 'Words VADER has no entry for but that carry clear sentiment in this kind of review. Each borrows the value of an existing VADER word; none is typed in.',
    excessValence: '"Too small", "overly sweet": VADER scores these 0. The rule scores "too/overly + a word with no sentiment of its own" like VADER scores "not good": 1.9 × −0.74 = −1.41. The same value replaces VADER\'s +1.7 for "wish" in "I wish it had…", which states an unmet want, not praise.',
    maskAspect: 'When a clause is scored for an attribute, the attribute\'s own nouns carry no sentiment (VADER rates "gift" +1.9, which would make every gift mention positive). Its evaluative words ("expensive", "strong") still count.'
  };

  var STOP = ('a about above after again against all almost also am an and any are aren as at be because been before being below between both but by can cannot could did do does doing done down during each either else even ever every few for from further get gets got had has have having he her here hers herself him himself his how i if in into is it its itself just let lets like made make makes many may me might mine more most much must my myself neither no nor not now of off often on once one only or other others our ours ourselves out over own per put quite rather really said same say see seem seems she should since so some something still such than that the their theirs them themselves then there these they thing things this those though through thus to too under until up upon us use used uses using very via was we well were what whatever when where whether which while who whom whose why will with within without would yet you your yours yourself yourselves ' +
    'bought buy buying purchase purchased order ordered ordering item items product products amazon star stars review reviews time times way lot lots bit try tried trying thing stuff kind sort day days week weeks month months year years go going went come came comes take took give gave keep kept need needs want wanted look looks looked feel felt think thought know knew find found sure definitely recommend recommended highly absolutely totally pretty im ive dont didnt doesnt isnt wasnt cant wont ill id youre theyre thats theres its whats lol oh ok okay yes yeah wow i\'m i\'ve i\'ll i\'d it\'s don\'t didn\'t doesn\'t isn\'t wasn\'t can\'t won\'t that\'s there\'s they\'re you\'re we\'re everything anything everyone anyone something someone nothing goes go gets getting bit lot ').split(/\s+/);
  var STOPSET = {}; STOP.forEach(function (w) { if (w) STOPSET[w] = 1; });

  /* ---------- Porter (1980) stemmer, used only to match word variants ---------- */
  var step2 = { ational: 'ate', tional: 'tion', enci: 'ence', anci: 'ance', izer: 'ize', bli: 'ble', alli: 'al', entli: 'ent', eli: 'e', ousli: 'ous', ization: 'ize', ation: 'ate', ator: 'ate', alism: 'al', iveness: 'ive', fulness: 'ful', ousness: 'ous', aliti: 'al', iviti: 'ive', biliti: 'ble', logi: 'log' };
  var step3 = { icate: 'ic', ative: '', alize: 'al', iciti: 'ic', ical: 'ic', ful: '', ness: '' };
  var c = '[^aeiou]', v = '[aeiouy]', C = c + '[^aeiouy]*', V = v + '[aeiou]*';
  var mgr0 = new RegExp('^(' + C + ')?' + V + C), meq1 = new RegExp('^(' + C + ')?' + V + C + '(' + V + ')?$'),
    mgr1 = new RegExp('^(' + C + ')?' + V + C + V + C), sv = new RegExp('^(' + C + ')?' + v),
    cvc = new RegExp('^' + C + v + '[^aeiouwxy]$');
  var stemCache = {};
  function stem(w) {
    if (stemCache[w]) return stemCache[w];
    var o = w, fp, st;
    if (w.length < 3) return (stemCache[o] = w);
    var y = w[0] === 'y'; if (y) w = 'Y' + w.slice(1);
    if (/^(.+?)(ss|i)es$/.test(w)) w = w.replace(/^(.+?)(ss|i)es$/, '$1$2');
    else if (/^(.+?)([^s])s$/.test(w)) w = w.replace(/^(.+?)([^s])s$/, '$1$2');
    if ((fp = /^(.+?)eed$/.exec(w))) { if (mgr0.test(fp[1])) w = w.slice(0, -1); }
    else if ((fp = /^(.+?)(ed|ing)$/.exec(w))) {
      st = fp[1];
      if (sv.test(st)) {
        w = st;
        if (/(at|bl|iz)$/.test(w)) w += 'e';
        else if (/([^aeiouylsz])\1$/.test(w)) w = w.slice(0, -1);
        else if (cvc.test(w)) w += 'e';
      }
    }
    if ((fp = /^(.+?)y$/.exec(w)) && sv.test(fp[1])) w = fp[1] + 'i';
    if ((fp = /^(.+?)(ational|tional|enci|anci|izer|bli|alli|entli|eli|ousli|ization|ation|ator|alism|iveness|fulness|ousness|aliti|iviti|biliti|logi)$/.exec(w)) && mgr0.test(fp[1])) w = fp[1] + step2[fp[2]];
    if ((fp = /^(.+?)(icate|ative|alize|iciti|ical|ful|ness)$/.exec(w)) && mgr0.test(fp[1])) w = fp[1] + step3[fp[2]];
    if ((fp = /^(.+?)(al|ance|ence|er|ic|able|ible|ant|ement|ment|ent|ou|ism|ate|iti|ous|ive|ize)$/.exec(w))) { if (mgr1.test(fp[1])) w = fp[1]; }
    else if ((fp = /^(.+?)(s|t)(ion)$/.exec(w))) { st = fp[1] + fp[2]; if (mgr1.test(st)) w = st; }
    if ((fp = /^(.+?)e$/.exec(w))) { st = fp[1]; if (mgr1.test(st) || (meq1.test(st) && !cvc.test(st))) w = st; }
    if (/ll$/.test(w) && mgr1.test(w)) w = w.slice(0, -1);
    if (y) w = 'y' + w.slice(1);
    return (stemCache[o] = w);
  }

  /* ---------- text handling ---------- */
  function clean(t) { return String(t == null ? '' : t).replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim(); }
  function sentences(t) {
    var out = [];
    String(t == null ? '' : t).split(/\s*(?:\r?\n|<br\s*\/?>)+\s*/i).forEach(function (line) {
      clean(line).split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])|(?<=[.!?]{2,})\s+/).forEach(function (s) { s = s.trim(); if (s.length > 1) out.push(s); });
    });
    return out;
  }
  var CLAUSE_SPLIT = /\s*(?:;|—|–|\s-\s|\b(?:but|however|although|though|whereas|except that)\b)\s*/i;
  function clauses(sentence) { return sentence.split(CLAUSE_SPLIT).map(function (s) { return s.trim(); }).filter(function (s) { return /[a-z]/i.test(s); }); }
  function tokens(t) { return (t.toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) || []).map(function (w) { return w.replace(/'s$/, ''); }); }

  /* Prepare docs once: sentences -> clauses -> tokens, stems, VADER compound per clause and per review. */
  function prepare(docs, settings) {
    var st = Object.assign({}, DEFAULTS, settings || {}), vo = vaderOpts(st), fired = 0;
    vo.onExcess = function () { fired++; };
    var out = docs.map(function (d) {
      var body = (d.title && !/^(one|two|three|four|five) stars?$/i.test(d.title.trim()) ? d.title.replace(/[.!?]*$/, '.') + '\n' : '') + (d.text || '');
      var ss = sentences(body);
      var cl = [];
      ss.forEach(function (s, si) {
        clauses(s).forEach(function (c) {
          var tk = tokens(c);
          cl.push({ text: c, sent: si, tokens: tk, stems: tk.map(stem), compound: VADER.polarity(c, vo).compound });
        });
      });
      var full = clean(body);
      return { doc: d, sentences: ss, clauses: cl, compound: VADER.polarity(full, { lex: vo.lex, excess: vo.excess, wish: vo.wish }).compound, baseCompound: VADER.polarity(full).compound };
    });
    out.excessFired = fired;
    return out;
  }

  /* ---------- keyword matching ---------- */
  function compileKeyword(k) {
    k = String(k).toLowerCase().trim(); if (!k) return null;
    var wild = /\*$/.test(k); k = k.replace(/\*$/, '');
    var parts = tokens(k); if (!parts.length) return null;
    return { raw: k + (wild ? '*' : ''), wild: wild, parts: parts.map(function (p, i) { return (wild && i === parts.length - 1) ? p : stem(p); }) };
  }
  function matchAt(stems, toks, kw, i) {
    for (var j = 0; j < kw.parts.length; j++) {
      var s = stems[i + j]; if (s == null) return false;
      var last = j === kw.parts.length - 1;
      if (last && kw.wild) { if (toks[i + j].indexOf(kw.parts[j]) !== 0 && s.indexOf(kw.parts[j]) !== 0) return false; }
      else if (s !== kw.parts[j]) return false;
    }
    return true;
  }
  function clauseMatches(cl, kws) {
    for (var k = 0; k < kws.length; k++) for (var i = 0; i < cl.stems.length; i++) if (matchAt(cl.stems, cl.tokens, kws[k], i)) return kws[k].raw;
    return null;
  }

  /* ---------- statistics ---------- */
  function lgamma(x) {
    var g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    var y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); var s = 1.000000000190015;
    for (var j = 0; j < 6; j++) s += g[j] / ++y;
    return -t + Math.log(2.5066282746310005 * s / x);
  }
  function betacf(a, b, x) {
    var qab = a + b, qap = a + 1, qam = a - 1, c1 = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; var h = d;
    for (var m = 1; m <= 200; m++) {
      var m2 = 2 * m, aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c1 = 1 + aa / c1; if (Math.abs(c1) < 1e-30) c1 = 1e-30; d = 1 / d; h *= d * c1;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c1 = 1 + aa / c1; if (Math.abs(c1) < 1e-30) c1 = 1e-30; d = 1 / d;
      var del = d * c1; h *= del; if (Math.abs(del - 1) < 3e-12) break;
    }
    return h;
  }
  function ibeta(x, a, b) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    var bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  function betaQuantile(p, a, b) { var lo = 0, hi = 1; for (var i = 0; i < 60; i++) { var m = (lo + hi) / 2; if (ibeta(m, a, b) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
  function scoreCell(P, N) {
    var n = P + N;
    return { score: 1 + 4 * (P + 1) / (n + 2), lo: 1 + 4 * betaQuantile(0.1, P + 1, N + 1), hi: 1 + 4 * betaQuantile(0.9, P + 1, N + 1) };
  }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
  function ranks(a) { var idx = a.map(function (v, i) { return [v, i]; }).sort(function (x, y) { return x[0] - y[0]; }), r = new Array(a.length); for (var i = 0; i < idx.length;) { var j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (var k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; }
  function pearson(x, y) { var mx = mean(x), my = mean(y), sxy = 0, sx = 0, sy = 0; for (var i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sx += (x[i] - mx) * (x[i] - mx); sy += (y[i] - my) * (y[i] - my); } return sx && sy ? sxy / Math.sqrt(sx * sy) : 0; }
  function spearman(x, y) { return pearson(ranks(x), ranks(y)); }
  function cohenKappa(a, b, cats) {
    var n = a.length; if (!n) return null; var agree = 0, pa = {}, pb = {};
    cats.forEach(function (c) { pa[c] = 0; pb[c] = 0; });
    for (var i = 0; i < n; i++) { if (a[i] === b[i]) agree++; pa[a[i]] = (pa[a[i]] || 0) + 1; pb[b[i]] = (pb[b[i]] || 0) + 1; }
    var po = agree / n, pe = 0; cats.forEach(function (c) { pe += (pa[c] / n) * (pb[c] / n); });
    return { n: n, agreement: po, kappa: pe === 1 ? 1 : (po - pe) / (1 - pe) };
  }
  function label(compound, band) { return compound >= band ? 'pos' : compound <= -band ? 'neg' : 'neu'; }

  /* ---------- helpers on the project ---------- */
  function brandWords(project) {
    var set = {};
    (project.competitors || []).forEach(function (c) { [c.name].concat(c.aliases || []).forEach(function (n) { tokens(n).forEach(function (t) { if (t.length > 2) set[t] = 1; }); }); });
    tokens(project.meta && project.meta.company || '').forEach(function (t) { if (t.length > 2) set[t] = 1; });
    return set;
  }
  function customerDocs(prepared) { return prepared.filter(function (p) { return p.doc.voice !== 'company'; }); }

  /* Mute only the attribute's aspect nouns (keywords that were mined as candidate noun terms, e.g. "gift", "value"),
     never its evaluative words ("expensive", "strong", "worth"), which carry the opinion itself. */
  function maskFor(project, kws, st) {
    if (!st.maskAspect) return null;
    var nouns = {}; ((project.candidates && project.candidates.candidates) || []).forEach(function (c) { if (c.key.indexOf(' ') < 0) nouns[c.key] = 1; });
    var m = {}; kws.forEach(function (k) { if (k.parts.length === 1 && !k.wild && nouns[k.parts[0]]) m[k.parts[0]] = 1; if (k.parts.length === 1 && k.wild && nouns[stem(k.parts[0])]) m['*' + k.parts[0]] = 1; });
    var keys = Object.keys(m); if (!keys.length) return null;
    return function (w) { var sw = stem(w); if (m[sw]) return true; for (var i = 0; i < keys.length; i++) if (keys[i][0] === '*' && w.indexOf(keys[i].slice(1)) === 0 && nouns[sw]) return true; return false; };
  }

  /* ---------- candidate mining (Hu & Liu style) ---------- */
  function nounPhrases(text, nlp) {
    if (nlp) {
      try {
        return nlp(text).match('#Noun+').out('array').map(function (s) { return s.toLowerCase().replace(/[^a-z0-9' -]/g, '').trim(); });
      } catch (e) { /* fall through */ }
    }
    return null;
  }
  function mineCandidates(project, prepared, opts) {
    opts = opts || {}; var st = Object.assign({}, DEFAULTS, project.settings || {}); var nlp = opts.nlp;
    var cust = customerDocs(prepared), N = cust.length; if (!N) return { candidates: [], category: [], method: 'none', N: 0 };
    var brands = brandWords(project), extra = {}; (st.extraStop || []).forEach(function (w) { extra[String(w).toLowerCase()] = 1; });
    var terms = {}; var method = nlp ? 'pos' : 'tokens'; var sup = supplementLex(st);
    function op(w) { return VADER.isOpinionWord(w, sup); }
    /* With part-of-speech tags, a noun is kept unless it is a strong opinion word (|valence| >= 2, e.g. "love", "favorite"),
       so aspect nouns VADER happens to score mildly ("gift" 1.9, "value" 1.4) are not lost. */
    function strongOp(w) { var v = sup && sup[w] != null ? sup[w] : (VADER.lexicon[w] || 0); return Math.abs(v) >= 2; }
    function bad(w) { return STOPSET[w] || brands[w] || extra[w] || w.length < 3 || /^\d+$/.test(w); }
    cust.forEach(function (p, di) {
      var seen = {};
      p.clauses.forEach(function (cl) {
        var phrases = nounPhrases(cl.text, nlp), grams = [];
        if (phrases) {
          phrases.forEach(function (ph) {
            var tk = tokens(ph).filter(function (w) { return !bad(w) && !strongOp(w); });
            if (!tk.length) return;
            if (tk.length > 2) tk = tk.slice(-2);
            tk.forEach(function (w) { grams.push([w]); });
            if (tk.length === 2) grams.push(tk);
          });
        } else {
          var tk = cl.tokens;
          for (var i = 0; i < tk.length; i++) {
            if (bad(tk[i]) || op(tk[i])) continue;
            grams.push([tk[i]]);
            if (i + 1 < tk.length && !bad(tk[i + 1]) && !op(tk[i + 1])) grams.push([tk[i], tk[i + 1]]);
          }
        }
        var opinion = cl.compound !== 0 || cl.tokens.some(op);
        grams.forEach(function (g) {
          var key = g.map(stem).join(' ');
          var t = terms[key] || (terms[key] = { key: key, surface: {}, df: 0, occ: 0, opin: 0, comps: {}, ex: [] });
          var sf = g.join(' '); t.surface[sf] = (t.surface[sf] || 0) + 1;
          t.occ++; if (opinion) t.opin++;
          if (!seen[key]) { seen[key] = 1; t.df++; t.comps[p.doc.competitorId] = (t.comps[p.doc.competitorId] || 0) + 1; if (t.ex.length < 3 && cl.text.length < 220) t.ex.push(cl.text); }
        });
      });
    });
    var minDf = Math.max(st.candidateMinDf, Math.ceil(N * 0.005)), category = [], out = [];
    Object.keys(terms).forEach(function (k) {
      var t = terms[k]; t.term = Object.keys(t.surface).sort(function (a, b) { return t.surface[b] - t.surface[a]; })[0];
      t.share = t.df / N; t.compCount = Object.keys(t.comps).length; t.opinionRate = t.occ ? t.opin / t.occ : 0;
      if (t.share > st.categoryDfMax) { category.push({ term: t.term, share: t.share }); return; }
      if (t.df < minDf || t.compCount < st.candidateMinComps) return;
      t.rank = t.df * (0.5 + t.opinionRate);
      out.push(t);
    });
    out.sort(function (a, b) { return b.rank - a.rank; });
    return {
      N: N, method: method, minDf: minDf, category: category.sort(function (a, b) { return b.share - a.share; }),
      candidates: out.slice(0, st.maxCandidates).map(function (t) {
        return { term: t.term, key: t.key, df: t.df, share: t.share, comps: t.comps, compCount: t.compCount, opinionRate: t.opinionRate, examples: t.ex };
      })
    };
  }

  /* ---------- main analysis ---------- */
  var WISH = /\b(i wish|wish (?:it|they|there|the)|would be (?:nice|great|better)|i(?:'d| would) (?:love|like) (?:to see|it if|a|an|more)|if only|should (?:come|have|offer|make|be)|they need to|needs? (?:a|an|more|to be)|please make|hope (?:they|it)|missing|lacks?|lacking|doesn'?t come with|didn'?t come with|no (?:option|way to)|would (?:buy|order) (?:again )?if)\b/i;

  function analyze(project, prepared, opts) {
    opts = opts || {};
    var st = Object.assign({}, DEFAULTS, project.settings || {});
    var comps = project.competitors || [];
    var cust = customerDocs(prepared), company = prepared.filter(function (p) { return p.doc.voice === 'company'; });
    var attrs = (project.attributes || []).map(function (a) {
      var kws = (a.keywords || []).map(compileKeyword).filter(Boolean);
      return Object.assign({}, a, { kws: kws, vo: vaderOpts(st, maskFor(project, kws, st)) });
    });
    var reviewsBy = {}; comps.forEach(function (c) { reviewsBy[c.id] = 0; });
    cust.forEach(function (p) { if (reviewsBy[p.doc.competitorId] != null) reviewsBy[p.doc.competitorId]++; });

    /* mentions: one judgment per review per attribute (mean of its clause compounds) */
    var cell = {}, quotes = {}, anyMention = 0, kwHits = {};
    attrs.forEach(function (a) { cell[a.id] = {}; quotes[a.id] = {}; kwHits[a.id] = {}; comps.forEach(function (c) { cell[a.id][c.id] = { P: 0, N: 0, U: 0 }; quotes[a.id][c.id] = []; }); });
    var mentionRows = [];
    cust.forEach(function (p) {
      var hitAny = false, cid = p.doc.competitorId; if (reviewsBy[cid] == null) return;
      attrs.forEach(function (a) {
        var comp = [], best = null;
        p.clauses.forEach(function (cl) {
          var k = clauseMatches(cl, a.kws); if (!k) return;
          var cc = a.vo.mask ? VADER.polarity(cl.text, a.vo).compound : cl.compound;
          comp.push(cc); kwHits[a.id][k] = (kwHits[a.id][k] || 0) + 1;
          quotes[a.id][cid].push({ text: cl.text, compound: cc, rating: p.doc.rating, source: p.doc.source, docId: p.doc.id });
        });
        if (!comp.length) return;
        hitAny = true;
        var m = mean(comp), lb = label(m, st.neutralBand);
        cell[a.id][cid][lb === 'pos' ? 'P' : lb === 'neg' ? 'N' : 'U']++;
        mentionRows.push({ docId: p.doc.id, attrId: a.id, competitorId: cid, compound: m, label: lb, rating: p.doc.rating });
      });
      if (hitAny) anyMention++;
    });

    /* company-voice claims */
    var claims = {};
    attrs.forEach(function (a) { claims[a.id] = {}; comps.forEach(function (c) { claims[a.id][c.id] = 0; }); });
    company.forEach(function (p) { attrs.forEach(function (a) { p.clauses.forEach(function (cl) { if (clauseMatches(cl, a.kws) && claims[a.id][p.doc.competitorId] != null) claims[a.id][p.doc.competitorId]++; }); }); });

    /* importance uses brands with 30+ reviews (all brands if none reach 30): a 3-review brand would swing the average */
    var minImpN = comps.some(function (c) { return (reviewsBy[c.id] || 0) >= 30; }) ? 30 : 1;
    var stats = attrs.map(function (a) {
      var by = {}, shares = [], scores = [];
      comps.forEach(function (c) {
        var x = cell[a.id][c.id], n = x.P + x.N, sc = scoreCell(x.P, x.N), tot = reviewsBy[c.id] || 0;
        var q = quotes[a.id][c.id].slice().sort(function (u, w) { return w.compound - u.compound; });
        by[c.id] = { P: x.P, N: x.N, U: x.U, n: n, mentions: x.P + x.N + x.U, score: sc.score, lo: sc.lo, hi: sc.hi, share: tot ? (x.P + x.N + x.U) / tot : 0, low: n < st.minEvidence, reviews: tot,
          pos: q.filter(function (z) { return z.compound >= st.neutralBand; }).slice(0, 2).map(trimQuote),
          neg: q.filter(function (z) { return z.compound <= -st.neutralBand; }).reverse().slice(0, 2).map(trimQuote), claims: claims[a.id][c.id] };
        if (tot >= minImpN) shares.push(by[c.id].share);
      });
      var ev = comps.filter(function (c) { return !by[c.id].low; });
      ev.forEach(function (c) { scores.push(by[c.id].score); });
      var mx = scores.length ? Math.max.apply(null, scores) : null, mn = scores.length ? Math.min.apply(null, scores) : null;
      var leader = null; ev.forEach(function (c) { if (by[c.id].score === mx) leader = c.id; });
      var topKw = Object.keys(kwHits[a.id]).sort(function (x, y) { return kwHits[a.id][y] - kwHits[a.id][x]; }).map(function (k) { return { kw: k, n: kwHits[a.id][k] }; });
      return { id: a.id, name: a.name, definition: a.definition, keywords: a.keywords, origin: a.origin, by: by, importance: mean(shares), evaluated: ev.length,
        spread: scores.length >= 2 ? mx - mn : null, max: mx, min: mn, leader: leader, industryMean: scores.length ? mean(scores) : null,
        mentions: comps.reduce(function (s, c) { return s + by[c.id].mentions; }, 0), keywordHits: topKw };
    });
    var medImp = median(stats.map(function (s) { return s.importance; }));
    var allCells = []; stats.forEach(function (s) { comps.forEach(function (c) { if (!s.by[c.id].low) allCells.push(s.by[c.id].score); }); });
    var benchmark = allCells.length ? median(allCells) : 3.5;
    var gapBar = st.gapRule === 'absolute' ? st.gapMax : benchmark;

    /* openings under a given threshold set */
    function evalAt(spread, gapMax, minEv) {
      var com = [], gap = [];
      stats.forEach(function (s) {
        var sc = comps.filter(function (c) { return s.by[c.id].n >= minEv; }).map(function (c) { return s.by[c.id].score; });
        if (sc.length < 3) return;
        var mx = Math.max.apply(null, sc), mn = Math.min.apply(null, sc);
        var isGap = mx <= gapMax && s.importance >= medImp;
        if (isGap) gap.push(s.id);
        else if (mx - mn <= spread && s.importance >= st.minImportance && mx > gapMax) com.push(s.id);
      });
      return { com: com, gap: gap };
    }
    var main = evalAt(st.commodSpread, gapBar, st.minEvidence);
    var spreads = [st.commodSpread - 0.1, st.commodSpread, st.commodSpread + 0.1], gaps = [gapBar - 0.2, gapBar, gapBar + 0.2], evs = [5, 10, 20];
    var comHold = {}, gapHold = {};
    spreads.forEach(function (sp) { evs.forEach(function (e) { evalAt(sp, gapBar, e).com.forEach(function (id) { comHold[id] = (comHold[id] || 0) + 1; }); }); });
    gaps.forEach(function (g) { evs.forEach(function (e) { evalAt(st.commodSpread, g, e).gap.forEach(function (id) { gapHold[id] = (gapHold[id] || 0) + 1; }); }); });
    var byId = {}; stats.forEach(function (s) { byId[s.id] = s; });
    /* commoditized: tightest spread first; gaps: largest opportunity first = importance x shortfall below the bar */
    function pack(ids, holds, kind) { return ids.map(function (id) { var s = byId[id]; return { id: id, name: s.name, holds: holds[id] || 0, of: 9, spread: s.spread, max: s.max, importance: s.importance, met: true, kind: kind, size: s.importance * Math.max(0, gapBar - s.max) }; }).sort(function (a, b) { return kind === 'com' ? a.spread - b.spread : b.size - a.size; }); }
    var commoditized = pack(main.com, comHold, 'com'), gapsOut = pack(main.gap, gapHold, 'gap');
    var eligible = stats.filter(function (s) { return s.evaluated >= 3; });
    if (!commoditized.length && eligible.length) {
      var c0 = eligible.filter(function (s) { return s.importance >= st.minImportance && !main.gap.includes(s.id) && s.max > gapBar; }).sort(function (a, b) { return a.spread - b.spread; })[0];
      if (c0) commoditized.push({ id: c0.id, name: c0.name, holds: comHold[c0.id] || 0, of: 9, spread: c0.spread, max: c0.max, importance: c0.importance, met: false, kind: 'com' });
    }
    if (!gapsOut.length && eligible.length) {
      var g0 = eligible.filter(function (s) { return s.importance >= medImp; }).sort(function (a, b) { return a.max - b.max; })[0];
      if (g0) gapsOut.push({ id: g0.id, name: g0.name, holds: gapHold[g0.id] || 0, of: 9, spread: g0.spread, max: g0.max, importance: g0.importance, met: false, kind: 'gap' });
    }

    /* unmet needs from wish language */
    var wishes = [], wishBy = {}, themes = {};
    cust.forEach(function (p) {
      p.sentences.forEach(function (s) {
        if (!WISH.test(s)) return;
        var tk = tokens(s), stm = tk.map(stem), pseudo = { tokens: tk, stems: stm };
        var covered = attrs.filter(function (a) { return clauseMatches(pseudo, a.kws); }).map(function (a) { return a.id; });
        covered.forEach(function (id) { wishBy[id] = (wishBy[id] || 0) + 1; });
        wishes.push({ text: s.length > 240 ? s.slice(0, 237) + '…' : s, competitorId: p.doc.competitorId, covered: covered, rating: p.doc.rating });
        if (!covered.length) {
          var brands = brandWords(project), seen = {};
          tk.forEach(function (w, i) { if (STOPSET[w] || brands[w] || w.length < 4 || VADER.isOpinionWord(w) || /^(wish|nice|would|should|missing|lack|lacks|lacking|hope|please|option|only|come|comes|make)$/.test(w)) return; var k = stm[i]; if (seen[k]) return; seen[k] = 1; var t = themes[k] || (themes[k] = { term: w, sf: {}, n: 0, ex: [] }); t.n++; t.sf[w] = (t.sf[w] || 0) + 1; t.term = Object.keys(t.sf).sort(function (a, b) { return t.sf[b] - t.sf[a]; })[0]; if (t.ex.length < 2) t.ex.push(s.length > 200 ? s.slice(0, 197) + '…' : s); });
        }
      });
    });
    /* watch list: weak scores that miss the gap rule only for lack of evidence or importance */
    var watch = stats.filter(function (s) { if (main.gap.indexOf(s.id) >= 0) return false; var sc = comps.filter(function (c) { return s.by[c.id].n >= 5; }).map(function (c) { return s.by[c.id].score; }); return sc.length >= 2 && Math.max.apply(null, sc) < gapBar; })
      .map(function (s) { return { id: s.id, name: s.name, importance: s.importance, evaluated: s.evaluated, best: Math.max.apply(null, comps.filter(function (c) { return s.by[c.id].n >= 5; }).map(function (c) { return s.by[c.id].score; })) }; });
    var themeList = Object.keys(themes).map(function (k) { return themes[k]; }).filter(function (t) { return t.n >= 3; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 8);

    /* validation against star ratings */
    var rated = cust.filter(function (p) { var r = +p.doc.rating; return r >= 1 && r <= 5; });
    var posStars = rated.filter(function (p) { return +p.doc.rating >= 4; }), negStars = rated.filter(function (p) { return +p.doc.rating <= 2; });
    var hitPos = posStars.filter(function (p) { return p.compound >= st.neutralBand; }).length, hitNeg = negStars.filter(function (p) { return p.compound <= -st.neutralBand; }).length;
    var neuPred = posStars.concat(negStars).filter(function (p) { return Math.abs(p.compound) < st.neutralBand; }).length;
    var decisive = posStars.length + negStars.length;
    var mRated = mentionRows.filter(function (m) { var r = +m.rating; return r >= 1 && r <= 5; });
    var mPos = mRated.filter(function (m) { return +m.rating >= 4; }), mNeg = mRated.filter(function (m) { return +m.rating <= 2; });
    var baseHit = posStars.filter(function (p) { return p.baseCompound >= st.neutralBand; }).length + negStars.filter(function (p) { return p.baseCompound <= -st.neutralBand; }).length;
    var validation = {
      rated: rated.length, decisive: decisive, baseAccuracy: decisive ? baseHit / decisive : null, excessFired: prepared.excessFired || 0,
      reviewAccuracy: decisive ? (hitPos + hitNeg) / decisive : null, posRecall: posStars.length ? hitPos / posStars.length : null, negRecall: negStars.length ? hitNeg / negStars.length : null, neutralShare: decisive ? neuPred / decisive : null,
      spearman: rated.length > 2 ? spearman(rated.map(function (p) { return p.compound; }), rated.map(function (p) { return +p.doc.rating; })) : null,
      mentionPosInHigh: mPos.length ? mPos.filter(function (m) { return m.label === 'pos'; }).length / mPos.length : null,
      mentionNegInLow: mNeg.length ? mNeg.filter(function (m) { return m.label === 'neg'; }).length / mNeg.length : null,
      mentionHighN: mPos.length, mentionLowN: mNeg.length,
      lowStarShare: rated.length ? negStars.length / rated.length : null
    };

    /* ERRC classification and target curve */
    var comSet = {}, gapSet = {}; commoditized.forEach(function (x) { if (x.met) comSet[x.id] = 1; }); gapsOut.forEach(function (x) { if (x.met) gapSet[x.id] = 1; });
    var q1 = (function () { var s = stats.map(function (x) { return x.importance; }).sort(function (a, b) { return a - b; }); return s.length ? s[Math.floor((s.length - 1) * 0.25)] : 0; })();
    var errc = stats.map(function (s) {
      var cls, why, target, im = s.industryMean == null ? 3 : s.industryMean, best = s.max == null ? 3 : s.max;
      if (gapSet[s.id]) { cls = 'raise'; why = 'Gap: ' + pct(s.importance) + ' of reviewers raise it (at or above the median attribute) and the best brand scores ' + f2(s.max) + ', below the industry bar of ' + f2(gapBar) + '.'; target = Math.min(5, Math.max(gapBar + 0.3, best + 0.4)); }
      else if (comSet[s.id] && s.importance < st.minImportance) { cls = 'eliminate'; why = 'Commoditized (spread ' + f2(s.spread) + ') and under ' + pct(st.minImportance) + ' of reviewers mention it.'; target = 1; }
      else if (comSet[s.id] && s.importance < medImp) { cls = 'reduce'; why = 'Commoditized (all brands within ' + f2(s.spread) + ') and below-median importance (' + pct(s.importance) + '): no brand wins here and few reviewers care.'; target = Math.max(1, im - 0.75); }
      else if (comSet[s.id]) { cls = 'match'; why = 'Commoditized (all brands within ' + f2(s.spread) + ') but important (' + pct(s.importance) + '): table stakes. Match it; it will not differentiate.'; target = im; }
      else if (s.evaluated >= 3 && s.importance >= medImp) { cls = 'raise'; why = 'Brands differ (spread ' + f2(s.spread) + ') on something reviewers care about (' + pct(s.importance) + '): reach the leader\'s level.'; target = Math.min(5, best); }
      else if (s.evaluated >= 3) { cls = 'match'; why = 'Brands differ (spread ' + f2(s.spread) + ') but few reviewers raise it (' + pct(s.importance) + '): hold at the industry average.'; target = im; }
      else { cls = 'match'; why = 'Only ' + s.evaluated + ' brand(s) have ' + st.minEvidence + '+ opinionated reviews here, too few to call. Not plotted as a target.'; target = null; }
      var o = project.overrides && project.overrides[s.id]; var overridden = !!(o && o !== cls);
      if (overridden) {
        why = 'Analyst override (the rule said ' + cls + '). ' + (project.overrideNotes && project.overrideNotes[s.id] || '');
        cls = o; target = cls === 'raise' ? Math.min(5, Math.max(gapBar + 0.3, best + 0.4)) : cls === 'reduce' ? Math.max(1, im - 0.75) : cls === 'eliminate' ? 1 : im;
      }
      return { id: s.id, name: s.name, cls: cls, why: why, target: target == null ? null : Math.max(1, Math.min(5, target)), overridden: overridden, wishes: wishBy[s.id] || 0 };
    });
    var creates = themeList.slice(0, 3).map(function (t) { return { term: t.term, n: t.n, ex: t.ex, target: 4.5 }; });

    var summary = {
      reviews: cust.length, companyDocs: company.length, competitors: comps.length, attributes: stats.length,
      coverage: cust.length ? anyMention / cust.length : 0, mentions: mentionRows.length, medianImportance: medImp,
      bySource: countBy(cust, function (p) { return p.doc.source || 'unknown'; }), byComp: reviewsBy,
      ratedShare: cust.length ? rated.length / cust.length : 0
    };
    var result = { settings: st, benchmark: benchmark, gapBar: gapBar, medianImportance: medImp, summary: summary, stats: stats, commoditized: commoditized, gaps: gapsOut, wishes: wishes, wishThemes: themeList,
      validation: validation, errc: errc, creates: creates, mentions: mentionRows, watch: watch };
    result.recommendation = recommend(project, result);
    result.headline = headline(result);
    return result;
  }
  function trimQuote(q) { var t = q.text.length > 200 ? q.text.slice(0, 197) + '…' : q.text; return { text: t, compound: q.compound, rating: q.rating, source: q.source }; }
  function countBy(a, f) { var o = {}; a.forEach(function (x) { var k = f(x); o[k] = (o[k] || 0) + 1; }); return o; }
  function pct(x) { return x == null ? 'n/a' : Math.round(x * 100) + '%'; }
  function f2(x) { return x == null ? 'n/a' : x.toFixed(2); }
  function list(a) { return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  function headline(r) {
    var c = r.commoditized[0], g = r.gaps[0];
    var gp = g ? (g.met ? 'nobody wins on ' + g.name.toLowerCase() : g.name.toLowerCase() + ' is the weakest spot') : '';
    var cp = c ? (c.met ? 'Everyone ties on ' + c.name.toLowerCase() : c.name + ' is the closest to a tie') : '';
    if (c && g) return cp + '; ' + gp;
    if (g) return gp.charAt(0).toUpperCase() + gp.slice(1);
    if (c) return cp;
    return 'Strategy canvas';
  }
  function recommend(project, r) {
    var co = (project.meta && project.meta.company) || 'Our company';
    var by = function (cls) { return r.errc.filter(function (e) { return e.cls === cls; }); };
    var raise = by('raise'), reduce = by('reduce'), elim = by('eliminate'), match = by('match');
    var S = {}; r.stats.forEach(function (s) { S[s.id] = s; });
    var g = r.gaps[0], c = r.commoditized[0], comMet = r.commoditized.filter(function (x) { return x.met; });
    var p1 = '';
    if (comMet.length >= Math.ceil(r.stats.length / 2)) p1 += 'This is a red ocean: on ' + comMet.length + ' of ' + r.stats.length + ' attributes the brands sit within ' + r.settings.commodSpread + ' points of each other, so ' + co + ' cannot win by being a slightly better version of what is already on the shelf. ';
    else if (c) p1 += 'On ' + c.name.toLowerCase() + ' the brands sit within ' + f2(c.spread) + ' points of each other' + (c.met ? '' : ' (the closest case; it misses the ' + r.settings.commodSpread + '-point rule)') + ', so matching them buys parity, not preference. ';
    if (g) p1 += 'The opening is ' + g.name.toLowerCase() + ': ' + pct(g.importance) + ' of a typical brand\'s reviewers bring it up, and the best brand scores ' + f2(g.max) + ' against an industry bar of ' + f2(r.gapBar) + (g.met ? '.' : ' (the closest case; no attribute fully meets the gap rule).');
    var acts = [];
    raise.forEach(function (e) { acts.push({ cls: 'raise', text: 'Raise ' + e.name.toLowerCase() + ' to ' + (e.target == null ? 'the leader' : e.target.toFixed(1)) + ' (best today: ' + f2(S[e.id].max) + ', ' + nameOf(project, S[e.id].leader) + ').' }); });
    r.creates.forEach(function (x) { acts.push({ cls: 'create', text: 'Create: "' + x.term + '" comes up in ' + x.n + ' wish statements that no attribute covers, e.g. "' + x.ex[0] + '"' }); });
    if (match.length) acts.push({ cls: 'match', text: 'Match the industry on ' + list(match.map(function (e) { return e.name.toLowerCase(); })) + '.' });
    if (reduce.length) acts.push({ cls: 'reduce', text: 'Do not spend to win on ' + list(reduce.map(function (e) { return e.name.toLowerCase() + ' (' + pct(S[e.id].importance) + ' of reviewers)'; })) + ': every brand scores about the same and few reviewers raise it.' });
    if (elim.length) acts.push({ cls: 'eliminate', text: 'Drop ' + list(elim.map(function (e) { return e.name.toLowerCase(); })) + ' from the offer: under ' + pct(r.settings.minImportance) + ' of reviewers mention it.' });
    (r.watch || []).forEach(function (w) { acts.push({ cls: 'watch', text: 'Watch ' + w.name.toLowerCase() + ': every brand with 5+ opinionated reviews scores ' + f2(w.best) + ' or lower, but ' + (w.evaluated < 3 ? 'only ' + w.evaluated + ' brand(s) have enough evidence' : 'only ' + pct(w.importance) + ' of reviewers raise it') + ' to call it a gap. Collect more data before betting on it.' }); });
    var conf = r.gaps.concat(r.commoditized.slice(0, 3)).map(function (x) { return x.name + ' ' + x.holds + '/9'; });
    return { paragraphs: [p1.trim()], actions: acts, confidence: conf.length ? 'Robustness (threshold settings out of 9 under which each call still holds): ' + conf.join(', ') + '.' : '' };
  }
  function nameOf(project, id) { var c = (project.competitors || []).filter(function (x) { return x.id === id; })[0]; return c ? c.name : 'n/a'; }


  /* Deterministic sample of attribute mention clauses (every k-th match) for the Claude second-rater check. */
  function sampleMentions(project, prepared, perAttr) {
    var st = Object.assign({}, DEFAULTS, project.settings || {}), out = [];
    (project.attributes || []).forEach(function (a) {
      var kws = (a.keywords || []).map(compileKeyword).filter(Boolean);
      var vo = vaderOpts(st, maskFor(project, kws, st)), all = [];
      customerDocs(prepared).forEach(function (p) { p.clauses.forEach(function (cl) { if (clauseMatches(cl, kws)) all.push({ attrId: a.id, attr: a.name, definition: a.definition || '', text: cl.text, competitorId: p.doc.competitorId, rating: p.doc.rating }); }); });
      var step = Math.max(1, Math.floor(all.length / perAttr));
      for (var i = 0; i < all.length && out.filter(function (o) { return o.attrId === a.id; }).length < perAttr; i += step) {
        var m = all[i]; m.compound = VADER.polarity(m.text, vo).compound; m.label = label(m.compound, st.neutralBand); out.push(m);
      }
    });
    return out;
  }

  /* Live second-rater agreement: stored rater labels vs. the tool's CURRENT label for the same clause. */
  function raterCheck(project, items) {
    var st = Object.assign({}, DEFAULTS, project.settings || {}), byName = {}, byId = {};
    (project.attributes || []).forEach(function (a) { byId[a.id] = a; byName[a.name] = a; });
    var vos = {}, A = [], Bl = [], dis = {}, rows = [];
    (items || []).forEach(function (it) {
      var a = byId[it.attrId] || byName[it.attr]; if (!a || !it.claude) return;
      if (!vos[a.id]) { var kws = (a.keywords || []).map(compileKeyword).filter(Boolean); vos[a.id] = vaderOpts(st, maskFor(project, kws, st)); }
      var t = label(VADER.polarity(it.text, vos[a.id]).compound, st.neutralBand);
      A.push(t); Bl.push(it.claude); rows.push({ attr: a.name, text: it.text, tool: t, claude: it.claude });
      if (t !== it.claude) { var k = 'tool ' + t + ' / rater ' + it.claude; dis[k] = (dis[k] || 0) + 1; }
    });
    var k = cohenKappa(A, Bl, ['pos', 'neg', 'neu']); if (!k) return null;
    var both = 0, same = 0; A.forEach(function (x, i) { if (x !== 'neu' && Bl[i] !== 'neu') { both++; if (x === Bl[i]) same++; } });
    return { n: k.n, agreement: k.agreement, kappa: k.kappa, direction: both ? same / both : null, directionN: both, rows: rows,
      byClass: Object.keys(dis).sort(function (x, y) { return dis[y] - dis[x]; }).slice(0, 3).map(function (x) { return x + ' (' + dis[x] + ')'; }).join(', ') };
  }

  /* Words in your reviews that VADER does not score but whose reviews lean clearly high or low on stars:
     candidates for the domain word list. The analyst decides, and must name a VADER word to borrow a value from. */
  function suggestDomainWords(project, prepared) {
    var st = Object.assign({}, DEFAULTS, project.settings || {}), sup = supplementLex(Object.assign({}, st, { useSupplement: true })) || {};
    var docs = customerDocs(prepared).filter(function (p) { var r = +p.doc.rating; return r >= 1 && r <= 5; });
    if (docs.length < 50) return { n: docs.length, neg: [], pos: [] };
    var stars = docs.map(function (p) { return +p.doc.rating; }), m0 = mean(stars);
    var sd = Math.sqrt(mean(stars.map(function (x) { return (x - m0) * (x - m0); }))) || 1;
    var brands = brandWords(project), df = {}, sum = {}, ex = {};
    docs.forEach(function (p) {
      var seen = {};
      p.clauses.forEach(function (cl) { cl.tokens.forEach(function (w) {
        if (seen[w] || w.length < 4 || !/^[a-z][a-z'-]*$/.test(w) || STOPSET[w] || brands[w] || VADER.lexicon[w] != null || sup[w] != null) return;
        seen[w] = 1; df[w] = (df[w] || 0) + 1; sum[w] = (sum[w] || 0) + (+p.doc.rating); if (!ex[w] && cl.text.length < 160) ex[w] = cl.text;
      }); });
    });
    var minDf = Math.max(8, Math.ceil(docs.length * 0.01)), rows = [];
    Object.keys(df).forEach(function (w) { if (df[w] < minDf) return; var m = sum[w] / df[w]; rows.push({ w: w, n: df[w], stars: m, z: (m - m0) / (sd / Math.sqrt(df[w])), ex: ex[w] || '' }); });
    return { n: docs.length, mean: m0, minDf: minDf,
      neg: rows.filter(function (r) { return r.z <= -3; }).sort(function (a, b) { return a.z - b.z; }).slice(0, 12),
      pos: rows.filter(function (r) { return r.z >= 3; }).sort(function (a, b) { return b.z - a.z; }).slice(0, 8) };
  }

  /* Limitations that depend on this project's data, so the method page is true for any industry. */
  function limitations(project, r) {
    var out = [], cust = (project.docs || []).filter(function (d) { return d.voice !== 'company'; });
    var rated = cust.filter(function (d) { return d.rating >= 1 && d.rating <= 5; });
    if (rated.length) { var five = rated.filter(function (d) { return +d.rating === 5; }).length / rated.length; if (five >= 0.4) out.push(Math.round(five * 100) + '% of rated reviews are 5 stars. Review writers are self-selected and skew positive, which compresses scores toward the top of the scale; that is why the gap bar is set relative to this industry rather than fixed.'); }
    (project.competitors || []).forEach(function (c) {
      var ds = cust.filter(function (d) { return d.competitorId === c.id && d.product; }); if (ds.length < 30) return;
      var cnt = {}; ds.forEach(function (d) { cnt[d.product] = (cnt[d.product] || 0) + 1; });
      var top = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0], sh = cnt[top] / ds.length;
      if (sh >= 0.5) out.push(c.name + ': ' + Math.round(sh * 100) + '% of its reviews are about one product ("' + (top.length > 60 ? top.slice(0, 57) + '...' : top) + '"), so its scores mostly reflect that product.');
    });
    var dates = cust.map(function (d) { return d.date; }).filter(Boolean).sort();
    if (dates.length) { var last = new Date(dates[dates.length - 1]), months = (Date.now() - last.getTime()) / 2.63e9; if (months > 12) out.push('The newest review is from ' + dates[dates.length - 1].slice(0, 7) + ' (about ' + Math.round(months / 12) + ' year(s) ago). Brands may have changed since; recent reviews pasted from live sites would update the picture.'); }
    var counts = {}; cust.forEach(function (d) { counts[d.competitorId] = (counts[d.competitorId] || 0) + 1; });
    var thin = (project.competitors || []).filter(function (c) { return counts[c.id] && counts[c.id] < 75; }).map(function (c) { return c.name + ' (' + counts[c.id] + ')'; });
    if (thin.length) out.push('Few reviews for ' + thin.join(', ') + ': their 80% intervals are wide and many of their scores fall below the evidence minimum.');
    var none = (project.competitors || []).filter(function (c) { return !counts[c.id]; }).map(function (c) { return c.name; });
    if (none.length) out.push('No customer reviews yet for ' + none.join(', ') + '; they are listed but not on the canvas.');
    if (r && r.validation.negRecall != null && r.validation.posRecall != null && r.validation.posRecall - r.validation.negRecall > 0.15) out.push('The sentiment scorer catches ' + Math.round(r.validation.posRecall * 100) + '% of 4-5 star reviews as positive but only ' + Math.round(r.validation.negRecall * 100) + '% of 1-2 star reviews as negative, so negative opinion is understated, for every brand alike.');
    out.push('VADER misses sarcasm and vocabulary it has no entry for; the domain word list and the second-rater check show how much that matters here.');
    out.push('Keyword matching misses implied mentions and can catch off-topic ones; the quotes beside every attribute let a reader check.');
    out.push('Importance is how often customers raise an attribute: a proxy for how much they care, not a measured weight.');
    return out;
  }
  var api = { sampleMentions: sampleMentions, raterCheck: raterCheck, suggestDomainWords: suggestDomainWords, limitations: limitations, PACKS: PACKS, supplementList: supplementList, anchorValue: anchorValue, DEFAULTS: DEFAULTS, DEFAULT_NOTES: DEFAULT_NOTES, stem: stem, tokens: tokens, sentences: sentences, clauses: clauses, prepare: prepare,
    mineCandidates: mineCandidates, analyze: analyze, scoreCell: scoreCell, betaQuantile: betaQuantile, cohenKappa: cohenKappa, compileKeyword: compileKeyword,
    clauseMatches: clauseMatches, label: label, spearman: spearman, WISH: WISH };
  root.BOE = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
