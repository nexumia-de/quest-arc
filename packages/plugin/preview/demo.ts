import type { Task } from '@super-productivity/plugin-api';

import { isoWeek, quickJourney, type QuickAnswers } from '@questarc/engine';

import en from '../../../content/i18n/en.json';

import { habitDemo, isHabitScenario, type HabitScenario } from './demo-habits';
import { isMomentScenario, momentsDemo, type MomentScenario } from './demo-moments';
import { isValleyScenario, valleyDemo, type ValleyScenario } from './demo-valley';
import { own } from './demo-words';

/**
 * Demo datasets for the preview and screenshots (never real tasks). Days
 * are relative to `today`, so pictures look the same on any date.
 *
 * Every journey starts from the moment "After getting up" (#96); the
 * home shows it, and its growing step opens the journey.
 *
 * - welcome: first start; empty: no journey (the last one was ended)
 * - journey: stage 2 of "A gentle morning" with one gap
 * - before-anchors: the same journey as QuestArc before anchors left it,
 *   without a moment: the home asks once whether it is the user's
 * - moments, moments-chain, moments-rest: several moments (demo-moments.ts)
 * - reminder: the same journey with a reminder on its task and two
 *   weekly answers of 5 or more: it may not be needed any more (#60)
 * - paired: the same journey, the stage paired with something the user enjoys (#58)
 * - hard-week: two missed days in a row, with the user's plan check (#59)
 * - met: the current stage's condition is met
 * - stayed: the same, and the user chose to stay a while (#81)
 * - skipped: the first stage was passed with "I already do this" (#81)
 * - comeback: nothing counted for 18 days: the card after a long break (#82)
 * - smaller: the same, and the user started smaller three days ago
 * - unbound: the current stage has no recurring task yet
 * - newer: the journey was continued by a newer QuestArc (read-only)
 * - build: stage 3 under way: the thing stands, some of its flowers in
 *   bud (#100, #152); `preview.tick()` ticks today off
 * - build-ready: stage 3 met: every flower open
 * - build-home, build-garden, build-lookout: stage 3 under way, the user
 *   picked that thing (the plain `build` is the journey's Well)
 * - habit, graduate, graduated, not-really, brought-back: the habit a
 *   finished journey leaves (demo-habits.ts, flow F)
 */

export type Scenario =
  | 'welcome'
  | 'empty'
  | 'own-journey'
  | 'journey'
  | 'reminder'
  | 'before-anchors'
  | MomentScenario
  | 'paired'
  | 'hard-week'
  | 'met'
  | 'stayed'
  | 'skipped'
  | 'comeback'
  | 'smaller'
  | 'unbound'
  | 'newer'
  | 'build'
  | 'build-ready'
  | 'build-home'
  | 'build-garden'
  | 'build-lookout'
  | ValleyScenario
  | HabitScenario;

const DAY_MS = 86_400_000;
const STAGES = ['water', 'stretch-1', 'stretch-5', 'plan-day'];

export interface DemoData {
  tasks: Record<string, Partial<Task> & { id: string }>;
  repeatCfgs: Record<string, Record<string, unknown>>;
  data: Record<string, string>;
}

export const demoData = (scenario: Scenario, today: string): DemoData => {
  const data: Record<string, string> = {};
  const tasks: DemoData['tasks'] = {};
  const repeatCfgs: DemoData['repeatCfgs'] = {};
  if (scenario === 'welcome') return { tasks, repeatCfgs, data };
  if (isHabitScenario(scenario)) return habitDemo(scenario, today);
  if (isMomentScenario(scenario)) return momentsDemo(scenario, today);
  if (isValleyScenario(scenario)) return valleyDemo(scenario, today);
  const build = scenario.startsWith('build');

  const todayMs = Date.parse(`${today}T12:00:00Z`);
  const day = (offset: number): string =>
    new Date(todayMs - offset * DAY_MS).toISOString().slice(0, 10);
  const long = scenario === 'comeback' || scenario === 'smaller';
  const current = build ? 2 : 1;
  // The day the current stage was accepted, as days before today.
  const since = long ? 30 : 10;
  const start = day(since + current * 9);
  const accepted = day(since);
  const record = (key: string, value: unknown) => {
    data[key] = JSON.stringify(value);
  };
  record('run:demo', {
    journeyId: 'gentle-morning',
    journeyVersion: 1,
    startDay: start,
    ...(long ? { why: own('I want my mornings to start calmly.') } : {}),
  });
  if (scenario !== 'before-anchors') {
    record('anchor:morning', { kind: 'routine', words: own('getting up') });
    record('run-anchor:demo', { anchorId: 'morning' });
  }
  if (scenario === 'empty' || scenario === 'own-journey') {
    record('run-end:demo', { day: day(1), reason: 'abandoned' });
    // A journey of the user's own, as the quick form or an import keeps it (#40).
    if (scenario === 'own-journey') {
      const answers: QuickAnswers = {
        language: 'en',
        name: 'Reading at night',
        action: 'read',
        anchor: 'brushing my teeth',
        measure: 'pages',
        steps: [1, 5, 10, 20],
        schedule: { type: 'daily' },
        ladder: 'garden',
        daypart: 'evening',
        taken: [],
      };
      const { journey } = quickJourney(answers, en);
      record(`journey:${journey.id}`, journey);
    }
    return { tasks, repeatCfgs, data };
  }
  for (let i = 0; i < current; i += 1) {
    const stage = STAGES[i] as string;
    record(`stage:demo:${stage}`, { acceptedDay: day(since + (current - i) * 9) });
    if (scenario === 'skipped') record(`skip:demo:${stage}`, { day: day(10), dataFormat: 3 });
    else
      record(`stage-done:demo:${stage}`, {
        day: day(since + (current - i - 1) * 9),
        dataFormat: 2,
      });
  }
  const stage = STAGES[current] as string;
  record(`stage:demo:${stage}`, { acceptedDay: accepted });
  if (scenario === 'unbound') {
    // Recurring tasks the user already has: one a journey can follow, one not.
    repeatCfgs.stretch = {
      id: 'stretch',
      title: own('Morning stretch'),
      isPaused: false,
      repeatCycle: 'DAILY',
      repeatEvery: 1,
    };
    repeatCfgs.bills = {
      id: 'bills',
      title: own('Pay the bills'),
      isPaused: false,
      repeatCycle: 'MONTHLY',
      repeatEvery: 1,
    };
    return { tasks, repeatCfgs, data };
  }

  repeatCfgs.demo = {
    id: 'demo',
    title: own('Morning routine'),
    isPaused: false,
    repeatCycle: 'DAILY',
    repeatEvery: 1,
    startDate: accepted,
  };
  const doneOffsets =
    scenario === 'met' || scenario === 'stayed' || scenario === 'build-ready'
      ? [6, 5, 4, 3, 2, 1]
      : long
        ? [30, 29, 28, 26, 25, 23, 22, 20, 19, 18]
        : build
          ? [4, 2, 1]
          : scenario === 'hard-week'
            ? [10, 9, 8, 7, 5, 4]
            : [10, 9, 8, 7, 5, 4, 2];
  const done = (cfgId: string, title: string, offset: number) => {
    const d = day(offset);
    tasks[`rpt_${cfgId}_${d}`] = {
      id: `rpt_${cfgId}_${d}`,
      title,
      isDone: true,
      doneOn: Date.parse(`${d}T07:30:00Z`),
      repeatCfgId: cfgId,
      dueDay: d,
      created: Date.parse(`${d}T12:00:00Z`),
      timeSpentOnDay: {},
    } as Partial<Task> & { id: string };
  };
  for (const offset of doneOffsets) done('demo', own('Morning routine'), offset);
  if (long) {
    // The first stage's task still repeats, so starting smaller can use it.
    repeatCfgs.water = {
      id: 'water',
      title: own('Glass of water'),
      isPaused: false,
      repeatCycle: 'DAILY',
      repeatEvery: 1,
      startDate: start,
    };
    done('water', own('Glass of water'), since + 1);
    record('binding:demo:water', {
      taskId: `rpt_water_${day(since + 1)}`,
      repeatCfgId: 'water',
      day: start,
    });
  }
  if (scenario === 'smaller') {
    record(`step-back:demo:${stage}:${day(3)}`, { dataFormat: 4 });
    for (const offset of [3, 2, 1]) done('water', own('Glass of water'), offset);
  }
  record(`binding:demo:${stage}`, {
    taskId: `rpt_demo_${day(since)}`,
    repeatCfgId: 'demo',
    day: accepted,
  });
  if (scenario === 'reminder') {
    Object.assign(repeatCfgs.demo as object, { startTime: '7:00', remindAt: 'AtStart' });
    record(`checkin:demo:${stage}:${isoWeek(day(7))}`, { score: 5 });
    record(`checkin:demo:${stage}:${isoWeek(today)}`, { score: 6 });
  }
  if (scenario === 'paired') record(`pair:demo:${stage}`, { text: own('my morning playlist') });
  if (scenario === 'hard-week')
    record('plan-check:demo', {
      wish: own('A calm start into the day'),
      obstacle: own('Reaching for the phone first'),
      plan: own('If I reach for the phone, then I will put it down and fill the glass'),
    });
  if (scenario === 'stayed') record(`stay:demo:${stage}`, { day: day(1) });
  if (scenario === 'build-lookout') record('build:demo', { ladder: 'lookout', hue: 'sand' });
  if (scenario === 'build-home') record('build:demo', { ladder: 'home' });
  if (scenario === 'build-garden') record('build:demo', { ladder: 'garden' });
  if (scenario === 'newer') record(`graduation:demo:${stage}`, { dataFormat: 5, day: day(1) });
  return { tasks, repeatCfgs, data };
};
