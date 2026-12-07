import { registerAs } from '@nestjs/config';

export default registerAs('ai', () => ({
  model: process.env.AI_MODEL || '',
  maxTokensPerMessage: parseInt(process.env.AI_MAX_TOKENS || '1024', 10),
  temperature: parseFloat(process.env.AI_TEMPERATURE || '0.3'),
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
  openrouterModel: process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
  /** Search engine URL — empty means the Elasticsearch module falls back to Postgres. */
  elasticsearchUrl: process.env.ELASTICSEARCH_URL || '',
  elasticsearchIndexPrefix: process.env.ELASTICSEARCH_INDEX_PREFIX || 'astropro',
}));