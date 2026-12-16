import { useCallback, useEffect, useState } from 'react';
import {
  type SnowluxLogoConcept,
  getSavedLogoConcept,
  saveLogoConcept,
  subscribeLogoConcept,
} from '../utils/brandAssets';

export function useLogoConcept(): {
  activeConcept: SnowluxLogoConcept;
  setActiveConcept: (concept: SnowluxLogoConcept) => void;
} {
  const [activeConcept, setActiveConceptState] = useState<SnowluxLogoConcept>(() =>
    getSavedLogoConcept()
  );

  useEffect(() => {
    return subscribeLogoConcept((next) => {
      setActiveConceptState(next);
    });
  }, []);

  const setActiveConcept = useCallback((concept: SnowluxLogoConcept) => {
    setActiveConceptState(concept);
    saveLogoConcept(concept);
  }, []);

  return { activeConcept, setActiveConcept };
}
