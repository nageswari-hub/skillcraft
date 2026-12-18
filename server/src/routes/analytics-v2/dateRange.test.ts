import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDateRangeQuery } from './dateRange.js';

test('returns ok with undefined dates when both startDate and endDate are missing', () => {
  const result = parseDateRangeQuery({});
  assert.deepEqual(result, {
    ok: true,
    startDate: undefined,
    endDate: undefined,
  });
});

test('returns ok with ISO dates when valid startDate and endDate are provided', () => {
  const result = parseDateRangeQuery({
    startDate: '2026-01-01',
    endDate: '2026-01-31',
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.startDate, '2026-01-01T00:00:00.000Z');
    assert.equal(result.endDate, '2026-01-31T00:00:00.000Z');
  }
});

test('rejects invalid startDate', () => {
  const result = parseDateRangeQuery({ startDate: 'not-a-date' });
  assert.deepEqual(result, {
    ok: false,
    error: 'Invalid startDate query parameter',
  });
});

test('rejects invalid endDate', () => {
  const result = parseDateRangeQuery({ endDate: '2026-99-99' });
  assert.deepEqual(result, {
    ok: false,
    error: 'Invalid endDate query parameter',
  });
});

test('rejects reversed date range where startDate is later than endDate', () => {
  const result = parseDateRangeQuery({
    startDate: '2026-02-10',
    endDate: '2026-02-01',
  });
  assert.deepEqual(result, {
    ok: false,
    error: 'startDate cannot be later than endDate',
  });
});
