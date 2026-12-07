import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTree, treeToJSON, treeFromJSON, TEMPLATES } from '../js/tree.js';

test('Vierbeiner: Spitzen = Kopf, 4 Beine, Schwanz, Ohren', () => {
  const t = buildTree('vierbeiner', {});
  assert.equal(t.leaves.length, 1 + 4 + 1 + 2);
  assert.equal(t.edges.length, t.nodes.length - 1); // Baum: zusammenhängend, kreisfrei
  const t2 = buildTree('vierbeiner', { ohren: 0, schwanz: 0, beine: 1.2 });
  assert.equal(t2.leaves.length, 5);
  assert.ok(t2.edges.filter(e => /bein/.test(t2.nodes[e.b].name)).every(e => e.length === 1.2));
});

test('alle Vorlagen ergeben gültige Bäume', () => {
  for (const k of Object.keys(TEMPLATES)) {
    const t = buildTree(k, {});
    assert.equal(t.edges.length, t.nodes.length - 1, k);
    assert.ok(t.leaves.length >= 3, k);
  }
  assert.equal(buildTree('insekt', { beinpaare: 4, fluegel: 0 }).leaves.length, 2 + 8 + 1); // Fühler, Beine, Hinterleib
});

test('Speichern und Laden (mit Begrenzung der Werte)', () => {
  const t = buildTree('vierbeiner', { hals: 0.9, ohren: 1 });
  const { tree, photo } = treeFromJSON(treeToJSON(t, { x: 1 }));
  assert.deepEqual(tree.params, t.params);
  assert.deepEqual(photo, { x: 1 });
  const bad = treeFromJSON({ falt_tree: 1, template: 'vierbeiner', params: { beine: 99, hals: 'x' } }).tree;
  assert.equal(bad.params.beine, 1.5);
  assert.equal(bad.params.hals, 0.4);
  assert.throws(() => treeFromJSON('{}'));
});
