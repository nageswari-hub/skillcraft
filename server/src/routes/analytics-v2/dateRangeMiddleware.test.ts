import test from 'node:test';
import assert from 'node:assert/strict';
import type { NextFunction, Response } from 'express';
import {
  validateDateRange,
  type AnalyticsDateRangeRequest,
} from './dateRangeMiddleware.js';

function createMockResponse() {
  let statusCode = 200;
  let body: unknown = undefined;

  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  } as unknown as Response;

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

test('attaches empty analyticsDateRange and calls next() when dates are missing', () => {
  const req = { query: {} } as AnalyticsDateRangeRequest;
  const { res } = createMockResponse();
  let nextCalled = false;
  const next: NextFunction = () => {
    nextCalled = true;
  };

  validateDateRange(req, res, next);

  assert.equal(nextCalled, true);
  assert.deepEqual(req.analyticsDateRange, {
    startDate: undefined,
    endDate: undefined,
  });
});

test('attaches normalized ISO analyticsDateRange and calls next() for valid dates', () => {
  const req = {
    query: { startDate: '2026-01-01', endDate: '2026-01-31' },
  } as unknown as AnalyticsDateRangeRequest;
  const { res } = createMockResponse();
  let nextCalled = false;
  const next: NextFunction = () => {
    nextCalled = true;
  };

  validateDateRange(req, res, next);

  assert.equal(nextCalled, true);
  assert.deepEqual(req.analyticsDateRange, {
    startDate: '2026-01-01T00:00:00.000Z',
    endDate: '2026-01-31T00:00:00.000Z',
  });
});

test('returns 400 and does not call next() for invalid date parameters', () => {
  const req = {
    query: { startDate: 'invalid-date' },
  } as unknown as AnalyticsDateRangeRequest;
  const mock = createMockResponse();
  let nextCalled = false;
  const next: NextFunction = () => {
    nextCalled = true;
  };

  validateDateRange(req, mock.res, next);

  assert.equal(nextCalled, false);
  assert.equal(mock.getStatus(), 400);
  assert.deepEqual(mock.getBody(), {
    success: false,
    error: 'Invalid startDate query parameter',
  });
});

test('returns 400 and does not call next() for reversed date ranges', () => {
  const req = {
    query: { startDate: '2026-03-10', endDate: '2026-03-01' },
  } as unknown as AnalyticsDateRangeRequest;
  const mock = createMockResponse();
  let nextCalled = false;
  const next: NextFunction = () => {
    nextCalled = true;
  };

  validateDateRange(req, mock.res, next);

  assert.equal(nextCalled, false);
  assert.equal(mock.getStatus(), 400);
  assert.deepEqual(mock.getBody(), {
    success: false,
    error: 'startDate cannot be later than endDate',
  });
});
