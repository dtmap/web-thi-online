import {
  activeSessionCardIds,
  quizItems,
  getFilteredSourceList
} from './state.js';

export function getActivePlayPool() {
  if (Array.isArray(activeSessionCardIds) && activeSessionCardIds.length > 0) {
    const pickedSet = new Set(activeSessionCardIds);
    const chosen = quizItems.filter(it => pickedSet.has(it.id));
    if (chosen.length > 0) return chosen;
  }
  return getFilteredSourceList(false);
}