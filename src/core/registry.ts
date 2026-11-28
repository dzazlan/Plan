import type Konva from 'konva';
import type * as THREE from 'three';

/** Live references to the rendering surfaces, used by exporters. */
export const registry: {
  stage2d: Konva.Stage | null;
  gl: THREE.WebGLRenderer | null;
  scene: THREE.Scene | null;
  camera: THREE.Camera | null;
  exportRoot: THREE.Object3D | null;
  fit2d: (() => void) | null;
  /** Requests the 3D view to run an automatic fly-through (used by the video recorder). */
  flythrough: ((on: boolean) => void) | null;
} = {
  stage2d: null,
  gl: null,
  scene: null,
  camera: null,
  exportRoot: null,
  fit2d: null,
  flythrough: null,
};
