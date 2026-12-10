import type { AxiosResponse } from 'axios';
import type { PaginationMeta } from '../types/domain';

export interface UnwrappedPaginated<T> {
  data: T[];
  pagination: PaginationMeta | null;
  metadata?: Record<string, unknown>;
  raw: unknown;
}

type RawRecord = Record<string, unknown>;

function readHeader(
  headers: Record<string, unknown> | undefined,
  name: string
): string | null {
  if (!headers) return null;
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (direct !== undefined && direct !== null) {
    return String(direct);
  }
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target && value !== undefined && value !== null) {
      return String(value);
    }
  }
  return null;
}

function buildHeaderPagination(
  headers: Record<string, unknown> | undefined,
  fallbackLength: number
): PaginationMeta | null {
  const totalRaw = readHeader(headers, 'x-total-count');
  if (totalRaw === null || totalRaw === '') return null;

  const total = Number(totalRaw);
  if (!Number.isFinite(total)) return null;

  const page = Number(readHeader(headers, 'x-current-page') || 1) || 1;
  const limitHeader = Number(readHeader(headers, 'x-limit') || fallbackLength || 20) || 20;
  const totalPagesHeader = readHeader(headers, 'x-total-pages');
  const totalPages = totalPagesHeader
    ? Number(totalPagesHeader) || 1
    : Math.max(1, Math.ceil(total / limitHeader));

  return { page, limit: limitHeader, total, totalPages };
}

function isObjectRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Unwraps dual backend list responses into `{ data, pagination, metadata?, raw }`.
 * Handles canonical `{ data, pagination }`, reports `{ metadata, data, pagination? }`,
 * legacy `{ bugs }` / `{ notifications }` envelopes, raw arrays, and `X-Total-*` headers.
 */
export function unwrapPaginated<T = unknown>(
  res: Partial<Pick<AxiosResponse, 'data' | 'headers'>> | { data: unknown; headers?: Record<string, unknown> }
): UnwrappedPaginated<T> {
  const body = res?.data;
  const headers = res?.headers as Record<string, unknown> | undefined;

  if (isObjectRecord(body)) {
    const pagination = isObjectRecord(body.pagination)
      ? (body.pagination as unknown as PaginationMeta)
      : null;
    const metadata = isObjectRecord(body.metadata) ? body.metadata : undefined;

    // 1) Canonical JSON with pagination or report metadata
    if (Array.isArray(body.data) && (pagination || metadata)) {
      return {
        data: body.data as T[],
        pagination,
        ...(metadata ? { metadata } : {}),
        raw: body,
      };
    }

    // 2) Legacy bugs key ({ bugs, pagination? } + headers)
    if (Array.isArray(body.bugs)) {
      return {
        data: body.bugs as T[],
        pagination: pagination ?? buildHeaderPagination(headers, body.bugs.length),
        raw: body,
      };
    }

    // 3) Notifications shape ({ notifications, pagination? } + headers)
    if (Array.isArray(body.notifications)) {
      return {
        data: body.notifications as T[],
        pagination: pagination ?? buildHeaderPagination(headers, body.notifications.length),
        raw: body,
      };
    }

    // 4) Wrapper `{ data: [...] }` without pagination metadata
    if (Array.isArray(body.data)) {
      return {
        data: body.data as T[],
        pagination: buildHeaderPagination(headers, body.data.length),
        raw: body,
      };
    }
  }

  // 5) Raw array + optional headers
  if (Array.isArray(body)) {
    return {
      data: body as T[],
      pagination: buildHeaderPagination(headers, body.length),
      raw: body,
    };
  }

  // Fallback for unexpected shapes
  const fallbackPagination =
    isObjectRecord(body) && isObjectRecord(body.pagination)
      ? (body.pagination as unknown as PaginationMeta)
      : null;

  return {
    data: (body ?? []) as T[],
    pagination: fallbackPagination,
    raw: body,
  };
}

/**
 * Shorthand returning only the unwrapped item list.
 */
export function unwrapData<T = unknown>(
  res: Partial<Pick<AxiosResponse, 'data' | 'headers'>> | { data: unknown; headers?: Record<string, unknown> }
): T[] {
  return unwrapPaginated<T>(res).data;
}
