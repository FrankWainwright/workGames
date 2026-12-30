// Every lamp has a halo in the fog; from afar it is all that is left of it. COLOR: its light. INSTANCE_CUSTOM: how big it is, how far apart
// the lamps of the same thing are, 1 if it blinks.
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, fog_disabled, shadows_disabled;
#include "lib.gdshaderinc"
varying vec2 v_at;
varying vec4 v_tint;
void vertex() {
	vec3 w = MODEL_MATRIX[3].xyz, d = eye - w; vec4 h = INSTANCE_CUSTOM; float L = length(d), far = L * pix, r = max(min(h.x, 1.1) * 5.0, far * 5.0); v_at = VERTEX.xy; w += d / L * min(h.x * 1.5, L * 0.5);
	float k = (1.0 - air(w) * 0.8) * (1.0 - deck(w).x) * min(1.0, h.x * 9.0 / far) * smoothstep(1.0, 6.0, L / h.x), a = clamp(h.y / (far * 9.0), 0.0, 1.0); k *= max(a * a, 0.03); if (h.z > 0.5) k *= smoothstep(-0.2, 0.3, sin(now * 3.0));
	v_tint = vec4(COLOR.rgb * k, k); vec4 v = VIEW_MATRIX * vec4(w, 1.0); v.xy += VERTEX.xy * r; POSITION = PROJECTION_MATRIX * v; if (k < 0.002) POSITION = vec4(2.0, 2.0, 2.0, 1.0);
}
void fragment() { float r = length(v_at), k = max(0.0, 1.0 - r); k = k * k * k * 0.75 + smoothstep(0.26, 0.12, r) * 0.9; ALBEDO = over(clamp(v_tint.rgb * k, vec3(0.0), vec3(1.0))); ALPHA = 1.0; }
