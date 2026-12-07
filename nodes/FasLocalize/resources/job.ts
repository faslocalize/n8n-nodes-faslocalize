import type { INodeProperties } from 'n8n-workflow';

import { build, respond } from '../shared/hooks';
import { inputMode, show, simplify, sourceLang, targetLang } from './common';
import { translateFields } from './translation';

const create = show('job', 'create');
const get = show('job', 'get');
const cancel = show('job', 'cancel');

const jobIdField = (s: { resource: string[]; operation: string[] }): INodeProperties => ({
	displayName: 'Job ID',
	name: 'jobId',
	type: 'string',
	default: '',
	required: true,
	placeholder: 'job_01J...',
	description: 'The ID returned by Job > Create',
	displayOptions: { show: s },
});

export const jobDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['job'] } },
		options: [
			{
				name: 'Cancel',
				value: 'cancel',
				action: 'Cancel a translation job',
				description: 'Stop a job. Finished parts are kept and the rest is refunded.',
				routing: {
					request: { method: 'DELETE', url: '/v1/jobs' },
					send: { preSend: build('jobCancel') },
					output: { postReceive: respond('jobCancel') },
				},
			},
			{
				name: 'Create',
				value: 'create',
				action: 'Create a translation job',
				description:
					'Start a translation job for up to 2,000 segments and get a job ID to check later',
				routing: {
					request: { method: 'POST', url: '/v1/jobs' },
					send: { preSend: build('jobCreate') },
					output: { postReceive: respond('jobCreate') },
				},
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a translation job',
				description: 'Get the status of a job and, once it has finished, its translations',
				routing: {
					request: { method: 'GET', url: '/v1/jobs' },
					send: { preSend: build('jobGet') },
					output: { postReceive: respond('jobGet') },
				},
			},
		],
		default: 'create',
	},
	sourceLang(create),
	targetLang(create),
	inputMode(
		create,
		{ name: 'Text', value: 'text', description: 'Translate one text from this item' },
		'Translate up to 2,000 segments given as a JSON array',
		'json',
	),
	...translateFields(create),
	jobIdField(get),
	jobIdField(cancel),
	{
		displayName: 'Include Result',
		name: 'includeResult',
		type: 'boolean',
		default: true,
		description: 'Whether to include the translations once the job has finished',
		displayOptions: { show: get },
	},
	simplify(create),
	simplify(get),
	simplify(cancel),
];
