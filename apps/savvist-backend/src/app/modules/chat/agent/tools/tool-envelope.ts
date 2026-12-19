/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ToolEnvelope<T = any> {
  ok: boolean;
  data?: T;
  error?: string;
  asOf?: string;
  stale?: boolean;
  truncated?: boolean;
  notes?: string;
}

export function wrapEnvelope<T>(
  data: T,
  options?: { stale?: boolean; truncated?: boolean; notes?: string; asOf?: string },
): ToolEnvelope<T> {
  return {
    ok: true,
    data,
    asOf: options?.asOf ?? new Date().toISOString(),
    stale: options?.stale ?? false,
    truncated: options?.truncated ?? false,
    ...(options?.notes ? { notes: options.notes } : {}),
  };
}

export function errorEnvelope(error: string): ToolEnvelope<never> {
  return {
    ok: false,
    error,
  };
}
