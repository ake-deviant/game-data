export const card = 'space-y-4 rounded-2xl border border-white/10 bg-slate-900/60 p-5';
export const table = 'w-full text-right tabular-nums whitespace-nowrap [&_th]:p-3 [&_td]:p-3 [&_tr]:border-b [&_tr]:border-white/10';

const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
export const measure = (value: number | null, unit: string) => value === null ? 'Indisponible' : number.format(value) + ' ' + unit;
export const rate = (percent: number | null) => measure(percent, '%');
