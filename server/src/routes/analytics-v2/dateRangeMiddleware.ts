import type { NextFunction, Request, Response } from 'express';
import { parseDateRangeQuery } from './dateRange.js';

export interface AnalyticsDateRange {
  startDate?: string;
  endDate?: string;
}

export interface AnalyticsDateRangeRequest extends Request {
  analyticsDateRange?: AnalyticsDateRange;
}

export function validateDateRange(
  req: AnalyticsDateRangeRequest,
  res: Response,
  next: NextFunction
): void {
  const result = parseDateRangeQuery(req.query as Record<string, unknown>);

  if (!result.ok) {
    res.status(400).json({
      success: false,
      error: result.error,
    });
    return;
  }

  req.analyticsDateRange = {
    startDate: result.startDate,
    endDate: result.endDate,
  };
  next();
}
