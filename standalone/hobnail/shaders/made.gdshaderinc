// Made things: machines, houses, crates, dwarves, and the inside of the truck. What a corner is made of is a number (Model.Mats in
// rules/Model.cs). Three shaders are made of this: made.gdshader, room.gdshader (INDOOR: the light of the room and the materials of a
// home) and figure.gdshader (FIGURE: somebody with bones).
#include "solid.gdshaderinc"
#define CLOTH 0
#define PAINT 1
#define METAL 2
#define RUBBER 3
#define LEATHER 4
#define FUR 5
#define SKIN 6
#define EYE 7
#define HAIR 8
#define HAIRMASS 9
#define LINING 10
#define LIGHT 11
#define DECAL 12
#define DECAL2 13
#define KEY 14
#define KNOT 15
#define SCREEN 16
#define GLASS 17
#define HOSE 18
#define ROCK 19
#define CRYSTAL 20
#define GOLD 21
#define LAVA 22
#define RUNE 23
#define HULL 24
#define LIT 25
#define PANE 26
#define LINK 27
#define LEAF 28
#define BARK 29
#define PLAIN 30
#define WOOD 31
#define WEAVE 32
#define RUG 33
#define EMBER 34
uniform sampler2D atlas : filter_linear_mipmap_anisotropic, repeat_disable;
instance uniform vec4 who = vec4(2.0, 12.0, 0.0, 0.0);   // how big the whole thing is, when its lines start to fade; z: seen with his own eyes
instance uniform vec4 dust = vec4(0.0);                  // what lies on it: snow, dust, moss
instance uniform vec4 dirt = vec4(0.478, 0.290, 0.173, 0.55);
instance uniform vec4 belt = vec4(0.0);                  // a crawler track: where it runs, how big its ends are
instance uniform vec4 turn_ = vec4(1.0, 0.0, 0.0, 0.0);  // how many links it has, how far it has gone

varying vec3 v_obj;
varying vec3 v_on;
varying vec3 v_nor;
varying vec4 v_col;
varying vec2 v_uv;
varying flat ivec4 v_more;
varying float v_bend;
varying float v_mine;
varying vec3 v_c;
varying vec3 v_glow;     // from fragment() to light()
varying vec4 v_ink;           // g, line, ao, the face of it
#ifdef INDOOR
uniform mat4 room_m; uniform vec4 bulb_at[20]; uniform vec3 bulb_col[20]; uniform vec4 room_dim; uniform vec3 sun_in; uniform float fire;
#endif

// a link of a crawler track: from its place at rest to where the track has taken it
void frame(vec4 b, float d, out vec2 p, out float a) {
	float r = b.y, L = b.w - b.z, h = 3.14159265 * r; d = mod(d, 2.0 * (L + h));
	if (d < L) { p = vec2(b.x - r, b.z + d); a = 3.14159265; }
	else if (d < L + h) { float q = (d - L) / r; p = vec2(b.x - cos(q) * r, b.w + sin(q) * r); a = 3.14159265 - q; }
	else if (d < 2.0 * L + h) { p = vec2(b.x + r, b.w - (d - L - h)); a = 0.0; }
	else { float q = (d - 2.0 * L - h) / r; p = vec2(b.x + cos(q) * r, b.z - sin(q) * r); a = -q; }
}
void link(inout vec3 p, inout vec3 n, vec4 b, vec4 t, float at) {
	float loop = 2.0 * (b.w - b.z + 3.14159265 * b.y), d = at / t.x * loop, a0, a1; vec2 p0, p1;
	frame(b, d, p0, a0); frame(b, d + t.y, p1, a1);
	float k = a1 - a0, c = cos(k), s = sin(k); mat2 R = mat2(vec2(c, s), vec2(-s, c));
	p.yz = R * (p.yz - p0) + p1; n.yz = R * n.yz;
}

void vertex() {
	v_more = ivec4(CUSTOM0 * 255.0 + 0.5); v_col = COLOR; v_uv = UV;
#ifdef FIGURE
	v_obj = CUSTOM1.xyz; v_bend = CUSTOM1.w; v_on = CUSTOM2.xyz; v_mine = CUSTOM2.w;
#else
	v_obj = VERTEX; v_on = NORMAL; v_bend = 0.0; v_mine = 0.0;
	if (v_more.x == LINK) link(VERTEX, NORMAL, belt, turn_, UV.x);
#endif
	v_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_nor = mat3(MODEL_MATRIX) * NORMAL;
}

// strokes as wide on the picture as a marker makes them, however far away the thing is, but never wider than suits it
float streak(vec3 obj, float id, float far, float turn, float k, float tall) {
	float a = id * 2.4 + turn, want = clamp(far * pix * 6.0, 0.011, max(0.012, tall * 0.012)), e = log2(want), f = floor(e);
	vec3 p = obj; p.xy = mat2(vec2(cos(a), sin(a)), vec2(-sin(a), cos(a))) * p.xy; p *= k;
	vec3 q = p * vec3(1.0, 0.08, 0.7) / exp2(f);
	float n = mix(noise(q + id), noise(q * 0.5 + id), e - f);
	return mix(n, 0.5, smoothstep(0.5, 1.4, far * pix / want));
}
float pupil(vec3 on, float size) { return smoothstep(size, size - 0.05, acos(clamp(dot(normalize(on), normalize(vec3(0.0, -0.04, 1.0))), -1.0, 1.0))); }
#ifdef INDOOR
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
vec2 flat2(vec3 p, vec3 n) { vec3 a = abs(n); return a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy; }
vec3 wooden(vec3 c, vec2 uv, float id, float px, vec3 obj, vec3 on) {
	vec3 a = abs(on); float al, ac, end; // along the grain, across it, and whether this is where it was sawn off
	if (uv.x < 0.25) { al = obj.x; ac = a.y > a.z ? obj.z : obj.y; end = a.x; } else if (uv.x < 0.75) { al = obj.y; ac = a.x > a.z ? obj.z : obj.x; end = a.y; } else { al = obj.z; ac = a.x > a.y ? obj.y : obj.x; end = a.z; }
	float w = uv.y * 0.5, e = id, seam = 0.0;
	if (w > 0.01) { float b = ac / w, i = floor(b), f = fract(b), h = hash(vec3(i, id, 3.0)); seam = smoothstep(max(0.0035, px * 1.5), max(0.0012, px * 0.5), min(f, 1.0 - f) * w); c *= 0.9 + 0.17 * h; e += i * 3.0; al += h * 5.0; }
	ac += (noise(vec3(al * 1.7, ac * 3.0, e)) - 0.5) * 0.035;
	vec2 kc = vec2(0.62, max(w, 0.13)), ki = floor(vec2(al, ac) / kc); float kh = hash(vec3(ki, e)); vec2 kd = vec2(al, ac) - (ki + vec2(0.3 + 0.4 * kh, 0.35 + 0.3 * fract(kh * 7.0))) * kc; float knot = length(kd * vec2(0.55, 1.0)); if (kh > 0.8) ac += 0.012 * exp(-knot * knot * 1800.0) * sign(kd.y);
	float near = 1.0 - smoothstep(0.003, 0.012, px), one = noise(vec3(al * 1.5, ac * 36.0, e)), two = noise(vec3(al * 4.0, ac * 120.0, e + 9.0));
	c *= 1.0 - (0.2 * smoothstep(0.5, 0.64, one) + 0.09 * smoothstep(0.55, 0.7, two)) * near; if (kh > 0.8) c *= 1.0 - near * (0.5 * smoothstep(0.015, 0.009, knot) + 0.16 * smoothstep(0.004, 0.0, abs(knot - 0.021)));
	if (end > 0.75) c *= 0.82; return c * (1.0 - 0.62 * seam);
}
vec3 woven(vec3 c, vec2 uv, vec2 q, float id, float px) {
	float k = floor(uv.x * 5.0 + 0.5), near = 1.0 - smoothstep(0.002, 0.006, px); vec3 b = uv.y < 0.25 ? vec3(0.87, 0.81, 0.67) : uv.y < 0.75 ? c * 0.55 : vec3(0.83, 0.47, 0.24);
	if (k == 1.0) { float f = fract(q.x / 0.085); c = mix(c, b, step(0.16, f) * step(f, 0.34) * 0.8 + step(0.44, f) * step(f, 0.48) * 0.8 + step(0.02, f) * step(f, 0.06) * 0.8); }
	else if (k == 2.0) { vec2 f = fract(q / 0.13), w = step(vec2(0.1), f) * step(f, vec2(0.42)), t = step(vec2(0.66), f) * step(f, vec2(0.71)); c = mix(c, b, 0.3 * (w.x + w.y)); c = mix(c, c * 0.5, max(t.x, t.y) * 0.8); }
	else if (k == 3.0) { // patches, each cut from something else, with the stitches showing
		vec2 s = q / 0.17, i = floor(s), f = fract(s); float h = hash(vec3(i, 4.0)), h2 = hash(vec3(i, 9.0));
	c = h < 0.2 ? vec3(0.6, 0.3, 0.22) : h < 0.37 ? vec3(0.76, 0.58, 0.28) : h < 0.54 ? vec3(0.31, 0.43, 0.37) : h < 0.7 ? vec3(0.3, 0.41, 0.5) : h < 0.86 ? vec3(0.83, 0.76, 0.61) : vec3(0.45, 0.31, 0.38);
	if (h2 < 0.3) { vec2 d = fract(s * 5.0) - 0.5; c = mix(c, vec3(0.88, 0.8, 0.64), step(length(d), 0.22) * 0.7); } else if (h2 < 0.55) c = mix(c, c * 0.62, step(0.5, fract((f.x + (h2 < 0.42 ? f.y : 0.0)) * 5.0))); else if (h2 < 0.7) { vec2 d = abs(f - 0.5); c = mix(c, vec3(0.86, 0.72, 0.5), step(d.x + d.y, 0.3) * 0.8); }
		vec2 e = min(f, 1.0 - f); float m = min(e.x, e.y); c *= 1.0 - 0.45 * smoothstep(0.035, 0.0, m); c = mix(c, vec3(0.92, 0.86, 0.72), step(abs(m - 0.07), 0.012) * step(0.45, fract((e.x < e.y ? f.y : f.x) * 9.0)) * near * 0.8);
	}
	else if (k == 4.0) { vec2 s = q / vec2(0.026, 0.02); float x = abs(fract(s.x) - 0.5), r = fract(s.y + x * 1.1); c *= 1.0 - near * (0.3 * smoothstep(0.32, 0.12, r) + 0.2 * smoothstep(0.42, 0.5, x)); }
	if (k != 4.0) c *= 1.0 + (noise(vec3(q.x * 420.0, q.y * 60.0, id)) + noise(vec3(q.x * 60.0, q.y * 420.0, id + 5.0)) - 1.0) * 0.2 * near;
	return c;
}
vec3 rugged(vec2 uv, vec3 c, float px) { // wool, knotted by hand: a border of teeth, and stars down the middle
	vec2 S = vec2(0.84, 2.14), p = uv * S, e = min(p, S - p); float m = min(e.x, e.y), al = e.x < e.y ? p.y : p.x; vec3 cream = vec3(0.86, 0.79, 0.64), blue = vec3(0.2, 0.29, 0.37), gold = vec3(0.75, 0.55, 0.26);
	p = floor(p / 0.01) * 0.01 + 0.005; // knots
	float x = abs(p.x - 0.42), y = abs(fract(p.y / 0.428) - 0.5) * 0.428, d = x + y * 1.15; vec3 o = c;
	o = mix(o, blue, step(d, 0.24)); o = mix(o, cream, step(d, 0.2)); o = mix(o, c * 0.8, step(d, 0.175)); o = mix(o, gold, step(d, 0.11)); o = mix(o, blue, step(d, 0.06)); o = mix(o, cream, step(max(x, y), 0.012));
	{ float a = abs(p.x - 0.42) - 0.235, b = abs(fract(p.y / 0.428 + 0.5) - 0.5) * 0.428; o = mix(o, gold, step(abs(a) + b, 0.045)); o = mix(o, blue, step(abs(a) + b, 0.02)); }
	if (m < 0.115) { o = blue; float t = abs(fract(al / 0.07) - 0.5) * 0.07; if (m > 0.035 && m < 0.1) o = mix(blue, cream, step((m - 0.035) * 0.55, t)); } if (abs(m - 0.118) < 0.008 || abs(m - 0.03) < 0.007) o = gold; if (m < 0.014) o = c * 0.7;
	return o * (0.9 + 0.2 * noise(vec3(uv * S * 130.0, 2.0)) * (1.0 - smoothstep(0.003, 0.012, px)));
}
#endif

void fragment() {
	vec4 pic = texture(atlas, vec2(v_uv.x, 1.0 - v_uv.y)), crisp = texture(atlas, vec2(v_uv.x, 1.0 - v_uv.y), -2.5); // before any branch
	bool filled = false;
#ifdef FIGURE
	// seen with his own eyes: the head round the camera is gone, and where one would look into the hollow suit it is filled up
	filled = who.z > 0.5 && !FRONT_FACING; if (who.z > 0.5 && (v_mine > 0.5 || (v_obj.y > 0.9 && abs(v_obj.x) < 0.27))) discard;
#endif
	int m = v_more.x; vec3 n = normalize(v_nor), d = eye - v_pos; float gDist = length(d); vec3 v = d / gDist;
	vec3 bends = fwidth(v_nor); float round_ = step(1e-4, bends.x + bends.y + bends.z); // a bulb is round and gets a highlight, a lit panel does not
	if (!FRONT_FACING) n = -n;
	vec3 c = v_col.rgb, glow = vec3(0.0); float ao = v_col.a, g = streak(v_obj, float(v_more.y), gDist, 0.0, 1.0, who.x), px = gDist * pix;
	float line = 1.0 - smoothstep(who.y, who.y * 5.0, gDist * (v_more.w == 1 ? 2.2 : 1.0)); if (who.x < 3.0) line = min(line, mix(1.0, 0.3, smoothstep(0.009, 0.018, px))); else if (who.x < 16.0) line = min(line, mix(1.0, v_more.w == 1 ? 0.0 : 0.3, smoothstep(0.018, 0.05, px))); else line = min(line, v_more.w == 1 ? 1.0 - smoothstep(0.025, 0.09, px) : mix(1.0, 0.34, smoothstep(0.08, 0.26, px)));
	if (m == DECAL) { if (pic.a < 0.5) discard; c = pic.rgb * mix(vec3(1.0), v_col.rgb, 0.4); }
	if (m == HULL) {
		// long strakes of plate, as on a ship: seams that run right along it, joints that never line up, and here and there a sheet that was replaced
		vec3 a = abs(v_on); vec2 q = a.y > a.x && a.y > a.z ? v_obj.xz : a.x > a.z ? v_obj.zy : v_obj.xy;
		vec2 s = vec2(9.0, 2.4) * clamp(who.x / 60.0, 0.45, 1.5); float row = floor(q.y / s.y); q.x += hash(vec3(row, 7.0, 3.0)) * s.x; vec2 e = floor(q / s), f = (fract(q / s) - 0.5) * s;
		float tint = hash(vec3(e, float(v_more.y))), sx = s.x * 0.5 - abs(f.x), sy = s.y * 0.5 - abs(f.y), seam = min(sx, sy), fade = 1.0 - smoothstep(0.2, 0.7, px), w0 = max(0.022, px * 0.8);
		float calm = 1.0 - 0.85 * smoothstep(0.12, 0.35, px); c *= 1.0 + (tint - 0.5) * 0.07 * calm; if (tint > 0.93) c *= mix(1.0, 0.84, calm);
		c = mix(c, c * 0.6, max(smoothstep(w0, 0.0, sy) * 0.6, smoothstep(w0, 0.0, sx) * 0.4) * fade);
		// and close to, what a person sees of it: sheets of 3 by 1.5 m
		{ vec2 t = vec2(3.0, 1.5); float r2 = floor(q.y / t.y); vec2 p2 = vec2(q.x + mod(r2, 2.0) * 1.3, q.y), f2 = (fract(p2 / t) - 0.5) * t; float s2 = min(t.x * 0.5 - abs(f2.x), t.y * 0.5 - abs(f2.y)), near = 1.0 - smoothstep(0.02, 0.07, px); c *= 1.0 + (hash(vec3(floor(p2 / t), 5.0)) - 0.5) * 0.08 * near; c = mix(c, c * 0.62, smoothstep(max(0.018, px), 0.0, s2) * near * 0.8);
			vec2 r3 = abs(fract(f2 / 0.3) - 0.5) * 0.3; c = mix(c, c * 0.68, step(length(r3), 0.03) * step(s2, 0.16) * step(0.05, s2) * (1.0 - smoothstep(0.006, 0.02, px))); }
		// what winters have left on something this size: long dark runs, and pale salt where the wind comes from
		{ float big = clamp(who.x / 100.0, 0.0, 1.0), z = clamp(who.x, 30.0, 400.0), runs = noise(vec3(q.x / z * 46.0, q.y / z * 2.4, 3.0)) * 0.65 + noise(vec3(q.x / z * 150.0, q.y / z * 5.0, 7.0)) * 0.35, wash = fbm(v_obj / z * 9.0);
			// hatches a person fits through, and the lamps over them
			vec2 hc = vec2(9.0, 6.5), hq = q + vec2(0.0, hash(vec3(floor(q.x / hc.x), 2.0, 9.0)) * 3.0), hi = floor(hq / hc), hf = (fract(hq / hc) - 0.5) * hc; float hh = hash(vec3(hi, float(v_more.y) + 3.0)) , here = step(0.86, hh) * step(0.6, big) * step(a.y, 0.75), door = step(abs(hf.x), 0.55) * step(abs(hf.y), 1.0);
			c = mix(c, c * 0.42, here * door * (1.0 - smoothstep(0.2, 0.7, px))); float lamp_ = here * step(0.93, hh) * smoothstep(max(0.22, px * 1.1), max(0.1, px * 0.4), length(hf - vec2(0.0, 1.5))) * (1.0 - smoothstep(0.5, 1.6, px)); glow += vec3(1.0, 0.68, 0.3) * lamp_ * 1.6;
			c *= 1.0 - big * (smoothstep(0.52, 0.7, runs) * 0.3 + smoothstep(0.45, 0.62, wash) * 0.2); c = mix(c, vec3(0.62, 0.64, 0.66), big * smoothstep(0.62, 0.7, wash) * 0.16); }
		vec2 rv = abs(fract(f / 0.25) - 0.5) * 0.25; if (px < 0.02) c = mix(c, c * 0.7, step(length(rv), 0.022) * step(seam, 0.2) * step(0.07, seam));
		float run = a.y > 0.7 ? 0.0 : noise(vec3(q.x * 2.3, q.y * 0.22, float(v_more.y))) * smoothstep(-1.0, 0.95, f.y); c = mix(c, dirt.rgb, smoothstep(0.52, 0.72, run) * dirt.a);
		g = mix(g, noise(vec3(v_obj * 0.35)), 0.5);
	}
	if (m == LIT) { // cabins: some with the light on
		float w = crisp.r * step(0.4, crisp.a), on = step(0.5, crisp.g / max(crisp.r, 0.01)) * w; if (w < 0.3) discard; // sharper than it should be, or the windows melt away in the distance
		c = mix(vec3(0.07, 0.1, 0.24), vec3(1.0, 0.8, 0.36), on); c *= 1.0 - 0.6 * crisp.b * on; glow = vec3(1.0, 0.62, 0.22) * on * 0.75 * (1.0 - 0.7 * crisp.b); ao = 1.0;
	}
#ifdef INDOOR
	if (m == WOOD) c = wooden(c, v_uv, float(v_more.y), px, v_obj, v_on);
	if (m == WEAVE) c = woven(c, v_uv, flat2(v_obj, v_on), float(v_more.y), px);
	if (m == RUG) c = rugged(v_uv, c, px);
	if (m == EMBER) {
		if (v_col.b > 0.9) { // a flame: a picture that stands on the logs. It licks upwards and never flashes
			vec2 u = v_uv; float f = fbm(vec3((u.x - 0.5) * 3.2 + float(v_more.y), u.y * 2.0 - now * 1.15, now * 0.25)), k = 1.12 - abs(u.x - 0.5) * 2.1 - u.y * (1.75 - fire * 0.75) + (f - 0.5) * 1.5; if (k < 0.2) discard;
			c = mix(vec3(0.93, 0.33, 0.1), vec3(1.0, 0.72, 0.25), smoothstep(0.38, 0.46, k)); c = mix(c, vec3(1.0, 0.95, 0.68), smoothstep(0.72, 0.8, k)); glow = c * 0.7; line = 0.0;
		} else { // the pane of the stove: soot in its corners
			vec2 u = abs(v_uv - 0.5) * 2.0; float k = max(u.x, u.y) + (noise(vec3(v_uv * 7.0, 2.0)) - 0.5) * 0.5; if (k < 0.86) discard; c = mix(vec3(0.1, 0.07, 0.06), vec3(0.5, 0.2, 0.08), fire * smoothstep(1.2, 0.8, k)); line = 0.0;
		}
	}
#endif

	v_c = c; v_glow = glow; v_ink = vec4(g, filled ? 1.0 : 0.0, ao, round_);
#ifdef INDOOR
	{ vec3 q = (room_m * vec4(v_pos, 1.0)).xyz; float in_ = roomy(q); line = mix(line, min(line, v_more.w == 1 ? 0.34 : 0.67), in_); }
#endif
	if (m == PANE) line *= 0.6; if (filled) line = 0.0;
	ALBEDO = vec3(1.0); SPECULAR = 0.0; METALLIC = 0.0; ROUGHNESS = tag(float(v_more.y), line); NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
}

void light() {
	if (LIGHT_IS_DIRECTIONAL) {
		vec3 n = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz), c = v_c, glow = v_glow, v = normalize(eye - v_pos); int m = v_more.x; float g = v_ink.x, ao = v_ink.z, gDist = length(eye - v_pos), id = float(v_more.y), tall = who.x;
		bool skin = m == SKIN || m == HAIR || m == EYE || m == LINING;
		float s = ATTENUATION * (1.0 - 0.8 * overcast(v_pos)), l = dot(n, sun_to) * 0.9 + 0.1; if (skin) s = max(s, 0.62);
		float t = min(l, s * 1.5 - 0.32) + (ao - 0.75) * 0.75 + (fbm(v_obj * 17.0 * pow(1.4 / max(tall, 1.4), 0.75)) - 0.5) * 0.3 + (g - 0.5) * 0.16;
		t -= air_how.w * 0.25;
		vec4 w = lamps(v_pos, n); float pool = smoothstep(0.1, 0.16, w.a + (g - 0.5) * 0.1); t += pool * 0.3;
		vec3 up = v_nor / max(length(v_nor), 0.01);
		if (dust.a > 0.0 && m != LIGHT && m != LIT && m != DECAL) { // snow, dust or moss on whatever looks up. It lies on the machine, so it goes where the machine goes: v_obj, never v_pos
			float k = up.y + (noise(v_obj * 0.9 + id) - 0.5) * 0.7 + (noise(v_obj * 5.0) - 0.5) * 0.3; k = smoothstep(1.32 - dust.a * 0.6, 1.37 - dust.a * 0.6, k) * step(0.35, ao); c = mix(c, dust.rgb, k);
		}
		vec3 o = pen(c, t, g); float one = smoothstep(0.17, 0.12, t);
		o *= 1.0 - smoothstep(0.55, 0.62, g) * 0.045;
		if (pool > 0.0) o = mix(o, o * 0.7 + w.rgb / max(w.a, 0.001) * 0.42, pool * 0.45);
		float miss = smoothstep(0.735, 0.76, streak(v_obj, id, gDist, 0.7, 0.8, tall)) * smoothstep(0.45, 0.75, l) * (1.0 - one) * (skin || m == LIT || m == LINK || m == BARK || m == LEAF ? 0.0 : m == HULL ? 0.35 : 1.0);
		o = mix(o, vec3(0.99), miss * 0.8 * (1.0 - air_how.w * 0.6));
		if (m == SKIN || m == HAIR || m == LEATHER) o = mix(o, vec3(0.03, 0.04, 0.12), smoothstep(-0.16, -0.36, v_bend) * 0.92);
		if (m == SKIN || m == HAIR) o = mix(o, vec3(0.47, 0.72, 0.98), smoothstep(0.1, 0.3, v_bend) * smoothstep(0.35, 0.6, l) * 0.55);
#ifdef INDOOR
		{ vec3 q = (room_m * vec4(v_pos, 1.0)).xyz; float in_ = roomy(q); if (in_ > 0.0) o = mix(o, roomLight(c, q, normalize(mat3(room_m) * n), ao, g, step(0.45, s) * smoothstep(0.1, 0.3, l)), in_); if (m == EMBER) o = c; }
#endif
		if (m == EYE) o = mix(vec3(0.9, 0.95, 1.0), vec3(0.02, 0.03, 0.1), pupil(v_on, 0.42));
		if (m == PANE) { // the sky in dark glass, with two strokes of paper
			vec3 r = reflect(-v, n); float a = dot(v_obj, vec3(0.62, 0.7, 0.62)) / clamp(tall * 0.09, 0.35, 3.0), k = abs(fract(a) - 0.5);
			o = mix(vec3(0.05, 0.09, 0.3), mix(air_haze, air_top, 0.55) * vec3(0.55, 0.7, 0.95), smoothstep(-0.1, 0.9, r.y) * 0.75); o = mix(o, vec3(0.9, 0.97, 1.0), smoothstep(0.1, 0.07, k) * 0.7 * smoothstep(-0.4, 0.3, l));
		}
		if (m == LIT) o = c;
		if (m == LIGHT) { float b = v_col.g < 0.4 && v_col.r > 0.9 ? smoothstep(-0.2, 0.3, sin(now * 3.0)) : 1.0; o = mix(c, vec3(1.0), smoothstep(0.72, 0.8, dot(n, normalize(sun_to + v * 0.6))) * 0.9 * v_ink.w); glow = c * 0.75 * b; o *= 0.55 + 0.45 * b; }
		if (v_ink.y > 0.5) { o = vec3(0.045, 0.045, 0.06); glow = vec3(0.0); }
		DIFFUSE_LIGHT += far_off(o, glow, v_pos);
	}
}
