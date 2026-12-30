// Trees, rocks, crystals: one shape many times. INSTANCE_CUSTOM.x is a number of its own, so that no two look the same.
shader_type spatial;
render_mode cull_disabled, ambient_light_disabled, specular_disabled, fog_disabled;
#include "solid.gdshaderinc"

uniform float size = 1.0;
uniform float sway = 0.0;
uniform float glows = 0.0;
uniform vec4 cap = vec4(0.0);
varying vec3 v_nor;
varying vec3 v_col;
varying vec3 v_c; varying flat float v_who;
varying flat float v_big; varying vec2 v_how;
void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz; v_big = length(MODEL_MATRIX[0].xyz); v_who = INSTANCE_CUSTOM.x; float w = sway * VERTEX.y * VERTEX.y;
	vec3 p = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; p.xz += w * v_big * vec2(sin(now * 0.35 + at.x * 0.01), cos(now * 0.29 + at.z * 0.01));
	v_pos = p; v_nor = mat3(MODEL_MATRIX) * NORMAL; v_col = COLOR.rgb; POSITION = PROJECTION_MATRIX * (VIEW_MATRIX * vec4(p, 1.0));
}
void fragment() {
	vec3 n = normalize(v_nor), p = v_pos; if (!FRONT_FACING) n = -n; float L = length(eye - p), px = L * pix, fine = noise(p * 1.3), broad = noise(p * (3.0 / max(v_big * 0.12, 1.0)));
	vec3 c = v_col * (1.0 + (fract(v_who * 7.31) - 0.5) * 0.16 + (broad - 0.5) * 0.16); v_c = mix(c, cap.rgb, cap.a * smoothstep(0.55, 0.8, n.y + (fine - 0.5) * 0.2));
	v_how = vec2((broad - 0.5) * 0.3, mix(0.5, noise(vec3(p.x * 2.0 + p.z, p.y * 0.8, 1.0)), 1.0 - smoothstep(0.05, 0.5, px)));
	ALBEDO = vec3(1.0); SPECULAR = 0.0; METALLIC = 0.0; ROUGHNESS = tag(floor(mod(v_who * 61.0, 250.0)) + 2.0, clamp(1.05 - px / v_big * 30.0, 0.0, 0.75)); NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
}
void light() {
	if (LIGHT_IS_DIRECTIONAL) {
		vec3 n = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz); float s = ATTENUATION * (1.0 - 0.8 * overcast(v_pos)), t = min(dot(n, sun_to) * 0.8 + 0.2, s * 1.5 - 0.32) + v_how.x;
		vec4 w = lamps(v_pos, n); float pool = smoothstep(0.1, 0.16, w.a); t += pool * 0.3; vec3 o = pen(v_c, t, v_how.y); if (pool > 0.0) o = mix(o, o * 0.7 + w.rgb / max(w.a, 0.001) * 0.42, pool * 0.45);
		float edge = 1.0 - max(dot(normalize(eye - v_pos), n), 0.0); vec3 glow = v_c * glows * (0.35 + edge * 0.8); DIFFUSE_LIGHT += far_off(o + glow * 0.5, glow * 0.5, v_pos);
	}
}
