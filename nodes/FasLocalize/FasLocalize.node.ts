import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';

import { accountDescription } from './resources/account';
import { jobDescription } from './resources/job';
import { qualityDescription } from './resources/quality';
import { translationDescription } from './resources/translation';
import { translationMemoryDescription } from './resources/translationMemory';
import { BASE_URL, USER_AGENT } from './shared/constants';

export class FasLocalize implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FAS Localize',
		name: 'fasLocalize',
		icon: {
			light: 'file:../../icons/fasLocalize.svg',
			dark: 'file:../../icons/fasLocalize.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Translate into Vietnamese and check translations with the FAS Vietnamese API',
		defaults: {
			name: 'FAS Localize',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'fasLocalizeApi',
				required: true,
			},
		],
		// The base URL is fixed: the API key is only ever sent to the FAS API.
		requestDefaults: {
			baseURL: BASE_URL,
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json',
				'User-Agent': USER_AGENT,
			},
			ignoreHttpStatusErrors: true,
			disableFollowRedirect: true,
			maxResponseBodyBytes: 25 * 1024 * 1024,
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Account', value: 'account' },
					{ name: 'Job', value: 'job' },
					{ name: 'Quality', value: 'quality' },
					{ name: 'Translation', value: 'translation' },
					{ name: 'Translation Memory', value: 'translationMemory' },
				],
				default: 'translation',
			},
			...translationDescription,
			...jobDescription,
			...qualityDescription,
			...translationMemoryDescription,
			...accountDescription,
		],
	};
}
