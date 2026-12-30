// The lines. A sheet over the whole picture that is clear except where something ends or folds; it looks at how far away everything is,
// which way it faces and which piece it belongs to (tag() in solid.gdshaderinc).
shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_test_disabled, depth_draw_never, cull_disabled, fog_disabled, shadows_disabled;
#include "lib.gdshaderinc"
uniform sampler2D far_map : hint_depth_texture, filter_nearest, repeat_disable;
uniform sampler2D face_map : hint_normal_roughness_texture, filter_nearest, repeat_disable;
uniform float lines = 1.0;
uniform float dark = 0.0;

void vertex() { POSITION = vec4(VERTEX.xy, 1.0, 1.0); }

float flat_noise(vec2 x) { return noise(vec3(x, 1.0)); }
// piece, line, one over the distance
vec3 at(vec2 uv, mat4 back) { float z = textureLod(far_map, uv, 0.0).r; vec4 v = back * vec4(uv * 2.0 - 1.0, z, 1.0); float a = textureLod(face_map, uv, 0.0).a; float k = floor(a * 127.0 + 0.5); if (z <= 0.0) return vec3(99.0, 0.0, 0.0); return vec3(floor(k / 4.0), (k - floor(k / 4.0) * 4.0) / 3.0, 1.0 / max(length(v.xyz / v.w), 0.01)); }
vec3 facing(vec2 uv) { return normalize(textureLod(face_map, uv, 0.0).xyz * 2.0 - 1.0); }

float ink(vec2 uv, float r, vec2 size, mat4 back, inout float close) {
	vec3 c = at(uv, back); float e = 0.0; vec3 nc = facing(uv);
	for (int i = 0; i < 4; i++) {
		float a = float(i) * 0.7854 + 0.35; vec2 d = vec2(cos(a), sin(a)) * r / size; vec3 p = at(uv + d, back), q = at(uv - d, back);
		close = max(close, max(p.z, q.z));
		// one over the distance is flat on a flat face, so only a step or a fold bends it
		float top = max(c.z, max(p.z, q.z)), bend = abs(p.z + q.z - 2.0 * c.z) / max(top, 1e-7);
		// bare ground seen from the side is all folds: far off, only one hill in front of another counts
		float g = p.x + q.x + c.x == 0.0 ? smoothstep(1.0 / 25.0, 1.0 / 160.0, top) : 0.0;
		e = max(e, smoothstep(0.05 + 0.25 * g, 0.16 + 0.44 * g, bend) * (0.55 + 0.45 * max(c.y, max(p.y, q.y))));
		if (p.x != c.x || q.x != c.x) { float w = max(c.y, max(p.y, q.y)); e = max(e, w > 0.4 ? w : mix(w, 0.8, smoothstep(0.03, 0.12, bend) * step(0.1, w))); }
		if (p.x == q.x && p.z > 0.0 && q.z > 0.0) { float fold = 1.0 - dot(facing(uv + d), facing(uv - d)); e = max(e, smoothstep(0.22, 0.6, fold) * min(p.y, q.y) * 0.8); }
	}
	return e;
}

void fragment() {
	vec2 size = VIEWPORT_SIZE, p = SCREEN_UV * size; float unit = max(0.85, size.y / 820.0);
	vec2 v = SCREEN_UV - 0.5; float shade = dot(v, v) * (0.18 + dark * 0.35), e = 0.0; vec3 col = vec3(0.0);
	if (lines > 0.0) {
		vec2 w = (vec2(flat_noise(p / unit * 0.05), flat_noise(p / unit * 0.05 + 40.0)) - 0.5) * unit * 1.6, q = SCREEN_UV + w / size; float k = flat_noise(p / unit * 0.028 + 9.0);
		float way = at(q, INV_PROJECTION_MATRIX).z, far = 1.0 - smoothstep(1.0 / 900.0, 1.0 / 70.0, way), close = way; // a line as thick as a house makes the house a toy
		e = ink(q, unit * (0.75 + 0.95 * k) * mix(1.0, 0.6, far), size, INV_PROJECTION_MATRIX, close) * mix(1.0, 0.62, far);
		float heavy = smoothstep(0.07, 0.3, way); if (heavy > 0.0) e = max(e, ink(q, unit * (1.3 + 1.5 * k), size, INV_PROJECTION_MATRIX, close) * heavy); // a heavier brush for what is close
		if (close > 0.0) { vec4 r = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, 0.5, 1.0); vec3 there = eye + (INV_VIEW_MATRIX * vec4(normalize(r.xyz / r.w), 0.0)).xyz / close; float a = 1.0 - (1.0 - air(there)) * (1.0 - deck(there).x); col = mix(vec3(0.045, 0.045, 0.075), air_haze * 0.55, smoothstep(0.1, 0.95, a) * 0.8); e *= 1.0 - smoothstep(0.35, 0.9, a); } else e = 0.0;
		e *= lines;
	}
	ALBEDO = lin(col) * e; ALPHA = 1.0 - (1.0 - e) * (1.0 - shade);
}
