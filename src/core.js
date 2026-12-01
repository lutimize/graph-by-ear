/* Graph by Ear: pure logic (no DOM, no audio). Loaded as a classic script in the
   browser (window.GraphCore) and with require() in the tests. */
(function (root) {
  'use strict';

  var MAX_POINTS = 60;
  var MIN_POINTS = 2;
  var LIMITS = { title: 120, label: 40, unit: 30, question: 300 };
  var LOW_HZ = 220;   // A3
  var HIGH_HZ = 880;  // A5: two octaves keeps every step easy to hear on a phone speaker

  function formatNumber(v) {
    if (!isFinite(v)) return String(v);
    var r = Math.round(v * 100) / 100;
    if (Object.is(r, -0)) r = 0;
    return String(r);
  }

  // Accepts "x, y", "x;y", "x<TAB>y" or "x y" per line. A first line that is not
  // numeric is treated as a header. Returns { points, errors } where errors carry
  // the 1-based line number so the form can say exactly what to fix.
  function parseData(text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    var points = [];
    var errors = [];
    var sawData = false;
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i].trim();
      if (!raw) continue;
      var parts = raw.split(/\s*[,;\t]\s*|\s+/).filter(function (s) { return s !== ''; });
      var nums = parts.map(function (s) { return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN; });
      var ok = parts.length === 2 && !isNaN(nums[0]) && !isNaN(nums[1]);
      if (!ok) {
        if (!sawData && points.length === 0 && errors.length === 0) { sawData = true; continue; } // header
        errors.push({ line: i + 1, message: 'Line ' + (i + 1) + ' needs two numbers, like "3, 4.5".' });
        continue;
      }
      sawData = true;
      if (points.length && nums[0] <= points[points.length - 1][0]) {
        errors.push({ line: i + 1, message: 'Line ' + (i + 1) + ': the first number must be larger than the one on the line before.' });
        continue;
      }
      points.push([nums[0], nums[1]]);
    }
    if (!errors.length && points.length < MIN_POINTS) errors.push({ line: 0, message: 'Enter at least ' + MIN_POINTS + ' points.' });
    if (points.length > MAX_POINTS) errors.push({ line: 0, message: 'Use at most ' + MAX_POINTS + ' points so the line stays easy to follow by ear.' });
    return { points: points, errors: errors };
  }

  function niceStep(span, target) {
    var raw = span / target;
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var n = raw / mag;
    var step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return step * mag;
  }

  // Axis range with round tick marks. The y range always includes 0 when the data
  // is close to it, so "above / below zero" reads honestly on the picture.
  function axisRange(values, targetTicks) {
    var lo = Math.min.apply(null, values);
    var hi = Math.max.apply(null, values);
    if (lo > 0 && lo <= (hi - lo)) lo = 0;
    if (hi < 0 && -hi <= (hi - lo)) hi = 0;
    if (lo === hi) { lo -= 1; hi += 1; }
    var step = niceStep(hi - lo, targetTicks || 5);
    var min = Math.floor(lo / step + 1e-9) * step;
    var max = Math.ceil(hi / step - 1e-9) * step;
    var ticks = [];
    for (var t = min; t <= max + step / 2; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
    return { min: min, max: max, step: step, ticks: ticks };
  }

  // Higher value = higher pitch, on an exponential scale so equal value steps
  // sound like equal musical steps.
  function pitchFor(y, yMin, yMax) {
    if (yMax === yMin) return Math.sqrt(LOW_HZ * HIGH_HZ);
    var t = (y - yMin) / (yMax - yMin);
    t = Math.max(0, Math.min(1, t));
    return LOW_HZ * Math.pow(HIGH_HZ / LOW_HZ, t);
  }

  // First point in the left ear, last point in the right ear.
  function panFor(i, n) {
    if (n <= 1) return 0;
    return -0.8 + 1.6 * (i / (n - 1));
  }

  // "1 centimetre", "1 degree Celsius", not "1 centimetres".
  function singular(unit) {
    if (/^degrees\b/.test(unit)) return unit.replace(/^degrees/, 'degree');
    if (/^[a-z]{3,}s$/.test(unit) && !/ss$/.test(unit)) return unit.slice(0, -1);
    return unit;
  }

  function withUnit(v, unit) {
    var n = formatNumber(v);
    if (!unit) return n;
    return n + ' ' + (Math.abs(Number(n)) === 1 ? singular(unit) : unit);
  }

  function xText(g, x) {
    return g.xName ? g.xName + ' ' + formatNumber(x) : g.xLabel + ' ' + withUnit(x, g.xSpoken || g.xUnit);
  }

  function changeText(g, prev, cur) {
    var d = cur[1] - prev[1];
    var unit = g.ySpoken || g.yUnit;
    if (Math.abs(d) < 1e-9) return 'No change from ' + xText(g, prev[0]) + '.';
    return (d > 0 ? 'Up ' : 'Down ') + withUnit(Math.abs(d), unit) + ' from ' + xText(g, prev[0]) + '.';
  }

  // What a screen reader says (and the readout shows) for point i.
  function pointText(g, i) {
    var p = g.points[i];
    var s = xText(g, p[0]) + ': ' + (g.yName || g.yLabel.toLowerCase()) + ' ' + withUnit(p[1], g.ySpoken || g.yUnit) + '.';
    if (i === 0) s += ' First point.';
    else s += ' ' + changeText(g, g.points[i - 1], p);
    if (i === g.points.length - 1 && g.points.length > 1) s += ' Last point.';
    return s;
  }

  // Describes the frame of the graph, never its answer: axes, ranges, how sound maps.
  function describeAxes(g) {
    var xs = g.points.map(function (p) { return p[0]; });
    var yr = axisRange(g.points.map(function (p) { return p[1]; }));
    var xUnit = g.xUnit ? ' (' + (g.xSpoken || g.xUnit) + ')' : '';
    var yUnit = g.yUnit ? ' (' + (g.ySpoken || g.yUnit) + ')' : '';
    var parts = [
      'Line graph: ' + g.title + '.',
      'Across: ' + g.xLabel + xUnit + ', from ' + formatNumber(xs[0]) + ' to ' + formatNumber(xs[xs.length - 1]) + ', ' + g.points.length + ' points.',
      'Up: ' + g.yLabel + yUnit + ', the axis runs from ' + formatNumber(yr.min) + ' to ' + formatNumber(yr.max) + '.'
    ];
    if (yr.min < 0 && yr.max > 0) parts.push('Values below zero play with a buzzier sound.');
    return parts.join(' ');
  }

  function clip(s, n) {
    s = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    return s.length > n ? null : s;
  }

  // Checks a graph made by a teacher (or decoded from a link). Returns
  // { graph, errors:[{field, message}] }.
  function validateGraph(input) {
    var errors = [];
    var g = {};
    var fields = [
      ['title', 'title', LIMITS.title, true, 'Graph title'],
      ['xLabel', 'xLabel', LIMITS.label, true, 'Across axis name'],
      ['xUnit', 'xUnit', LIMITS.unit, false, 'Across axis unit'],
      ['yLabel', 'yLabel', LIMITS.label, true, 'Up axis name'],
      ['yUnit', 'yUnit', LIMITS.unit, false, 'Up axis unit'],
      ['question', 'question', LIMITS.question, false, 'Question']
    ];
    fields.forEach(function (f) {
      var v = clip(input[f[0]], f[2]);
      if (v === null) errors.push({ field: f[1], message: f[4] + ' can be at most ' + f[2] + ' characters.' });
      else if (f[3] && !v) errors.push({ field: f[1], message: 'Enter the ' + f[4].toLowerCase() + '.' });
      else g[f[1]] = v;
    });
    var parsed = Array.isArray(input.points) ? { points: input.points, errors: [] } : parseData(input.data);
    if (Array.isArray(input.points)) {
      var okPts = input.points.length >= MIN_POINTS && input.points.length <= MAX_POINTS && input.points.every(function (p, i, a) {
        return Array.isArray(p) && p.length === 2 && isFinite(p[0]) && isFinite(p[1]) && typeof p[0] === 'number' && typeof p[1] === 'number' && (i === 0 || p[0] > a[i - 1][0]);
      });
      if (!okPts) parsed.errors.push({ line: 0, message: 'The points in this link are not valid.' });
    }
    parsed.errors.forEach(function (e) { errors.push({ field: 'data', message: e.message }); });
    g.points = parsed.points;
    return { graph: errors.length ? null : g, errors: errors };
  }

  function toBase64Url(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromBase64Url(s) {
    var b = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    var bin = atob(b);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  // The whole graph lives in the link after "#", so sharing needs no server and
  // nothing is uploaded anywhere.
  function encodeShare(g) {
    return toBase64Url(JSON.stringify({ v: 1, t: g.title, x: g.xLabel, xu: g.xUnit || '', y: g.yLabel, yu: g.yUnit || '', q: g.question || '', d: g.points }));
  }

  function decodeShare(s) {
    if (!s || s.length > 8000) return { graph: null, errors: [{ field: 'link', message: 'This link is too long or empty.' }] };
    var o;
    try { o = JSON.parse(fromBase64Url(s)); } catch (e) { return { graph: null, errors: [{ field: 'link', message: 'This link is damaged. Ask for a new one.' }] }; }
    if (!o || o.v !== 1) return { graph: null, errors: [{ field: 'link', message: 'This link is from an unknown version.' }] };
    return validateGraph({ title: o.t, xLabel: o.x, xUnit: o.xu, yLabel: o.y, yUnit: o.yu, question: o.q, points: o.d });
  }

  var api = {
    MAX_POINTS: MAX_POINTS, LOW_HZ: LOW_HZ, HIGH_HZ: HIGH_HZ,
    formatNumber: formatNumber, parseData: parseData, axisRange: axisRange,
    pitchFor: pitchFor, panFor: panFor, pointText: pointText, changeText: changeText,
    describeAxes: describeAxes, validateGraph: validateGraph,
    encodeShare: encodeShare, decodeShare: decodeShare
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GraphCore = api;
})(this);
