import type { TranslationCatalogData } from '@game-data/domain';

export interface TranslationRepository {
  read(): Promise<TranslationCatalogData>;
  update(revision: number, change: (data: TranslationCatalogData) => void): Promise<TranslationCatalogData>;
}

export class TranslationConflict extends Error {}
