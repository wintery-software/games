# CLAUDE.md

## Rendering: no hand-drawn light or shadow

The billiards table is drawn in 3D by three.js (`src/game/stage.ts`). All light and shade must come
from the engine: lights (`DirectionalLight`, `RectAreaLight`, `HemisphereLight`), the environment map,
real geometry, normal/bump maps and the shadow map.

Never paint lighting or shading by hand. That rules out, for example:

- drawn shadows: dark gradient strips, soft dark spots under objects, fake ambient occlusion;
- drawn highlights, glows or bloom sprites;
- darkening or lightening baked into a texture or a shader's colour to suggest light or depth
  (creases, rolled edges, a pool of light);
- tweaking normals, or turning off a mesh's shadows, to fake the look of the lighting.

If something looks wrong, fix the scene instead: move or resize the lights, cast and receive shadows
(`castShadow` / `receiveShadow`), refine the geometry, or tune the shadow map. A texture may carry a
material's own colour and pattern (wood figure, cloth nap, ink marks), never light falling on it.
