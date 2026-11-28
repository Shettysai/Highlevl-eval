import { Injectable } from '@nestjs/common';
import { DatasetsService } from '../datasets/datasets.service';

export const validModelId = (model: unknown): model is string =>
  typeof model === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,199}$/.test(model);

// The account catalog also contains embeddings, speech and image models which cannot run these test cases.
export const isAgentModel = (id: string) =>
  /^(gpt-|o\d(?:-|$)|chatgpt-|ft:(?:gpt-|o\d))/.test(id) &&
  !/(audio|realtime|transcrib|tts|image|search|deep-research)/.test(id);

export interface ModelCatalog {
  models: string[];
  source: 'openai' | 'dataset';
  notice: string | null;
}

@Injectable()
export class ModelsService {
  private cached: { value: ModelCatalog; until: number } | null = null;
  private pending: Promise<ModelCatalog> | null = null;

  constructor(private readonly datasets: DatasetsService) {}

  async list(): Promise<ModelCatalog> {
    if (this.cached && this.cached.until > Date.now()) return this.cached.value;
    if (this.pending) return this.pending;
    this.pending = this.load();
    try {
      const value = await this.pending;
      this.cached = { value, until: Date.now() + (value.source === 'openai' ? 300_000 : 15_000) };
      return value;
    } finally {
      this.pending = null;
    }
  }

  private async load(): Promise<ModelCatalog> {
    const fallback = [...new Set(this.datasets.list().flatMap((s) => s.variants.map((c) => c.model)))];
    const key = process.env.OPENAI_API_KEY;
    if (key) {
      try {
        const response = await fetch('https://api.openai.com/v1/models', {
          headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8_000),
        });
        if (!response.ok) throw new Error('catalog unavailable');
        const body = await response.json() as { data?: Array<{ id?: unknown }> };
        const available = (body.data ?? []).map((m) => m.id).filter(validModelId).filter(isAgentModel);
        if (!available.length) throw new Error('no agent models');
        return { models: [...new Set([...fallback, ...available])].sort(), source: 'openai', notice: null };
      } catch {
        // Never return provider errors or credentials to the browser. Custom IDs still work.
      }
    }
    return {
      models: fallback.sort(), source: 'dataset',
      notice: key ? 'Could not load the OpenAI catalog. You can still enter a model ID.'
        : 'Add OPENAI_API_KEY to load your account’s models. You can still enter a model ID.',
    };
  }
}
