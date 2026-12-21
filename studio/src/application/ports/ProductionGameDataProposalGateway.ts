import type { ProductionCommanderDocument } from '../models/ProductionCommanderDocument.ts';
import type { TranslationBundle } from '../use-cases/CompileTranslations.ts';

export interface ProductionGameDataProposal {
  readonly branchName: string;
}

export interface ProductionGameDataProposalGateway {
  create(commanders: readonly ProductionCommanderDocument[], translations?: TranslationBundle): Promise<ProductionGameDataProposal>;
}
