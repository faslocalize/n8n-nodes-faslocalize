import type { INodeProperties } from 'n8n-workflow';

import { build, respond } from '../shared/hooks';
import {
	address,
	glossary,
	idempotencyKey,
	inputMode,
	jsonSegments,
	profiles,
	region,
	register,
	safeRetries,
	show,
	simplify,
	sourceLang,
	targetLang,
	withMode,
} from './common';

const audit = show('quality', 'audit');
const score = show('quality', 'score');

function pairFields(s: ReturnType<typeof show>): INodeProperties[] {
	return [
		{
			displayName: 'Source Text',
			name: 'source',
			type: 'string',
			typeOptions: { rows: 3 },
			default: '',
			required: true,
			description: 'The original text',
			displayOptions: withMode(s, 'pair'),
		},
		{
			displayName: 'Translation',
			name: 'translation',
			type: 'string',
			typeOptions: { rows: 3 },
			default: '',
			required: true,
			description: 'The translation to check',
			displayOptions: withMode(s, 'pair'),
		},
	];
}

export const qualityDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['quality'] } },
		options: [
			{
				name: 'Audit',
				value: 'audit',
				action: 'Audit a translation',
				description:
					'Check translations against the Vietnamese standards rules (up to 500 segments). Available on the Free plan.',
				routing: {
					request: { method: 'POST', url: '/v1/audit' },
					send: { preSend: build('audit') },
					output: { postReceive: respond('audit') },
				},
			},
			{
				name: 'Score',
				value: 'score',
				action: 'Score a translation',
				description: 'Get a confidence score and a review lane for translations (up to 100 items)',
				routing: {
					request: { method: 'POST', url: '/v1/score' },
					send: { preSend: build('score') },
					output: { postReceive: respond('score') },
				},
			},
		],
		default: 'audit',
	},
	sourceLang(audit),
	targetLang(audit),
	inputMode(
		audit,
		{ name: 'Source and Translation', value: 'pair', description: 'Check one pair from this item' },
		'Check up to 500 pairs given as a JSON array',
		'pair',
	),
	...pairFields(audit),
	jsonSegments(
		audit,
		'Segments (JSON)',
		'A JSON array of objects with id, source and target',
		'[\n  {"id": "1", "source": "Save changes", "target": "Lưu thay đổi"}\n]',
	),
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: audit },
		options: [
			address,
			glossary,
			idempotencyKey,
			{
				displayName: 'Max Issues per Segment',
				name: 'maxIssuesPerSegment',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 1000 },
				default: 50,
				description: 'Most findings to return for one segment',
			},
			{
				displayName: 'Message Language',
				name: 'messageLanguage',
				type: 'options',
				options: [
					{ name: 'English', value: 'en' },
					{ name: 'Vietnamese', value: 'vi' },
				],
				default: 'en',
				description: 'Language of the finding messages',
			},
			profiles,
			region,
			register,
			safeRetries,
		],
	},
	simplify(audit),

	sourceLang(score),
	targetLang(score),
	inputMode(
		score,
		{ name: 'Source and Translation', value: 'pair', description: 'Score one pair from this item' },
		'Score up to 100 pairs given as a JSON array',
		'pair',
	),
	...pairFields(score),
	jsonSegments(
		score,
		'Items (JSON)',
		'A JSON array of objects with id, source and target',
		'[\n  {"id": "1", "source": "Save changes", "target": "Lưu thay đổi"}\n]',
	),
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: score },
		options: [address, glossary, idempotencyKey, region, register, safeRetries],
	},
	simplify(score),
];
