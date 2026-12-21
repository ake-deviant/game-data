import type { TranslationBundle } from './CompileTranslations.ts';
import type { ProductionGameDataProposalGateway } from '../ports/ProductionGameDataProposalGateway.ts';
import type {
  GenerateProductionGameData,
  GenerateProductionGameDataRequest,
} from './GenerateProductionGameData.ts';

type TranslationMode = 'reviewed' | 'drafts';
type PrepareTranslations = (mode: TranslationMode) => Promise<TranslationBundle>;

export interface CreateProductionGameDataProposalResult {
  readonly branchName: string;
  readonly prepared: readonly { readonly id: string; readonly name: string }[];
}

export class CreateProductionGameDataProposal {
  private readonly generateProductionGameData: Pick<GenerateProductionGameData, 'execute'>;
  private readonly proposalGateway: ProductionGameDataProposalGateway;
  private readonly prepareTranslations?: PrepareTranslations;

  public constructor(
    generateProductionGameData: Pick<GenerateProductionGameData, 'execute'>,
    proposalGateway: ProductionGameDataProposalGateway,
    prepareTranslations?: PrepareTranslations,
  ) {
    this.generateProductionGameData = generateProductionGameData;
    this.proposalGateway = proposalGateway;
    this.prepareTranslations = prepareTranslations;
  }

  public async execute(
    request: GenerateProductionGameDataRequest & { translations?: TranslationMode },
  ): Promise<CreateProductionGameDataProposalResult> {
    if (!request.commanderIds.length && !request.translations) throw new Error('Proposition vide.');
    let translations: TranslationBundle | undefined;
    if (request.translations) {
      if (!this.prepareTranslations) throw new Error('Export des traductions indisponible.');
      translations = await this.prepareTranslations(request.translations);
    }
    const commanders = request.commanderIds.length
      ? await this.generateProductionGameData.execute({ commanderIds: request.commanderIds }) : [];
    const proposal = await this.proposalGateway.create(commanders, translations);
    const requestedIds = new Set(request.commanderIds);
    return {
      branchName: proposal.branchName,
      prepared: commanders
        .filter(({ id }) => requestedIds.has(id))
        .map(({ id, name }) => ({ id, name })),
    };
  }
}
