/// <reference types="vite/client" />

interface Window {
  frameflowDesktop?: { getInfo: () => Promise<{ platform: 'desktop'; mode: 'development' | 'production' }>; startExport: (input: {project: unknown; images: {id: string; data: string}[]}) => Promise<string>; exportStatus: () => Promise<{stage: string; progress: number} | null>; cancelExport: () => Promise<boolean> };
}
declare module '*.mjs' { export function localRenderPlugin(): import('vite').Plugin; }
