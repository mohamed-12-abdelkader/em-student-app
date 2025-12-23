type Listener = (progress: number) => void;

const listeners = new Set<Listener>();
let currentProgress = 0;

export const setScrollProgress = (progress: number) => {
  const clamped = Math.max(0, Math.min(progress, 1));
  currentProgress = clamped;
  listeners.forEach((listener) => listener(clamped));
};

export const subscribeScrollProgress = (listener: Listener) => {
  listeners.add(listener);
  listener(currentProgress);
  return () => {
    listeners.delete(listener);
  };
};









