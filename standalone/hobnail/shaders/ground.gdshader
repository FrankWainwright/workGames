// The land. A corner knows how much of each country it is (CUSTOM0, CUSTOM1); all the rest is worked out here, from where it is.
shader_type spatial;
render_mode cull_disabled, ambient_light_disabled, specular_disabled, fog_disabled;
#include "solid.gdshaderinc"

uniform sampler2D roads : filter_linear, repeat_disable; // see Ground.Roads()
uniform vec4 hole_at; uniform vec4 prints[14];
varying vec3 v_nor; varying vec4 v_mix;
varying vec4 v_more;
varying vec4 v_c;
varying vec4 v_over; varying vec3 v_how; // colour and how hot; what lies over the ink; how much darker, the stroke, how much of it is the hole

// c over what is there already
vec4 lay(vec4 was, vec3 c, float k) { return vec4(was.rgb * (1.0 - k) + c * k, 1.0 - (1.0 - was.a) * (1.0 - k)); }
void vertex() { v_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_nor = NORMAL; v_mix = CUSTOM0; v_more = CUSTOM1; }
void fragment() {
	vec3 n = normalize(v_nor), p = v_pos; float L = length(eye - p), px = L * pix, near = 1.0 - smoothstep(0.03, 0.35, px), mid = 1.0 - smoothstep(0.5, 5.0, px);
	vec4 w = v_mix; float hole = smoothstep(hole_at.z + 50.0, hole_at.z - 20.0, length(p.xz - hole_at.xy)) * smoothstep(60.0, 0.0, p.y); vec4 way = textureLod(roads, p.xz / 16000.0 + 0.5, 0.0);
	// each country has its own ground: what lies flat, and what shows where it is steep
	float broad = fbm(vec3(p.xz * 0.006, 1.0)), fine = noise(vec3(p.xz * 1.7, 2.0)), grit = noise(vec3(p.xz * 9.0, 3.0));
	// snow: long ridges the wind has made
	float rib = noise(vec3(dot(p.xz, vec2(0.05, 0.02)), dot(p.xz, vec2(-0.16, 0.42)), 1.0)); vec3 snow = mix(vec3(0.70, 0.73, 0.77), vec3(0.80, 0.81, 0.82), smoothstep(0.4, 0.46, rib + (fine - 0.5) * 0.12)); snow = mix(snow, vec3(0.42, 0.44, 0.48), smoothstep(0.86, 0.78, n.y + (fine - 0.5) * 0.1));
	// sea: ice with snow blown over it, and cracks that go down into the dark
	vec2 q = p.xz * 0.021; float cr = abs(noise(vec3(q, 5.0)) - 0.5) + abs(noise(vec3(q * 3.1, 9.0)) - 0.5) * 0.35, cw = 0.012 + px * 0.004; vec3 ice = mix(vec3(0.36, 0.43, 0.47), vec3(0.62, 0.67, 0.69), smoothstep(0.42, 0.5, broad + (fine - 0.5) * 0.12)); ice = mix(ice, vec3(0.10, 0.14, 0.17), smoothstep(cw, cw * 0.4, cr) * mid); ice = mix(ice, vec3(0.7, 0.73, 0.75), smoothstep(0.93, 0.85, n.y));
	// canyon: bands of rock, dust where it is flat
	float band = noise(vec3(p.y * 0.21 + noise(vec3(p.xz * 0.02, 3.0)) * 1.2, 1.0, 4.0)); vec3 rock = mix(vec3(0.43, 0.29, 0.22), vec3(0.58, 0.42, 0.31), step(0.5, band)); rock = mix(rock, vec3(0.33, 0.22, 0.18), step(0.74, band)); vec3 dust = mix(vec3(0.55, 0.43, 0.33), vec3(0.62, 0.50, 0.39), smoothstep(0.45, 0.52, broad + (fine - 0.5) * 0.2)); vec3 red = mix(rock, dust, smoothstep(0.8, 0.9, n.y + (fine - 0.5) * 0.08));
	// forest: moss, needles, dark earth
	vec3 moss = mix(vec3(0.27, 0.31, 0.22), vec3(0.38, 0.41, 0.28), smoothstep(0.42, 0.52, broad + (fine - 0.5) * 0.3)); moss = mix(moss, vec3(0.27, 0.23, 0.19), smoothstep(0.62, 0.7, fbm(vec3(p.xz * 0.03, 8.0)))); moss = mix(moss, vec3(0.30, 0.29, 0.28), smoothstep(0.85, 0.77, n.y));
	// the Pit
	vec3 pit = mix(vec3(0.335, 0.225, 0.325), vec3(0.42, 0.285, 0.385), smoothstep(0.42, 0.5, broad + (fine - 0.5) * 0.2)); pit = mix(pit, vec3(0.325, 0.30, 0.335), smoothstep(0.56, 0.62, fbm(vec3(p.xz * 0.008, 9.0)))); pit = mix(pit, vec3(0.42, 0.17, 0.38), hole * 0.75); pit = mix(pit, vec3(0.23, 0.12, 0.27), step(0.55, band) * smoothstep(0.9, 0.7, n.y));
	// heath: bleached grass, patches of heather, black peat in the hollows
	float tuft = noise(vec3(p.xz * 0.55, 6.0)), herb = fbm(vec3(p.xz * 0.012, 4.0)); vec3 heath = mix(vec3(0.385, 0.375, 0.27), vec3(0.495, 0.47, 0.34), smoothstep(0.40, 0.5, broad + (tuft - 0.5) * 0.35)); heath = mix(heath, vec3(0.40, 0.29, 0.36), smoothstep(0.55, 0.6, herb + (tuft - 0.5) * 0.12)); heath = mix(heath, vec3(0.38, 0.37, 0.36), smoothstep(0.86, 0.78, n.y));
	// cinder: lava that has set, ash in the hollows, and near the top cracks that are still hot
	vec3 ash = mix(vec3(0.19, 0.18, 0.19), vec3(0.30, 0.27, 0.27), smoothstep(0.45, 0.52, broad + (fine - 0.5) * 0.25)); ash = mix(ash, vec3(0.36, 0.23, 0.19), smoothstep(0.6, 0.68, fbm(vec3(p.xz * 0.017, 2.0)))); float vein = abs(noise(vec3(p.xz * 0.016, 3.0)) - 0.5) + abs(noise(vec3(p.xz * 0.06, 8.0)) - 0.5) * 0.3, hot = smoothstep(0.022 + px * 0.0015, 0.006, vein) * smoothstep(250.0, 420.0, p.y + broad * 160.0) * v_more.y;
	vec3 c = snow * w.x + ice * w.y + red * w.z + moss * w.w + heath * v_more.x + ash * v_more.y + pit * v_more.z;
	c = mix(c, vec3(0.40, 0.41, 0.44), smoothstep(170.0, 420.0, p.y) * (1.0 - w.z) * (1.0 - v_more.y) * smoothstep(0.93, 0.8, n.y)); c = mix(c, vec3(0.78, 0.79, 0.81), smoothstep(260.0, 420.0, p.y + (broad - 0.5) * 300.0) * w.x * smoothstep(0.6, 0.72, n.y)); c = mix(c, pit * mix(1.0, 0.72, smoothstep(0.0, -200.0, p.y)), hole);
	// where a wheel sinks in (Hobnail.softAt says so): drifts, bog, loose sand, mud, deep ash. One has to see it from the cab, so it has a rim
	float deep = v_more.w * (1.0 - hole);
	if (deep > 0.02) {
		float k = deep + (fine - 0.5) * 0.24 + (noise(vec3(p.xz * 0.21, 12.0)) - 0.5) * 0.3, in_ = smoothstep(0.30, 0.42, k), rim = smoothstep(0.20, 0.33, k) * (1.0 - smoothstep(0.36, 0.5, k)), wave = noise(vec3(dot(p.xz, vec2(0.62, 0.2)), dot(p.xz, vec2(-0.07, 0.22)), 6.0)), pool = smoothstep(0.66, 0.73, noise(vec3(p.xz * 0.34, 15.0)) + (deep - 0.6) * 0.25) * step(0.5, k);
		vec3 drift = mix(vec3(0.71, 0.76, 0.84), vec3(0.93, 0.94, 0.95), smoothstep(0.38, 0.5, wave)), sand = mix(vec3(0.58, 0.45, 0.31), vec3(0.76, 0.63, 0.45), smoothstep(0.38, 0.5, wave)), mud = mix(vec3(0.20, 0.155, 0.12), vec3(0.27, 0.215, 0.165), smoothstep(0.42, 0.52, wave)), dusty = mix(vec3(0.34, 0.32, 0.33), vec3(0.47, 0.45, 0.45), smoothstep(0.38, 0.5, wave)), slime = mix(vec3(0.20, 0.10, 0.21), vec3(0.29, 0.15, 0.28), smoothstep(0.42, 0.52, wave));
		vec3 bed = drift * (w.x + w.y) + sand * w.z + mud * (w.w + v_more.x) + dusty * v_more.y + slime * v_more.z; bed = mix(bed, mix(air_mid, air_haze, 0.45) * vec3(0.62, 0.66, 0.70), pool * (w.w + v_more.x + 0.7 * v_more.z) * (1.0 - smoothstep(0.3, 3.0, px)) * 0.8);
		c = mix(c, bed, in_); c *= 1.0 - 0.22 * rim * (1.0 - smoothstep(1.0, 6.0, px));
	}
	// the shore: shingle and sand, dark where it is soaked, and weed below
	float dry = 1.0 - hole, shore = smoothstep(3.4, 1.2, p.y + (fine - 0.5) * 1.6) * dry; c = mix(c, mix(c, mix(vec3(0.44, 0.42, 0.38), vec3(0.56, 0.53, 0.47), smoothstep(0.42, 0.5, broad + (grit - 0.5) * 0.3 * near)), 0.72 - 0.4 * w.y), shore); c *= 1.0 - 0.34 * smoothstep(0.75, 0.25, p.y) * dry; c = mix(c, vec3(0.13, 0.20, 0.20), smoothstep(-0.5, -9.0, p.y) * dry * 0.85);
	// roads: beaten ground with ruts, and paving in the towns
	float far_ = way.b * 64.0, side = (way.r * 255.0 - 128.0) * 0.5, half_ = 4.2 + way.a * 2.6, on = smoothstep(half_ + 1.3, half_ - 0.5, abs(side) + (fine - 0.5) * 2.2) * step(far_, 40.0), rut = smoothstep(0.75, 0.3, abs(abs(abs(side) - half_ * 0.5) - 0.95)) * on * (1.0 - smoothstep(0.1, 0.8, px)); vec3 dirt = mix(vec3(0.33, 0.30, 0.28), c * 0.62, 0.42); c = mix(c, dirt, on * 0.9); c = mix(c, dirt * 0.66, rut * 0.75);
	float pave = smoothstep(0.42, 0.58, way.g + (broad - 0.5) * 0.35 + (fine - 0.5) * 0.12) * smoothstep(0.9, 0.96, n.y); vec2 slab = abs(fract(p.xz / vec2(4.0, 4.0) + 0.5) - 0.5) * 4.0; float seam = smoothstep(0.05 + px * 0.6, 0.02, min(slab.x, slab.y)) * (1.0 - smoothstep(0.03, 0.2, px)), tone = hash(vec3(floor(p.xz / 4.0 + 0.5), 1.0)); c = mix(c, (mix(vec3(0.37, 0.37, 0.38), vec3(0.44, 0.43, 0.42), tone) * (1.0 - seam * 0.45)) * mix(1.0, 0.8, smoothstep(0.55, 0.62, fbm(vec3(p.xz * 0.07, 4.0)))), pave * 0.92);
	c *= 1.0 + (grit - 0.5) * 0.10 * near; float soaked = wet.x * clamp(w.w + v_more.x + 0.5 * v_more.z, 0.0, 1.0) * (1.0 - hole); c *= 1.0 - 0.3 * soaked;
	float g = noise(vec3(p.x * 3.0 + p.z, p.z * 0.4, 1.0)) * near + 0.5 * (1.0 - near), t = (broad - 0.5) * 0.18 + (fine - 0.5) * 0.12 * near - air_how.w * 0.25; vec4 over = vec4(0.0);
	// where a giant has just stood: pressed flat and dark, with a rim of what it pushed aside. It fills up again in four minutes
	if (L < 2600.0 && hole < 0.5) for (int i = 0; i < 14; i++) { if (prints[i].z <= 0.0) break; vec2 e = p.xz - prints[i].xy; float l = length(e) / prints[i].z; if (l > 1.6) continue; float k = clamp(1.0 - (now - floor(prints[i].w)) / 240.0, 0.0, 1.0), a = atan(e.x, e.y + 1e-4), toe = abs(mod(a - fract(prints[i].w) * 6.28318 + 3.14159, 6.28318) - 3.14159), lob = smoothstep(0.05, 0.5, min(toe, min(abs(toe - 1.082), 3.1416 - toe))), edge = max(l, l * (0.98 + 1.6 * lob * smoothstep(0.2, 0.45, l))) + (noise(vec3(e * 0.16, 3.0)) - 0.5) * 0.12; float in_ = smoothstep(1.0, 0.95, edge), rim = smoothstep(0.96, 1.02, edge) * smoothstep(1.3, 1.05, edge + (noise(vec3(a * 6.0, l * 4.0, 1.0)) - 0.5) * 0.3), crack = smoothstep(0.035, 0.0, abs(noise(vec3(a * 3.2, l * 0.9, 2.0)) - 0.5)) * smoothstep(1.6, 1.05, l) * step(0.98, edge); c = mix(c, c * 0.5, in_ * k * 0.9); c = mix(c, c * 1.14, rim * k); c = mix(c, c * 0.45, crack * k * 0.8); t += (in_ * -0.14 + rim * dot(normalize(vec3(e.x, 0.8, e.y)), sun_to) * 0.16) * k; }
	// puddles in the hollows, and what the wind takes along: snow, sand and ash in long snakes over the ground
	if (soaked > 0.01) { float pud = smoothstep(0.40, 0.36, noise(vec3(p.xz * 0.16, 7.0)) * 0.8 + fine * 0.2) * smoothstep(0.985, 0.995, n.y) * (1.0 - smoothstep(0.3, 3.0, px)) * soaked; vec3 d = normalize(p - eye); over = lay(over, mix(air_mid, air_haze, 0.6) * mix(0.62, 1.0, clamp(1.0 + d.y * 1.6, 0.0, 1.0)), pud * 0.75); if (px < 0.02) { vec2 h_ = p.xz * 4.5, cel = floor(h_); float beat = now * 2.2 + hash(vec3(cel, 4.0)) * 9.0, ph = fract(beat); vec2 mid_ = vec2(hash(vec3(cel, floor(beat))), hash(vec3(cel, floor(beat) + 0.5))) * 0.6 + 0.2; float drop = smoothstep(0.07, 0.02, abs(length(fract(h_) - mid_) - ph * 0.3)) * (1.0 - ph) * smoothstep(0.012, 0.004, px) * gale.w; over = lay(over, air_haze * 1.15, drop * 0.42 * soaked); } }
	float loose = (w.x + 0.75 * w.y + 0.85 * w.z + 0.7 * v_more.y) * gale.z * (1.0 - hole) * smoothstep(0.7, 0.9, n.y) * smoothstep(1.0, 3.0, p.y) * smoothstep(520.0, 60.0, L);
	if (loose > 0.01) { vec2 g_ = vec2(dot(p.xz, gale.xy), dot(p.xz, vec2(-gale.y, gale.x))); g_.y += (noise(vec3(p.xz * 0.018, now * 0.05)) - 0.5) * 26.0; float sn = noise(vec3((g_.x - wet.y) * 0.03, g_.y * 0.34, 1.0)) * 0.62 + noise(vec3((g_.x - wet.y * 1.25) * 0.09, g_.y * 0.9, 5.0)) * 0.38, gr = noise(vec3((g_.x - wet.y * 0.8) * 0.008, g_.y * 0.02, 9.0)); over = lay(over, mix(air_haze, vec3(1.0), 0.12) * mix(vec3(1.0), vec3(0.45), v_more.y), smoothstep(0.52, 0.72, sn + (gr - 0.5) * 0.5) * min(loose, 1.0) * 0.72); }
	v_c = vec4(c, hot); v_over = over; v_how = vec3(t, g, hole);
	ALBEDO = vec3(1.0); SPECULAR = 0.0; METALLIC = 0.0; ROUGHNESS = tag(1.0, 0.0); NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
}
void light() {
	if (LIGHT_IS_DIRECTIONAL) {
		vec3 n = normalize(v_nor); float s = ATTENUATION * (1.0 - 0.8 * overcast(v_pos)), t = min(dot(n, sun_to) * 0.9 + 0.1, s * 1.5 - 0.32) + v_how.x, g = v_how.y;
		vec4 w = lamps(v_pos, n); float pool = smoothstep(0.1, 0.16, w.a + (g - 0.5) * 0.1); t += pool * 0.3;
		vec3 o = pen(v_c.rgb, t, g); if (pool > 0.0) o = mix(o, o * 0.7 + w.rgb / max(w.a, 0.001) * 0.42, pool * 0.45);
		o = o * (1.0 - v_over.a) + v_over.rgb; vec3 glow = vec3(1.0, 0.36, 0.10) * v_c.a; DIFFUSE_LIGHT += far_off(o + glow * 0.8, glow * 0.8, v_pos);
	}
}
