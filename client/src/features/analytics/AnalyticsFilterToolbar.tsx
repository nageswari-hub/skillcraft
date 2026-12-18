import React from 'react';
import { Filter, RotateCcw } from 'lucide-react';
import type { CourseOption } from './api';

export interface AnalyticsFilterState {
  startDate: string;
  endDate: string;
  courseId: string;
  cohortId: string;
}

interface AnalyticsFilterToolbarProps {
  filters: AnalyticsFilterState;
  courses: CourseOption[];
  loadingOptions?: boolean;
  onChange: (next: AnalyticsFilterState) => void;
  onApply: () => void;
  onClear: () => void;
}

export function validateFilterDateRange(startDate: string, endDate: string): string | null {
  if (startDate && endDate && startDate > endDate) {
    return 'Start date cannot be later than end date.';
  }
  return null;
}

export function AnalyticsFilterToolbar({
  filters,
  courses,
  loadingOptions = false,
  onChange,
  onApply,
  onClear,
}: AnalyticsFilterToolbarProps) {
  const dateError = validateFilterDateRange(filters.startDate, filters.endDate);

  const availableCohorts = filters.courseId
    ? courses.find((c) => String(c.id) === filters.courseId)?.cohorts ?? []
    : courses.flatMap((c) => c.cohorts ?? []);

  const handleCourseChange = (nextCourseId: string) => {
    const nextCohorts = nextCourseId
      ? courses.find((c) => String(c.id) === nextCourseId)?.cohorts ?? []
      : courses.flatMap((c) => c.cohorts ?? []);

    const cohortStillValid =
      !filters.cohortId || nextCohorts.some((ch) => String(ch.id) === filters.cohortId);

    onChange({
      ...filters,
      courseId: nextCourseId,
      cohortId: cohortStillValid ? filters.cohortId : '',
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dateError) return;
    onApply();
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Analytics filters"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <div>
          <label htmlFor="analytics-start-date" className="block text-xs font-medium text-slate-700">
            Start date
          </label>
          <input
            id="analytics-start-date"
            type="date"
            value={filters.startDate}
            onChange={(e) => onChange({ ...filters, startDate: e.target.value })}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="analytics-end-date" className="block text-xs font-medium text-slate-700">
            End date
          </label>
          <input
            id="analytics-end-date"
            type="date"
            value={filters.endDate}
            onChange={(e) => onChange({ ...filters, endDate: e.target.value })}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="analytics-course-select" className="block text-xs font-medium text-slate-700">
            Course
          </label>
          <select
            id="analytics-course-select"
            value={filters.courseId}
            disabled={loadingOptions}
            onChange={(e) => handleCourseChange(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-50"
          >
            <option value="">All courses</option>
            {courses.map((course) => (
              <option key={course.id} value={String(course.id)}>
                {course.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="analytics-cohort-select" className="block text-xs font-medium text-slate-700">
            Cohort
          </label>
          <select
            id="analytics-cohort-select"
            value={filters.cohortId}
            disabled={loadingOptions}
            onChange={(e) => onChange({ ...filters, cohortId: e.target.value })}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-50"
          >
            <option value="">All cohorts</option>
            {availableCohorts.map((cohort) => (
              <option key={cohort.id} value={String(cohort.id)}>
                {cohort.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={Boolean(dateError)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Filter className="h-4 w-4" />
            Apply Filters
          </button>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" />
            Clear Filters
          </button>
        </div>
      </div>

      {dateError && (
        <p role="alert" className="mt-2.5 text-xs font-medium text-rose-600">
          {dateError}
        </p>
      )}
    </form>
  );
}
