/* Graph by Ear: page wiring (DOM, Web Audio, speech). Logic lives in core.js. */
(function () {
  'use strict';
  var C = window.GraphCore;
  var LESSONS = window.GraphLessons;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var $ = function (id) { return document.getElementById(id); };

  var state = { graph: null, lessonIndex: 0, custom: false, i: 0, wrong: 0, playing: null };

  // ---------- small helpers ----------
  function store(key, value) {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(key) || 'null');
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { return null; }
    return null;
  }
  function solvedSet() { var s = store('gbe-solved'); return Array.isArray(s) ? s : []; }

  var announceTimer = null;
  function announce(text) {
    var el = $('announcer');
    el.textContent = '';
    clearTimeout(announceTimer);
    announceTimer = setTimeout(function () { el.textContent = text; }, 60);
  }
  function speak(text) {
    if (!$('speak-on').checked || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = document.documentElement.lang || 'en';
    window.speechSynthesis.speak(u);
  }
  function el(tag, attrs, text) {
    var n = document.createElementNS(SVGNS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }

  // ---------- audio ----------
  var audio = { ctx: null, master: null, nodes: [], timers: [] };
  function getAudio() {
    if (!audio.ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.connect(audio.ctx.destination);
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    audio.master.gain.value = Number($('volume').value) / 100;
    return audio.ctx;
  }
  function tone(ctx, freq, pan, at, dur, below) {
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = below ? 'sawtooth' : 'triangle';
    osc.frequency.value = freq;
    var peak = below ? 0.18 : 0.35;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.012);
    gain.gain.setValueAtTime(peak, at + dur * 0.7);
    gain.gain.linearRampToValueAtTime(0, at + dur);
    osc.connect(gain);
    var out = gain;
    if (ctx.createStereoPanner) {
      var p = ctx.createStereoPanner();
      p.pan.value = pan;
      gain.connect(p);
      out = p;
    }
    out.connect(audio.master);
    osc.start(at);
    osc.stop(at + dur + 0.02);
    audio.nodes.push(osc);
    osc.onended = function () { audio.nodes = audio.nodes.filter(function (n) { return n !== osc; }); };
  }
  function yBounds(g) {
    var r = C.axisRange(g.points.map(function (p) { return p[1]; }));
    return r;
  }
  function playPoint(k, at) {
    var ctx = getAudio();
    if (!ctx) return;
    var g = state.graph, r = yBounds(g), p = g.points[k];
    var dur = Number(document.querySelector('input[name="speed"]:checked').value) / 1000 * 0.8;
    tone(ctx, C.pitchFor(p[1], r.min, r.max), C.panFor(k, g.points.length), at == null ? ctx.currentTime + 0.01 : at, dur, p[1] < 0);
  }
  function stopPlaying(silent) {
    audio.timers.forEach(clearTimeout);
    audio.timers = [];
    audio.nodes.forEach(function (n) { try { n.stop(); } catch (e) { /* already stopped */ } });
    audio.nodes = [];
    var wasPlaying = !!state.playing;
    state.playing = null;
    markPlaying(-1);
    $('stop').disabled = true;
    if (wasPlaying && !silent) announce('Stopped.');
  }
  function playFrom(start) {
    stopPlaying(true);
    var ctx = getAudio();
    var g = state.graph, n = g.points.length;
    if (!ctx) { announce('This browser cannot play sound. The spoken numbers and the table still work.'); return; }
    var step = Number(document.querySelector('input[name="speed"]:checked').value) / 1000;
    var t0 = ctx.currentTime + 0.08;
    state.playing = { start: start };
    $('stop').disabled = false;
    announce('Playing ' + (n - start) + ' points, left to right.');
    for (var k = start; k < n; k++) {
      playPoint(k, t0 + (k - start) * step);
      (function (k) {
        audio.timers.push(setTimeout(function () { markPlaying(k); }, 80 + (k - start) * step * 1000));
      })(k);
    }
    audio.timers.push(setTimeout(function () {
      state.playing = null;
      markPlaying(-1);
      $('stop').disabled = true;
      announce('Finished playing.');
    }, 80 + (n - start) * step * 1000 + 150));
  }

  // ---------- drawing ----------
  var geo = null;
  function draw() {
    var g = state.graph, svg = $('plot');
    while (svg.lastChild && svg.lastChild.nodeName !== 'title') svg.removeChild(svg.lastChild);
    // Wide and short on desktop so the point slider stays on the first screen; taller on phones.
    // viewBox = real pixel width, so tick labels never shrink below their CSS size.
    var cw = Math.max(260, Math.round(svg.parentNode.clientWidth || 640));
    var wide = cw >= 600;
    var W = cw, H = wide ? 300 : Math.round(cw * 0.85), L = wide ? 66 : 54, R = wide ? 22 : 14, T = 18, B = 58;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    // Across axis spans exactly the data, so the line reaches both edges.
    var xs = g.points.map(function (p) { return p[0]; });
    var xr = { min: xs[0], max: xs[xs.length - 1] };
    xr.ticks = C.axisRange(xs, 6).ticks.filter(function (t) { return t >= xr.min - 1e-9 && t <= xr.max + 1e-9; });
    var yr = yBounds(g);
    var sx = function (x) { return L + (x - xr.min) / (xr.max - xr.min) * (W - L - R); };
    var sy = function (y) { return T + (yr.max - y) / (yr.max - yr.min) * (H - T - B); };
    geo = { sx: sx, sy: sy, T: T, H: H, B: B };
    var grid = el('g', { 'aria-hidden': 'true' });
    yr.ticks.forEach(function (t) {
      grid.appendChild(el('line', { 'class': t === 0 && yr.min < 0 ? 'zero' : 'gridline', x1: L, x2: W - R, y1: sy(t), y2: sy(t) }));
      grid.appendChild(el('text', { 'class': 'tick', x: L - 10, y: sy(t) + 4, 'text-anchor': 'end' }, C.formatNumber(t)));
    });
    xr.ticks.forEach(function (t) {
      grid.appendChild(el('text', { 'class': 'tick', x: sx(t), y: H - B + 20, 'text-anchor': 'middle' }, C.formatNumber(t)));
    });
    grid.appendChild(el('line', { 'class': 'axis', x1: L, x2: W - R, y1: H - B, y2: H - B }));
    grid.appendChild(el('line', { 'class': 'axis', x1: L, x2: L, y1: T, y2: H - B }));
    grid.appendChild(el('text', { 'class': 'axis-title', x: L + (W - L - R) / 2, y: H - 12, 'text-anchor': 'middle' }, g.xLabel + (g.xUnit ? ' (' + g.xUnit + ')' : '')));
    grid.appendChild(el('text', { 'class': 'axis-title', x: 16, y: T + (H - T - B) / 2, 'text-anchor': 'middle', transform: 'rotate(-90 16 ' + (T + (H - T - B) / 2) + ')' }, g.yLabel + (g.yUnit ? ' (' + g.yUnit + ')' : '')));
    grid.appendChild(el('polyline', { 'class': 'line', points: g.points.map(function (p) { return sx(p[0]) + ',' + sy(p[1]); }).join(' ') }));
    g.points.forEach(function (p, k) {
      grid.appendChild(el('circle', { 'class': 'pt', 'data-k': k, cx: sx(p[0]), cy: sy(p[1]), r: 5 }));
    });
    var cur = el('g', { id: 'cursor-mark' });
    cur.appendChild(el('line', { 'class': 'cursor-line', y1: T, y2: H - B }));
    cur.appendChild(el('circle', { 'class': 'cursor-ring', r: 11 }));
    grid.appendChild(cur);
    svg.appendChild(grid);
  }
  function moveMark(k) {
    var p = state.graph.points[k], m = $('cursor-mark');
    if (!m || !geo) return;
    var x = geo.sx(p[0]), y = geo.sy(p[1]);
    m.firstChild.setAttribute('x1', x); m.firstChild.setAttribute('x2', x);
    m.lastChild.setAttribute('cx', x); m.lastChild.setAttribute('cy', y);
  }
  function markPlaying(k) {
    var pts = $('plot').querySelectorAll('.pt');
    for (var j = 0; j < pts.length; j++) pts[j].classList.toggle('playing', j === k);
  }

  // ---------- point cursor ----------
  function setPoint(k, opts) {
    var g = state.graph;
    state.i = k;
    var text = C.pointText(g, k);
    var slider = $('cursor');
    slider.value = String(k);
    slider.setAttribute('aria-valuetext', text);
    $('readout').textContent = text;
    moveMark(k);
    if (opts && opts.sound) {
      if ($('tone-on').checked) playPoint(k);
      speak(text);
    }
  }

  // ---------- loading a graph ----------
  function fillTable(g) {
    var xh = g.xLabel + (g.xUnit ? ' (' + g.xUnit + ')' : '');
    var yh = g.yLabel + (g.yUnit ? ' (' + g.yUnit + ')' : '');
    $('data-caption').textContent = g.title + ': ' + g.points.length + ' points';
    $('th-x').textContent = xh;
    $('th-y').textContent = yh;
    var body = $('data-body');
    body.textContent = '';
    g.points.forEach(function (p) {
      var tr = document.createElement('tr');
      var a = document.createElement('td'); a.textContent = C.formatNumber(p[0]);
      var b = document.createElement('td'); b.textContent = C.formatNumber(p[1]);
      tr.appendChild(a); tr.appendChild(b); body.appendChild(tr);
    });
  }

  function fillQuestion(g) {
    var opts = $('options');
    opts.textContent = '';
    $('feedback').textContent = '';
    $('feedback').className = 'feedback';
    $('next').hidden = true;
    state.wrong = 0;
    if (state.custom) {
      $('question-text').textContent = g.question || 'Explore the graph your teacher made.';
      $('open-note').hidden = false;
      $('check').hidden = true;
      return;
    }
    $('open-note').hidden = true;
    $('check').hidden = false;
    $('question-text').textContent = g.question;
    g.options.forEach(function (o, k) {
      var label = document.createElement('label');
      label.className = 'option';
      var input = document.createElement('input');
      input.type = 'radio'; input.name = 'answer'; input.value = String(k);
      label.appendChild(input);
      label.appendChild(document.createTextNode(o));
      opts.appendChild(label);
    });
  }

  function loadGraph(g, opts) {
    stopPlaying(true);
    state.graph = g;
    var n = g.points.length;
    $('graph-kind').textContent = state.custom ? "Teacher's graph" : 'Practice graph ' + (state.lessonIndex + 1) + ' of ' + LESSONS.length;
    $('explorer-title').textContent = g.title;
    $('graph-intro').textContent = g.intro || '';
    $('graph-intro').hidden = !g.intro;
    $('graph-summary').textContent = C.describeAxes(g);
    $('plot-label').textContent = 'Picture of the graph "' + g.title + '". Use the point slider below to explore it.';
    $('cursor').max = String(n - 1);
    draw();
    setPoint(0);
    fillTable(g);
    fillQuestion(g);
    renderLessonList();
    if (opts && opts.focus) $('explorer-title').focus();
  }

  function openLesson(k, opts) {
    state.custom = false;
    state.lessonIndex = k;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    loadGraph(LESSONS[k], opts);
  }

  function renderLessonList() {
    var list = $('lesson-list'), solved = solvedSet();
    list.textContent = '';
    LESSONS.forEach(function (l, k) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lesson-btn';
      var name = document.createElement('span');
      name.textContent = (k + 1) + '. ' + l.title;
      b.appendChild(name);
      if (solved.indexOf(l.id) !== -1) {
        var d = document.createElement('span');
        d.className = 'done';
        d.textContent = 'Solved';
        b.appendChild(d);
      }
      if (!state.custom && k === state.lessonIndex) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', function () { openLesson(k, { focus: true }); });
      li.appendChild(b);
      list.appendChild(li);
    });
    $('progress').textContent = solved.length + ' of ' + LESSONS.length + ' solved on this device.';
  }

  // ---------- answering ----------
  function onCheck(e) {
    e.preventDefault();
    if (state.custom) return;
    var g = state.graph, fb = $('feedback');
    var picked = document.querySelector('input[name="answer"]:checked');
    if (!picked) {
      fb.className = 'feedback bad';
      fb.textContent = 'Choose one answer first.';
      return;
    }
    fb.textContent = '';
    var strong = document.createElement('strong');
    var more = document.createElement('span');
    if (Number(picked.value) === g.answer) {
      fb.className = 'feedback ok';
      strong.textContent = 'Correct.';
      more.textContent = g.explain;
      var s = solvedSet();
      if (s.indexOf(g.id) === -1) { s.push(g.id); store('gbe-solved', s); }
      $('next').hidden = false;
      $('next').textContent = state.lessonIndex < LESSONS.length - 1 ? 'Next graph' : 'Back to the first graph';
      renderLessonList();
    } else {
      state.wrong += 1;
      fb.className = 'feedback bad';
      if (state.wrong < 2) {
        strong.textContent = 'Not yet. Try once more.';
        more.textContent = 'Hint: ' + g.hint;
      } else {
        strong.textContent = 'The answer is: ' + g.options[g.answer] + '.';
        more.textContent = g.explain + ' Move to those points and listen again.';
      }
    }
    fb.appendChild(strong);
    fb.appendChild(more);
  }

  // ---------- teacher form ----------
  var FIELDS = ['title', 'xLabel', 'xUnit', 'yLabel', 'yUnit', 'data', 'question'];
  function readMaker() {
    var o = {};
    FIELDS.forEach(function (f) { o[f] = $('m-' + f).value; });
    return o;
  }
  function showMakerErrors(errors) {
    var box = $('maker-errors');
    FIELDS.forEach(function (f) {
      $('m-' + f).removeAttribute('aria-invalid');
      $('m-' + f + '-err').textContent = '';
    });
    if (!errors.length) { box.hidden = true; box.textContent = ''; return true; }
    box.textContent = '';
    var p = document.createElement('p');
    p.textContent = errors.length === 1 ? 'There is 1 thing to fix:' : 'There are ' + errors.length + ' things to fix:';
    var ul = document.createElement('ul');
    errors.forEach(function (er) {
      var input = $('m-' + er.field);
      input.setAttribute('aria-invalid', 'true');
      var errEl = $('m-' + er.field + '-err');
      errEl.textContent = errEl.textContent ? errEl.textContent + ' ' + er.message : er.message;
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = '#m-' + er.field;
      a.textContent = er.message;
      a.addEventListener('click', function (ev) { ev.preventDefault(); input.focus(); });
      li.appendChild(a);
      ul.appendChild(li);
    });
    box.appendChild(p);
    box.appendChild(ul);
    box.hidden = false;
    box.focus();
    return false;
  }
  function shareUrl(g) {
    return location.href.split('#')[0] + '#g=' + C.encodeShare(g);
  }
  function onMakerSubmit(e) {
    e.preventDefault();
    var r = C.validateGraph(readMaker());
    if (!showMakerErrors(r.errors)) return;
    state.custom = true;
    history.replaceState(null, '', '#g=' + C.encodeShare(r.graph));
    loadGraph(r.graph, { focus: true });
  }
  function onMakeLink() {
    var r = C.validateGraph(readMaker());
    if (!showMakerErrors(r.errors)) return;
    var url = shareUrl(r.graph);
    $('share-box').hidden = false;
    var out = $('share-url');
    out.value = url;
    var status = $('share-status');
    var done = function (ok) {
      status.textContent = ok ? 'Link copied. Paste it into a message or your class page.' : 'Select the link above and copy it.';
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(false); });
    else done(false);
    out.focus();
    out.select();
  }

  // ---------- links ----------
  function loadFromHash() {
    var m = /^#g=(.+)$/.exec(location.hash);
    if (!m) return false;
    var r = C.decodeShare(m[1]);
    if (!r.graph) {
      $('link-error').textContent = 'This shared graph could not be opened. ' + r.errors[0].message + ' Showing the practice graphs instead.';
      $('link-error').hidden = false;
      return false;
    }
    $('link-error').hidden = true;
    state.custom = true;
    loadGraph(r.graph);
    return true;
  }

  // ---------- wiring ----------
  function init() {
    $('cursor').addEventListener('input', function () { setPoint(Number(this.value), { sound: true }); });
    $('play-all').addEventListener('click', function () { playFrom(0); });
    $('play-from').addEventListener('click', function () { playFrom(state.i); });
    $('stop').addEventListener('click', function () { stopPlaying(); $('cursor').focus(); });
    $('read-axes').addEventListener('click', function () { var t = C.describeAxes(state.graph); announce(t); speak(t); });
    $('volume').addEventListener('input', function () {
      this.setAttribute('aria-valuetext', this.value + ' percent');
      if (audio.master) audio.master.gain.value = Number(this.value) / 100;
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.playing) stopPlaying(); });
    $('answer-form').addEventListener('submit', onCheck);
    $('next').addEventListener('click', function () { openLesson((state.lessonIndex + 1) % LESSONS.length, { focus: true }); });
    $('reset-progress').addEventListener('click', function () {
      store('gbe-solved', []);
      renderLessonList();
      announce('Progress cleared on this device.');
    });
    $('maker').addEventListener('submit', onMakerSubmit);
    $('make-link').addEventListener('click', onMakeLink);
    window.addEventListener('hashchange', function () { if (!loadFromHash() && !location.hash) openLesson(state.lessonIndex); });
    if (!loadFromHash()) openLesson(0);
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { draw(); moveMark(state.i); }, 150);
    });
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline cache is optional */ });
    }
  }
  init();
})();
