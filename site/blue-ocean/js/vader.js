/* VADER sentiment: a line-by-line JavaScript port of vaderSentiment 3.3.2
   (Hutto & Gilbert, 2014; MIT License). Reproduces the reference Python
   implementation, quirks included, so scores can be checked against it.
   Depends on VADER_LEX and VADER_EMOJI from vader-data.js. */
(function (root) {
  'use strict';
  var LEX = root.VADER_LEX, EMO = root.VADER_EMOJI;
  if (!LEX && typeof require === 'function') { var d = require('./vader-data.js'); LEX = d.VADER_LEX; EMO = d.VADER_EMOJI; }
  var B_INCR = 0.293, B_DECR = -0.293, C_INCR = 0.733, N_SCALAR = -0.74;
  var NEGATE = ["aint", "arent", "cannot", "cant", "couldnt", "darent", "didnt", "doesnt",
    "ain't", "aren't", "can't", "couldn't", "daren't", "didn't", "doesn't",
    "dont", "hadnt", "hasnt", "havent", "isnt", "mightnt", "mustnt", "neither",
    "don't", "hadn't", "hasn't", "haven't", "isn't", "mightn't", "mustn't",
    "neednt", "needn't", "never", "none", "nope", "nor", "not", "nothing", "nowhere",
    "oughtnt", "shant", "shouldnt", "uhuh", "wasnt", "werent",
    "oughtn't", "shan't", "shouldn't", "uh-uh", "wasn't", "weren't",
    "without", "wont", "wouldnt", "won't", "wouldn't", "rarely", "seldom", "despite"];
  var NEG_SET = {}; NEGATE.forEach(function (w) { NEG_SET[w] = 1; });
  var BOOST = {};
  ("absolutely amazingly awfully completely considerable considerably decidedly deeply effing enormous enormously " +
   "entirely especially exceptional exceptionally extreme extremely fabulously flipping flippin frackin fracking " +
   "fricking frickin frigging friggin fully fuckin fucking fuggin fugging greatly hella highly hugely incredible " +
   "incredibly intensely major majorly more most particularly purely quite really remarkably so substantially " +
   "thoroughly total totally tremendous tremendously uber unbelievably unusually utter utterly very")
    .split(' ').forEach(function (w) { BOOST[w] = B_INCR; });
  ["almost", "barely", "hardly", "just enough", "kind of", "kinda", "kindof", "kind-of", "less", "little",
   "marginal", "marginally", "occasional", "occasionally", "partly", "scarce", "scarcely", "slight", "slightly",
   "somewhat", "sort of", "sorta", "sortof", "sort-of"].forEach(function (w) { BOOST[w] = B_DECR; });
  var SPECIAL = { "the shit": 3, "the bomb": 3, "bad ass": 1.5, "badass": 1.5, "bus stop": 0.0,
    "yeah right": -2, "kiss of death": -1.5, "to die for": 3, "beating heart": 3.5 };
  var PUNCT = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isUpper(w) { return w !== w.toLowerCase() && w === w.toUpperCase(); }
  function negated(w) { w = String(w).toLowerCase(); return has(NEG_SET, w) || w.indexOf("n't") >= 0; }
  function normalize(s, alpha) { alpha = alpha || 15; var n = s / Math.sqrt(s * s + alpha); return n < -1 ? -1 : n > 1 ? 1 : n; }
  function stripPunc(t) {
    var a = 0, b = t.length;
    while (a < b && PUNCT.indexOf(t[a]) >= 0) a++;
    while (b > a && PUNCT.indexOf(t[b - 1]) >= 0) b--;
    var s = t.slice(a, b);
    return s.length <= 2 ? t : s;
  }
  function allcapDiff(words) {
    var c = 0; for (var i = 0; i < words.length; i++) if (isUpper(words[i])) c++;
    var d = words.length - c; return d > 0 && d < words.length;
  }
  function scalarIncDec(word, valence, capDiff) {
    var s = 0, wl = word.toLowerCase();
    if (has(BOOST, wl)) {
      s = BOOST[wl]; if (valence < 0) s *= -1;
      if (isUpper(word) && capDiff) s += valence > 0 ? C_INCR : -C_INCR;
    }
    return s;
  }
  function negationCheck(v, wl, start, i) {
    if (start === 0) { if (negated(wl[i - 1])) v *= N_SCALAR; }
    if (start === 1) {
      if (wl[i - 2] === "never" && (wl[i - 1] === "so" || wl[i - 1] === "this")) v *= 1.25;
      else if (wl[i - 2] === "without" && wl[i - 1] === "doubt") v = v;
      else if (negated(wl[i - 2])) v *= N_SCALAR;
    }
    if (start === 2) {
      if ((wl[i - 3] === "never" && (wl[i - 2] === "so" || wl[i - 2] === "this")) || (wl[i - 1] === "so" || wl[i - 1] === "this")) v *= 1.25;
      else if (wl[i - 3] === "without" && (wl[i - 2] === "doubt" || wl[i - 1] === "doubt")) v = v;
      else if (negated(wl[i - 3])) v *= N_SCALAR;
    }
    return v;
  }
  function idioms(v, wl, i) {
    var seqs = [wl[i - 1] + ' ' + wl[i], wl[i - 2] + ' ' + wl[i - 1] + ' ' + wl[i], wl[i - 2] + ' ' + wl[i - 1],
      wl[i - 3] + ' ' + wl[i - 2] + ' ' + wl[i - 1], wl[i - 3] + ' ' + wl[i - 2]];
    for (var k = 0; k < seqs.length; k++) if (has(SPECIAL, seqs[k])) { v = SPECIAL[seqs[k]]; break; }
    if (wl.length - 1 > i) { var z1 = wl[i] + ' ' + wl[i + 1]; if (has(SPECIAL, z1)) v = SPECIAL[z1]; }
    if (wl.length - 1 > i + 1) { var z2 = wl[i] + ' ' + wl[i + 1] + ' ' + wl[i + 2]; if (has(SPECIAL, z2)) v = SPECIAL[z2]; }
    [seqs[3], seqs[4], seqs[2]].forEach(function (g) { if (has(BOOST, g)) v += BOOST[g]; });
    return v;
  }
  function leastCheck(v, wl, i) {
    if (i > 1 && !lexHas(wl[i - 1]) && wl[i - 1] === "least") {
      if (wl[i - 2] !== "at" && wl[i - 2] !== "very") v *= N_SCALAR;
    } else if (i > 0 && !lexHas(wl[i - 1]) && wl[i - 1] === "least") v *= N_SCALAR;
    return v;
  }
  /* Optional extensions (all off unless opts are passed; with no opts the output matches the reference):
     opts.lex   extra lexicon entries {word: valence} (domain supplement, each value borrowed from a VADER synonym)
     opts.mask  function(wordLower) -> true to treat that word as carrying no sentiment (the aspect's own keyword)
     opts.excess valence given to "too/overly/excessively + word" when that word carries no sentiment of its own
     opts.wish  valence given to "wish" in an unmet-want construction ("I wish it had...") instead of VADER's +1.7 */
  var LX = LEX, MASK = null, mergedCache = new Map();
  function lexHas(w) { return has(LX, w) && !(MASK && MASK(w)); }
  function lexOf(extra) {
    if (!extra) return LEX;
    if (mergedCache.has(extra)) return mergedCache.get(extra);
    var m = Object.assign({}, LEX, extra); mergedCache.set(extra, m); return m;
  }
  function valenceOf(words, wl, capDiff, item, i) {
    var il = wl[i], v = 0;
    if (lexHas(il)) {
      v = LX[il];
      if (il === "no" && i !== words.length - 1 && lexHas(wl[i + 1])) v = 0.0;
      if ((i > 0 && wl[i - 1] === "no") || (i > 1 && wl[i - 2] === "no") ||
          (i > 2 && wl[i - 3] === "no" && (wl[i - 1] === "or" || wl[i - 1] === "nor"))) v = LX[il] * N_SCALAR;
      if (isUpper(item) && capDiff) v += v > 0 ? C_INCR : -C_INCR;
      for (var s = 0; s < 3; s++) {
        if (i > s && !lexHas(wl[i - (s + 1)])) {
          var sc = scalarIncDec(words[i - (s + 1)], v, capDiff);
          if (s === 1 && sc !== 0) sc *= 0.95;
          if (s === 2 && sc !== 0) sc *= 0.9;
          v += sc;
          v = negationCheck(v, wl, s, i);
          if (s === 2) v = idioms(v, wl, i);
        }
      }
      v = leastCheck(v, wl, i);
    }
    return v;
  }
  var EXCESS_WORDS = { too: 1, overly: 1, excessively: 1 };
  function polarity(text, opts) {
    LX = lexOf(opts && opts.lex); MASK = (opts && opts.mask) || null;
    try { return polarityInner(text, opts); } finally { LX = LEX; MASK = null; }
  }
  function polarityInner(text, opts) {
    text = String(text == null ? '' : text);
    var out = '', prevSpace = true;
    for (var ch of text) {
      if (EMO && has(EMO, ch)) { if (!prevSpace) out += ' '; out += EMO[ch]; prevSpace = false; }
      else { out += ch; prevSpace = ch === ' '; }
    }
    text = out.trim();
    var words = text.split(/\s+/).filter(Boolean).map(stripPunc);
    var wl = words.map(function (w) { return w.toLowerCase(); });
    var capDiff = allcapDiff(words), sent = [];
    for (var i = 0; i < words.length; i++) {
      if (has(BOOST, wl[i])) { sent.push(0); continue; }
      if (i < words.length - 1 && wl[i] === "kind" && wl[i + 1] === "of") { sent.push(0); continue; }
      sent.push(valenceOf(words, wl, capDiff, words[i], i));
    }
    if (opts && opts.excess) {
      for (var e = 0; e < words.length - 1; e++) {
        if (!EXCESS_WORDS[wl[e]]) continue;
        var nxt = wl[e + 1], nv = lexHas(nxt) ? LX[nxt] : 0;
        if (nv !== 0 || /^(much|many|late|soon|bad)$/.test(nxt)) continue;
        if ((e > 0 && negated(wl[e - 1])) || (e > 1 && negated(wl[e - 2]))) continue;
        sent[e] = opts.excess; opts.onExcess && opts.onExcess();
      }
    }
    if (opts && opts.wish) {
      for (var q = 0; q < words.length - 1; q++) {
        if (!/^(wish|wishes|wished)$/.test(wl[q])) continue;
        if (/^(it|they|there|the|that|this|these|those|more|a|an|their|its|you)$/.test(wl[q + 1])) sent[q] = opts.wish;
      }
    }
    var bi = wl.indexOf('but');
    if (bi >= 0) {
      for (var k = 0; k < sent.length; k++) {
        var x = sent[k], si = sent.indexOf(x);
        if (si < bi) sent[si] = x * 0.5; else if (si > bi) sent[si] = x * 1.5;
      }
    }
    if (!sent.length) return { compound: 0, pos: 0, neg: 0, neu: 0 };
    var sum = sent.reduce(function (a, b) { return a + b; }, 0);
    var ep = Math.min((text.match(/!/g) || []).length, 4) * 0.292;
    var qc = (text.match(/\?/g) || []).length, qm = qc > 1 ? (qc <= 3 ? qc * 0.18 : 0.96) : 0;
    var amp = ep + qm;
    if (sum > 0) sum += amp; else if (sum < 0) sum -= amp;
    var compound = normalize(sum), ps = 0, ns = 0, nc = 0;
    sent.forEach(function (s) { if (s > 0) ps += s + 1; if (s < 0) ns += s - 1; if (s === 0) nc++; });
    if (ps > Math.abs(ns)) ps += amp; else if (ps < Math.abs(ns)) ns -= amp;
    var tot = ps + Math.abs(ns) + nc;
    return { compound: compound, pos: Math.abs(ps / tot), neg: Math.abs(ns / tot), neu: Math.abs(nc / tot) };
  }
  function isOpinionWord(w, extra) { var L = lexOf(extra); return has(L, w) && L[w] !== 0; }
  var api = { polarity: polarity, isOpinionWord: isOpinionWord, lexicon: LEX };
  root.VADER = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
