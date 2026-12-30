// Steam from the kettle and the mug. INSTANCE_CUSTOM: when it starts, which of the two, where it wanders.
shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, fog_disabled, shadows_disabled;
#include "lib.gdshaderinc"
uniform vec2 much;
varying vec2 v_at;
varying float v_k;
void vertex() {
	vec4 s = INSTANCE_CUSTOM; float k = fract(now * 0.27 + s.x), big = s.y < 0.5 ? 1.0 : 0.6; vec3 p = (MODEL_MATRIX * vec4(sin(now * 1.1 + s.x * 40.0) * 0.035 * k, k * 0.42 * big, cos(now * 0.9 + s.z * 30.0) * 0.035 * k, 1.0)).xyz;
	v_k = (s.y < 0.5 ? much.x : much.y) * smoothstep(0.0, 0.12, k) * (1.0 - k) * (1.0 - k); v_at = VERTEX.xy; vec4 v = VIEW_MATRIX * vec4(p, 1.0); v.xy += VERTEX.xy * mix(0.012, 0.075, k) * big; POSITION = v_k < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : PROJECTION_MATRIX * v;
}
void fragment() { float k = smoothstep(1.0, 0.2, length(v_at)) * v_k * 0.42; ALBEDO = lin(vec3(0.97, 0.93, 0.86)) * k; ALPHA = k; }
