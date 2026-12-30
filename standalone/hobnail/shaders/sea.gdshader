// The sea: a sheet that goes with the eye. The waves are the same sums as Land.Wave() in rules/Land.cs, so what floats goes up and down with them.
shader_type spatial;
render_mode cull_disabled, ambient_light_disabled, specular_disabled, fog_disabled;
#include "solid.gdshaderinc"

uniform sampler2D bed_map : filter_linear, repeat_disable; // how deep it is, how cold
uniform vec4 hole_at; uniform vec4 feet[10];
varying vec3 v_wave;
varying vec3 v_c;
varying vec3 v_n; varying float v_rip;
varying float v_big_;
// height of the water, and its slope. The same numbers as in Land.wave
vec3 wave(vec2 p, float t) {
	vec3 o = vec3(0.0); vec2 d; float a;
	d = vec2(0.052, 0.031); a = dot(p, d) + t * 0.77; o += vec3(sin(a) * 0.22, d * cos(a) * 0.22);
	d = vec2(-0.071, 0.104); a = dot(p, d) + t * 1.1; o += vec3(sin(a) * 0.11, d * cos(a) * 0.11);
	d = vec2(0.31, 0.12); a = dot(p, d) + t * 1.8; o += vec3(sin(a) * 0.035, d * cos(a) * 0.035);
	return o;
}
// the nearest of some scattered points, and the second nearest: floes
vec2 cells(vec2 p) { vec2 i = floor(p), f = fract(p), o = vec2(9.0); for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) { vec2 g = vec2(float(a), float(b)); float h1 = hash(vec3(i + g, 1.0)), h2 = hash(vec3(i + g, 7.0)); float d = length(g + vec2(h1, h2) - f); if (d < o.x) o = vec2(d, o.x); else o.y = min(o.y, d); } return o; }

void vertex() {
	vec3 p = vec3(VERTEX.x + eye.x, 0.0, VERTEX.z + eye.z); float r = length(VERTEX.xz), k = smoothstep(700.0, 120.0, r); v_wave = wave(p.xz, now); p.y = v_wave.x * k; v_wave.yz *= k; v_pos = p; POSITION = PROJECTION_MATRIX * (VIEW_MATRIX * vec4(p, 1.0)); NORMAL = vec3(0.0, 1.0, 0.0);
}
void fragment() {
	vec3 p = v_pos; if (length(p.xz - hole_at.xy) < hole_at.z) discard;
	vec4 bed = textureLod(bed_map, p.xz / 16000.0 + 0.5, 0.0); float deep = bed.r * 32.0 - 4.0, cold = smoothstep(0.38, 0.9, bed.g), L = length(eye - p), px = L * pix, near = 1.0 - smoothstep(0.02, 0.25, px), mid = 1.0 - smoothstep(0.4, 5.0, px);
	vec2 q = p.xz + vec2(noise(vec3(p.xz * 0.02, now * 0.05)), noise(vec3(p.xz * 0.02 + 30.0, now * 0.05))) * 14.0;
	// small waves: long across the wind
	vec2 wind = vec2(q.x * 0.86 + q.y * 0.5, -q.x * 0.5 + q.y * 0.86); float rip = noise(vec3(wind * vec2(0.55, 0.16) + now * 0.5, now * 0.35)), big = noise(vec3(wind * vec2(0.075, 0.018) + now * 0.09, now * 0.06)), wide = noise(vec3(p.xz * 0.0021, now * 0.012));
	vec3 n = normalize(vec3(-v_wave.y - (rip - 0.5) * 0.35 * near - (big - 0.5) * 0.25 * mid, 1.0, -v_wave.z - (noise(vec3(q * 0.4, now * 0.4)) - 0.5) * 0.3 * near)), d = normalize(p - eye);
	vec3 c = mix(vec3(0.24, 0.40, 0.41), vec3(0.115, 0.215, 0.255), smoothstep(0.0, 11.0, deep)); c = mix(c, vec3(0.075, 0.14, 0.185), smoothstep(12.0, 27.0, deep) * 0.8); c *= 0.9 + 0.2 * wide;
	// the sky lies on it where one looks along it, in flat patches and not in a smooth ramp
	float look_ = pow(clamp(1.0 + dot(d, n), 0.0, 1.0), 3.0), patch_ = smoothstep(0.44, 0.52, big + look_ * 0.32 - 0.12); vec3 sky_ = mix(air_mid, air_haze, 0.55); c = mix(c, sky_, clamp(look_ * 0.55 + patch_ * look_ * 0.5, 0.0, 0.82));
	// ink on the crests
	float line = smoothstep(0.011 + px * 0.014, 0.004, abs(big - 0.56)) * mid * (1.0 - smoothstep(0.55, 0.8, look_)) * step(0.4, noise(vec3(wind * vec2(0.02, 0.05), 4.0))), fine = smoothstep(0.04, 0.01, abs(rip - 0.62)) * near; c = mix(c, vec3(0.055, 0.10, 0.14), line * 0.55 + fine * 0.28);
	float crest = smoothstep(0.69, 0.74, big + (rip - 0.5) * 0.12) * mid; c = mix(c, vec3(0.62, 0.70, 0.71), crest * 0.5);
	// foam: along the shore, and a second line that comes in with the swell
	float edge = deep + v_wave.x * 1.6 + (noise(vec3(p.xz * 0.21, now * 0.25)) - 0.5) * 1.5, foam = smoothstep(0.75, 0.45, edge), in_ = fract(deep * 0.33 + now * 0.07 + noise(vec3(p.xz * 0.03, 2.0)) * 0.6), roll_ = smoothstep(0.1, 0.03, abs(in_ - 0.5)) * smoothstep(3.4, 1.2, deep) * step(0.42, noise(vec3(p.xz * 0.09, 5.0))); float white = max(foam, roll_ * 0.8) * (1.0 - smoothstep(3.0, 14.0, px)); c = mix(c, vec3(0.80, 0.84, 0.84), white * 0.85);
	// where a giant stands in it: foam round the leg, and rings that run away from it
	for (int i = 0; i < 10; i++) { if (feet[i].z <= 0.0) break; vec2 e = p.xz - feet[i].xy; float l = length(e), k = l - feet[i].z; if (k > 190.0) continue; float wob = (noise(vec3(e * 0.11, now * 0.4)) - 0.5) * 9.0 + (rip - 0.5) * 3.0, fresh = feet[i].w, rim = smoothstep(3.0 + 7.0 * fresh, 0.0, k + wob * 0.6) + smoothstep(2.6, 0.6, abs(k + wob - 13.0 - 34.0 * (1.0 - fresh))) * fresh; float ring = smoothstep(0.80, 0.97, sin(k * 0.30 - now * 1.7 + wob * 0.25)) * smoothstep(150.0, 12.0, k) * mid; c = mix(c, vec3(0.80, 0.85, 0.85), clamp(rim, 0.0, 1.0) * 0.85); c = mix(c, vec3(0.48, 0.58, 0.60), ring * (0.35 + 0.5 * fresh)); }
	// floes: thin ice in the cold, whole sheets of it close to Stillwater
	if (cold > 0.02) { vec2 e = cells(p.xz * 0.045 + vec2(now * 0.004, 0.0)), e2 = cells(p.xz * 0.19 + 9.0); float gap = (e.y - e.x) - (0.9 - cold * 1.02) * 0.62, small = (e2.y - e2.x) - (1.15 - cold) * 0.55; float ice = max(smoothstep(0.0, 0.03 + px * 0.01, gap), smoothstep(0.0, 0.06 + px * 0.03, small) * step(gap, 0.0) * step(0.3, cold)); vec3 w = mix(vec3(0.56, 0.62, 0.65), vec3(0.72, 0.76, 0.78), smoothstep(0.42, 0.5, noise(vec3(p.xz * 0.05, 3.0)))); c = mix(c, w, ice * smoothstep(0.02, 0.12, cold)); n = normalize(mix(n, vec3(0.0, 1.0, 0.0), ice)); }
	v_c = c; v_n = n; v_rip = rip; v_big_ = big;
	ALBEDO = vec3(1.0); SPECULAR = 0.0; METALLIC = 0.0; ROUGHNESS = tag(3.0, 0.0); NORMAL = normalize((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
}
void light() {
	if (LIGHT_IS_DIRECTIONAL) {
		vec3 p = v_pos, n = normalize(v_n), d = normalize(p - eye); float s = ATTENUATION * (1.0 - 0.8 * overcast(p)), g = noise(vec3(p.x * 2.0, p.z * 0.4, 1.0)), near = 1.0 - smoothstep(0.02, 0.25, length(eye - p) * pix);
		vec4 lm = lamps(p, n); float t = min(0.62 + dot(n, sun_to) * 0.3, s * 1.5 - 0.32); t -= air_how.w * 0.2;
		vec3 o = pen(v_c, t, g); float pool = smoothstep(0.05, 0.12, lm.a); if (pool > 0.0) o = mix(o, o * 0.7 + lm.rgb / max(lm.a, 0.001) * 0.42, pool * 0.5);
		// the sun on it: broken into flakes
		float hot = pow(max(dot(reflect(d, n), sun_to), 0.0), 26.0) * s; o += air_glow * smoothstep(0.5, 0.72, hot + (v_rip - 0.5) * 0.5 * near + (v_big_ - 0.5) * 0.7) * 0.42;
		DIFFUSE_LIGHT += far_off(o, vec3(0.0), p);
	}
}
