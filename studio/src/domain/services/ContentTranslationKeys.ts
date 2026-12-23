export type TranslationPawnRole = 'soldier' | 'officer' | 'commander';

// Preserve existing identifiers verbatim. Reserve a prefix for IDs containing punctuation or spaces.
function segment(id: string) {
  if (/^[\w-]+$/.test(id) && !id.startsWith('__id_')) return id;
  return '__id_' + Array.from(id, char => char.codePointAt(0)!.toString(16)).join('_');
}

export function pawnNameKey(role: TranslationPawnRole, id: string) {
  return 'pawns.' + role + '.' + segment(id) + '.name';
}

export function commanderTextKeys(id: string) {
  const prefix = 'commanders.' + segment(id);
  return { name: prefix + '.name', description: prefix + '.description' };
}

export function skillTextKeys(id: string) {
  const prefix = 'skills.' + segment(id);
  return { name: prefix + '.name', description: prefix + '.description' };
}

export function skillLevelDescriptionKey(id: string, level: number) {
  return 'skills.' + segment(id) + '.level-' + level + '.description';
}
