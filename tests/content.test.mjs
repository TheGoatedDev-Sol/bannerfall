// Integrity checks for the game's content tables. These run in Node, without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASSES,
  MAX_LEVEL,
  MOBS,
  NPCS,
  OBJ,
  PLACES,
  QUESTS,
  RACES,
  SPECS,
  ZI,
  ZONES,
  mobXp,
  questXp,
  xpNeed,
} from '../js/data.js';
import { HOLD_AT } from '../js/holds.js';

const questIds = new Set(QUESTS.map(q => q.id));
const npcZone = new Map(NPCS.map(n => [n[0], n[3]]));
const targetOf = q => q.goal.kill?.[0] ?? q.goal.drop?.[0];

/** Run a check over every item and report all failures together. */
function assertAll(items, check) {
  const failures = items.map(check).filter(Boolean);
  assert.deepEqual(failures, []);
}

test('there are six races and six classes, each class with eight abilities and three specialisations', () => {
  assert.equal(Object.keys(RACES).length, 6);
  assert.equal(Object.keys(CLASSES).length, 6);
  for (const [id, cls] of Object.entries(CLASSES)) {
    assert.equal(cls.ab.length, 8, `${id} abilities`);
    assert.equal(SPECS[id].length, 3, `${id} specialisations`);
  }
});

test('zones cover every level from 1 to the cap', () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    assert.ok(
      ZONES.some(z => !z.pvp && z.lv[0] <= level && level <= z.lv[1]),
      `no zone for level ${level}`,
    );
  }
});

test('quest ids are unique', () => {
  assert.equal(questIds.size, QUESTS.length);
});

test('every quest has a giver in the right zone', () => {
  assertAll(QUESTS, q => {
    if (!npcZone.has(q.by)) return `${q.id}: unknown giver ${q.by}`;
    if (q.z !== 'field' && npcZone.get(q.by) !== q.z) return `${q.id}: giver ${q.by} is in another zone`;
  });
});

test('quest prerequisites exist and never form a loop', () => {
  const byId = new Map(QUESTS.map(q => [q.id, q]));
  assertAll(QUESTS, q => {
    const seen = new Set();
    for (let at = q; at?.pre; at = byId.get(at.pre)) {
      if (!byId.has(at.pre)) return `${at.id}: unknown prerequisite ${at.pre}`;
      if (seen.has(at.id)) return `${q.id}: prerequisite loop`;
      seen.add(at.id);
    }
  });
});

test('quest targets exist, live in the quest zone and suit its level', () => {
  assertAll(QUESTS, q => {
    const id = targetOf(q);
    if (!id) return;
    const mob = MOBS[id];
    if (!mob) return `${q.id}: unknown creature ${id}`;
    if (mob.z !== q.z) return `${q.id}: ${id} lives in ${mob.z}`;
    if (mob.lv[0] > q.lv + 1) return `${q.id}: ${id} is too high for level ${q.lv}`;
    const population = mob.at.reduce((sum, group) => sum + group[3], 0);
    if (!mob.boss && population < 4 && population < (q.goal.kill?.[1] ?? 0)) return `${q.id}: too few ${id}`;
  });
});

test('quest objects, conversations and ambushes refer to things that exist', () => {
  assertAll(QUESTS, q => {
    const { use, talk } = q.goal;
    if (use) {
      const [id, count] = use;
      if (!OBJ[id]) return `${q.id}: unknown object ${id}`;
      const placed = PLACES[q.z]?.objs[id] ?? HOLD_AT[id];
      if (placed && placed.length < count) return `${q.id}: only ${placed.length} of ${count} ${id} placed`;
    }
    if (talk && !npcZone.has(talk)) return `${q.id}: unknown character ${talk}`;
    if (q.amb && !MOBS[q.amb[0]]) return `${q.id}: unknown ambusher ${q.amb[0]}`;
  });
});

test('every creature belongs to a known zone', () => {
  assertAll(Object.entries(MOBS), ([id, mob]) => (Object.hasOwn(ZI, mob.z) ? null : `${id}: unknown zone ${mob.z}`));
});

test('experience rewards and requirements rise with level', () => {
  for (let level = 2; level < MAX_LEVEL; level++) {
    assert.ok(xpNeed(level) > xpNeed(level - 1), `xpNeed(${level})`);
    assert.ok(mobXp(level) > mobXp(level - 1), `mobXp(${level})`);
    assert.ok(questXp(level) >= questXp(level - 1), `questXp(${level})`);
  }
});
