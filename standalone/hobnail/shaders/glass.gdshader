// Glass: clear, with a few strokes of paper on it.
shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_back, fog_disabled, shadows_disabled;
#include "lib.gdshaderinc"
varying vec3 v_pos;
varying vec3 v_obj;
void vertex() { v_obj = VERTEX; v_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	float a = v_obj.x * 0.75 + v_obj.y * 0.66 + (noise(v_obj * 26.0) - 0.5) * 0.012, w = abs(fract(a * 6.0) - 0.5), k = smoothstep(0.1, 0.075, w) * step(0.42, noise(vec3(floor(a * 6.0 + 0.5), v_obj.y * 7.0, 1.0)));
	k = max(k * 0.62, 0.07) * (1.0 - air(v_pos)) * (1.0 - deck(v_pos).x); ALBEDO = lin(vec3(0.72, 0.95, 1.0)) * k; ALPHA = k;
}
