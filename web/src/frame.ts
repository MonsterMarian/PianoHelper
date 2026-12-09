// Hodiny snimku: smycka kresleni po kazdem snimku ohlasi "tik" a male komponenty (cas, akord,
// cekani) si prectou, co potrebuji. Prekresli se jen ty, kterym se hodnota zmenila.
import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function frameTick(): void {
  for (const l of listeners) l();
}

/** Hodnota prepocitana kazdy snimek; get musi vracet primitivni hodnotu (porovnava se ===). */
export function useFrame<T extends string | number | boolean | null>(get: () => T): T {
  return useSyncExternalStore(subscribe, get);
}

export const fmt = (t: number): string => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
