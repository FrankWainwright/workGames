// Dust, spray and smoke. INSTANCE_CUSTOM: its own dice, what it is made of, how big, how thick.
shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, fog_disabled, shadows_disabled;
#include "lib.gdshaderinc"
uniform sampler2D far_map : hint_depth_texture, filter_nearest, repeat_disable;
varying vec2 v_at;
varying flat vec4 v_how;
varying vec3 v_pos;
void vertex() { v_how = INSTANCE_CUSTOM; v_at = VERTEX.xy; v_pos = MODEL_MATRIX[3].xyz; vec4 v = VIEW_MATRIX * vec4(v_pos, 1.0); v.xy += VERTEX.xy * v_how.z; VERTEX = v.xyz; POSITION = PROJECTION_MATRIX * v; }
void fragment() {
	float s = v_how.x * 40.0, n = noise(vec3(v_at * 1.7 + s, s)) * 0.6 + noise(vec3(v_at * 4.0 + s, 3.0 + s)) * 0.3, r = length(v_at), k = smoothstep(1.0, 0.45, r + n * 0.75 - 0.25); k = smoothstep(0.1, 0.55, k) * v_how.w; float up = smoothstep(-0.35, 0.3, v_at.y + (n - 0.45) * 0.9);
	{ vec4 q = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, textureLod(far_map, SCREEN_UV, 0.0).r, 1.0); k *= clamp((VERTEX.z - q.z / q.w) / max(v_how.z * 0.4, 0.1), 0.0, 1.0) * smoothstep(0.3, 1.2, -VERTEX.z); } // it fades out where it goes into the ground, and right in front of the eye
	vec3 c = mix(air_haze * 0.55, mix(air_haze, air_glow, 0.25) * 0.98, up) * mix(vec3(1.0), vec3(1.12, 0.94, 0.8), clamp(v_how.y, 0.0, 1.0)); c = mix(c, mix(vec3(0.42, 0.52, 0.55), vec3(0.84, 0.88, 0.88), up), step(1.5, v_how.y)); c = mix(c, mix(vec3(0.12, 0.09, 0.07), vec3(0.30, 0.23, 0.17), up), step(2.5, v_how.y)); if (v_how.y < -0.5) c = mix(vec3(0.16, 0.15, 0.16), vec3(0.36, 0.34, 0.34), up);
	c = mix(c, air_colour(normalize(v_pos - eye)), air(v_pos)); ALBEDO = lin(c) * k; ALPHA = k;
}
