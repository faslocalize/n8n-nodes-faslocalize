import type { INodeProperties } from 'n8n-workflow';

import { build, respond } from '../shared/hooks';
import { show, simplify } from './common';

const usage = show('account', 'getUsage');

export const accountDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['account'] } },
		options: [
			{
				name: 'Get Usage',
				value: 'getUsage',
				action: 'Get usage',
				description: 'Get your plan, the characters used this period and what is left',
				routing: {
					request: { method: 'GET', url: '/v1/usage' },
					send: { preSend: build('usage') },
					output: { postReceive: respond('usage') },
				},
			},
		],
		default: 'getUsage',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: usage },
		options: [
			{
				displayName: 'Period',
				name: 'period',
				type: 'string',
				default: '',
				placeholder: '202612',
				description: 'Month to report, as YYYYMM. Leave empty for the current month.',
			},
		],
	},
	simplify(usage),
];
