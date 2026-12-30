// The light in the truck: at most 20 lamps, in the metres of the truck (game/Indoors.cs fills them in).
uniform mat4 room_m;
uniform vec4 bulb_at[20];
uniform vec3 bulb_col[20];
uniform vec4 room_dim;
uniform vec3 sun_in;
uniform float fire;

// how much of the room a place is: all of it in the house and the loft, less and less of it through the passage to the seats
float roomy(vec3 q) {
	float up = step(3.42, q.y), end = mix(2.3, 3.5, up); if (abs(q.x) > 1.47 || q.y < 1.6 || q.y > 5.2 || q.z < -3.25 || q.z > end) return 0.0;
	return mix(smoothstep(2.0, 0.95, q.z), 1.0, up) * room_dim.w;
}
// laid on in steps, like everything here, but warm: c in the light of all lamps at q. sun: how much of the sun falls there
vec3 roomLight(vec3 c, vec3 q, vec3 n, float ao, float g, float sun) {
	vec3 sum = room_dim.rgb * (0.35 + 0.65 * ao) + sun_in * sun;
	for (int i = 0; i < 20; i++) { vec4 a = bulb_at[i]; if (a.w <= 0.0) break; vec3 d = a.xyz - q; float l = length(d), k = max(1.0 - l / a.w, 0.0); sum += bulb_col[i] * (k * k * (0.3 + 0.7 * max(dot(n, d) / max(l, 0.02), 0.0))) * mix(0.45, 1.0, ao); }
	float top = max(sum.r, max(sum.g, sum.b)), b = top * mix(0.72, 1.0, ao) + (g - 0.5) * 0.09;
	float lev = 0.2 + 0.2 * smoothstep(0.17, 0.21, b) + 0.22 * smoothstep(0.36, 0.41, b) + 0.2 * smoothstep(0.62, 0.68, b) + 0.2 * smoothstep(0.98, 1.06, b); lev = mix(lev, clamp(0.12 + b * 0.8, 0.0, 1.1), 0.45);
	return c * lev * mix(vec3(1.0), sum / max(top, 0.001), 0.62) * 1.12;
}
