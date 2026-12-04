import { useSyncExternalStore } from "react";

let isHidden = false;
let isLiveBarHidden = false;
const listeners = new Set<() => void>();

/** Global switch that hides the floating HUD panels so the whole 3D map is visible. */
export const hudVisibility = {
  isHidden: (): boolean => isHidden,
  set: (hidden: boolean): void => {
    if (hidden === isHidden) return;
    isHidden = hidden;
    listeners.forEach((l) => l());
  },
  toggle: (): void => hudVisibility.set(!isHidden),
  isLiveBarHidden: (): boolean => isLiveBarHidden,
  setLiveBarHidden: (hidden: boolean): void => {
    if (hidden === isLiveBarHidden) return;
    isLiveBarHidden = hidden;
    listeners.forEach((l) => l());
  },
  toggleLiveBar: (): void => hudVisibility.setLiveBarHidden(!isLiveBarHidden),
  subscribe: (fn: () => void): (() => void) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};

export const useHudHidden = (): boolean => useSyncExternalStore(hudVisibility.subscribe, hudVisibility.isHidden, () => false);
export const useLiveBarHidden = (): boolean => useSyncExternalStore(hudVisibility.subscribe, hudVisibility.isLiveBarHidden, () => false);
