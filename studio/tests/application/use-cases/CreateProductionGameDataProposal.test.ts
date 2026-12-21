import { describe, expect, it, vi } from 'vitest';
import type { ProductionCommanderDocument } from '../../../src/application/models/ProductionCommanderDocument';
import type { ProductionGameDataProposalGateway } from '../../../src/application/ports/ProductionGameDataProposalGateway';
import { CreateProductionGameDataProposal } from '../../../src/application/use-cases/CreateProductionGameDataProposal';
import { ProductionCommanderCatalogMother } from '../../fixtures/production/ProductionCommanderCatalogMother';

describe('CreateProductionGameDataProposal', () => {
  it('envoie le catalogue validé vers une nouvelle proposition', async () => {
    // Arrange
    const commanders = ProductionCommanderCatalogMother.valid();
    const generator = { execute: async () => commanders };
    const gateway = new InMemoryProductionGameDataProposalGateway();
    const useCase = new CreateProductionGameDataProposal(generator, gateway);

    // Act
    const result = await useCase.execute({ commanderIds: ['commander-1'] });

    // Assert
    expect(gateway.commanders).toEqual(commanders);
    expect(result).toEqual({
      branchName: 'studio/publish-test',
      prepared: [{ id: 'commander-1', name: 'Commander' }],
    });
  });
  it('propose les traductions seules sans régénérer les statistiques des commandants', async () => {
    const generator = { execute: vi.fn() };
    const gateway = { create: vi.fn().mockResolvedValue({ branchName: 'studio/publish-test' }) };
    const bundle = { manifest: { defaultLanguage: 'en' as const, languages: [] }, locales: {} };
    const prepare = vi.fn().mockResolvedValue(bundle);
    const service = new CreateProductionGameDataProposal(generator, gateway, prepare);
    await expect(service.execute({ commanderIds: [] })).rejects.toThrow(/vide/);
    await service.execute({ commanderIds: [], translations: 'reviewed' });
    expect(generator.execute).not.toHaveBeenCalled();
    expect(prepare).toHaveBeenCalledWith('reviewed');
    expect(gateway.create).toHaveBeenCalledWith([], bundle);
  });

  it('interrompt la proposition si la préparation des dictionnaires échoue', async () => {
    const gateway = { create: vi.fn() };
    const service = new CreateProductionGameDataProposal({ execute: vi.fn() }, gateway,
      async () => { throw new Error('Dictionnaire incomplet'); });
    await expect(service.execute({ commanderIds: ['12'], translations: 'drafts' })).rejects.toThrow(/incomplet/);
    expect(gateway.create).not.toHaveBeenCalled();
  });
});

class InMemoryProductionGameDataProposalGateway implements ProductionGameDataProposalGateway {
  public commanders: readonly ProductionCommanderDocument[] = [];

  public async create(
    commanders: readonly ProductionCommanderDocument[],
  ): Promise<{ branchName: string }> {
    this.commanders = commanders;
    return { branchName: 'studio/publish-test' };
  }
}
