import { pawnNameKey } from '@game-data/domain';
import { ContentTranslations } from './translations/ContentTranslations';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import type { ReactNode } from 'react';
import {
  createEmptyPawnDefinitionForm,
  type PawnDefinitionFormModel,
  type CreatePawnDefinitionController,
  type CreatePawnDefinitionPresenter,
  type UpdatePawnDefinitionController,
  type UpdatePawnDefinitionPresenter,
  type PawnRole,
  type PawnType,
} from '@game-data/presentation';
import { SkillAssignmentPicker } from './PawnSkillInitialLevels';
import { Icon, Field, inputClass } from './ui-kit';
import { WeaponKeySelect } from './WeaponKeySelect';
import { weaponKeyAfterTypeChange } from './weaponKeys';

export type FullPawnItem = {
  id: string;
  displayName: string;
  color: 'red' | 'blue' | 'green';
  type: 'melee' | 'ranged';
  role: PawnRole;
  power: number;
  turnCount: number;
  visualKey: string;
  weaponKey: string;
  countPawns?: number;
  moveCount?: number;
  requiredInfluencePoints?: number;
  skills?: string[];
  innateSkillLevels?: Record<string, number>;
  maxSkillLevels?: Record<string, number>;
  implicitSkillParams?: {
    powerBonusPerDecrement?: number;
    columnPowerBonusPerDecrement?: number;
    spBonusPerLiaison?: number;
    spBonusPerAttackPawn?: number;
    freeWallDestructsOnDecrement?: number;
    liaisonBonusPercent?: number;
    spGrowthBonus?: number;
  };
};

function itemToForm(item: FullPawnItem): PawnDefinitionFormModel {
  const toStr = (v: number | undefined) => (v !== undefined ? String(v) : '');
  const ip = item.implicitSkillParams;
  return {
    previousId: item.id,
    id: item.id,
    role: item.role,
    color: item.color,
    type: item.type,
    displayName: item.displayName === item.id ? '' : item.displayName,
    power: item.power,
    turnCount: item.turnCount,
    countPawns: item.countPawns ?? 1,
    moveCount: item.moveCount ?? 1,
    visualKey: item.visualKey,
    weaponKey: item.weaponKey,
    requiredInfluencePoints: item.requiredInfluencePoints ?? 0,
    skills: item.skills ?? [],
    innateSkillLevels: item.innateSkillLevels,
    maxSkillLevels: item.maxSkillLevels,
    implicitSkillParams: {
      powerBonusPerDecrement:       toStr(ip?.powerBonusPerDecrement),
      columnPowerBonusPerDecrement: toStr(ip?.columnPowerBonusPerDecrement),
      spBonusPerLiaison:            toStr(ip?.spBonusPerLiaison),
      spBonusPerAttackPawn:         toStr(ip?.spBonusPerAttackPawn),
      freeWallDestructsOnDecrement: toStr(ip?.freeWallDestructsOnDecrement),
      liaisonBonusPercent:          toStr(ip?.liaisonBonusPercent),
      spGrowthBonus:                toStr(ip?.spGrowthBonus),
    },
  };
}

const colors: { id: 'red' | 'blue' | 'green'; label: string; dot: string }[] = [
  { id: 'red',   label: 'Rouge', dot: 'bg-rose-400' },
  { id: 'blue',  label: 'Bleu',  dot: 'bg-sky-400' },
  { id: 'green', label: 'Vert',  dot: 'bg-emerald-400' },
];

const roleLabels: Record<PawnRole, string> = {
  soldier: 'Soldat', officer: 'Officier', commander: 'Commandant',
};

const roleBadgeColor: Record<PawnRole, string> = {
  soldier:   'text-sky-400 bg-sky-400/10 border-sky-400/20',
  officer:   'text-violet-400 bg-violet-400/10 border-violet-400/20',
  commander: 'text-amber-400 bg-amber-400/10 border-amber-400/20',
};

const toggleClass = (active: boolean) =>
  `rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
    active
      ? 'border-amber-400/40 bg-amber-400/15 text-amber-200'
      : 'border-white/[0.07] bg-slate-950/40 text-slate-400 hover:border-white/[0.14] hover:text-slate-200'
  }`;

function GroupLabel({ children }: { children: ReactNode }) {
  return (
    <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400/60">
      {children}
    </p>
  );
}

type ImplicitKey = keyof PawnDefinitionFormModel['implicitSkillParams'];
type PanelTab = 'identity' | 'stats' | 'skills';

interface Props {
  mode: 'create' | 'edit';
  initialRole: PawnRole;
  initialItem?: FullPawnItem;
  createController: CreatePawnDefinitionController;
  createPresenter: CreatePawnDefinitionPresenter;
  editController: UpdatePawnDefinitionController;
  editPresenter: UpdatePawnDefinitionPresenter;
  onClose: () => void;
  onSaved: (role: PawnRole, id: string, name: string) => void;
}

export function PawnFormPanel({
  mode,
  initialRole,
  initialItem,
  createController,
  createPresenter,
  editController,
  editPresenter,
  onClose,
  onSaved,
}: Props) {
  const [role, setRole] = useState<PawnRole>(initialRole);
  const [activeTab, setActiveTab] = useState<PanelTab>('identity');
  const [form, setForm] = useState<PawnDefinitionFormModel>(() =>
    mode === 'edit' && initialItem
      ? itemToForm(initialItem)
      : { ...createEmptyPawnDefinitionForm(), role: initialRole },
  );

  const createViewModel = useSyncExternalStore(createPresenter.subscribe, createPresenter.getViewModel);
  const editViewModel   = useSyncExternalStore(editPresenter.subscribe, editPresenter.getViewModel);
  const viewModel = mode === 'create' ? createViewModel : editViewModel;

  const setField = <K extends keyof PawnDefinitionFormModel>(field: K, value: PawnDefinitionFormModel[K]) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const setImplicit = (key: ImplicitKey, value: string) =>
    setForm((prev) => ({ ...prev, implicitSkillParams: { ...prev.implicitSkillParams, [key]: value } }));

  const setType = (type: PawnType) =>
    setForm((prev) => ({ ...prev, type, weaponKey: weaponKeyAfterTypeChange(prev.weaponKey, type) }));

  const handleRoleChange = (newRole: PawnRole) => {
    setRole(newRole);
    setForm({ ...createEmptyPawnDefinitionForm(), role: newRole });
    if (newRole === 'soldier') setActiveTab((t) => t === 'skills' ? 'identity' : t);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'create') {
      await createController.submit(form);
      if (createPresenter.getViewModel().status === 'success') onSaved(role, form.id, form.displayName);
    } else {
      await editController.submit(form);
      if (editPresenter.getViewModel().status === 'success') onSaved(role, form.id, form.displayName);
    }
  };

  const isSoldier = role === 'soldier';
  const title = mode === 'create'
    ? 'Nouveau pion'
    : (initialItem?.displayName && initialItem.displayName !== initialItem.id ? initialItem.displayName : (initialItem?.id ?? 'Modifier le pion'));

  const panelTabs: { id: PanelTab; label: string }[] = [
    { id: 'identity', label: 'Identité' },
    { id: 'stats',    label: 'Stats & Visuel' },
    ...(isSoldier ? [] : [{ id: 'skills' as PanelTab, label: 'Compétences' }]),
  ];

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full">

      {/* Sticky header + sub-nav */}
      <div className="sticky top-0 z-10 shrink-0 bg-slate-900/95 backdrop-blur-sm">

        {/* Title row */}
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-400/70">
              {mode === 'create' ? 'Créer' : 'Modifier'}
            </p>
            <h2 className="mt-0.5 truncate text-base font-semibold text-white">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="shrink-0 rounded-lg p-1.5 text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-200"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        {/* Role row */}
        <div className="px-5 pb-3">
          {mode === 'create' ? (
            <div className="flex gap-1">
              {(['soldier', 'officer', 'commander'] as const).map((r) => (
                <button key={r} type="button" onClick={() => handleRoleChange(r)} className={toggleClass(role === r)}>
                  {roleLabels[r]}
                </button>
              ))}
            </div>
          ) : (
            <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${roleBadgeColor[role]}`}>
              {roleLabels[role]}
            </span>
          )}
        </div>

        {/* Sub-nav tabs */}
        <div className="flex items-center border-y border-white/[0.06] bg-[#05080f] px-5">
          {panelTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`border-b-2 px-4 py-2.5 text-xs font-medium transition-colors ${
                activeTab === tab.id
                  ? 'border-amber-400 text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Form body — one panel per tab */}
      <div className="flex-1 overflow-y-auto p-5">

        {/* Identité */}
        {activeTab === 'identity' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Identifiant" required>
                <input
                  className={inputClass}
                  placeholder="ex : soldier-red-axe"
                  value={form.id}
                  onChange={(e) => setField('id', e.target.value)}
                />
              </Field>
              <Field label="Nom affiché">
                <input
                  className={inputClass}
                  placeholder={form.id || 'ex : Soldat à la hache'}
                  value={form.displayName}
                  onChange={(e) => setField('displayName', e.target.value)}
                />
              </Field>
            </div>
            {initialItem && <ContentTranslations title={title}
              fields={[{ key: pawnNameKey(initialItem.role, initialItem.id), label: 'Nom' }]} />}
            <Field label="Couleur" required>
              <div className="flex flex-wrap gap-1.5">
                {colors.map((c) => (
                  <button key={c.id} type="button" onClick={() => setField('color', c.id)}
                    className={`flex items-center gap-1.5 ${toggleClass(form.color === c.id)}`}>
                    <span className={`size-2 rounded-full ${c.dot}`} />
                    {c.label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Type" required>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => setType('melee')} className={toggleClass(form.type === 'melee')}>Mêlée</button>
                <button type="button" onClick={() => setType('ranged')} className={toggleClass(form.type === 'ranged')}>Distance</button>
              </div>
            </Field>
          </div>
        )}

        {/* Stats & Visuel */}
        {activeTab === 'stats' && (
          <div className="space-y-6">
            <div>
              <GroupLabel>Statistiques</GroupLabel>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Puissance" required>
                  <input className={inputClass} type="number" min={0} value={form.power}
                    onChange={(e) => setField('power', Number(e.target.value))} />
                </Field>
                <Field label="Durée (tours)" required>
                  <input className={inputClass} type="number" min={0} value={form.turnCount}
                    onChange={(e) => setField('turnCount', Number(e.target.value))} />
                </Field>
              </div>
              {!isSoldier && (
                <div className="mt-3 grid grid-cols-2 gap-4">
                  <Field label="Nb pions" required>
                    <input className={inputClass} type="number" min={0} value={form.countPawns}
                      onChange={(e) => setField('countPawns', Number(e.target.value))} />
                  </Field>
                  <Field label="Déplacements" required>
                    <input className={inputClass} type="number" min={0} value={form.moveCount}
                      onChange={(e) => setField('moveCount', Number(e.target.value))} />
                  </Field>
                  <Field label="Gain puissance / tour" className="col-span-2">
                    <input className={inputClass} type="number" min={0}
                      value={form.implicitSkillParams.powerBonusPerDecrement}
                      onChange={(e) => setImplicit('powerBonusPerDecrement', e.target.value)} />
                  </Field>
                </div>
              )}
            </div>
            <div>
              <GroupLabel>Visuel</GroupLabel>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Visual Key" required>
                  <input className={inputClass} placeholder="ex : soldier_axe" value={form.visualKey}
                    onChange={(e) => setField('visualKey', e.target.value)} />
                </Field>
                <Field label="Weapon Key" required>
                  <WeaponKeySelect type={form.type} value={form.weaponKey}
                    onChange={(weaponKey) => setField('weaponKey', weaponKey)} />
                </Field>
              </div>
            </div>
          </div>
        )}

        {/* Compétences — officer / commander only */}
        {activeTab === 'skills' && !isSoldier && (
          <div className="space-y-6">
            <div>
              <GroupLabel>Recrutement</GroupLabel>
              <div className="max-w-[200px]">
                <Field label="Points d'influence requis">
                  <input className={inputClass} type="number" min={0} value={form.requiredInfluencePoints}
                    onChange={(e) => setField('requiredInfluencePoints', Number(e.target.value))} />
                </Field>
              </div>
            </div>
            <div>
              <GroupLabel>Compétences</GroupLabel>
              <SkillAssignmentPicker
                onSelect={(skills) => setField('skills', skills)}
                selected={form.skills}
                levels={form.innateSkillLevels ?? {}}
                onChange={(levels) => setField('innateSkillLevels', levels)}
                maxima={form.maxSkillLevels ?? {}}
                onMaxChange={(levels) => setField('maxSkillLevels', levels)}
              />
            </div>
          </div>
        )}

      </div>

      {/* Footer */}
      <div className="sticky bottom-0 shrink-0 border-t border-white/[0.06] bg-slate-900/95 px-5 py-4 backdrop-blur-sm">
        {viewModel.message && (
          <p className={`mb-3 text-xs ${viewModel.status === 'error' ? 'text-rose-400' : 'text-emerald-400'}`}>
            {viewModel.message}
          </p>
        )}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-white/[0.08] px-4 py-2.5 text-sm font-semibold text-slate-400 transition hover:border-white/[0.14] hover:text-slate-200"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={viewModel.status === 'saving'}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/15 transition hover:bg-amber-300 active:translate-y-px disabled:opacity-50"
          >
            <Icon name="spark" className="size-4" />
            {viewModel.status === 'saving'
              ? 'Enregistrement…'
              : mode === 'create' ? 'Ajouter au catalogue' : 'Mettre à jour'}
          </button>
        </div>
      </div>

    </form>
  );
}
