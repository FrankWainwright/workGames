// For everything that stands in the world: its colour in the light and in the shade, the lamps near by, and the air in front of it.
//   fragment(): keep(colour, id, how much of a line it wants 0..1) and fill in v_base, v_g, v_glow
//   light():    LAY(l, s) has laid it down
#include "lib.gdshaderinc"
#define LAMPS 12
uniform vec4 lamp_at[LAMPS];
uniform vec3 lamp_col[LAMPS];
varying vec3 v_pos;           // in the world

// the clouds throw shadows that wander over the land
float overcast(vec3 p) {
	if (deck_how.w <= 0.0 || p.y > deck_how.y) return 0.0;
	vec2 q = p.xz + sun_to.xz / max(sun_to.y, 0.25) * (deck_how.x - p.y) - vec2(now * 13.0, now * 5.0); float n = noise(vec3(q * 0.00125, 3.0)) * 0.74 + noise(vec3(q * 0.0046, 6.0)) * 0.26;
	return max(smoothstep(0.50, 0.57, n), gale.w);
}
vec4 lamps(vec3 p, vec3 n) {
	vec4 o = vec4(0.0);
	for (int i = 0; i < LAMPS; i++) { if (lamp_at[i].w <= 0.0) break; vec3 d = lamp_at[i].xyz - p; float l = length(d), k = max(1.0 - l / lamp_at[i].w, 0.0); k *= k * (0.35 + 0.65 * max(dot(n, d / max(l, 0.01)), 0.0)); o += vec4(lamp_col[i] * k, k); }
	return o;
}
// marker ink: full colour in the light, one step darker in the shade, two in the corners
vec3 pen(vec3 c, float t, float g) {
	float one = smoothstep(0.17, 0.12, t), two = smoothstep(-0.26, -0.31, t), pale = smoothstep(0.5, 0.9, min(c.r, min(c.g, c.b)));
	vec3 dim = c * mix(air_dim, mix(air_dim, vec3(dot(air_dim, vec3(0.333))), 0.35) * 1.06, pale), deep = c * mix(air_deep, air_deep * 1.12, pale);
	vec3 o = mix(c, dim, one * (0.86 + 0.14 * g));
	return mix(o, deep, two);
}
// what is in front of it: air and clouds. Gives what Godot should show
vec3 far_off(vec3 c, vec3 glow, vec3 p) {
	vec3 d = p - eye; float a = air(p), L = length(d); vec2 k = deck(p);
	c = mix(mix(c, air_colour(d / L), a), cloud_colour(d / L, k.y), k.x); a = 1.0 - (1.0 - a) * (1.0 - k.x);
	return lin(c + glow * (1.0 - a));
}
// which piece this is and how much of a line it wants, for ink.gdshader, which reads it from where Godot keeps how rough a thing is
// the bare ground is piece 0
float tag(float id, float line) { return ((id < 1.5 ? 0.0 : 1.0 + mod(floor(id + 0.5) * 7.0, 30.0)) * 4.0 + floor(clamp(line, 0.0, 1.0) * 3.0 + 0.5)) / 127.0; }
