import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class FasLocalizeApi implements ICredentialType {
	name = 'fasLocalizeApi';

	displayName = 'FAS Localize API';

	icon: Icon = {
		light: 'file:../icons/fasLocalize.svg',
		dark: 'file:../icons/fasLocalize.dark.svg',
	};

	documentationUrl = 'https://github.com/faslocalize/n8n-nodes-faslocalize#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'vl_live_...',
			description:
				'Your FAS Vietnamese API key. Create one at https://faslocalize.com/developers/signup.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	// The address is fixed on purpose: the key is only ever sent to the FAS API.
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.faslocalize.com',
			url: '/v1/usage',
			method: 'GET',
		},
	};
}
