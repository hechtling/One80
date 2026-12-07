import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFoldability } from '../js/check.js';
import { birdBase, emptySquare, foldFromSegments } from '../js/fold.js';

const sq = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
// Strahlen vom Mittelpunkt (cx,cy) bis zum Rand: [[Winkel in Grad, 'M'|'V'], ...]
function star(rays, c = [0, 0]) {
  const segs = sq.map((p, i) => ({ a: p, b: sq[(i + 1) % 4], assignment: 'B' }));
  for (const [d, asg] of rays) {
    const r = d * Math.PI / 180, dx = Math.cos(r), dy = Math.sin(r);
    const t = Math.min(...[dx ? ((dx > 0 ? 0.5 : -0.5) - c[0]) / dx : Infinity, dy ? ((dy > 0 ? 0.5 : -0.5) - c[1]) / dy : Infinity]);
    segs.push({ a: c, b: [c[0] + dx * t, c[1] + dy * t], assignment: asg });
  }
  return foldFromSegments(segs);
}

test('gültig: Wasserbombenbasis, Vogelbasis, leeres Quadrat', () => {
  const wb = star([[0, 'M'], [45, 'V'], [135, 'V'], [180, 'M'], [225, 'V'], [315, 'V']]);
  assert.ok(checkFoldability(wb).ok);
  const bird = checkFoldability(birdBase());
  assert.ok(bird.ok, JSON.stringify(bird.bad));
  assert.equal(bird.checked, 5);
  assert.ok(checkFoldability(emptySquare()).ok);
});

test('ungültig: Maekawa (4 Berg / 4 Tal)', () => {
  const r = checkFoldability(star([0, 45, 90, 135, 180, 225, 270, 315].map((d, i) => [d, i % 2 ? 'V' : 'M'])));
  assert.equal(r.bad.length, 1);
  assert.match(r.bad[0].errors.join(), /Maekawa/);
});

test('ungültig: Kawasaki (schiefer Knoten)', () => {
  const r = checkFoldability(star([[0, 'M'], [80, 'M'], [180, 'M'], [270, 'V']]));
  assert.ok(!r.ok);
  assert.match(r.bad[0].errors.join(), /Kawasaki/);
  assert.doesNotMatch(r.bad[0].errors.join(), /Maekawa/);
});

test('ungültig: Groß-klein-groß', () => {
  const r = checkFoldability(star([[0, 'M'], [60, 'M'], [150, 'M'], [270, 'V']]));
  assert.equal(r.bad.length, 1);
  assert.deepEqual(r.bad[0].errors.length, 1);
  assert.match(r.bad[0].errors[0], /Groß-klein-groß/);
  // gleiche Geometrie, kleinster Sektor mit Berg/Tal → gültig
  assert.ok(checkFoldability(star([[0, 'V'], [60, 'M'], [150, 'M'], [270, 'M']])).ok);
});

test('ungültig: Faltrichtung wechselt mitten auf einer Linie / loses Faltende', () => {
  const segs = sq.map((p, i) => ({ a: p, b: sq[(i + 1) % 4], assignment: 'B' }));
  segs.push({ a: [-0.5, 0], b: [0, 0], assignment: 'M' }, { a: [0, 0], b: [0.5, 0], assignment: 'V' });
  assert.match(checkFoldability(foldFromSegments(segs)).bad[0].errors.join(), /Maekawa/);
  const dangling = foldFromSegments([...segs.slice(0, 4), { a: [-0.5, 0], b: [0.1, 0.1], assignment: 'V' }]);
  assert.match(checkFoldability(dangling).bad[0].errors.join(), /ungerade/);
});
