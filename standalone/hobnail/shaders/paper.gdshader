// Papers in the truck: the map on the table, the cards from the towns. They hang in the light of the room.
shader_type spatial;
render_mode cull_back, ambient_light_disabled, specular_disabled, fog_disabled, shadows_disabled;
#include "solid.gdshaderinc"
#include "indoors.gdshaderinc"
uniform sampler2D board : filter_linear_mipmap_anisotropic, repeat_disable;
varying vec3 v_c;
varying vec3 v_nor;
void vertex() { v_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_nor = mat3(MODEL_MATRIX) * NORMAL; }
void fragment() { vec4 t = texture(board, UV); if (t.a < 0.5) discard; v_c = t.rgb; ALBEDO = vec3(1.0); SPECULAR = 0.0; ROUGHNESS = tag(252.0, 0.0); }
void light() { if (LIGHT_IS_DIRECTIONAL) DIFFUSE_LIGHT += far_off(roomLight(v_c, (room_m * vec4(v_pos, 1.0)).xyz, normalize(mat3(room_m) * v_nor), 1.0, 0.5, 0.0), vec3(0.0), v_pos); }
