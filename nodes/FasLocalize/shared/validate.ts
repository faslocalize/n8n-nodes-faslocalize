import { NodeOperationError } from 'n8n-workflow';
import type { IDataObject, IExecuteSingleFunctions } from 'n8n-workflow';

import {
	COMPONENT_KINDS,
	IDEMPOTENCY_KEY_PATTERN,
	JOB_ID_PATTERN,
	LANGUAGE_PATTERN,
	LIMITS,
	PERIOD_PATTERN,
	PROFILE_IDS,
	STYLE_ADDRESS,
	STYLE_REGION,
	STYLE_REGISTER,
	TM_QUALITIES,
} from './constants';

/** Throws a clear, key-free error for invalid input. */
export function fail(ctx: IExecuteSingleFunctions, message: string, description?: string): never {
	throw new NodeOperationError(ctx.getNode(), message, {
		description,
		itemIndex: ctx.getItemIndex(),
	});
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}

/** Own enumerable property only, so a polluted prototype is never read. */
export function own(obj: Record<string, unknown>, key: string): unknown {
	return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

/** Counts characters the way the API does (code points, not UTF-16 units). */
export function countChars(text: string): number {
	let n = 0;
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
			const d = text.charCodeAt(i + 1);
			if (d >= 0xdc00 && d <= 0xdfff) i++;
		}
		n++;
	}
	return n;
}

export function param<T = unknown>(ctx: IExecuteSingleFunctions, name: string, fallback: T): T {
	return ctx.getNodeParameter(name, fallback) as T;
}

export function language(ctx: IExecuteSingleFunctions, value: unknown, label: string): string {
	const v = typeof value === 'string' ? value.trim() : '';
	if (!v || v.length > 35 || !LANGUAGE_PATTERN.test(v)) {
		fail(ctx, `${label} is not a valid language code`, 'Use a code such as en, ja, zh-Hans or vi.');
	}
	return v;
}

export function text(
	ctx: IExecuteSingleFunctions,
	value: unknown,
	label: string,
	opts: { required?: boolean; max?: number } = {},
): string {
	if (value === undefined || value === null) value = '';
	if (typeof value === 'number' || typeof value === 'boolean') value = String(value);
	if (typeof value !== 'string') fail(ctx, `${label} must be text`);
	const s = value as string;
	if (opts.required !== false && s.trim() === '') fail(ctx, `${label} is empty`);
	const max = opts.max ?? LIMITS.textChars;
	if (countChars(s) > max)
		fail(ctx, `${label} is longer than ${max.toLocaleString('en-US')} characters`);
	return s;
}

export function segmentId(ctx: IExecuteSingleFunctions, value: unknown, fallback: string): string {
	if (value === undefined || value === null || value === '') return fallback;
	if (typeof value !== 'string' && typeof value !== 'number')
		fail(ctx, 'A segment ID must be text or a number');
	const s = String(value);
	if (s.length > LIMITS.segmentIdLength)
		fail(ctx, `A segment ID is longer than ${LIMITS.segmentIdLength} characters`);
	return s;
}

/** Reads a JSON parameter that may arrive as text or as an already parsed value. */
export function jsonValue(ctx: IExecuteSingleFunctions, value: unknown, label: string): unknown {
	if (typeof value !== 'string') return value;
	if (value.trim() === '') return undefined;
	if (value.length > LIMITS.jsonParameterChars) fail(ctx, `${label} is too large`);
	try {
		return JSON.parse(value);
	} catch {
		return fail(ctx, `${label} is not valid JSON`);
	}
}

export function jsonArray(
	ctx: IExecuteSingleFunctions,
	value: unknown,
	label: string,
	max: number,
): unknown[] {
	const parsed = jsonValue(ctx, value, label);
	if (!Array.isArray(parsed)) fail(ctx, `${label} must be a JSON array`);
	const arr = parsed as unknown[];
	if (arr.length === 0) fail(ctx, `${label} is empty`);
	if (arr.length > max)
		fail(ctx, `${label} has ${arr.length} entries; the limit is ${max} per request`);
	return arr;
}

export function uniqueIds(ctx: IExecuteSingleFunctions, ids: string[]): void {
	const seen = new Set<string>();
	for (const id of ids) {
		if (seen.has(id)) fail(ctx, `Segment ID "${id.slice(0, 40)}" is used twice`);
		seen.add(id);
	}
}

const CONTEXT_STRINGS = ['key', 'path', 'notes', 'prev', 'next', 'group'] as const;

export function segmentContext(
	ctx: IExecuteSingleFunctions,
	value: unknown,
): IDataObject | undefined {
	if (value === undefined || value === null) return undefined;
	if (!isPlainObject(value)) fail(ctx, 'A segment context must be an object');
	const v = value as Record<string, unknown>;
	const out: IDataObject = {};
	for (const k of CONTEXT_STRINGS) {
		const x = own(v, k);
		if (x === undefined || x === null) continue;
		out[k] = text(ctx, x, `Context ${k}`, { required: false, max: 4000 });
	}
	const component = own(v, 'component');
	if (component !== undefined && component !== null)
		out.component = oneOf(ctx, component, COMPONENT_KINDS, 'Context component');
	const maxLength = own(v, 'maxLength');
	if (maxLength !== undefined && maxLength !== null)
		out.maxLength = integer(ctx, maxLength, 'Context maxLength', 1, 1000000);
	const plural = own(v, 'pluralCategory');
	if (plural !== undefined && plural !== null) {
		out.pluralCategory = oneOf(
			ctx,
			plural,
			['zero', 'one', 'two', 'few', 'many', 'other'] as const,
			'Context pluralCategory',
		);
	}
	return Object.keys(out).length ? out : undefined;
}

export function oneOf<T extends string>(
	ctx: IExecuteSingleFunctions,
	value: unknown,
	allowed: readonly T[],
	label: string,
): T {
	if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
		fail(ctx, `${label} must be one of: ${allowed.join(', ')}`);
	}
	return value as T;
}

export function integer(
	ctx: IExecuteSingleFunctions,
	value: unknown,
	label: string,
	min: number,
	max: number,
): number {
	const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
	if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) {
		fail(ctx, `${label} must be a whole number from ${min} to ${max}`);
	}
	return n as number;
}

export function jobId(ctx: IExecuteSingleFunctions, value: unknown): string {
	const v = typeof value === 'string' ? value.trim() : '';
	if (!JOB_ID_PATTERN.test(v))
		fail(ctx, 'Job ID is not valid', 'A job ID looks like job_ followed by 26 letters and digits.');
	return v;
}

export function period(ctx: IExecuteSingleFunctions, value: unknown): string | undefined {
	const v = typeof value === 'string' ? value.trim() : '';
	if (!v) return undefined;
	if (!PERIOD_PATTERN.test(v)) fail(ctx, 'Period must look like YYYYMM, for example 202612');
	return v;
}

export function idempotencyKey(ctx: IExecuteSingleFunctions, value: unknown): string | undefined {
	const v = typeof value === 'string' ? value.trim() : '';
	if (!v) return undefined;
	if (!IDEMPOTENCY_KEY_PATTERN.test(v)) {
		fail(
			ctx,
			'Idempotency key is not valid',
			'Use 1 to 255 visible ASCII characters, without spaces.',
		);
	}
	return v;
}

export function profiles(ctx: IExecuteSingleFunctions, value: unknown): string[] | undefined {
	if (!Array.isArray(value) || value.length === 0) return undefined;
	return value.map((p) => oneOf(ctx, p, PROFILE_IDS, 'Profile'));
}

export function glossary(ctx: IExecuteSingleFunctions, value: unknown): IDataObject[] | undefined {
	const parsed = jsonValue(ctx, value, 'Glossary');
	if (parsed === undefined || parsed === null) return undefined;
	if (!Array.isArray(parsed))
		fail(ctx, 'Glossary must be a JSON array of {"source": "...", "target": "..."} entries');
	const arr = parsed as unknown[];
	if (arr.length > LIMITS.glossaryEntries)
		fail(ctx, `Glossary has more than ${LIMITS.glossaryEntries} entries`);
	return arr.map((e) => {
		if (!isPlainObject(e))
			fail(ctx, 'Each glossary entry must be an object with source and target');
		const entry = e as Record<string, unknown>;
		const out: IDataObject = {
			source: text(ctx, own(entry, 'source'), 'Glossary source', { max: 1000 }),
			target: text(ctx, own(entry, 'target'), 'Glossary target', { max: 1000, required: false }),
		};
		for (const b of ['dnt', 'caseSensitive'] as const) {
			const x = own(entry, b);
			if (x !== undefined) {
				if (typeof x !== 'boolean') fail(ctx, `Glossary ${b} must be true or false`);
				out[b] = x;
			}
		}
		for (const s of ['domain', 'notes'] as const) {
			const x = own(entry, s);
			if (x !== undefined && x !== null)
				out[s] = text(ctx, x, `Glossary ${s}`, { max: 1000, required: false });
		}
		const forbidden = own(entry, 'forbidden');
		if (forbidden !== undefined && forbidden !== null) {
			if (!Array.isArray(forbidden) || forbidden.length > 50)
				fail(ctx, 'Glossary forbidden must be a list of up to 50 terms');
			out.forbidden = (forbidden as unknown[]).map((f) =>
				text(ctx, f, 'Forbidden term', { max: 1000 }),
			);
		}
		return out;
	});
}

export function style(fields: IDataObject, ctx: IExecuteSingleFunctions): IDataObject | undefined {
	const out: IDataObject = {};
	if (fields.address) out.address = oneOf(ctx, fields.address, STYLE_ADDRESS, 'Form of address');
	if (fields.register) out.register = oneOf(ctx, fields.register, STYLE_REGISTER, 'Register');
	if (fields.region) out.region = oneOf(ctx, fields.region, STYLE_REGION, 'Region');
	return Object.keys(out).length ? out : undefined;
}

export function quality(ctx: IExecuteSingleFunctions, value: unknown, label = 'Quality'): string {
	return oneOf(ctx, value, TM_QUALITIES, label);
}
