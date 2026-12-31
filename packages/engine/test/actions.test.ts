import { describe, expect, it } from 'vitest';
import * as module from '../src/actions';
import {
  actions,
  anchorRun,
  answerCheckin,
  answerStill,
  bringBack,
  checkPlan,
  callItAPause,
  carryOn,
  chooseBuild,
  confirmAnchor,
  continueJourney,
  endJourney,
  evaluate,
  graduate,
  graduateLater,
  nameAnchor,
  pairStage,
  reminderSeen,
  choosePlaceHue,
  choosePlaceKind,
  choosePlaceMarker,
  choosePlaceSide,
  markerKinds,
  resolveMarker,
  withdrawPlaceKind,
  movePlace,
  removeAnchor,
  resumeJourney,
  withdrawPlace,
  skipStage,
  startJourney,
  stayHere,
  stepBack,
  undoSkip,
  withdraw,
} from '../src';
import type { Journey, Snapshot } from '../src';
import { loadVectors } from './vector-support';

/** The active run and journey of a vector's input. */
const fromVector = (file: string) => {
  const vector = loadVectors().find((v) => v.file === file);
  if (!vector || vector.kind === 'diff') throw new Error(file);
  const snapshot = vector.input as Snapshot;
  const run = evaluate(snapshot).active;
  if (!run) throw new Error(file);
  return { run, journey: snapshot.journeys[0] as Journey };
};

const valley = (file: string) => {
  const vector = loadVectors().find((v) => v.file === file);
  if (!vector || vector.kind === 'diff') throw new Error(file);
  return evaluate(vector.input as Snapshot);
};

// The record-writing actions both hosts use (docs/data-model.md §2); the
// plugin's tests check startJourney, bindStage and continueJourney with
// real journeys. engine-cli.mjs looks actions up by these names.
describe('actions', () => {
  it('are callable by name for engine-cli.mjs', () => {
    expect(Object.keys(actions).sort()).toEqual([
      'anchorRun',
      'answerCheckin',
      'answerStill',
      'bindStage',
      'bringBack',
      'callItAPause',
      'carryOn',
      'checkPlan',
      'chooseBuild',
      'choosePlaceHue',
      'choosePlaceKind',
      'choosePlaceMarker',
      'choosePlaceSide',
      'confirmAnchor',
      'continueJourney',
      'endJourney',
      'forgetJourney',
      'graduate',
      'graduateLater',
      'movePlace',
      'nameAnchor',
      'pairStage',
      'pauseJourney',
      'reminderSeen',
      'removeAnchor',
      'removeRun',
      'repeatPause',
      'resumeJourney',
      'skipStage',
      'startJourney',
      'stayHere',
      'stepBack',
      'undoSkip',
      'withdraw',
      'withdrawPlace',
      'withdrawPlaceKind',
    ]);
  });

  it("name an anchor in the user's words: a routine or a fixed time, one line, with its name", () => {
    expect(
      nameAnchor({ anchorId: 'm1', anchor: { kind: 'routine', words: '  getting   up. ' } }),
    ).toEqual({ 'anchor:m1': { kind: 'routine', words: 'getting up' } });
    expect(
      nameAnchor({
        anchorId: 'm2',
        anchor: { kind: 'time', time: '21:00', words: 'ignored' },
        name: ' Evening ',
      }),
    ).toEqual({ 'anchor:m2': { kind: 'time', time: '21:00', name: 'Evening' } });
    expect(
      nameAnchor({ anchorId: 'm1', anchor: { kind: 'routine', words: 'x'.repeat(50) } }),
    ).toEqual({ 'anchor:m1': { kind: 'routine', words: 'x'.repeat(40) } });
    // Without usable words or time nothing is written.
    expect(nameAnchor({ anchorId: 'm1', anchor: { kind: 'routine', words: ' . ' } })).toEqual({});
    expect(nameAnchor({ anchorId: 'm1', anchor: { kind: 'time', time: '9 pm' } })).toEqual({});
  });

  it('tie a run to an anchor, or to a step that stands there; starting a journey does the same', () => {
    expect(anchorRun({ runId: 'r', anchorId: 'm1' })).toEqual({
      'run-anchor:r': { anchorId: 'm1' },
    });
    expect(anchorRun({ runId: 'r', anchorId: 'm1', after: 'r0' })).toEqual({
      'run-anchor:r': { anchorId: 'm1', after: 'r0' },
    });
    const journey = (loadVectors()[0] as { input: Snapshot }).input.journeys[0] as Journey;
    const started = startJourney({
      runId: 'r',
      journey,
      startDay: '2026-11-12',
      anchor: { anchorId: 'm1', after: 'r0' },
    });
    expect(started['run-anchor:r']).toEqual({ anchorId: 'm1', after: 'r0' });
    expect(Object.keys(startJourney({ runId: 'r', journey, startDay: '2026-11-12' }))).toEqual([
      'run:r',
      `stage:r:${journey.stages[0]?.id}`,
    ]);
  });

  it('confirm the anchor of journeys from before anchors once, for every run of the journey', () => {
    const vector = loadVectors().find((v) => v.file === 'anchor-before-anchors.json');
    const view = evaluate((vector as { input: Snapshot }).input);
    expect(
      confirmAnchor(view, {
        journeyId: 'test-daily',
        anchorId: 'm1',
        anchor: { kind: 'routine', words: 'getting up' },
      }),
    ).toEqual({
      'anchor:m1': { kind: 'routine', words: 'getting up' },
      'run-anchor:r2': { anchorId: 'm1' },
      'run-anchor:r1': { anchorId: 'm1' },
    });
    // No such group, words that are none, or an anchor that does not exist: nothing.
    expect(
      confirmAnchor(view, {
        journeyId: 'x',
        anchorId: 'm1',
        anchor: { kind: 'time', time: '07:00' },
      }),
    ).toEqual({});
    expect(
      confirmAnchor(view, { journeyId: 'test-daily', anchorId: 'm1', anchor: { kind: 'routine' } }),
    ).toEqual({});
    expect(confirmAnchor(view, { journeyId: 'test-daily', anchorId: 'm1' })).toEqual({});
    // To an anchor the user already has: only the runs are tied.
    const resting = loadVectors().find((v) => v.file === 'anchor-record-withdrawn.json');
    expect(
      confirmAnchor(evaluate((resting as { input: Snapshot }).input), {
        journeyId: 'test-daily',
        anchorId: 'm1',
      }),
    ).toEqual({ 'run-anchor:r2': { anchorId: 'm1' } });
  });

  it('remove an anchor only where nothing stands', () => {
    const empty = loadVectors().find((v) => v.file === 'anchor-record-withdrawn.json');
    expect(removeAnchor(evaluate((empty as { input: Snapshot }).input), 'm1')).toEqual({
      'anchor:m1': '',
    });
    const used = loadVectors().find((v) => v.file === 'anchor-resting.json');
    const view = evaluate((used as { input: Snapshot }).input);
    expect(removeAnchor(view, 'm1')).toEqual({});
    expect(removeAnchor(view, 'm2')).toEqual({});
    expect(removeAnchor(view, 'm0')).toEqual({});
  });

  it('keep the offer to graduate quiet with "Not Now", only while the habit can graduate', () => {
    const finished = (file: string) => {
      const vector = loadVectors().find((v) => v.file === file);
      return evaluate((vector as { input: Snapshot }).input).finished[0] as NonNullable<
        ReturnType<typeof evaluate>['active']
      >;
    };
    expect(graduateLater(finished('graduation-qualifies.json'), '2026-11-11')).toEqual({
      'graduation-later:r1:c': { day: '2026-11-11' },
    });
    expect(graduateLater(finished('graduation-not-low-answer.json'), '2026-11-11')).toEqual({});
  });

  it('record what a host saw of a reminder, one record per stage', () => {
    expect(reminderSeen('r', 'walk', '2026-11-14', false)).toEqual({
      'reminder-seen:r:walk': { on: false, day: '2026-11-14' },
    });
  });

  it('write the weekly answer and withdrawals', () => {
    expect(answerCheckin('r', 'walk', '2026-W45', 6)).toEqual({
      'checkin:r:walk:2026-W45': { score: 6 },
    });
    expect(withdraw('run-end:r')).toEqual({ 'run-end:r': '' });
  });

  it('resume one journey and pause the active one', () => {
    expect(resumeJourney('a', '2026-11-06', 'b')).toEqual({
      'pause:b:2026-11-06': { action: 'pause', source: 'user' },
      'pause:a:2026-11-06': { action: 'resume', source: 'user' },
    });
    expect(endJourney('a', '2026-11-06')).toEqual({
      'run-end:a': { day: '2026-11-06', reason: 'abandoned' },
    });
  });

  it("write what a stage is paired with as one line of the user's words", () => {
    expect(pairStage('r', 'walk', '  my   podcast. ')).toEqual({
      'pair:r:walk': { text: 'my podcast' },
    });
    expect(pairStage('r', 'walk', 'x'.repeat(80))).toEqual({
      'pair:r:walk': { text: 'x'.repeat(60) },
    });
    expect(pairStage('r', 'walk', ' . ')).toEqual({ 'pair:r:walk': '' });
  });

  it('take the pairing along when continuing, unless the next stage has its own', () => {
    const met = fromVector('pair-met-station.json');
    expect(continueJourney(met.run, met.journey, '2026-11-10')).toEqual({
      'stage-done:r1:a': { day: '2026-11-10', dataFormat: 2 },
      'stage:r1:b': { acceptedDay: '2026-11-10' },
      'pair:r1:b': { text: 'my podcast' },
    });
    const own = {
      ...met.run,
      stations: met.run.stations.map((s, i) => (i === 1 ? { ...s, pair: 'tea' } : s)),
    };
    expect(Object.keys(continueJourney(own, met.journey, '2026-11-10'))).toEqual([
      'stage-done:r1:a',
      'stage:r1:b',
    ]);
  });

  it('write the plan check as one record of the answers given, none withdraws it', () => {
    expect(
      checkPlan('r', {
        wish: ' more  air ',
        obstacle: '',
        plan: `If it rains,\nthen I will walk indoors. ${'x'.repeat(200)}`,
      }),
    ).toEqual({
      'plan-check:r': {
        wish: 'more air',
        plan: `If it rains, then I will walk indoors. ${'x'.repeat(121)}`,
      },
    });
    expect(checkPlan('r', { wish: ' ', plan: '' })).toEqual({ 'plan-check:r': '' });
  });

  it("write the user's build choice as one record, empty choice withdraws it", () => {
    expect(chooseBuild('r', { ladder: 'home', hue: '' })).toEqual({
      'build:r': { ladder: 'home' },
    });
    expect(chooseBuild('r', {})).toEqual({ 'build:r': '' });
  });

  it('stay only at a met station; the record names the day', () => {
    expect(stayHere(fromVector('stay-no-answer.json').run, '2026-11-10')).toEqual({
      'stay:r1:a': { day: '2026-11-10' },
    });
    expect(stayHere(fromVector('stay-not-met-no-offer.json').run, '2026-11-05')).toEqual({});
  });

  it('skip a stage that has no task yet, in data format 3, and accept the next', () => {
    const fresh = fromVector('skip-undone.json');
    expect(skipStage(fresh.run, fresh.journey, '2026-11-03')).toEqual({
      'skip:r1:a': { day: '2026-11-03', dataFormat: 3 },
      'stage:r1:b': { acceptedDay: '2026-11-03' },
    });
    const bound = fromVector('stay-not-met-no-offer.json');
    expect(skipStage(bound.run, bound.journey, '2026-11-05')).toEqual({});
  });

  it('refuse to skip the last stage', () => {
    const last = fromVector('skip-last-stage-refused.json');
    expect(last.run.position.stage).toBe(2);
    expect(skipStage(last.run, last.journey, '2026-11-05')).toEqual({});
  });

  it('take the latest skip back while the next stage has no completion', () => {
    const skipped = fromVector('skip-last-stage-refused.json');
    expect(undoSkip(skipped.run, skipped.journey, 'b')).toEqual({
      'skip:r1:b': '',
      'stage:r1:c': '',
    });
    expect(undoSkip(skipped.run, skipped.journey, 'a')).toEqual({});
    const counted = fromVector('skip-completions-give-nothing.json');
    expect(undoSkip(counted.run, counted.journey, 'a')).toEqual({});
  });

  // Coming back after a long break (#82): the three choices of the card.
  it('carry on, or call the gap a pause, only while the card is due', () => {
    const { run } = fromVector('come-back-card.json');
    expect(carryOn(run, '2026-10-22')).toEqual({ 'carry-on:r1:b': { day: '2026-10-22' } });
    expect(callItAPause(run, '2026-10-22')).toEqual({
      'pause:r1:2026-10-09': { action: 'pause', source: 'user' },
      'pause:r1:2026-10-22': { action: 'resume', source: 'user' },
    });
    const early = fromVector('come-back-13-days.json').run;
    expect(carryOn(early, '2026-10-21')).toEqual({});
    expect(callItAPause(early, '2026-10-21')).toEqual({});
    expect(stepBack(early, '2026-10-21')).toEqual({});
  });

  it('start smaller in data format 4, alone or with the pause', () => {
    const { run } = fromVector('come-back-card.json');
    expect(stepBack(run, '2026-10-22')).toEqual({
      'step-back:r1:b:2026-10-22': { dataFormat: 4 },
    });
    expect(stepBack(run, '2026-10-22', { pause: true })).toEqual({
      'pause:r1:2026-10-09': { action: 'pause', source: 'user' },
      'pause:r1:2026-10-22': { action: 'resume', source: 'user' },
      'step-back:r1:b:2026-10-22': { dataFormat: 4 },
    });
  });

  it('refuse to start smaller without a finished stage before', () => {
    expect(stepBack(fromVector('come-back-no-completion.json').run, '2026-10-14')).toEqual({});
    expect(stepBack(fromVector('step-back-needs-finished-stage.json').run, '2026-10-22')).toEqual(
      {},
    );
  });

  it('continue from the smaller stage takes the stage left up again, nothing else', () => {
    const met = fromVector('step-back-met-offer.json');
    expect(continueJourney(met.run, met.journey, '2026-10-26')).toEqual({
      'step-back:r1:b:2026-10-22': { until: '2026-10-26', dataFormat: 4 },
    });
    const notMet = fromVector('step-back-counts-again.json');
    expect(continueJourney(notMet.run, notMet.journey, '2026-10-25')).toEqual({});
  });

  it('each stage keeps its own pairing over a step back and back', () => {
    const vector = loadVectors().find((v) => v.file === 'step-back-met-offer.json');
    if (!vector || vector.kind !== 'evaluate') throw new Error('vector');
    const snapshot = vector.input as Snapshot;
    const run = evaluate({
      ...snapshot,
      choices: {
        ...snapshot.choices,
        'pair:r1:a': { text: 'a podcast' },
        'pair:r1:b': { text: 'my playlist' },
      },
    }).active;
    if (!run) throw new Error('run');
    expect(run.stations.map((s) => s.pair)).toEqual(['a podcast', 'my playlist', undefined]);
    expect(continueJourney(run, snapshot.journeys[0] as Journey, '2026-10-26')).toEqual({
      'step-back:r1:b:2026-10-22': { until: '2026-10-26', dataFormat: 4 },
    });
  });

  it('never skip a stage that is walked again', () => {
    const gone = fromVector('step-back-task-gone.json');
    expect(gone.run.stations[0]?.state).toBe('unbound');
    expect(skipStage(gone.run, gone.journey, '2026-10-22')).toEqual({});
  });

  /** The finished run of a vector's input, and the snapshot to go on from. */
  const finishedOf = (file: string) => {
    const vector = loadVectors().find((v) => v.file === file);
    if (!vector || vector.kind !== 'evaluate') throw new Error(file);
    const snapshot = vector.input as Snapshot;
    const run = evaluate(snapshot).finished[0];
    if (!run) throw new Error(file);
    return { run, snapshot };
  };

  it('let a habit graduate only while it can, with what the user does with the task', () => {
    const { run } = finishedOf('graduation-qualifies.json');
    expect(graduate(run, '2026-11-11', 'end')).toEqual({
      'graduation:r1:c:2026-11-11': { choice: 'end' },
    });
    expect(graduate(run, '2026-11-11', 'keep')).toEqual({
      'graduation:r1:c:2026-11-11': { choice: 'keep' },
    });
    expect(graduate(run, '2026-11-11', 'other' as never)).toEqual({});
    expect(graduate(finishedOf('graduation-not-low-answer.json').run, '2026-11-11', 'end')).toEqual(
      {},
    );
    expect(graduate(finishedOf('graduated-not-followed.json').run, '2026-11-11', 'end')).toEqual(
      {},
    );
  });

  it('a graduated habit is graduated in the next view, whatever its task does', () => {
    const { run, snapshot } = finishedOf('graduation-qualifies.json');
    const after = evaluate({
      ...snapshot,
      choices: { ...snapshot.choices, ...graduate(run, '2026-11-11', 'keep') },
    }).finished[0];
    expect(after?.habit).toMatchObject({
      state: 'graduated',
      canGraduate: false,
      checkinDue: false,
      graduated: { day: '2026-11-11', choice: 'keep' },
    });
  });

  it('answer the question after graduation under the date it was due', () => {
    const due = finishedOf('graduated-check-asked-once.json');
    expect(answerStill(due.run, '2026-11-11', true)).toEqual({
      'graduation-check:r1:c:2026-11-01': { day: '2026-11-11', still: true },
    });
    const no = answerStill(due.run, '2026-11-11', false);
    expect(no).toEqual({
      'graduation-check:r1:c:2026-11-01': { day: '2026-11-11', still: false },
    });
    const after = evaluate({
      ...due.snapshot,
      choices: { ...due.snapshot.choices, ...no },
    }).finished[0];
    expect(after?.habit?.graduated).toEqual({
      day: '2026-09-20',
      choice: 'end',
      suggestBack: true,
    });
    // Nothing is due: nothing is written.
    expect(answerStill(finishedOf('graduated-check-not-yet.json').run, '2026-11-11', true)).toEqual(
      {},
    );
    expect(answerStill(finishedOf('graduation-qualifies.json').run, '2026-11-11', true)).toEqual(
      {},
    );
  });

  it('bring a graduated habit back by closing its record, never by withdrawing it', () => {
    const { run, snapshot } = finishedOf('graduated-kept-repeating.json');
    const back = bringBack(run, '2026-11-11');
    expect(back).toEqual({ 'graduation:r1:c:2026-11-01': { choice: 'keep', until: '2026-11-11' } });
    const after = evaluate({ ...snapshot, choices: { ...snapshot.choices, ...back } }).finished[0];
    expect(after?.habit).toMatchObject({ state: 'maintained', backDay: '2026-11-11' });
    expect(after?.habit?.graduated).toBeUndefined();
    expect(bringBack(finishedOf('graduation-qualifies.json').run, '2026-11-11')).toEqual({});
  });

  it('movePlace swaps a place with its neighbour and writes the whole order', () => {
    const view = valley('valley-default-order.json');
    // a2, a1, a5, a3, a0, a4: a1 moves earlier, so a1 and a2 swap
    expect(movePlace(view, 'a1', 'earlier')).toEqual({
      'place:a1': { position: 0 },
      'place:a2': { position: 1 },
      'place:a5': { position: 2 },
      'place:a3': { position: 3 },
      'place:a0': { position: 4 },
      'place:a4': { position: 5 },
    });
    expect(movePlace(view, 'a2', 'earlier')).toEqual({});
    expect(movePlace(view, 'a4', 'later')).toEqual({});
    expect(movePlace(view, 'nowhere', 'later')).toEqual({});
  });

  it('movePlace keeps the side and hue the user picked', () => {
    const view = valley('valley-moved-place.json');
    // order: a2 (0), a1 (1), a3: a3 earlier swaps with a1
    const changes = movePlace(view, 'a3', 'earlier');
    expect(changes).toEqual({ 'place:a3': { position: 1 }, 'place:a1': { position: 2 } });
  });

  it('chooses and gives back a side and a hue', () => {
    const view = valley('valley-hue-chosen.json');
    expect(choosePlaceHue(view, 'p1', 'rose')).toEqual({ 'place:p1': { hue: 'rose' } });
    expect(choosePlaceHue(view, 'p1', 'gold')).toEqual({});
    expect(choosePlaceHue(view, 'p2', undefined)).toEqual({ 'place:p2': '' });
    expect(choosePlaceSide(view, 'p2', 'left')).toEqual({
      'place:p2': { hue: 'meadow', side: 'left' },
    });
    expect(choosePlaceSide(view, 'nowhere', 'left')).toEqual({});
    expect(withdrawPlace('p2')).toEqual({ 'place:p2': '' });
  });

  it('chooses, changes and gives back the kind and the marker of a place (#158)', () => {
    const view = valley('valley-kind-changed-after-version-3.json');
    // the record also holds the side: only the field changes
    expect(choosePlaceKind(view, 'm1', 'well')).toEqual({
      'place:m1': { ladder: 'well', side: 'left' },
    });
    expect(choosePlaceKind(view, 'm1', 'castle')).toEqual({});
    expect(choosePlaceKind(view, 'm1', 'constructor')).toEqual({});
    expect(choosePlaceKind(view, 'm1', undefined)).toEqual({ 'place:m1': { side: 'left' } });
    expect(choosePlaceMarker(view, 'm1', 'flowers')).toEqual({
      'place:m1': { ladder: 'lookout', side: 'left', marker: 'flowers' },
    });
    expect(choosePlaceMarker(view, 'm1', 'balloons')).toEqual({});
    expect(choosePlaceKind(view, 'nowhere', 'well')).toEqual({});
    // side and hue keep the kind
    expect(choosePlaceSide(view, 'm1', 'right')).toEqual({
      'place:m1': { ladder: 'lookout', side: 'right' },
    });
    // the kind chosen before the first version is withdrawn with it: the
    // journey's own ladder applies again
    expect(withdrawPlaceKind(view, 'm1')).toEqual({ 'place:m1': { side: 'left' }, 'build:r1': '' });
    expect(withdrawPlace('m1', view)).toEqual({ 'place:m1': '', 'build:r1': '' });
    expect(withdrawPlace('m1')).toEqual({ 'place:m1': '' });
    // nothing else left: the record is withdrawn
    const only = valley('valley-kind-chosen.json');
    expect(choosePlaceKind(only, 'm1', undefined)).toEqual({ 'place:m1': '' });
  });

  it('the marker kinds offered are those every ladder draws, flowers first', () => {
    const ladder = (markers: string[]) => ({ versions: 5, hue: 'water', markers });
    const list = (ladders: Record<string, ReturnType<typeof ladder>>) => ({
      defaultLadder: 'a',
      ladders,
      hues: ['water'],
    });
    expect(markerKinds()).toEqual(['flowers']);
    expect(
      markerKinds(list({ a: ladder(['birds', 'flowers']), b: ladder(['flowers', 'birds']) })),
    ).toEqual(['flowers', 'birds']);
    // a kind one ladder does not draw is not offered
    expect(markerKinds(list({ a: ladder(['flowers', 'birds']), b: ladder(['flowers']) }))).toEqual([
      'flowers',
    ]);
  });

  it('a marker kind that is not in the list falls back to flowers; a list with more kinds keeps the pick', () => {
    expect(resolveMarker('balloons')).toBe('flowers');
    expect(resolveMarker(undefined)).toBe('flowers');
    expect(resolveMarker('birds', { defaultMarker: 'flowers', kinds: ['flowers', 'birds'] })).toBe(
      'birds',
    );
  });

  it('removeAnchor takes the place record with the anchor only when the user picked something', () => {
    const view = valley('valley-hue-chosen.json');
    expect(removeAnchor(view, 'p2')).toEqual({ 'anchor:p2': '', 'place:p2': '' });
    expect(removeAnchor(view, 'p1')).toEqual({ 'anchor:p1': '' });
  });

  it('lists every exported action in the table engine-cli.mjs answers from', () => {
    const exported = Object.entries(module).filter(
      ([name, value]) => typeof value === 'function' && name !== 'actions',
    );
    const missing = exported.filter(([name]) => !Object.hasOwn(module.actions, name));
    expect(missing.map(([name]) => name)).toEqual([]);
    // and the table holds the exported function itself, under its own name
    for (const [name, fn] of exported)
      expect(module.actions[name as keyof typeof module.actions], name).toBe(fn);
    expect(Object.keys(module.actions).sort()).toEqual(exported.map(([name]) => name).sort());
  });

  it('answers the place actions of #158 by name from the table, as engine-cli.mjs does', () => {
    const view = valley('valley-kind-chosen.json');
    const call = (name: keyof typeof module.actions, ...args: unknown[]) =>
      (module.actions[name] as (...a: unknown[]) => unknown)(...args);
    expect(call('choosePlaceKind', view, 'm1', 'well')).toEqual({ 'place:m1': { ladder: 'well' } });
    expect(call('choosePlaceMarker', view, 'm1', 'flowers')).toEqual({
      'place:m1': { ladder: 'garden', marker: 'flowers' },
    });
    expect(call('withdrawPlaceKind', view, 'm1')).toEqual({ 'place:m1': '', 'build:r1': '' });
  });
});
