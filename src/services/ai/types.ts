import type { DateType, ExpiryDate, Product, Recipe, RecognitionResult, RecognizedProduct } from '@/domain';

export type AiErrorCode = 'notConfigured' | 'unavailable' | 'invalidResponse';

export class AiError extends Error {
  constructor(public readonly code: AiErrorCode) {
    super(code);
    this.name = 'AiError';
  }
}

export type AiStatus = { ok: true; model: string; mock: boolean } | { ok: false; reason: AiErrorCode };

export type ImageInput = { imageBase64: string; format: 'png' | 'jpeg' };

/** App-side client for the «ai» edge function (see CLAUDE.md). Every method throws AiError on failure. */
export interface AiService {
  status(): Promise<AiStatus>;
  recognizeProducts(input: ImageInput | { text: string }): Promise<RecognitionResult>;
  estimateExpiry(products: RecognizedProduct[], purchaseDate: string): Promise<ExpiryDate[]>;
  readLabel(imageBase64: string): Promise<{ date: string; type: DateType } | null>;
  suggestRecipes(products: Product[]): Promise<Recipe[]>;
  transcribe(audioBase64: string, format: 'm4a' | 'wav'): Promise<string>;
}
