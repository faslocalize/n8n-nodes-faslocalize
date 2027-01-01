import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

import { BASE_URL, PROFILE_IDS, STYLE_ADDRESS, STYLE_REGION, STYLE_REGISTER } from '../shared/constants';
import { languageOptions } from '../shared/hooks';

export type Show = { resource: string[]; operation: string[] };

export function show(resource: string, operation: string): Show {
	return { resource: [resource], operation: [operation] };
}

export function sourceLang(s: Show, required = true): INodeProperties {
	return {
		displayName: 'Source Language Name or ID',
		name: 'sourceLang',
		type: 'options',
		typeOptions: {
			loadOptions: {
				routing: {
					// n8n drops requestDefaults from list lookups when the node is used as an AI tool.
					request: { method: 'GET', baseURL: BASE_URL, url: '/v1/languages' },
					output: { postReceive: languageOptions('source') },
				},
			},
		},
		default: 'en',
		required,
		description:
			'Language of the source text. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: s },
	};
}

export function targetLang(s: Show): INodeProperties {
	return {
		displayName: 'Target Language Name or ID',
		name: 'targetLang',
		type: 'options',
		typeOptions: {
			loadOptions: {
				routing: {
					// n8n drops requestDefaults from list lookups when the node is used as an AI tool.
					request: { method: 'GET', baseURL: BASE_URL, url: '/v1/targets' },
					output: { postReceive: languageOptions('target') },
				},
			},
		},
		default: 'vi',
		required: true,
		description:
			'Language of the translation. Vietnamese (vi) is the main target; targets marked beta are in beta. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: s },
	};
}

export function simplify(s: Show): INodeProperties {
	return {
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		description: 'Whether to return a simplified version of the response instead of the raw data',
		displayOptions: { show: s },
	};
}

export function inputMode(
	s: Show,
	single: { name: string; value: string; description: string },
	jsonDescription: string,
	defaultValue: string,
): INodeProperties {
	return {
		displayName: 'Input',
		name: 'inputMode',
		type: 'options',
		noDataExpression: true,
		options: [single, { name: 'JSON List', value: 'json', description: jsonDescription }],
		default: defaultValue,
		displayOptions: { show: s },
	};
}

export function withMode(s: Show, mode: string): { show: Show & { inputMode: string[] } } {
	return { show: { ...s, inputMode: [mode] } };
}

export const safeRetries: INodeProperties = {
	displayName: 'Safe Retries',
	name: 'safeRetries',
	type: 'boolean',
	default: true,
	description:
		'Whether to send an idempotency key, so a retried request returns the stored answer instead of being charged again. FAS keeps that answer for 24 hours.',
};

export const idempotencyKey: INodeProperties = {
	displayName: 'Idempotency Key',
	name: 'idempotencyKey',
	type: 'string',
	default: '',
	description:
		'Your own idempotency key (1 to 255 visible ASCII characters). Leave empty to derive one from the execution, the node and the request.',
};

export const glossary: INodeProperties = {
	displayName: 'Glossary (JSON)',
	name: 'glossary',
	type: 'json',
	default: '[]',
	description:
		'Terms to enforce, as a JSON array such as [{"source": "Dashboard", "target": "Bảng điều khiển"}]. Add "dnt": true for terms that must stay untranslated.',
};

function enumOptions(values: readonly string[]): INodePropertyOptions[] {
	return values.map((v) => ({ name: v, value: v }));
}

export const profiles: INodeProperties = {
	displayName: 'Profiles',
	name: 'profiles',
	type: 'multiOptions',
	options: enumOptions(PROFILE_IDS),
	default: [],
	description:
		'Content profiles that switch on the checks for that kind of text, such as ui-strings or contract-legal',
};

export const address: INodeProperties = {
	displayName: 'Form of Address',
	name: 'address',
	type: 'options',
	options: enumOptions(STYLE_ADDRESS),
	default: 'auto',
	description: 'How the text addresses the reader in Vietnamese',
};

export const register: INodeProperties = {
	displayName: 'Register',
	name: 'register',
	type: 'options',
	options: enumOptions(STYLE_REGISTER),
	default: 'neutral',
	description: 'The tone of the Vietnamese text',
};

export const region: INodeProperties = {
	displayName: 'Region',
	name: 'region',
	type: 'options',
	options: enumOptions(STYLE_REGION),
	default: 'neutral',
	description: 'Regional vocabulary to prefer',
};

export function jsonSegments(
	s: Show,
	displayName: string,
	description: string,
	example: string,
): INodeProperties {
	return {
		displayName,
		name: 'segmentsJson',
		type: 'json',
		default: example,
		required: true,
		description,
		displayOptions: withMode(s, 'json'),
	};
}
