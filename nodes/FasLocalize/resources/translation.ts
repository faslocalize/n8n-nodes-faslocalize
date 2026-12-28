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

const translate = show('translation', 'translate');

/** Options shared by Translation > Translate and Job > Create. */
export function translateFields(s: ReturnType<typeof show>): INodeProperties[] {
	return [
		{
			displayName: 'Text',
			name: 'text',
			type: 'string',
			typeOptions: { rows: 4 },
			default: '',
			required: true,
			description: 'The text to translate',
			displayOptions: withMode(s, 'text'),
		},
		jsonSegments(
			s,
			'Segments (JSON)',
			'A JSON array of strings, or of objects with id, source and an optional context (key, component, notes, maxLength)',
			'[\n  {"id": "1", "source": "Save changes", "context": {"component": "button"}}\n]',
		),
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			displayOptions: { show: s },
			options: [
				{
					displayName: 'Audit the Translation',
					name: 'includeAudit',
					type: 'boolean',
					default: true,
					description:
						'Whether to check the translation against the Vietnamese standards rules and return the findings',
				},
				{
					displayName: 'Document ID',
					name: 'documentId',
					type: 'string',
					default: '',
					description: 'Your own reference for this batch, returned with the answer',
				},
				address,
				glossary,
				idempotencyKey,
				{
					displayName: 'Include Confidence Score',
					name: 'includeScore',
					type: 'boolean',
					default: true,
					description: 'Whether to return a confidence score and review lane for each segment',
				},
				profiles,
				region,
				register,
				safeRetries,
				{
					displayName: 'Style Guide',
					name: 'guide',
					type: 'string',
					typeOptions: { rows: 3 },
					default: '',
					description: 'Short instructions for tone and wording (up to 4,000 characters)',
				},
				{
					displayName: 'TM Minimum Match',
					name: 'tmMinMatch',
					type: 'number',
					typeOptions: { minValue: 50, maxValue: 100 },
					default: 75,
					description:
						'Lowest translation memory match, in percent, that is reused or offered as a hint',
				},
				{
					displayName: 'Use Context',
					name: 'useContext',
					type: 'boolean',
					default: true,
					description: 'Whether neighbouring segments are used as context',
				},
				{
					displayName: 'Use Translation Memory',
					name: 'useTm',
					type: 'boolean',
					default: true,
					description: 'Whether to reuse matches from your translation memory',
				},
				{
					displayName: 'Write to Translation Memory',
					name: 'writeTm',
					type: 'boolean',
					default: false,
					description: 'Whether to save the new translations to your translation memory',
				},
			],
		},
	];
}

export const translationDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['translation'] } },
		options: [
			{
				name: 'Translate',
				value: 'translate',
				action: 'Translate text',
				description: 'Translate up to 20 segments (6,000 characters) and wait for the checked result, which can take a minute or more',
				routing: {
					request: { method: 'POST', url: '/v1/translate' },
					send: { preSend: build('translate') },
					output: { postReceive: respond('translate') },
				},
			},
		],
		default: 'translate',
	},
	sourceLang(translate),
	targetLang(translate),
	inputMode(
		translate,
		{ name: 'Text', value: 'text', description: 'Translate one text from this item' },
		'Translate up to 20 segments given as a JSON array',
		'text',
	),
	...translateFields(translate),
	simplify(translate),
];
