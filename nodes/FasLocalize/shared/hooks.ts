// preSend builders (validate input and build the request) and postReceive handlers (turn API errors into clear
// messages and shape the answer) for every operation of the FAS Localize node.
import { createHash, randomUUID } from 'crypto';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	IN8nHttpFullResponse,
	INodeExecutionData,
	JsonObject,
	PostReceiveAction,
	PreSendAction,
} from 'n8n-workflow';

import { API_KEY_PATTERN, LIMITS, PLANS_URL } from './constants';
import * as out from './output';
import {
	countChars,
	fail,
	glossary,
	idempotencyKey,
	integer,
	isPlainObject,
	jobId,
	jsonArray,
	language,
	own,
	param,
	period,
	profiles,
	quality,
	segmentContext,
	segmentId,
	style,
	text,
	uniqueIds,
} from './validate';

export type Operation =
	| 'translate'
	| 'jobCreate'
	| 'jobGet'
	| 'jobCancel'
	| 'audit'
	| 'score'
	| 'tmQuery'
	| 'tmUpsert'
	| 'tmImport'
	| 'tmLeverageText'
	| 'tmLeverageJob'
	| 'usage';

// ---- shared request pieces -----------------------------------------------------------------------------------

async function checkApiKey(ctx: IExecuteSingleFunctions): Promise<void> {
	const credentials = await ctx.getCredentials('fasLocalizeApi');
	const key = typeof credentials.apiKey === 'string' ? credentials.apiKey.trim() : '';
	if (!API_KEY_PATTERN.test(key)) {
		throw new NodeOperationError(
			ctx.getNode(),
			'The FAS API key in the credential is not in the expected format',
			{
				description:
					'Keys start with vl_live_ or vl_test_ followed by 32 letters and digits. Copy the key again from https://faslocalize.com/console/keys.',
				itemIndex: ctx.getItemIndex(),
			},
		);
	}
}

function fields(ctx: IExecuteSingleFunctions): IDataObject {
	const f = param<unknown>(ctx, 'additionalFields', {});
	return isPlainObject(f) ? (f as IDataObject) : {};
}

/**
 * Sets the Idempotency-Key header. Without a key of the user's own, it is derived from the execution, the node and
 * the request body, so n8n's "Retry On Fail" replays the stored answer instead of charging twice.
 */
function setIdempotency(
	ctx: IExecuteSingleFunctions,
	req: IHttpRequestOptions,
	f: IDataObject,
): void {
	if (f.safeRetries === false) return;
	let key = idempotencyKey(ctx, f.idempotencyKey);
	if (!key) {
		let executionId = '';
		try {
			executionId = String(ctx.getExecutionId() ?? '');
		} catch {
			executionId = '';
		}
		const seed = executionId || randomUUID();
		key =
			'n8n-' +
			createHash('sha256')
				.update(
					`${seed}\n${ctx.getNode().id ?? ctx.getNode().name}\n${req.method}\n${req.url}\n${JSON.stringify(req.body ?? null)}`,
				)
				.digest('hex')
				.slice(0, 48);
	}
	req.headers = { ...(req.headers ?? {}), 'Idempotency-Key': key };
}

interface SegmentOpts {
	max: number;
	withTarget?: boolean;
	maxChars?: number;
	label?: string;
}

/** Builds segments from the "Text" fields or from a JSON array. */
function segments(ctx: IExecuteSingleFunctions, opts: SegmentOpts): IDataObject[] {
	const mode = param<string>(ctx, 'inputMode', 'text');
	let list: IDataObject[];
	if (mode === 'json') {
		const raw = jsonArray(ctx, param(ctx, 'segmentsJson', ''), opts.label ?? 'Segments', opts.max);
		list = raw.map((entry, i) => {
			const fallbackId = String(i + 1);
			if (typeof entry === 'string') {
				if (opts.withTarget)
					fail(
						ctx,
						'Each segment needs a source and a target',
						'Use objects like {"id": "1", "source": "Hello", "target": "Xin chào"}.',
					);
				return { id: fallbackId, source: text(ctx, entry, `Segment ${i + 1}`) };
			}
			if (!isPlainObject(entry)) fail(ctx, `Segment ${i + 1} must be text or an object`);
			const e = entry as Record<string, unknown>;
			const seg: IDataObject = {
				id: segmentId(ctx, own(e, 'id'), fallbackId),
				source: text(ctx, own(e, 'source') ?? own(e, 'text'), `Segment ${i + 1} source`),
			};
			if (opts.withTarget)
				seg.target = text(ctx, own(e, 'target'), `Segment ${i + 1} target`, { required: false });
			const context = segmentContext(ctx, own(e, 'context'));
			if (context) seg.context = context;
			return seg;
		});
	} else if (opts.withTarget) {
		list = [
			{
				id: segmentId(ctx, param(ctx, 'segmentId', ''), '1'),
				source: text(ctx, param(ctx, 'source', ''), 'Source Text'),
				target: text(ctx, param(ctx, 'translation', ''), 'Translation', { required: false }),
			},
		];
	} else {
		list = [
			{
				id: segmentId(ctx, param(ctx, 'segmentId', ''), '1'),
				source: text(ctx, param(ctx, 'text', ''), 'Text'),
			},
		];
	}
	uniqueIds(
		ctx,
		list.map((s) => s.id as string),
	);
	if (opts.maxChars !== undefined) {
		const total = list.reduce((n, s) => n + countChars(s.source as string), 0);
		if (total > opts.maxChars) {
			fail(
				ctx,
				`The text has ${total.toLocaleString('en-US')} characters; the limit is ${opts.maxChars.toLocaleString('en-US')} per request`,
				'Split it over several items, or use Job > Create for larger batches.',
			);
		}
	}
	return list;
}

function languages(ctx: IExecuteSingleFunctions, body: IDataObject): void {
	body.sourceLang = language(ctx, param(ctx, 'sourceLang', ''), 'Source Language');
	body.targetLang = language(ctx, param(ctx, 'targetLang', 'vi'), 'Target Language');
}

function translateBody(
	ctx: IExecuteSingleFunctions,
	max: number,
	maxChars?: number,
): { body: IDataObject; f: IDataObject } {
	const f = fields(ctx);
	const body: IDataObject = {};
	languages(ctx, body);
	body.segments = segments(ctx, { max, maxChars });
	if (f.documentId) body.documentId = text(ctx, f.documentId, 'Document ID', { max: 256 });
	const g = glossary(ctx, f.glossary);
	if (g?.length) body.glossary = g;
	const p = profiles(ctx, f.profiles);
	if (p) body.profiles = p;
	const st = style(f, ctx);
	if (st) body.style = st;
	const options: IDataObject = {};
	if (f.guide) options.guide = text(ctx, f.guide, 'Style Guide', { max: LIMITS.guideChars });
	if (typeof f.includeAudit === 'boolean') options.audit = f.includeAudit;
	if (typeof f.includeScore === 'boolean') options.score = f.includeScore;
	if (typeof f.useContext === 'boolean') options.context = f.useContext;
	if (Object.keys(options).length) body.options = options;
	const tm: IDataObject = {};
	if (typeof f.useTm === 'boolean') tm.use = f.useTm;
	if (typeof f.writeTm === 'boolean') tm.write = f.writeTm;
	if (f.tmMinMatch !== undefined && f.tmMinMatch !== '')
		tm.minMatch = integer(ctx, f.tmMinMatch, 'TM Minimum Match', 50, 100);
	if (Object.keys(tm).length) body.tm = tm;
	return { body, f };
}

// ---- preSend builders ----------------------------------------------------------------------------------------

type Builder = (ctx: IExecuteSingleFunctions, req: IHttpRequestOptions) => IDataObject | undefined;

const builders: Record<Operation, Builder> = {
	translate(ctx, req) {
		const { body, f } = translateBody(ctx, LIMITS.translateSegments, LIMITS.translateChars);
		req.body = body;
		return f;
	},
	jobCreate(ctx, req) {
		const { body, f } = translateBody(ctx, LIMITS.jobSegments);
		req.body = body;
		return f;
	},
	jobGet(ctx, req) {
		const id = jobId(ctx, param(ctx, 'jobId', ''));
		req.url = `/v1/jobs/${encodeURIComponent(id)}`;
		const includeResult = param<boolean>(ctx, 'includeResult', true);
		req.qs = { result: includeResult ? 'true' : 'false' };
		return undefined;
	},
	jobCancel(ctx, req) {
		req.url = `/v1/jobs/${encodeURIComponent(jobId(ctx, param(ctx, 'jobId', '')))}`;
		return undefined;
	},
	audit(ctx, req) {
		const f = fields(ctx);
		const body: IDataObject = {};
		languages(ctx, body);
		body.segments = segments(ctx, { max: LIMITS.auditSegments, withTarget: true });
		const options: IDataObject = {};
		const p = profiles(ctx, f.profiles);
		if (p) options.profiles = p;
		const g = glossary(ctx, f.glossary);
		if (g?.length) options.glossary = g;
		const st = style(f, ctx);
		if (st) options.style = st;
		if (f.maxIssuesPerSegment !== undefined && f.maxIssuesPerSegment !== '') {
			options.maxIssuesPerSegment = integer(
				ctx,
				f.maxIssuesPerSegment,
				'Max Issues per Segment',
				1,
				1000,
			);
		}
		if (Object.keys(options).length) body.options = options;
		req.body = body;
		if (f.messageLanguage === 'en' || f.messageLanguage === 'vi')
			req.qs = { lang: f.messageLanguage };
		return f;
	},
	score(ctx, req) {
		const f = fields(ctx);
		const body: IDataObject = {};
		languages(ctx, body);
		const segs = segments(ctx, { max: LIMITS.scoreItems, withTarget: true, label: 'Items' });
		body.items = segs.map((s) => ({ segment: { id: s.id, source: s.source, target: s.target } }));
		const g = glossary(ctx, f.glossary);
		if (g?.length) body.glossary = g;
		const st = style(f, ctx);
		if (st) body.style = st;
		req.body = body;
		return f;
	},
	tmQuery(ctx, req) {
		const f = fields(ctx);
		const body: IDataObject = {};
		languages(ctx, body);
		if (param<string>(ctx, 'inputMode', 'text') === 'json') {
			const raw = jsonArray(ctx, param(ctx, 'textsJson', ''), 'Texts', LIMITS.tmQueryTexts);
			body.texts = raw.map((t, i) => text(ctx, t, `Text ${i + 1}`, { max: 10000 }));
		} else {
			body.text = text(ctx, param(ctx, 'text', ''), 'Text', { max: 10000 });
		}
		if (f.minMatch !== undefined && f.minMatch !== '')
			body.minMatch = integer(ctx, f.minMatch, 'Minimum Match', 50, 100);
		if (f.maxMatches !== undefined && f.maxMatches !== '')
			body.limit = integer(ctx, f.maxMatches, 'Max Matches', 1, 20);
		req.body = body;
		return f;
	},
	tmUpsert(ctx, req) {
		const f = fields(ctx);
		const body: IDataObject = {};
		languages(ctx, body);
		if (param<string>(ctx, 'inputMode', 'pair') === 'json') {
			const raw = jsonArray(ctx, param(ctx, 'entriesJson', ''), 'Entries', LIMITS.tmUpsertEntries);
			body.entries = raw.map((e, i) => {
				if (!isPlainObject(e)) fail(ctx, `Entry ${i + 1} must be an object with source and target`);
				const o = e as Record<string, unknown>;
				const entry: IDataObject = {
					source: text(ctx, own(o, 'source'), `Entry ${i + 1} source`, { max: 10000 }),
					target: text(ctx, own(o, 'target'), `Entry ${i + 1} target`, { max: 10000 }),
				};
				const q = own(o, 'quality');
				if (q !== undefined && q !== null)
					entry.quality = quality(ctx, q, `Entry ${i + 1} quality`);
				const c = segmentContext(ctx, own(o, 'context'));
				if (c)
					entry.context = {
						...(c.key ? { key: c.key } : {}),
						...(c.component ? { component: c.component } : {}),
					};
				return entry;
			});
		} else {
			const entry: IDataObject = {
				source: text(ctx, param(ctx, 'source', ''), 'Source Text', { max: 10000 }),
				target: text(ctx, param(ctx, 'translation', ''), 'Translation', { max: 10000 }),
				quality: quality(ctx, param(ctx, 'quality', 'reviewed')),
			};
			if (f.contextKey)
				entry.context = { key: text(ctx, f.contextKey, 'Context Key', { max: 256 }) };
			body.entries = [entry];
		}
		req.body = body;
		return f;
	},
	tmImport(ctx, req) {
		const f = fields(ctx);
		const body: IDataObject = {
			tmx: text(ctx, param(ctx, 'tmx', ''), 'TMX', { max: LIMITS.tmxChars }),
		};
		if (!/<tmx[\s>]/i.test(body.tmx as string))
			fail(ctx, 'The TMX text does not look like a TMX file', 'It must contain a <tmx> element.');
		if (f.sourceLang) body.sourceLang = language(ctx, f.sourceLang, 'Source Language');
		if (f.targetLang) body.targetLang = language(ctx, f.targetLang, 'Target Language');
		if (f.defaultQuality) body.defaultQuality = quality(ctx, f.defaultQuality, 'Default Quality');
		req.body = body;
		return f;
	},
	tmLeverageText(ctx, req) {
		const f = fields(ctx);
		const body: IDataObject = {};
		languages(ctx, body);
		body.segments = segments(ctx, { max: LIMITS.jobSegments });
		if (f.minMatch !== undefined && f.minMatch !== '')
			body.minMatch = integer(ctx, f.minMatch, 'Minimum Match', 50, 100);
		req.body = body;
		return f;
	},
	tmLeverageJob(ctx, req) {
		const f = fields(ctx);
		const qs: IDataObject = { jobId: jobId(ctx, param(ctx, 'jobId', '')) };
		if (f.minMatch !== undefined && f.minMatch !== '')
			qs.minMatch = integer(ctx, f.minMatch, 'Minimum Match', 50, 100);
		req.qs = qs;
		return undefined;
	},
	usage(ctx, req) {
		const f = fields(ctx);
		const p = period(ctx, f.period);
		if (p) req.qs = { period: p };
		return undefined;
	},
};

export function build(op: Operation): PreSendAction[] {
	return [
		async function (
			this: IExecuteSingleFunctions,
			requestOptions: IHttpRequestOptions,
		): Promise<IHttpRequestOptions> {
			await checkApiKey(this);
			const f = builders[op](this, requestOptions);
			if (f && requestOptions.method === 'POST') setIdempotency(this, requestOptions, f);
			return requestOptions;
		},
	];
}

// ---- postReceive handlers ------------------------------------------------------------------------------------

function parseBody(body: unknown): unknown {
	let b: unknown = body;
	if (b instanceof Uint8Array) b = new TextDecoder().decode(b);
	if (typeof b === 'string') {
		try {
			return JSON.parse(b);
		} catch {
			return undefined;
		}
	}
	return b;
}

function header(response: IN8nHttpFullResponse, name: string): string | undefined {
	const v = response.headers?.[name] ?? response.headers?.[name.toLowerCase()];
	return typeof v === 'string'
		? v
		: Array.isArray(v) && typeof v[0] === 'string'
			? (v[0] as string)
			: undefined;
}

function clip(s: unknown, max = 500): string | undefined {
	if (typeof s !== 'string') return undefined;
	let oneLine = '';
	for (const ch of s) {
		const c = ch.charCodeAt(0);
		oneLine += c < 32 || c === 127 ? ' ' : ch;
	}
	oneLine = oneLine.replace(/ {2,}/g, ' ').trim();
	return oneLine.length > max ? oneLine.slice(0, max) + '…' : oneLine;
}

function itemIndexOf(ctx: IExecuteSingleFunctions): number | undefined {
	try {
		return typeof ctx.getItemIndex === 'function' ? ctx.getItemIndex() : undefined;
	} catch {
		return undefined;
	}
}

/** Turns an error answer into a NodeApiError that shows the API's message and request ID, and nothing else. */
export function apiError(
	ctx: IExecuteSingleFunctions,
	response: IN8nHttpFullResponse,
): NodeApiError {
	const status = response.statusCode;
	const body = parseBody(response.body);
	const err =
		isPlainObject(body) && isPlainObject(own(body, 'error'))
			? (own(body, 'error') as Record<string, unknown>)
			: {};
	const code = clip(own(err, 'code'), 64) ?? `http_${status}`;
	const apiMessage = clip(own(err, 'message'));
	const requestId =
		clip(own(err, 'requestId'), 64) ??
		(isPlainObject(body) ? clip(own(body, 'request_id'), 64) : undefined) ??
		clip(header(response, 'x-request-id'), 64);
	const details = isPlainObject(own(err, 'details'))
		? (own(err, 'details') as Record<string, unknown>)
		: {};
	const retryAfterRaw = own(details, 'retry_after') ?? header(response, 'retry-after');
	const retryAfter =
		Number.isFinite(Number(retryAfterRaw)) && Number(retryAfterRaw) > 0
			? Math.ceil(Number(retryAfterRaw))
			: undefined;

	let message: string;
	let hint = '';
	if (status === 401) {
		message = 'The FAS API key was rejected';
		hint =
			'Check the API key in the FAS Localize credential, or create a new key at https://faslocalize.com/signup.';
	} else if (status === 402 || code === 'quota_exceeded') {
		message = apiMessage ?? 'Your FAS plan has no characters left for this period';
		hint = `Add a top-up or change plan: ${PLANS_URL}`;
	} else if (status === 403) {
		message = apiMessage ?? 'Your API key cannot use this operation';
		hint = `The Free plan includes Quality > Audit and Account > Get Usage. Translation and jobs need prepaid words or a monthly plan; scoring and the translation memory need a monthly plan: ${PLANS_URL}`;
	} else if (status === 409) {
		message = apiMessage ?? 'The request conflicts with another one';
		hint =
			'A request with the same idempotency key is still running or had a different body. Wait a few seconds and retry; to send the same text twice on purpose, turn off Safe Retries or set your own Idempotency Key.';
	} else if (status === 413) {
		message = apiMessage ?? 'The request is too large';
		hint =
			'Send fewer segments per item (Translate: 20 segments and 6,000 characters; Job: 2,000 segments; Audit: 500 segments).';
	} else if (status === 429) {
		message = apiMessage ?? 'Too many requests';
		hint = retryAfter
			? `Wait ${retryAfter} seconds before trying again, or use Retry On Fail with a wait in the node settings.`
			: 'Slow down, or use Retry On Fail with a wait in the node settings.';
	} else if (status >= 500) {
		message = apiMessage ?? 'The FAS API could not complete the request';
		hint = 'This is usually temporary. Retry On Fail in the node settings retries it safely.';
	} else {
		message = apiMessage ?? `The FAS API answered with status ${status}`;
	}
	const description = [hint, requestId ? `Request ID: ${requestId}` : '', `Error code: ${code}`]
		.filter(Boolean)
		.join(' ');
	const errorResponse: JsonObject = { code, message, httpCode: String(status) };
	if (requestId) errorResponse.requestId = requestId;
	if (retryAfter) errorResponse.retryAfter = retryAfter;
	return new NodeApiError(ctx.getNode(), errorResponse, {
		message,
		description,
		httpCode: String(status),
		itemIndex: itemIndexOf(ctx),
	});
}

type Shaper = (body: unknown, simplify: boolean) => IDataObject[];

const one = (o: IDataObject): IDataObject[] => [o];

const shapers: Record<Operation, Shaper> = {
	translate: (b, s) => {
		const full = out.translateResult(b);
		return s ? out.simplifyTranslate(full) : one(full);
	},
	jobCreate: (b, s) => {
		const full = out.job(b);
		return one(s ? out.simplifyJob(full) : full);
	},
	jobGet: (b, s) => {
		const full = out.job(b);
		return one(s ? out.simplifyJob(full) : full);
	},
	jobCancel: (b, s) => {
		const full = out.job(b);
		return one(s ? out.simplifyJob(full) : full);
	},
	audit: (b, s) => {
		const full = out.auditReport(b);
		return s ? out.simplifyAudit(full) : one(full);
	},
	score: (b, s) => {
		const results =
			isPlainObject(b) && Array.isArray(own(b, 'results')) ? (own(b, 'results') as unknown[]) : [b];
		const full = results.map(out.scoreResult);
		return s ? out.simplifyScore(full) : one({ results: full });
	},
	tmQuery: (b, s) => {
		const full = out.tmQuery(b);
		return s ? out.simplifyTmQuery(full) : one(full);
	},
	tmUpsert: (b) => one(out.tmUpsert(b)),
	tmImport: (b) => one(out.tmImport(b)),
	tmLeverageText: (b) => one(out.leverage(b)),
	tmLeverageJob: (b) => one(out.leverage(b)),
	usage: (b, s) => {
		const full = out.usage(b);
		return one(s ? out.simplifyUsage(full) : full);
	},
};

export function respond(op: Operation): PostReceiveAction[] {
	return [
		async function (
			this: IExecuteSingleFunctions,
			_items: INodeExecutionData[],
			response: IN8nHttpFullResponse,
		): Promise<INodeExecutionData[]> {
			if (typeof response.statusCode !== 'number' || response.statusCode >= 400)
				throw apiError(this, response);
			const body = parseBody(response.body);
			if (!isPlainObject(body)) {
				throw new NodeOperationError(
					this.getNode(),
					'The FAS API sent an answer this node cannot read',
					{
						itemIndex: this.getItemIndex(),
						description: `Status ${response.statusCode}. Request ID: ${clip(header(response, 'x-request-id'), 64) ?? 'unknown'}`,
					},
				);
			}
			const simplify = this.getNodeParameter('simplify', true) !== false;
			const shaped = shapers[op](body, simplify);
			const replayed = header(response, 'idempotent-replayed') === 'true';
			return shaped.map((json) => {
				if (replayed && !simplify) json.idempotentReplayed = true;
				return { json };
			});
		},
	];
}

/** Builds dropdown options from GET /v1/languages or GET /v1/targets. */
export function languageOptions(kind: 'source' | 'target'): PostReceiveAction[] {
	return [
		async function (
			this: IExecuteSingleFunctions,
			_items: INodeExecutionData[],
			response: IN8nHttpFullResponse,
		): Promise<INodeExecutionData[]> {
			if (response.statusCode >= 400) throw apiError(this, response);
			const body = parseBody(response.body);
			const list = Array.isArray(body) ? body.slice(0, 500) : [];
			const options: INodeExecutionData[] = [];
			for (const entry of list) {
				if (!isPlainObject(entry)) continue;
				const code = own(entry, 'code');
				const name = own(entry, 'name');
				if (typeof code !== 'string' || !/^[A-Za-z0-9-]{2,35}$/.test(code)) continue;
				const label = typeof name === 'string' ? (clip(name, 80) ?? code) : code;
				const beta = kind === 'target' && own(entry, 'access') === 'beta';
				options.push({ json: { name: `${label} (${code})${beta ? ' - beta' : ''}`, value: code } });
			}
			return options;
		},
	];
}
