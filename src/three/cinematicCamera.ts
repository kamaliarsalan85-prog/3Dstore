import * as THREE from 'three';

export interface CinematicCameraController {
  sample: (elapsedSeconds: number, outPos: THREE.Vector3, outLook: THREE.Vector3) => void;
}

/**
 * Smooth spline-driven store tour modeled on the Neo-Tokyo atrium reference video:
 * grand entrance establish -> slow glide past left vitrine & streetwear racks ->
 * arc clockwise around the 3 central island hero mannequins & crimson maple tree ->
 * sweep past the marble checkout counter & bonsai moon -> rise gently toward upper balcony & ceiling frames.
 */
export function createCinematicCamera(): CinematicCameraController {
  const posCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.0, 2.1, 11.4),
      new THREE.Vector3(-4.2, 1.85, 7.6),
      new THREE.Vector3(-5.8, 1.75, 2.2),
      new THREE.Vector3(-4.6, 1.8, -3.6),
      new THREE.Vector3(0.8, 2.05, -5.6),
      new THREE.Vector3(5.6, 1.9, -4.4),
      new THREE.Vector3(6.2, 2.15, 2.4),
      new THREE.Vector3(3.6, 3.3, 8.8),
      new THREE.Vector3(0.0, 4.7, 11.8),
    ],
    true,
    'catmullrom',
    0.5,
  );

  const lookCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.0, 2.2, -1.5),
      new THREE.Vector3(-1.4, 1.8, 0.2),
      new THREE.Vector3(-0.2, 1.75, 0.0),
      new THREE.Vector3(0.6, 2.1, 0.0),
      new THREE.Vector3(2.8, 2.0, -5.2),
      new THREE.Vector3(6.8, 2.2, -10.5),
      new THREE.Vector3(0.2, 2.4, -0.4),
      new THREE.Vector3(-0.5, 4.1, -2.5),
      new THREE.Vector3(0.0, 3.8, -2.0),
    ],
    true,
    'catmullrom',
    0.5,
  );

  const cycleDuration = 34; // slow luxury architectural pacing

  return {
    sample(elapsedSeconds, outPos, outLook) {
      const t = ((elapsedSeconds % cycleDuration) + cycleDuration) % cycleDuration / cycleDuration;
      posCurve.getPointAt(t, outPos);
      lookCurve.getPointAt(t, outLook);
    },
  };
}
