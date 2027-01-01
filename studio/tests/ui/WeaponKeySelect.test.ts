import { describe, expect, it } from 'vitest';
import {
  weaponKeyAfterTypeChange,
  weaponKeysForType,
} from '../../apps/web-react/src/ui/weaponKeys';

describe('WeaponKeySelect', () => {
  it('propose uniquement les armes de mêlée pour un pion melee', () => {
    expect(weaponKeysForType('melee')).toEqual([
      'sword',
      'spear',
      'wooden_spiked_club',
      'woodcutter_poleaxe',
      'short_iron_katana',
      'trident',
      'curved_greatsword',
    ]);
  });

  it('propose uniquement les armes à distance pour un pion ranged', () => {
    expect(weaponKeysForType('ranged')).toEqual([
      'arrow',
      'shuriken',
      'staff_sling',
      'crossbow',
      'weighted_dart',
    ]);
  });

  it('retire une arme devenue incompatible après un changement de type', () => {
    expect(weaponKeyAfterTypeChange('sword', 'ranged')).toBe('');
    expect(weaponKeyAfterTypeChange('arrow', 'ranged')).toBe('arrow');
    expect(weaponKeyAfterTypeChange('staff_sling', 'melee')).toBe('');
    expect(weaponKeyAfterTypeChange('trident', 'melee')).toBe('trident');
  });
});
