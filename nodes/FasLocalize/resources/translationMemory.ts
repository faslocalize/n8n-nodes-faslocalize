import type { INodeProperties } from 'n8n-workflow';

import { TM_QUALITIES } from '../shared/constants';
import { build, respond } from '../shared/hooks';
import {
	idempotencyKey,
	inputMode,
	jsonSegments,
	safeRetries,
	show,
	simplify,
	sourceLang,
	targetLang,
	withMode,
} from './common';

const R = 'translationMemory';
const query = show(R, 'query');
const upsert = show(R, 'upsert');
const importTmx = show(R, 'import');
const leverageText = show(R, 'leverageText');
const leverageJob = show(R, 'leverageJob');

const qualityOptions = TM_QUALITIES.map((q) => ({
	name: q === 'mt' ? 'Machine Translation' : q === 'approved' ? 'Approved' : 'Reviewed',
	value: q,
}));

const minMatch: INodeProperties = {
	displayName: 'Minimum Match',
	name: 'minMatch',
	type: 'number',
	typeOptions: { minValue: 50, maxValue: 100 },
	default: 75,
	description: 'Lowest match to count, in percent',
};

export const translationMemoryDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [R] } },
		options: [
			{
				name: 'Create or Update',
				value: 'upsert',
				action: 'Create or update translation memory entries',
				description: 'Create a new record, or update the current one if it already exists (upsert)',
				routing: {
					request: { method: 'POST', url: '/v1/tm/upsert' },
					send: { preSend: build('tmUpsert') },
					output: { postReceive: respond('tmUpsert') },
				},
			},
			{
				name: 'Get Leverage for Job',
				value: 'leverageJob',
				action: 'Get the translation memory leverage of a job',
				description: 'Count how much of a job your translation memory already covers',
				routing: {
					request: { method: 'GET', url: '/v1/tm/leverage' },
					send: { preSend: build('tmLeverageJob') },
					output: { postReceive: respond('tmLeverageJob') },
				},
			},
			{
				name: 'Get Leverage for Text',
				value: 'leverageText',
				action: 'Get the translation memory leverage of text',
				description:
					'Count how much of some text your translation memory already covers, before you translate it',
				routing: {
					request: { method: 'POST', url: '/v1/tm/leverage' },
					send: { preSend: build('tmLeverageText') },
					output: { postReceive: respond('tmLeverageText') },
				},
			},
			{
				name: 'Import TMX',
				value: 'import',
				action: 'Import a TMX file into the translation memory',
				description: 'Import a TMX file. Large files become a job.',
				routing: {
					request: { method: 'POST', url: '/v1/tm/import' },
					send: { preSend: build('tmImport') },
					output: { postReceive: respond('tmImport') },
				},
			},
			{
				name: 'Search',
				value: 'query',
				action: 'Search the translation memory',
				description: 'Find exact and fuzzy matches for text',
				routing: {
					request: { method: 'POST', url: '/v1/tm/query' },
					send: { preSend: build('tmQuery') },
					output: { postReceive: respond('tmQuery') },
				},
			},
		],
		default: 'query',
	},

	// Search
	sourceLang(query),
	targetLang(query),
	inputMode(
		query,
		{ name: 'Text', value: 'text', description: 'Search for one text' },
		'Search for up to 100 texts given as a JSON array of strings',
		'text',
	),
	{
		displayName: 'Text',
		name: 'text',
		type: 'string',
		default: '',
		required: true,
		description: 'The text to look up',
		displayOptions: withMode(query, 'text'),
	},
	{
		displayName: 'Texts (JSON)',
		name: 'textsJson',
		type: 'json',
		default: '["Save changes", "Cancel"]',
		required: true,
		description: 'A JSON array of up to 100 strings',
		displayOptions: withMode(query, 'json'),
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: query },
		options: [
			idempotencyKey,
			{
				displayName: 'Max Matches',
				name: 'maxMatches',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 20 },
				default: 5,
				description: 'Most matches to return for each text (1 to 20)',
			},
			minMatch,
			safeRetries,
		],
	},
	simplify(query),

	// Create or Update
	sourceLang(upsert),
	targetLang(upsert),
	inputMode(
		upsert,
		{ name: 'Source and Translation', value: 'pair', description: 'Save one pair from this item' },
		'Save up to 500 entries given as a JSON array',
		'pair',
	),
	{
		displayName: 'Source Text',
		name: 'source',
		type: 'string',
		default: '',
		required: true,
		description: 'The original text',
		displayOptions: withMode(upsert, 'pair'),
	},
	{
		displayName: 'Translation',
		name: 'translation',
		type: 'string',
		default: '',
		required: true,
		description: 'The approved translation',
		displayOptions: withMode(upsert, 'pair'),
	},
	{
		displayName: 'Quality',
		name: 'quality',
		type: 'options',
		options: qualityOptions,
		default: 'reviewed',
		description: 'How far the translation has been checked',
		displayOptions: withMode(upsert, 'pair'),
	},
	{
		displayName: 'Entries (JSON)',
		name: 'entriesJson',
		type: 'json',
		default: '[\n  {"source": "Save changes", "target": "Lưu thay đổi", "quality": "approved"}\n]',
		required: true,
		description:
			'A JSON array of objects with source, target and an optional quality (approved, reviewed, mt) and context key',
		displayOptions: withMode(upsert, 'json'),
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: upsert },
		options: [
			{
				displayName: 'Context Key',
				name: 'contextKey',
				type: 'string',
				default: '',
				description: 'The string key the entry belongs to, such as settings.save',
			},
			idempotencyKey,
			safeRetries,
		],
	},

	// Import TMX
	{
		displayName: 'TMX',
		name: 'tmx',
		type: 'string',
		typeOptions: { rows: 6 },
		default: '',
		required: true,
		description:
			'The content of a TMX file. Use the Extract From File node to read a file into text.',
		displayOptions: { show: importTmx },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: importTmx },
		options: [
			{
				displayName: 'Default Quality',
				name: 'defaultQuality',
				type: 'options',
				options: qualityOptions,
				default: 'reviewed',
				description: 'Quality for units that do not state one',
			},
			idempotencyKey,
			safeRetries,
			{
				displayName: 'Source Language',
				name: 'sourceLang',
				type: 'string',
				default: '',
				placeholder: 'en',
				description: 'Language code of the source side, if the file does not state it',
			},
			{
				displayName: 'Target Language',
				name: 'targetLang',
				type: 'string',
				default: '',
				placeholder: 'vi',
				description: 'Language code of the target side, if the file does not state it',
			},
		],
	},

	// Leverage for text
	sourceLang(leverageText),
	targetLang(leverageText),
	inputMode(
		leverageText,
		{ name: 'Text', value: 'text', description: 'Check one text from this item' },
		'Check up to 2,000 segments given as a JSON array',
		'text',
	),
	{
		displayName: 'Text',
		name: 'text',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		required: true,
		description: 'The text to check',
		displayOptions: withMode(leverageText, 'text'),
	},
	jsonSegments(
		leverageText,
		'Segments (JSON)',
		'A JSON array of strings, or of objects with id and source',
		'[\n  {"id": "1", "source": "Save changes"}\n]',
	),
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: leverageText },
		options: [idempotencyKey, minMatch, safeRetries],
	},

	// Leverage for job
	{
		displayName: 'Job ID',
		name: 'jobId',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'job_01J...',
		description: 'The ID returned by Job > Create',
		displayOptions: { show: leverageJob },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: leverageJob },
		options: [minMatch],
	},
];
