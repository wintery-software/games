// The film both rooms are shot on: the pool hall (post.ts) and the card room (src/cards/blackjack/room.ts).
// After the tone curve, in display values: split toning (the shadows towards teal, the highlights
// towards amber), colour held back a little as film's is, blacks never quite black, and fine grain,
// new each frame, more in the darks.

/** The look's settings, shared (the pool hall's developer panel starts from these: tuning.ts). */
export const FILM = { curve: 0.5, split: 0.6, saturation: 0.95, lift: 0.01, grain: 0.012 }

/** GLSL: `filmGrade(c, split, saturation, lift)` and `filmGrain(c, pixel, frame, amount)`. */
export const FILM_GLSL = /* glsl */ `
float filmHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 filmGrade(vec3 c, float split, float saturation, float lift) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(vec3(1.0), mix(vec3(0.93, 1.0, 1.07), vec3(1.06, 1.0, 0.92), smoothstep(0.1, 0.75, l)), split);
  c = max(mix(vec3(l), c, saturation), 0.0);
  return lift + c * (1.0 - lift * 2.0);
}

vec3 filmGrain(vec3 c, vec2 px, float frame, float amount) {
  float n = filmHash(px + frame * 37.0) - 0.5;
  float m = filmHash(px * 1.31 + frame * 11.0 + 7.0) - 0.5;
  return c + (n + vec3(m, -0.6 * m, m) * 0.3) * amount * (1.25 - dot(c, vec3(0.33)));
}
`
