import { apiFetch } from '../../lib/api';

export interface StudentHealthResponse {
  ok: boolean;
  domain: string;
  version: string;
  timestamp: string;
}

export function fetchStudentHealth(): Promise<StudentHealthResponse> {
  return apiFetch<StudentHealthResponse>('/api/student/health');
}
