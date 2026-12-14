import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { audioComposition } from '../composition/audioComposition';
import type { VoiceInfo, LanguageInfo } from '@game-data/application';
import { Icon, Field, inputClass } from './ui-kit';

type Composition = ReturnType<typeof audioComposition>;
export type AudioSubView = 'generate' | 'credits';

function formatMs(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function ServerBanner({ status, onRetry }: { status: 'unknown' | 'online' | 'offline'; onRetry: () => void }) {
  if (status === 'online') return null;
  return (
    <div className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
      status === 'offline'
        ? 'border-rose-400/20 bg-rose-400/[0.06] text-rose-300'
        : 'border-slate-700 bg-slate-900/50 text-slate-400'
    }`}>
      <div className="flex items-center gap-2.5">
        <Icon name="warning" className="size-4 shrink-0" />
        {status === 'offline'
          ? 'Serveur audio non démarré. Lancez scripts\\start.ps1 dans Audio-AI-Server.'
          : 'Vérification du serveur audio…'}
      </div>
      {status === 'offline' && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-lg border border-rose-400/20 px-3 py-1 text-xs text-rose-300 transition hover:border-rose-400/40"
        >
          Reconnecter
        </button>
      )}
    </div>
  );
}

function LicenseBadge({ voice }: { voice: VoiceInfo }) {
  const isCC0 = voice.license.startsWith('CC0');
  return (
    <span
      title={voice.attribution_required
        ? `Attribution requise dans les crédits : ${voice.attribution_text ?? ''}`
        : 'Aucune attribution requise (CC0)'}
      className={`ml-1.5 inline-flex items-center rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide cursor-help ${
        isCC0
          ? 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-400'
          : 'border-amber-400/20 bg-amber-400/[0.08] text-amber-400'
      }`}
    >
      {isCC0 ? 'CC0' : 'CC-BY'}
    </span>
  );
}

function GenerateView({ audioController, audioPresenter }: Composition) {
  const model = useSyncExternalStore(audioPresenter.subscribe, audioPresenter.getViewModel);
  const [text, setText] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('fr');
  const [selectedVoice, setSelectedVoice] = useState('');
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (model.serverStatus === 'unknown') void audioController.initialize();
  }, [audioController, model.serverStatus]);

  useEffect(() => {
    if (model.languagesStatus === 'ready' && model.languages.length > 0) {
      const hasLang = model.languages.some((l: LanguageInfo) => l.code === selectedLanguage);
      const lang = hasLang ? selectedLanguage : (model.languages[0]?.code ?? 'fr');
      if (!hasLang) setSelectedLanguage(lang);
      void audioController.loadVoices(lang);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.languagesStatus]);

  useEffect(() => {
    if (model.voicesStatus === 'ready' && model.voices.length > 0) {
      const hasVoice = model.voices.some((v: VoiceInfo) => v.id === selectedVoice);
      if (!hasVoice) setSelectedVoice(model.voices[0]?.id ?? '');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.voicesStatus]);

  useEffect(() => {
    if (model.lastResult) {
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = URL.createObjectURL(model.lastResult.wav);
      if (audioRef.current) {
        audioRef.current.src = audioUrlRef.current;
        void audioRef.current.play();
      }
    }
  }, [model.lastResult]);

  useEffect(() => () => {
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
  }, []);

  const handleLanguageChange = (code: string) => {
    setSelectedLanguage(code);
    setSelectedVoice('');
    audioController.resetGeneration();
    void audioController.loadVoices(code);
  };

  const handleGenerate = () => {
    if (!text.trim()) return;
    void audioController.generate({ text, language: selectedLanguage, voice: selectedVoice || undefined });
  };

  const handleSave = () => {
    if (!model.lastResult || !audioUrlRef.current) return;
    const a = document.createElement('a');
    a.href = audioUrlRef.current;
    a.download = `${model.lastResult.voice}_${Date.now()}.wav`;
    a.click();
  };

  const isOffline = model.serverStatus === 'offline';
  const isGenerating = model.generationStatus === 'loading';
  const textLength = text.length;
  const canGenerate = !isOffline && !isGenerating && textLength > 0 && textLength <= 2000 && model.serverStatus === 'online';

  return (
    <div className="space-y-6">
      <ServerBanner status={model.serverStatus} onRetry={() => void audioController.initialize()} />

      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-slate-900/65 shadow-2xl shadow-black/10">
        <div className="space-y-5 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Langue">
              <select
                className={inputClass}
                value={selectedLanguage}
                disabled={model.languagesStatus !== 'ready' || isOffline}
                onChange={(e) => handleLanguageChange(e.target.value)}
              >
                {(model.languagesStatus === 'idle' || model.languagesStatus === 'loading') && (
                  <option value={selectedLanguage}>Chargement…</option>
                )}
                {model.languagesStatus === 'error' && (
                  <option value={selectedLanguage}>Erreur de chargement</option>
                )}
                {model.languages.map((l: LanguageInfo) => (
                  <option key={l.code} value={l.code}>{l.name}</option>
                ))}
              </select>
            </Field>

            <Field label="Voix">
              <select
                className={inputClass}
                value={selectedVoice}
                disabled={model.voicesStatus !== 'ready' || isOffline}
                onChange={(e) => setSelectedVoice(e.target.value)}
              >
                {(model.voicesStatus === 'idle' || model.voicesStatus === 'loading') && (
                  <option value="">Chargement…</option>
                )}
                {model.voicesStatus === 'error' && (
                  <option value="">Erreur de chargement</option>
                )}
                {model.voices.map((v: VoiceInfo) => (
                  <option key={v.id} value={v.id}>
                    {v.display_name} · {v.license}
                  </option>
                ))}
              </select>
              {model.voicesStatus === 'ready' && selectedVoice && (() => {
                const v = model.voices.find((v: VoiceInfo) => v.id === selectedVoice);
                return v ? (
                  <div className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
                    <LicenseBadge voice={v} />
                    <span>{v.attribution_required ? 'Attribution requise dans les crédits' : 'Aucune attribution requise'}</span>
                  </div>
                ) : null;
              })()}
            </Field>
          </div>

          <Field
            label="Texte"
            hint={`${textLength} / 2 000 caractères`}
            required
          >
            <textarea
              className={`${inputClass} min-h-[120px] resize-y`}
              placeholder="Commandant, vos troupes attendent vos ordres."
              value={text}
              maxLength={2000}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!canGenerate}
              onClick={handleGenerate}
              className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/[0.08] px-4 py-2.5 text-sm font-semibold text-amber-300 transition hover:border-amber-400/50 hover:bg-amber-400/[0.14] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Icon name="spark" className="size-4" />
              {isGenerating ? 'Génération en cours…' : 'Générer'}
            </button>
          </div>

          {isGenerating && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="inline-block size-3.5 animate-spin rounded-full border-2 border-slate-700 border-t-amber-400" />
              Génération audio en cours, veuillez patienter…
            </div>
          )}

          {model.generationStatus === 'error' && model.error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-sm text-rose-300">
              <Icon name="warning" className="size-4 shrink-0" />
              {model.error}
            </div>
          )}
        </div>
      </div>

      {model.lastResult && (
        <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-slate-900/65 shadow-2xl shadow-black/10">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
            <p className="text-sm font-semibold text-white">Résultat</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>{formatMs(model.lastResult.audioDurationMs)} d'audio</span>
              <span>·</span>
              <span>généré en {formatMs(model.lastResult.generationTimeMs)}</span>
              {model.lastResult.modelLoadTimeMs > 0 && (
                <><span>·</span><span>+{formatMs(model.lastResult.modelLoadTimeMs)} chargement modèle</span></>
              )}
            </div>
          </div>
          <div className="space-y-4 p-6">
            <audio ref={audioRef} controls className="w-full" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>Voix : <span className="text-slate-300">{model.lastResult.voice}</span></span>
                <span>Langue : <span className="text-slate-300">{model.lastResult.language}</span></span>
                <span>Variante : <span className="text-slate-300">{model.lastResult.variant}</span></span>
                <span>{model.lastResult.sampleRate} Hz · PCM 16 bits mono</span>
              </div>
              <button
                type="button"
                onClick={handleSave}
                className="flex items-center gap-2 rounded-xl border border-white/[0.08] px-3.5 py-2 text-sm text-slate-400 transition hover:border-white/[0.16] hover:text-slate-200"
              >
                <Icon name="upload" className="size-4" />
                Télécharger .wav
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CreditsView({ audioPresenter }: Pick<Composition, 'audioPresenter'>) {
  const model = useSyncExternalStore(audioPresenter.subscribe, audioPresenter.getViewModel);
  const ccByVoices = model.voices.filter((v: VoiceInfo) => v.attribution_required);

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-slate-900/65 shadow-2xl shadow-black/10">
      <div className="border-b border-white/[0.06] px-6 py-5">
        <h2 className="text-base font-semibold text-white">Voix avec attribution obligatoire</h2>
        <p className="mt-1 text-sm text-slate-400">
          Les voix sous licence CC-BY nécessitent une mention dans les crédits du jeu publiés sur Steam. Copiez le texte d'attribution correspondant.
        </p>
      </div>
      <div className="p-6">
        {(model.voicesStatus === 'idle' || model.voicesStatus === 'loading') && (
          <p className="text-sm text-slate-500">Chargement des voix…</p>
        )}
        {model.voicesStatus === 'error' && (
          <p className="text-sm text-rose-300">Impossible de charger les voix. Vérifiez que le serveur audio est démarré.</p>
        )}
        {model.voicesStatus === 'ready' && ccByVoices.length === 0 && (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-sm text-emerald-300">
            <Icon name="check" className="size-4 shrink-0" />
            Toutes les voix disponibles pour cette langue sont CC0 — aucune attribution requise.
          </div>
        )}
        {ccByVoices.length > 0 && (
          <ul className="space-y-3">
            {ccByVoices.map((v: VoiceInfo) => (
              <li key={v.id} className="rounded-xl border border-amber-400/15 bg-amber-400/[0.04] p-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-200">{v.display_name}</span>
                  <LicenseBadge voice={v} />
                </div>
                {v.attribution_text && (
                  <p className="mt-2 font-mono text-xs leading-relaxed text-slate-400 break-words">
                    {v.attribution_text}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function AudioView({ audioController, audioPresenter, view }: Composition & { view: AudioSubView }) {
  if (view === 'credits') {
    return <CreditsView audioPresenter={audioPresenter} />;
  }
  return <GenerateView audioController={audioController} audioPresenter={audioPresenter} />;
}
