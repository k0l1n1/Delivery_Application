'use client';

import { useSyncExternalStore } from 'react';

// A streamed page can hydrate after providers have restored local storage.
// Render the server snapshot until this particular boundary is ready.
const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function useHydrated() {
  return useSyncExternalStore(subscribe, clientReady, serverReady);
}
