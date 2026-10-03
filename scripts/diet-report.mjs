#!/usr/bin/env node

import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const DEFAULT_SOURCE = 'https://topt.al/r6cvQM';

export async function loadEntries(source = DEFAULT_SOURCE) {
  const content = isHttpUrl(source)
    ? await readFromUrl(source)
    : await readFile(source, 'utf8');
  const entries = JSON.parse(content);

  if (!Array.isArray(entries)) {
    throw new TypeError('Expected the JSON document to contain an array.');
  }

  return entries;
}

export function findMostRecentNames(entries, limit = 3) {
  return [...entries]
    .sort((left, right) => consumedAt(left).localeCompare(consumedAt(right)))
    .slice(-limit)
    .map((entry) => entry.name);
}

export function findUsersWithMostDaysUnderCalories(
  entries,
  calorieLimit = 1800,
  userLimit = 4,
) {
  const caloriesByUserAndDate = new Map();

  for (const entry of entries) {
    const userId = String(entry.user_id);
    const calories = Number(entry.calories);

    if (!Number.isFinite(calories)) {
      throw new TypeError(`Invalid calories value for entry ${entry.id ?? 'unknown'}.`);
    }

    const caloriesByDate = caloriesByUserAndDate.get(userId) ?? new Map();
    caloriesByDate.set(
      entry.date_consumed,
      (caloriesByDate.get(entry.date_consumed) ?? 0) + calories,
    );
    caloriesByUserAndDate.set(userId, caloriesByDate);
  }

  const qualifyingDaysByUser = new Map();

  for (const [userId, caloriesByDate] of caloriesByUserAndDate) {
    for (const calories of caloriesByDate.values()) {
      if (calories < calorieLimit) {
        qualifyingDaysByUser.set(
          userId,
          (qualifyingDaysByUser.get(userId) ?? 0) + 1,
        );
      }
    }
  }

  return [...qualifyingDaysByUser]
    .sort(
      ([leftId, leftDays], [rightId, rightDays]) =>
        rightDays - leftDays || compareUserIds(leftId, rightId),
    )
    .slice(0, userLimit)
    .map(([userId]) => userId);
}

export function createReport(entries) {
  return {
    recentNames: findMostRecentNames(entries),
    userIds: findUsersWithMostDaysUnderCalories(entries),
  };
}

async function main([mode = 'all', source = DEFAULT_SOURCE]) {
  const entries = await loadEntries(source);

  if (mode === 'recent') {
    console.log(findMostRecentNames(entries).join('\n'));
    return;
  }

  if (mode === 'under-1800') {
    console.log(findUsersWithMostDaysUnderCalories(entries).join(', '));
    return;
  }

  if (mode === 'all') {
    const report = createReport(entries);
    console.log('Most recent entries (oldest first):');
    console.log(report.recentNames.join('\n'));
    console.log('\nUsers with the most days under 1800 calories:');
    console.log(report.userIds.join(', '));
    return;
  }

  throw new Error(
    `Unknown mode "${mode}". Use "recent", "under-1800", or "all".`,
  );
}

function consumedAt(entry) {
  return `${entry.date_consumed}T${entry.time_consumed}`;
}

function compareUserIds(left, right) {
  const leftNumber = Number(left);
  const rightNumber = Number(right);

  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    return leftNumber - rightNumber;
  }

  return left.localeCompare(right);
}

function isHttpUrl(source) {
  return /^https?:\/\//i.test(source);
}

async function readFromUrl(source) {
  const response = await fetch(source);

  if (!response.ok) {
    throw new Error(`Could not read ${source}: HTTP ${response.status}`);
  }

  return response.text();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
