import { useEffect, useState } from 'react';
import type { ParticipantNames, ReadParticipantNames, RecordedGame } from '@game-data/application';

// Les noms privés sont liés aux objets de la page ou de la fiche en cours, sans cache partagé.
export function useParticipantNames(reader: ReadParticipantNames, page?: readonly RecordedGame[]) {
  const [result, setResult] = useState<{ page: readonly RecordedGame[]; names: ParticipantNames }>();
  useEffect(() => {
    setResult(undefined);
    if (!page?.length) return;
    const request = new AbortController();
    // Au remontage, le rafraîchissement peut immédiatement remplacer la page précédente.
    void Promise.resolve().then(() => reader.execute(page, request.signal)).then(names => {
      if (!request.signal.aborted) setResult({ page, names });
    });
    return () => request.abort();
  }, [page, reader]);
  return result && result.page === page ? result.names : undefined;
}
