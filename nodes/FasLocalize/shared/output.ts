// Output shaping. Every answer is rebuilt from an allow-list of documented customer fields, so nothing else the
// API may return (internal processing detail, costs, token counts) ever reaches the workflow, the AI agent or the
// execution log. "Simplify" then reduces the answer to the fields most workflows need.
import type { IDataObject } from 'n8n-workflow';

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
	return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function get(o: unknown, k: string): unknown {
	return isObj(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
}

function str(v: unknown): string | undefined {
	return typeof v === 'string' ? v : undefined;
}

function num(v: unknown): number | undefined {
	return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

function bool(v: unknown): boolean | undefined {
	return typeof v === 'boolean' ? v : undefined;
}

function arr(v: unknown): unknown[] {
	return Array.isArray(v) ? v : [];
}

/** Copies the listed scalar fields (string, number, boolean, null) only. */
function pick(o: unknown, keys: readonly string[]): IDataObject {
	const out: IDataObject = {};
	if (!isObj(o)) return out;
	for (const k of keys) {
		const v = get(o, k);
		if (typeof v === 'string' || typeof v === 'boolean' || v === null) out[k] = v;
		else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
	}
	return out;
}

function strings(v: unknown, max = 100): string[] {
	return arr(v)
		.filter((x): x is string => typeof x === 'string')
		.slice(0, max);
}

function compact(o: IDataObject): IDataObject {
	for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
	return o;
}

// ---- shared pieces -------------------------------------------------------------------------------------------

function span(v: unknown): IDataObject | undefined {
	if (!isObj(v)) return undefined;
	const s = pick(v, ['start', 'end']);
	return Object.keys(s).length ? s : undefined;
}

export function issue(v: unknown): IDataObject {
	const out = pick(v, [
		'id',
		'ruleId',
		'layer',
		'severity',
		'segmentId',
		'message',
		'messageVi',
		'found',
		'expected',
		'suggestion',
		'autoFixable',
		'confidence',
	]);
	const mqm = get(v, 'mqm');
	if (isObj(mqm)) out.mqm = pick(mqm, ['dimension', 'subtype', 'severity']);
	const sp = span(get(v, 'span'));
	if (sp) out.span = sp;
	const ssp = span(get(v, 'sourceSpan'));
	if (ssp) out.sourceSpan = ssp;
	return out;
}

function auditSegment(v: unknown): IDataObject {
	return {
		...pick(v, ['segmentId', 'verdict', 'score']),
		issues: arr(get(v, 'issues')).map(issue),
	};
}

export function auditReport(v: unknown): IDataObject {
	const out: IDataObject = pick(v, ['documentId', 'createdAt', 'rulesetVersion']);
	const profiles = strings(get(v, 'profiles'));
	if (profiles.length) out.profiles = profiles;
	out.segments = arr(get(v, 'segments')).map(auditSegment);
	out.batch = arr(get(v, 'batch')).map(issue);
	return out;
}

export function scoreResult(v: unknown): IDataObject {
	const out: IDataObject = pick(v, ['segmentId', 'confidence', 'triage']);
	out.reasons = strings(get(v, 'reasons'));
	out.prefilters = arr(get(v, 'prefilters')).map((p) =>
		pick(p, ['code', 'passed', 'hard', 'detail']),
	);
	return out;
}

function tmEntry(v: unknown): IDataObject {
	const out = pick(v, ['source', 'target', 'sourceLang', 'targetLang', 'quality', 'updatedAt']);
	const c = get(v, 'context');
	if (isObj(c)) out.context = pick(c, ['key', 'component']);
	return out;
}

function tmMatch(v: unknown): IDataObject {
	const out = pick(v, ['id', 'score', 'match', 'band', 'kind']);
	const e = get(v, 'entry');
	if (isObj(e)) out.entry = tmEntry(e);
	return out;
}

function translatedSegment(v: unknown): IDataObject {
	const out: IDataObject = pick(v, ['id', 'source', 'target', 'sourceLang', 'targetLang']);
	const c = get(v, 'context');
	if (isObj(c)) out.context = pick(c, ['key', 'component', 'notes', 'maxLength']);
	const s = get(v, 'score');
	if (isObj(s)) out.score = scoreResult(s);
	const t = get(v, 'tm');
	if (isObj(t)) out.tm = tmMatch(t);
	const meta = get(v, 'meta');
	const requiresHuman = bool(get(meta, 'requiresHuman'));
	const failed = bool(get(meta, 'translationFailed'));
	if (requiresHuman !== undefined) out.requiresHuman = requiresHuman;
	if (failed !== undefined) out.translationFailed = failed;
	return out;
}

/** /v1/translate answer and a job's result. */
export function translateResult(v: unknown): IDataObject {
	const out: IDataObject = pick(v, ['documentId', 'requestId', 'rulesetVersion', 'partial']);
	out.segments = arr(get(v, 'segments')).map(translatedSegment);
	const audit = get(v, 'audit');
	if (isObj(audit)) out.audit = auditReport(audit);
	const stats = get(v, 'stats');
	if (isObj(stats)) out.stats = pick(stats, ['tmReused', 'tmHinted', 'failed', 'billedChars']);
	return out;
}

export function job(v: unknown): IDataObject {
	const out: IDataObject = pick(v, [
		'jobId',
		'kind',
		'status',
		'createdAt',
		'updatedAt',
		'sourceLang',
		'targetLang',
		'documentId',
		'partial',
		'refundedChars',
		'pollUrl',
		'units',
		'rulesetVersion',
	]);
	const progress = get(v, 'progress');
	if (isObj(progress))
		out.progress = pick(progress, [
			'done',
			'total',
			'chunksDone',
			'chunks',
			'percent',
			'attempt',
			'nextAttemptAt',
		]);
	const blocked = get(v, 'blocked');
	if (isObj(blocked)) out.blocked = pick(blocked, ['reason', 'since', 'failsAt']);
	const warnings = strings(get(v, 'warnings'), 50);
	if (warnings.length) out.warnings = warnings;
	const error = get(v, 'error');
	if (isObj(error)) out.error = pick(error, ['code', 'message']);
	const result = get(v, 'result');
	if (isObj(result)) out.result = translateResult(result);
	return out;
}

export function tmQuery(v: unknown): IDataObject {
	const out: IDataObject = pick(v, [
		'sourceLang',
		'targetLang',
		'minMatch',
		'scanned',
		'truncated',
	]);
	out.results = arr(get(v, 'results')).map((r) => ({
		...pick(r, ['id', 'text']),
		matches: arr(get(r, 'matches')).map(tmMatch),
	}));
	return out;
}

export function tmUpsert(v: unknown): IDataObject {
	const out: IDataObject = pick(v, ['sourceLang', 'targetLang', 'upserted', 'skipped']);
	out.ids = strings(get(v, 'ids'), 1000);
	return out;
}

export function tmImport(v: unknown): IDataObject {
	// 200: imported synchronously; 202: a job was created for a large file.
	if (typeof get(v, 'jobId') === 'string') return job(v);
	return pick(v, ['sourceLang', 'targetLang', 'units', 'imported', 'skipped']);
}

export function leverage(v: unknown): IDataObject {
	const out: IDataObject = pick(v, [
		'jobId',
		'documentId',
		'sourceLang',
		'targetLang',
		'segments',
		'repetitions',
		'exact',
		'fuzzy',
		'none',
		'scanned',
		'truncated',
	]);
	const words = get(v, 'words');
	if (isObj(words)) out.words = pick(words, ['exact', 'fuzzy', 'none', 'total']);
	const bands = get(v, 'bands');
	if (isObj(bands)) {
		const b: IDataObject = {};
		for (const k of Object.keys(bands).slice(0, 50)) b[k] = pick(bands[k], ['segments', 'words']);
		out.bands = b;
	}
	return out;
}

function usageRecord(v: unknown): IDataObject | undefined {
	if (!isObj(v)) return undefined;
	const out: IDataObject = pick(v, [
		'period',
		'requests',
		'segments',
		'charsIn',
		'charsOut',
		'updatedAt',
	]);
	const by = get(v, 'byEndpoint');
	if (isObj(by)) {
		const b: IDataObject = {};
		for (const k of Object.keys(by).slice(0, 50))
			b[k] = pick(by[k], ['requests', 'segments', 'charsIn', 'charsOut']);
		out.byEndpoint = b;
	}
	return out;
}

export function usage(v: unknown): IDataObject {
	const out: IDataObject = pick(v, [
		'plan',
		'period',
		'monthlyCharLimit',
		'remainingChars',
		'resetsAt',
		'metering',
	]);
	const cur = usageRecord(get(v, 'usage'));
	if (cur) out.usage = cur;
	const prev = usageRecord(get(v, 'previous'));
	if (prev) out.previous = prev;
	return out;
}

// ---- simplified shapes ---------------------------------------------------------------------------------------

/** One item per translated segment. */
export function simplifyTranslate(full: IDataObject): IDataObject[] {
	const auditSegs = isObj(full.audit) ? arr((full.audit as Obj).segments) : [];
	const verdictById = new Map<string, IDataObject>();
	for (const s of auditSegs)
		if (isObj(s) && typeof s.segmentId === 'string') verdictById.set(s.segmentId, s as IDataObject);
	return arr(full.segments).map((seg) => {
		const s = seg as IDataObject;
		const score = isObj(s.score) ? (s.score as Obj) : undefined;
		const audit = typeof s.id === 'string' ? verdictById.get(s.id) : undefined;
		const triage = str(score?.triage);
		return compact({
			id: s.id,
			source: s.source,
			translation: s.target,
			sourceLang: s.sourceLang,
			targetLang: s.targetLang,
			confidence: num(score?.confidence),
			reviewLane: triage,
			needsReview:
				s.requiresHuman === true ||
				s.translationFailed === true ||
				triage === 'MUST' ||
				audit?.verdict === 'fail',
			auditVerdict: audit ? str(audit.verdict) : undefined,
			issueCount: audit ? arr(audit.issues).length : undefined,
			fromTranslationMemory: isObj(s.tm) ? true : undefined,
			requestId: full.requestId,
		});
	});
}

/** One item per audited segment; cross-segment issues are attached to the segment they name. */
export function simplifyAudit(full: IDataObject): IDataObject[] {
	const batch = arr(full.batch) as IDataObject[];
	return arr(full.segments).map((seg) => {
		const s = seg as IDataObject;
		const issues = [
			...(arr(s.issues) as IDataObject[]),
			...batch.filter((b) => b.segmentId === s.segmentId),
		];
		return compact({
			segmentId: s.segmentId,
			verdict: s.verdict,
			score: s.score,
			issueCount: issues.length,
			issues: issues.map((i) =>
				compact({
					ruleId: i.ruleId,
					severity: i.severity,
					message: i.message,
					found: i.found,
					suggestion: i.suggestion,
				}),
			),
		});
	});
}

export function simplifyScore(results: IDataObject[]): IDataObject[] {
	return results.map((r) =>
		compact({
			segmentId: r.segmentId,
			confidence: r.confidence,
			reviewLane: r.triage,
			needsReview: r.triage === 'MUST',
			reasons: r.reasons,
		}),
	);
}

export function simplifyJob(full: IDataObject): IDataObject {
	const progress = isObj(full.progress) ? (full.progress as Obj) : {};
	const out: IDataObject = compact({
		jobId: full.jobId,
		status: full.status,
		percent: num(progress.percent),
		done: num(progress.done),
		total: num(progress.total),
		partial: full.partial,
		blockedReason: isObj(full.blocked) ? str((full.blocked as Obj).reason) : undefined,
		error: isObj(full.error) ? str((full.error as Obj).message) : undefined,
	});
	if (isObj(full.result)) {
		out.translations = simplifyTranslate(full.result as IDataObject).map((t) => {
			delete t.requestId;
			return t;
		});
	}
	return out;
}

export function simplifyTmQuery(full: IDataObject): IDataObject[] {
	return arr(full.results).map((r) => {
		const res = r as IDataObject;
		const matches = arr(res.matches) as IDataObject[];
		const best = matches[0];
		const bestEntry = best && isObj(best.entry) ? (best.entry as Obj) : undefined;
		return compact({
			id: res.id,
			text: res.text,
			bestMatch: bestEntry ? str(bestEntry.target) : undefined,
			bestMatchPercent: best ? (num(best.match) ?? num(best.score)) : undefined,
			matches: matches.map((m) => {
				const e = isObj(m.entry) ? (m.entry as Obj) : {};
				return compact({
					source: str(e.source),
					target: str(e.target),
					match: num(m.match),
					quality: str(e.quality),
				});
			}),
		});
	});
}

export function simplifyUsage(full: IDataObject): IDataObject {
	const u = isObj(full.usage) ? (full.usage as Obj) : {};
	return compact({
		plan: full.plan,
		period: full.period,
		charsIn: num(u.charsIn),
		charsOut: num(u.charsOut),
		requests: num(u.requests),
		monthlyCharLimit: full.monthlyCharLimit,
		remainingChars: full.remainingChars,
		resetsAt: full.resetsAt,
	});
}
