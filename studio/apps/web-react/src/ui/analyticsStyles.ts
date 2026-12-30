export const card = 'surface space-y-3 p-5';
export const table = 'analysis-table';

const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
export const measure = (value: number | null, unit: string) => value === null ? 'Indisponible' : number.format(value) + ' ' + unit;
export const rate = (percent: number | null) => measure(percent, '%');