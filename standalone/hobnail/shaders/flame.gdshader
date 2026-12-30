// The jets of the boots: bright at the top, gone at the end.
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, fog_disabled, shadows_disabled;
#include "lib.gdshaderinc"
varying float v_k;
void vertex() { v_k = VERTEX.y + 0.5; VERTEX.xz *= mix(1.0, 0.25, v_k); }
void fragment() { float k = 1.0 - v_k; k *= k * (0.8 + 0.2 * sin(now * 60.0)); ALBEDO = over(vec3(0.5, 0.85, 1.0) * k * 1.3); ALPHA = 1.0; }
