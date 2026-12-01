const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core.js');
const lessons = require('../src/lessons.js');

test('parseData reads comma, tab, semicolon and space separated pairs and skips one header line', () => {
  const r = C.parseData('day, height\n0, 1\n1\t2.5\n2;3\n3 -4\n');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.points, [[0, 1], [1, 2.5], [2, 3], [3, -4]]);
});

test('parseData names the line to fix', () => {
  const r = C.parseData('0, 1\n1, two\n2, 3');
  assert.equal(r.errors.length, 1);
  assert.equal(r.errors[0].line, 2);
  assert.match(r.errors[0].message, /Line 2/);
});

test('parseData rejects x values that do not increase', () => {
  const r = C.parseData('0,1\n2,2\n1,3');
  assert.match(r.errors[0].message, /larger than the one on the line before/);
});

test('parseData enforces 2 to 60 points', () => {
  assert.match(C.parseData('1,2').errors[0].message, /at least 2/);
  const many = Array.from({ length: 61 }, (_, i) => `${i},${i}`).join('\n');
  assert.match(C.parseData(many).errors[0].message, /at most 60/);
});

test('pitch rises with the value and stays inside two octaves', () => {
  assert.equal(C.pitchFor(0, 0, 10), C.LOW_HZ);
  assert.equal(Math.round(C.pitchFor(10, 0, 10)), C.HIGH_HZ);
  assert.ok(C.pitchFor(6, 0, 10) > C.pitchFor(5, 0, 10));
  assert.equal(C.pitchFor(99, 0, 10), C.HIGH_HZ);
});

test('pan runs from the left ear to the right ear', () => {
  assert.equal(C.panFor(0, 11), -0.8);
  assert.ok(Math.abs(C.panFor(10, 11) - 0.8) < 1e-9);
  assert.equal(C.panFor(0, 1), 0);
});

test('pointText gives value, change from previous point, and first/last markers', () => {
  const bean = lessons.find((l) => l.id === 'bean');
  assert.equal(C.pointText(bean, 0), 'Day 0: height 0 centimetres. First point.');
  assert.equal(C.pointText(bean, 5), 'Day 5: height 5.5 centimetres. Up 2.5 centimetres from Day 4.');
  assert.equal(C.pointText(bean, 10), 'Day 10: height 10 centimetres. Up 0.4 centimetres from Day 9. Last point.');
  const bus = lessons.find((l) => l.id === 'bus');
  assert.equal(C.pointText(bus, 4), 'Minute 8: distance from home 2.4 kilometres. No change from Minute 6.');
  assert.equal(C.pointText(lessons.find((l) => l.id === 'line'), 3), 'x = 0: y = -3. Up 2 from x = -1.');
  const temp = lessons.find((l) => l.id === 'temp');
  assert.equal(C.pointText(temp, 3), 'Hour 6: temperature -2.5 degrees Celsius. Up 1 degree Celsius from Hour 4.');
  assert.equal(C.pointText({ xLabel: 'Day', xName: 'Day', yLabel: 'Mass', ySpoken: 'grams', points: [[0, 2], [1, 1]] }, 1), 'Day 1: mass 1 gram. Down 1 gram from Day 0. Last point.');
});

test('describeAxes describes the frame without giving away the answer', () => {
  for (const l of lessons) {
    const d = C.describeAxes(l);
    assert.match(d, new RegExp(l.points.length + ' points'));
    // The answer option text must never appear in the summary.
    assert.ok(!d.includes(l.options[l.answer]), `${l.id} summary leaks the answer`);
    assert.ok(!/highest|lowest|steepest|stopped|coldest/i.test(d), `${l.id} summary describes the trend`);
  }
  const temp = lessons.find((l) => l.id === 'temp');
  assert.match(C.describeAxes(temp), /below zero/);
});

test('every practice answer is backed by its data', () => {
  const byId = Object.fromEntries(lessons.map((l) => [l.id, l]));
  const ys = (l) => l.points.map((p) => p[1]);
  // bus: flat between minute 6 and 10
  assert.deepEqual(byId.bus.points.filter((p) => p[1] === 2.4).map((p) => p[0]), [6, 8, 10]);
  // bean: biggest rise is day 4 -> 5
  const rises = byId.bean.points.slice(1).map((p, i) => p[1] - byId.bean.points[i][1]);
  assert.equal(rises.indexOf(Math.max(...rises)), 4);
  // temp: minimum at hour 4
  assert.equal(byId.temp.points[ys(byId.temp).indexOf(Math.min(...ys(byId.temp)))][0], 4);
  // line: y at x = 0 is -3
  assert.equal(byId.line.points.find((p) => p[0] === 0)[1], -3);
  // ball: maximum at 1 s
  assert.equal(byId.ball.points[ys(byId.ball).indexOf(Math.max(...ys(byId.ball)))][0], 1);
  for (const l of lessons) assert.ok(l.answer >= 0 && l.answer < l.options.length);
});

test('axisRange includes zero when the data is near it and gives round ticks', () => {
  const r = C.axisRange([0.5, 10]);
  assert.equal(r.min, 0);
  assert.equal(r.max, 10);
  assert.deepEqual(r.ticks, [0, 2, 4, 6, 8, 10]);
  const t = C.axisRange([-3.5, 6]);
  assert.ok(t.min <= -3.5 && t.max >= 6 && t.ticks.includes(0));
});

test('share links round-trip, including non-English text', () => {
  const g = { title: 'Croissance du haricot', xLabel: 'Jour', xUnit: '', yLabel: 'Hauteur', yUnit: 'cm', question: '¿Cuándo creció más?', points: [[0, 0], [1, 1.5], [2, 4]] };
  const back = C.decodeShare(C.encodeShare(g));
  assert.deepEqual(back.errors, []);
  assert.deepEqual(back.graph, g);
});

test('damaged or hostile share links are refused, not trusted', () => {
  assert.equal(C.decodeShare('%%%').graph, null);
  assert.equal(C.decodeShare('').graph, null);
  const bad = Buffer.from(JSON.stringify({ v: 1, t: 'x', x: 'a', y: 'b', d: [[0, 1], [0, 2]] })).toString('base64url');
  assert.match(C.decodeShare(bad).errors[0].message, /not valid/);
  const longTitle = Buffer.from(JSON.stringify({ v: 1, t: 'x'.repeat(500), x: 'a', y: 'b', d: [[0, 1], [1, 2]] })).toString('base64url');
  assert.equal(C.decodeShare(longTitle).graph, null);
  const strings = Buffer.from(JSON.stringify({ v: 1, t: 'x', x: 'a', y: 'b', d: [['0', 1], [1, 2]] })).toString('base64url');
  assert.equal(C.decodeShare(strings).graph, null);
});

test('validateGraph points every error at its form field', () => {
  const r = C.validateGraph({ title: '', xLabel: 'Day', yLabel: '', data: '0,1' });
  const fields = r.errors.map((e) => e.field).sort();
  assert.deepEqual(fields, ['data', 'title', 'yLabel']);
});
