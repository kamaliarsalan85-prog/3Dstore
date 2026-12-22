import type * as THREE from 'three';

/**
 * TEMPORARY DIAGNOSTICS — white floor hotspot investigation only.
 *
 * Activated exclusively by the URL query parameter `?diag=<mode>`.
 * Without that parameter every function below returns immediately (no-op).
 * Delete this file and its three call sites when the investigation ends.
 */

export const LIGHTING_DIAG_MODES = ['environment-off', 'points-off', 'bay-off'] as const;
export type LightingDiagMode = (typeof LIGHTING_DIAG_MODES)[number];

export interface LightingDiagLights {
  pointLights: THREE.PointLight[];
  bayLights: THREE.PointLight[];
}

/**
 * Reads `?diag=` once. A single query value means the modes are mutually exclusive.
 * Returns null when the parameter is absent or invalid (original behavior preserved).
 */
export function getLightingDiagMode(): LightingDiagMode | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('diag');
  if (raw === null) return null;

  const match = LIGHTING_DIAG_MODES.find((mode) => mode === raw);
  if (!match) {
    console.warn(
      `[diag] Unknown diag mode "${raw}". Valid modes: ${LIGHTING_DIAG_MODES.join(', ')}. Running normally.`,
    );
    return null;
  }

  (window as unknown as Record<string, unknown>).__BOUTIQUE_DIAG__ = match;
  return match;
}

/** environment-off: scene.environmentIntensity = 0 (scene.environment itself is left in place). */
export function applyEnvironmentDiag(scene: THREE.Scene, mode: LightingDiagMode | null): void {
  if (mode !== 'environment-off') return;
  scene.environmentIntensity = 0;
  console.info('[diag] ACTIVE: environment-off → scene.environmentIntensity = 0');
}

/**
 * points-off: hides the six main store PointLights.
 * bay-off:    hides only leftBayLight and rightBayLight.
 * Only `.visible` is changed; intensity, color, position and distance are untouched.
 */
export function applyLightDiag(mode: LightingDiagMode | null, lights: LightingDiagLights): void {
  if (mode === 'points-off') {
    for (const light of lights.pointLights) light.visible = false;
    console.info(`[diag] ACTIVE: points-off → ${lights.pointLights.length} PointLights hidden`);
  } else if (mode === 'bay-off') {
    for (const light of lights.bayLights) light.visible = false;
    console.info(`[diag] ACTIVE: bay-off → ${lights.bayLights.length} bay PointLights hidden`);
  }
}
