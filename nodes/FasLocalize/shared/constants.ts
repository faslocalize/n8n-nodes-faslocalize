// Fixed values of the FAS Vietnamese API. The base URL is not a parameter on purpose: the API key must only
// ever be sent to api.faslocalize.com.
export const BASE_URL = 'https://api.faslocalize.com';

export const PACKAGE_VERSION = '0.1.0';
export const USER_AGENT = `faslocalize-n8n/${PACKAGE_VERSION}`;

export const PLANS_URL = 'https://faslocalize.com/developers#plans';

export const LIMITS = {
	translateSegments: 20,
	translateChars: 30000,
	jobSegments: 2000,
	auditSegments: 500,
	scoreItems: 100,
	tmQueryTexts: 100,
	tmUpsertEntries: 500,
	glossaryEntries: 1000,
	segmentIdLength: 256,
	textChars: 1000000,
	jsonParameterChars: 5000000,
	tmxChars: 15000000,
	guideChars: 4000,
} as const;

export const API_KEY_PATTERN = /^vl_(live|test)_[0-9A-HJKMNP-TV-Z]{32}$/;
export const LANGUAGE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/;
export const JOB_ID_PATTERN = /^job_[0-9A-HJKMNP-TV-Z]{26}$/;
export const PERIOD_PATTERN = /^\d{4}(0[1-9]|1[0-2])$/;
export const IDEMPOTENCY_KEY_PATTERN = /^[\x21-\x7e]{1,255}$/;

export const PROFILE_IDS = [
	'admin-doc',
	'advertising-marketing',
	'av-subtitle',
	'contract-legal',
	'corporate-naming',
	'dtp-layout',
	'education-academic',
	'finance-accounting',
	'gaming',
	'gov-formal',
	'label-packaging',
	'media-publishing',
	'notarized',
	'ui-strings',
	'web-seo',
] as const;

export const COMPONENT_KINDS = [
	'answer',
	'body',
	'button',
	'email',
	'error',
	'heading',
	'input-hint',
	'label',
	'legal',
	'permission',
	'push',
	'question',
	'seo-meta',
	'seo-title',
	'slug',
	'status',
	'subtitle',
	'title',
	'unknown',
] as const;

export const TM_QUALITIES = ['approved', 'reviewed', 'mt'] as const;

export const STYLE_ADDRESS = ['bạn', 'quý vị', 'quý khách', 'anh/chị', 'auto'] as const;
export const STYLE_REGISTER = [
	'formal',
	'neutral',
	'casual',
	'administrative',
	'journalistic',
	'academic',
] as const;
export const STYLE_REGION = ['north', 'south', 'neutral'] as const;
