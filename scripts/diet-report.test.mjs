import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createReport,
  findMostRecentNames,
  findUsersWithMostDaysUnderCalories,
} from './diet-report.mjs';

const entry = (id, userId, date, time, name, calories) => ({
  id,
  user_id: String(userId),
  date_consumed: date,
  time_consumed: time,
  name,
  calories,
});

describe('findMostRecentNames', () => {
  it('returns the three newest entries in chronological order', () => {
    const entries = [
      entry(1, 1, '2022-12-06', '23:54', 'Third', 100),
      entry(2, 1, '2022-12-05', '23:59', 'Too old', 100),
      entry(3, 1, '2022-12-06', '23:33', 'First', 100),
      entry(4, 1, '2022-12-06', '23:45', 'Second', 100),
    ];

    assert.deepEqual(findMostRecentNames(entries), [
      'First',
      'Second',
      'Third',
    ]);
  });
});

describe('findUsersWithMostDaysUnderCalories', () => {
  it('adds each user’s calories per day before ranking qualifying days', () => {
    const entries = [
      entry(1, 0, '2022-01-01', '08:00', 'A', 900),
      entry(2, 0, '2022-01-01', '12:00', 'B', 899),
      entry(3, 0, '2022-01-02', '08:00', 'C', 1799),
      entry(4, 1, '2022-01-01', '08:00', 'D', 1800),
      entry(5, 1, '2022-01-02', '08:00', 'E', 100),
      entry(6, 2, '2022-01-01', '08:00', 'F', 200),
      entry(7, 3, '2022-01-01', '08:00', 'G', 300),
      entry(8, 4, '2022-01-01', '08:00', 'H', 400),
    ];

    assert.deepEqual(findUsersWithMostDaysUnderCalories(entries), [
      '0',
      '1',
      '2',
      '3',
    ]);
  });
});

describe('createReport', () => {
  it('runs both reporting requirements together', () => {
    const entries = [
      entry(1, 0, '2022-01-01', '08:00', 'First', 100),
      entry(2, 1, '2022-01-02', '08:00', 'Second', 100),
      entry(3, 2, '2022-01-03', '08:00', 'Third', 100),
      entry(4, 3, '2022-01-04', '08:00', 'Fourth', 100),
    ];

    assert.deepEqual(createReport(entries), {
      recentNames: ['Second', 'Third', 'Fourth'],
      userIds: ['0', '1', '2', '3'],
    });
  });
});
