/**
 * Assertion smoke checks for the pure domain logic.
 *
 * Run with `pnpm smoke` (tsx). No test framework: these assertions guard the
 * routine, session, metrics, date/unit and backup contracts.
 */

import assert from 'node:assert/strict';

import {
  addDays,
  daysBetween,
  fromIsoDate,
  isValidIsoDate,
  isoWeekday,
  isoWeekKey,
  toIsoDate,
} from '../src/domain/date';
import {
  displayMaxWeight,
  formatWeightInput,
  weightForDisplay,
  weightToKg,
} from '../src/domain/units';
import { cycleStart, mondayOf, nextWorkout, resolveSlot, upcomingSlots } from '../src/domain/routine';
import {
  deriveSessionStatus,
  isSessionEditable,
  isSessionPlanEditable,
  lastPerformance,
  planSessionBootstrap,
  sessionSetCount,
  sessionTargetSets,
  sessionVolume,
  trainedExerciseCount,
} from '../src/domain/session';
import {
  adherence,
  computePrs,
  exerciseHistory,
  muscleWeeks,
  recentPrs,
  sessionFeeling,
  sessionMuscleVolume,
  trainingStreak,
  weeksRangeStart,
} from '../src/domain/metrics';
import {
  BackupValidationError,
  backupFileName,
  parseBackup,
  serializeBackup,
} from '../src/domain/backup';
import type { Routine, Session, SessionExercise, Settings } from '../src/domain/types';

const NOW = '2026-01-05T10:00:00.000Z';

function slot(weekIndex: number, weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7, kind: 'workout' | 'rest', focus = '') {
  return { weekIndex, weekday, kind, focus, note: '' };
}

function routine(overrides: Partial<Routine> = {}): Routine {
  const slots = Array.from({ length: 14 }, (_, index) => {
    const weekday = ((index % 7) + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
    const weekIndex = Math.floor(index / 7);
    return weekday === 2 || weekday === 4
      ? slot(weekIndex, weekday, 'workout', weekday === 2 ? 'Push' : 'Pull')
      : slot(weekIndex, weekday, 'rest');
  });
  return {
    id: 'routine-1',
    name: 'Upper/Lower',
    notes: '',
    startDate: '2026-01-05', // Monday
    weekCount: 2,
    slots,
    active: true,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function exercise(overrides: Partial<SessionExercise> = {}): SessionExercise {
  return {
    id: crypto.randomUUID(),
    exerciseId: 'wger:1',
    name: 'Bench Press',
    primaryMuscles: ['pectoralis-major'],
    secondaryMuscles: ['triceps-brachii'],
    order: 0,
    targetSets: 3,
    targetRepMin: 8,
    targetRepMax: 12,
    note: '',
    sets: [],
    ...overrides,
  };
}

function session(overrides: Partial<Session> = {}): Session {
  return {
    id: crypto.randomUUID(),
    date: '2026-01-05',
    routineId: 'routine-1',
    routineName: 'Upper/Lower',
    weekIndex: 0,
    weekday: 1,
    focus: 'Push',
    status: 'completed',
    source: 'auto',
    exercises: [],
    notes: '',
    rating: null,
    createdAt: NOW,
    updatedAt: NOW,
    completedAt: NOW,
    skippedAt: null,
    ...overrides,
  };
}

/* ── Date helpers ────────────────────────────────────────────────────────── */

assert.equal(isValidIsoDate('2026-02-28'), true);
assert.equal(isValidIsoDate('2026-02-30'), false);
assert.equal(isValidIsoDate('2026-2-3'), false);
assert.equal(addDays('2025-12-31', 1), '2026-01-01');
assert.equal(addDays('2024-02-28', 1), '2024-02-29');
assert.equal(daysBetween('2026-01-05', '2026-01-12'), 7);
assert.equal(isoWeekday('2026-01-05'), 1);
assert.equal(isoWeekday('2026-01-11'), 7);
assert.equal(isoWeekKey('2026-01-05'), '2026-W02');
assert.equal(toIsoDate(fromIsoDate('2026-01-05')), '2026-01-05');

/* ── Units ───────────────────────────────────────────────────────────────── */

assert.equal(weightToKg(10, 'kg'), 10);
assert.ok(Math.abs(weightForDisplay(weightToKg(100, 'lb'), 'lb') - 100) < 1e-9);
assert.equal(formatWeightInput(100, 'kg'), '100');
assert.ok(displayMaxWeight('lb') > displayMaxWeight('kg'));
assert.ok(displayMaxWeight('lb') < 2300);

/* ── Routine cycle rules ─────────────────────────────────────────────────── */

const cycle = routine();
assert.equal(mondayOf('2026-01-08'), '2026-01-05');
assert.equal(cycleStart(cycle), '2026-01-05');

// Week 0 Tuesday is Push, week 1 Tuesday repeats the cycle, week 2 wraps to week 0.
assert.equal(resolveSlot(cycle, '2026-01-06')?.focus, 'Push');
assert.equal(resolveSlot(cycle, '2026-01-13')?.focus, 'Push');
assert.equal(resolveSlot(cycle, '2026-01-13')?.weekIndex, 1);
assert.equal(resolveSlot(cycle, '2026-01-20')?.weekIndex, 0);
assert.equal(resolveSlot(cycle, '2026-01-05')?.kind, 'rest');

// Dates before the routine start and invalid grids resolve to null.
assert.equal(resolveSlot(cycle, '2026-01-04'), null);
assert.equal(resolveSlot(cycle, 'not-a-date'), null);
assert.equal(resolveSlot({ ...cycle, weekCount: 0 }, '2026-01-06'), null);
// A missing grid cell is treated as rest instead of crashing.
assert.equal(resolveSlot({ ...cycle, slots: cycle.slots.slice(1) }, '2026-01-05')?.kind, 'rest');

assert.equal(upcomingSlots(cycle, '2026-01-05', 3).length, 3);
assert.deepEqual(upcomingSlots(cycle, '2026-01-05', 0), []);
assert.equal(nextWorkout(cycle, '2026-01-05')?.date, '2026-01-06');
assert.equal(nextWorkout(cycle, '2026-01-06')?.date, '2026-01-06');

/* ── Session rules ───────────────────────────────────────────────────────── */

const set = (weight: number, reps: number) => ({ id: crypto.randomUUID(), weight, reps });

const logged = session({
  date: '2026-01-05',
  exercises: [
    exercise({
      sets: [set(100, 5), set(100, 5)],
    }),
    exercise({ exerciseId: 'wger:2', name: 'Row', sets: [set(60, 8)], targetSets: 2 }),
    exercise({ exerciseId: 'wger:3', name: 'Curl', sets: [], targetSets: 4 }),
  ],
});

assert.equal(sessionSetCount(logged), 3);
assert.equal(sessionTargetSets(logged), 9);
assert.equal(sessionVolume(logged), 100 * 5 * 2 + 60 * 8);
assert.equal(trainedExerciseCount(logged), 2);

// Status derives from logged sets only for planned sessions.
assert.equal(deriveSessionStatus(session({ status: 'planned', exercises: [exercise({ sets: [set(50, 5)] })] })), 'in-progress');
assert.equal(deriveSessionStatus(session({ status: 'planned' })), 'planned');
assert.equal(deriveSessionStatus(session({ status: 'completed' })), 'completed');
assert.equal(deriveSessionStatus(session({ status: 'skipped' })), 'skipped');

assert.equal(isSessionEditable(session({ date: '2026-01-05' }), '2026-01-05'), true);
assert.equal(isSessionEditable(session({ date: '2026-01-04' }), '2026-01-05'), false);
assert.equal(isSessionEditable(session({ status: 'skipped' }), '2026-01-05'), false);
assert.equal(isSessionPlanEditable(session({ date: '2026-01-06', status: 'planned' }), '2026-01-05'), true);
assert.equal(isSessionPlanEditable(session({ date: '2026-01-06', status: 'completed' }), '2026-01-05'), false);

// Last performance uses completed sessions before today, most recent first, max 3 sets.
const historical = [
  session({ date: '2026-01-01', exercises: [exercise({ sets: [set(80, 5), set(85, 3), set(90, 1), set(95, 1)] })] }),
  session({ date: '2026-01-03', exercises: [exercise({ sets: [set(87.5, 5)] })] }),
  session({ date: '2026-01-05', exercises: [exercise({ sets: [set(100, 5)] })] }),
  session({ date: '2026-01-04', status: 'skipped', exercises: [exercise({ sets: [set(200, 5)] })] }),
];
const last = lastPerformance(historical, 'wger:1', '2026-01-05');
assert.equal(last?.date, '2026-01-03');
assert.equal(last?.sets.length, 1);
assert.equal(lastPerformance(historical, 'missing', '2026-01-05'), null);

// Bootstrap: past missing workout days become skipped, today becomes planned.
const bootstrap = planSessionBootstrap(
  routine({ startDate: '2025-12-29' }),
  [session({ id: 'stood', date: '2026-01-03', focus: 'Old', status: 'planned' })],
  '2026-01-06',
  new Date(NOW),
);
assert.deepEqual(
  bootstrap.creates.map((created) => [created.date, created.status]),
  [
    ['2025-12-30', 'skipped'],
    ['2026-01-01', 'skipped'],
    ['2026-01-06', 'planned'],
  ],
);
assert.equal(bootstrap.updates.length, 1);
assert.equal(bootstrap.updates[0].status, 'skipped');
assert.equal(planSessionBootstrap(null, [], '2026-01-05', new Date(NOW)).creates.length, 0);

/* ── Metrics: PRs, volume, history, muscles ──────────────────────────────── */

const workouts = [
  session({
    date: '2026-01-01',
    exercises: [exercise({ name: 'Bench', sets: [set(100, 5), set(90, 8)] })],
  }),
  session({
    date: '2026-01-03',
    exercises: [exercise({ name: 'Bench Press', sets: [set(105, 5), set(80, 8), set(100, 5)] })],
  }),
  session({
    date: '2026-01-04',
    status: 'skipped',
    exercises: [exercise({ name: 'Bench', sets: [set(500, 5)] })],
  }),
];

const prs = computePrs(workouts);
const pr5 = prs.find((entry) => entry.reps === 5);
assert.equal(pr5?.weight, 105);
assert.equal(pr5?.date, '2026-01-03');
assert.equal(pr5?.name, 'Bench Press');
assert.equal(prs.find((entry) => entry.reps === 8)?.weight, 90);
assert.equal(prs.length, 2);

assert.equal(recentPrs(workouts, 3, '2026-01-04').length, 1);
assert.equal(recentPrs(workouts, 4, '2026-01-04').length, 2);
assert.equal(recentPrs(workouts, 1, '2026-01-04').length, 0);

const history = exerciseHistory(workouts, 'wger:1');
assert.equal(history.length, 2);
assert.equal(history[1].topWeight, 105);
assert.equal(history[1].topRepsAtTop, 5);
assert.equal(history[1].volume, 105 * 5 + 80 * 8 + 100 * 5);
assert.equal(history[1].estimated1rm, Math.round(105 * (1 + 5 / 30) * 10) / 10);

// Primary muscle gets full volume and secondary gets half.
const muscleSession = session({
  date: '2026-01-05',
  exercises: [exercise({ sets: [set(100, 10)] })],
});
assert.deepEqual(sessionMuscleVolume(muscleSession), {
  'pectoralis-major': 1000,
  'triceps-brachii': 500,
});
// No primary: secondary muscles split the full volume.
assert.deepEqual(
  sessionMuscleVolume(
    session({
      exercises: [exercise({ primaryMuscles: [], secondaryMuscles: ['biceps-brachii', 'brachialis'], sets: [set(100, 10)] })],
    }),
  ),
  { 'biceps-brachii': 500, brachialis: 500 },
);

assert.equal(weeksRangeStart('2026-01-07', 2), '2025-12-29');
const weeks = muscleWeeks([muscleSession], 2, '2026-01-07');
assert.equal(weeks.length, 2);
assert.equal(weeks[1].week, isoWeekKey('2026-01-05'));
assert.equal(weeks[1].muscles['pectoralis-major'], 1000);
assert.equal(weeks[1].sets['pectoralis-major'], 1);
assert.equal(weeks[1].sets['triceps-brachii'], 0.5);

/* ── Adherence & streaks ─────────────────────────────────────────────────── */

const adherenceSessions = [
  session({ date: '2026-01-05', status: 'completed' }),
  session({ date: '2026-01-06', status: 'skipped' }),
  session({ date: '2026-01-07', status: 'completed' }),
  session({ date: '2026-01-07', status: 'completed', source: 'manual' }),
  session({ date: '2026-01-08', status: 'planned' }),
  session({ date: '2025-12-01', status: 'completed' }), // outside window
];
const adherenceResult = adherence(adherenceSessions, 1, '2026-01-07');
assert.equal(adherenceResult.summary.scheduled, 3);
assert.equal(adherenceResult.summary.completed, 2);
assert.equal(adherenceResult.summary.skipped, 1);
assert.equal(adherenceResult.summary.rate, 2 / 3);
assert.equal(adherenceResult.summary.adHocCompleted, 1);
assert.equal(adherenceResult.buckets.length, 1);
assert.equal(adherence(adherenceSessions, 0, '2026-01-07').summary.weeks, 1);
assert.equal(adherence([], 1, '2026-01-07').summary.rate, null);

const streakSessions = [
  session({ date: '2026-01-01', status: 'completed' }),
  session({ date: '2026-01-02', status: 'completed' }),
  session({ date: '2026-01-03', status: 'skipped' }),
  session({ date: '2026-01-04', status: 'completed' }),
  session({ date: '2026-01-05', status: 'completed', source: 'manual' }), // ad-hoc ignored
  session({ date: '2026-01-06', status: 'completed' }), // future
];
assert.deepEqual(trainingStreak(streakSessions, '2026-01-05'), { current: 1, best: 2 });
assert.deepEqual(trainingStreak([], '2026-01-05'), { current: 0, best: 0 });

assert.equal(sessionFeeling(null), null);
assert.equal(sessionFeeling(1), 'Drained');
assert.equal(sessionFeeling(5), 'Fresh');
assert.equal(sessionFeeling(9), null);

/* ── Backup validation ───────────────────────────────────────────────────── */

const settings: Settings = {
  theme: 'nordic-dark',
  soundEnabled: false,
  hapticsEnabled: true,
  timezone: 'Europe/Berlin',
  weightUnit: 'kg',
  heightCm: 180,
  bodyWeightKg: 80,
};
const validBackup = {
  app: 'trainer',
  version: 1,
  exportedAt: NOW,
  routines: [cycle],
  sessions: [],
  customExercises: [],
  settings,
};

assert.equal(parseBackup(validBackup).app, 'trainer');
assert.equal(serializeBackup(parseBackup(validBackup)).endsWith('\n'), true);
assert.equal(backupFileName('2026-01-05'), 'trainer-backup-2026-01-05.json');

const rejects = (value: unknown, message: RegExp) => {
  assert.throws(() => parseBackup(value), (error: unknown) => {
    assert.ok(error instanceof BackupValidationError);
    assert.match(error.message, message);
    return true;
  });
};
rejects(null, /not a Trainer backup/);
rejects({ ...validBackup, app: 'budget' }, /not a Trainer backup/);
rejects({ ...validBackup, version: 2 }, /newer Trainer/);
rejects({ ...validBackup, version: 0 }, /not supported/);
rejects({ ...validBackup, version: '1' }, /no valid version/);
rejects({ ...validBackup, routines: {} }, /missing routines/);
rejects({ ...validBackup, settings: null }, /missing settings/);
rejects({ ...validBackup, settings: [] }, /missing settings/);
rejects({ ...validBackup, exportedAt: 123 }, /export date/);

console.log('routine, session, metrics, date, units and backup smoke checks passed');
