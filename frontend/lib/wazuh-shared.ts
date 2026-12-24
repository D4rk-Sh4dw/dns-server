// Small helpers shared by the Wazuh modules.
//
// Everything that crosses the boundary from a Wazuh answer into the dashboard
// goes through these functions. Kept free of imports (except the level type),
// so `node --test` type stripping can load every consumer and no import cycle
// exists between the Wazuh client and its builders.

import type { WazuhLevel } from './wazuh-types';

export const MAX_TEXT = 300;

const LEVELS: readonly WazuhLevel[] = [
    'critical',
    'high',
    'medium',
    'low',
    'info',
    'informational',
];

/** Strips control characters, collapses whitespace and caps the length. */
export function cleanText(value: unknown, max: number = MAX_TEXT): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);
}

/** Cleaned, unique, non-empty strings from a scalar or an array. */
export function textArray(value: unknown, max: number): string[] {
    const result: string[] = [];
    const items = Array.isArray(value) ? value : [value];
    for (const item of items) {
        const text = cleanText(item, max);
        if (text && !result.includes(text)) result.push(text);
    }
    return result;
}

/**
 * Cleaned, unique, non-empty texts from a scalar (string or number) or an
 * array of scalars. Real Wazuh answers carry e.g. host.mac, network.ip and
 * file.permissions as arrays, sometimes as a single value.
 */
export function scalarTextArray(value: unknown, max: number): string[] {
    const items = Array.isArray(value) ? value : [value];
    const result: string[] = [];
    for (const item of items) {
        const text = keyText(item, max);
        if (text && !result.includes(text)) result.push(text);
    }
    return result;
}

/** Walks a dotted path through nested objects; never throws. */
export function readPath(source: unknown, path: string): unknown {
    let current: unknown = source;
    for (const part of path.split('.')) {
        if (current === null || typeof current !== 'object' || Array.isArray(current)) {
            return undefined;
        }
        current = (current as Record<string, unknown>)[part];
    }
    return current;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

export function asLevel(value: unknown): WazuhLevel | null {
    const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
    return (LEVELS as readonly string[]).includes(text) ? (text as WazuhLevel) : null;
}

export function numberOrZero(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? Math.trunc(value)
        : 0;
}

export function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

/** Numeric value from a JSON number or a numeric string (OpenSearch _cat returns strings). */
export function numericValue(value: unknown): number | null {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value.trim());
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
}

/**
 * Text of an aggregation bucket key. Some fields (process.pid) are numeric in
 * the index, so the key arrives as a JSON number; cleanText would drop it.
 */
export function keyText(value: unknown, max: number = MAX_TEXT): string {
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    return cleanText(value, max);
}
