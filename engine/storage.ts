import type { GameState } from './types';

export const SAVE_KEY = 'kiosk-to-chain:save:v1';

export function saveGame(s: GameState): string | null {
  try {
    const { notice: _notice, ...rest } = s;
    localStorage.setItem(SAVE_KEY, JSON.stringify(rest));
    return null;
  } catch (e) {
    return 'Не удалось сохранить прогресс: хранилище браузера переполнено. Начните новую игру или очистите старые данные.';
  }
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as GameState;
    if (data.version !== 1 || !Array.isArray(data.ops) || !Array.isArray(data.stores)) return null;
    return data;
  } catch {
    return null;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}
