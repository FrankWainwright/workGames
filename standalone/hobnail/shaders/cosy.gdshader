// The windows of the truck from outside, in the evening. INSTANCE_CUSTOM: how big, which side, 1 the one with curtains, 2 the door.
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, fog_disabled, shadows_disabled;
#include "lib.gdshaderinc"
uniform vec3 much; // how much light there is, how far the curtain is open, how far the door
varying vec2 v_at;
varying float v_k;
void vertex() {
	vec4 s = INSTANCE_CUSTOM; vec3 w = MODEL_MATRIX[3].xyz, n = normalize(mat3(MODEL_MATRIX) * vec3(s.y > 0.5 ? 1.0 : -1.0, 0.0, 0.0)), d = eye - w; float l = length(d), f = dot(n, d / l);
	v_k = much.x * smoothstep(0.02, 0.5, f) * smoothstep(1.5, 5.0, l) * (s.z > 1.5 ? much.z : s.z > 0.5 ? much.y : 1.0); v_at = VERTEX.xy; vec4 v = VIEW_MATRIX * vec4(w + d / l * 0.25, 1.0); v.xy += VERTEX.xy * s.x; POSITION = v_k < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : PROJECTION_MATRIX * v;
}
void fragment() { float k = max(0.0, 1.0 - length(v_at)); ALBEDO = over(vec3(1.0, 0.66, 0.3) * k * k * v_k * 0.5); ALPHA = 1.0; }
