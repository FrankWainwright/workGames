// The line of the line gun: never thinner than a pixel.
shader_type spatial;
render_mode unshaded, cull_disabled, fog_disabled, shadows_disabled;
#include "lib.gdshaderinc"
varying vec3 v_pos;
void vertex() { vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz, axis = (MODEL_MATRIX * vec4(0.0, VERTEX.y, 0.0, 1.0)).xyz; float px = length(eye - axis) * pix; w = axis + (w - axis) * max(1.0, px * 0.9 / 0.014); v_pos = w; POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(w, 1.0); }
void fragment() { ALBEDO = lin(mix(vec3(0.09, 0.08, 0.08), air_colour(normalize(v_pos - eye)), air(v_pos))); }
