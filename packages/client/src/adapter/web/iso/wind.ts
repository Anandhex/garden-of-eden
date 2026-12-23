/** Wind in the trees of the 2.5D view (N123): their crowns lean and sway, a little on a fair day and hard in a storm. */
import type * as THREE from "three";

const time = { value: 0 };
const strength = { value: 0.03 };
const BLOWS: Record<string, number> = { clear: 0.03, cloudy: 0.05, fog: 0.012, rain: 0.08, snow: 0.05, storm: 0.2 };

/** Once a frame. */
export function blow(now: number, weather: string): void {
  time.value = now / 1000;
  strength.value += ((BLOWS[weather] ?? 0.04) - strength.value) * 0.02;
}

/** A material whose instances sway from the foot up, each in its own time. Keeps whatever else the material already does to its shader. */
export function swaying<T extends THREE.Material>(m: T): T {
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    s.uniforms.windTime = time;
    s.uniforms.windPush = strength;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float windTime;\nuniform float windPush;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
      {
        float at = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.47;
        float up = max(0.0, transformed.y - 0.25);
        transformed.x += windPush * up * (0.55 + 0.45 * sin(windTime * 1.7 + at) + 0.25 * sin(windTime * 4.3 + at * 2.7));
      }
      #endif`,
    );
  };
  m.customProgramCacheKey = () => `${key}-wind`;
  return m;
}
