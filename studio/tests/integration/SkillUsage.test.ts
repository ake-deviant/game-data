import { describe, expect, it } from 'vitest';
import { findLevelReference, findSkillReference } from '../../apps/web-react/vite/SkillUsage';

const owner = (label: string, data: Record<string, unknown>) => ({ label, data });

describe('Utilisation des compétences', () => {
  it('trouve chaque forme d’assignation d’une compétence', () => {
    const owners = [
      owner('liste', { skills: ['melee-attack-fusion'] }),
      owner('objets', { skills: [{ id: 'heavy-charge', initialLevel: 0, maxLevel: 2 }] }),
      owner('inné', { innateSkills: ['tactical-demolition'] }),
      owner('niveaux', { maxSkillLevels: { 'free-recruits': 1 } }),
      owner('couleurs', { skillsByColor: { red: ['anti-charge'] } }),
      owner('paramètres', { implicitSkillParams: { liaisonBonusPercent: 10 } }),
      owner('autre', { visualKey: 'sp-growth', skills: [] }),
    ];
    for (const [id, label] of [
      ['melee-attack-fusion', 'liste'], ['heavy-charge', 'objets'], ['tactical-demolition', 'inné'],
      ['free-recruits', 'niveaux'], ['anti-charge', 'couleurs'], ['liaison-power-bonus', 'paramètres'],
    ]) {
      expect(findSkillReference(owners, id)?.label, id).toBe(label);
    }
    expect(findSkillReference(owners, 'sp-growth')).toBeUndefined();
  });

  it('protège les niveaux encore assignés', () => {
    const owners = [owner('pion', { skills: [{ id: 'heavy-charge', initialLevel: 1, maxLevel: 3 }] })];
    expect(findLevelReference(owners, 'heavy-charge', 2)?.label).toBe('pion');
    expect(findLevelReference(owners, 'heavy-charge', 3)).toBeUndefined();
    expect(findLevelReference([owner('inné', { innateSkillLevels: { 'sp-growth': 2 } })], 'sp-growth', 1)?.label).toBe('inné');
  });
});
