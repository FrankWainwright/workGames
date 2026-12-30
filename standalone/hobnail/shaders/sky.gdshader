shader_type sky;
#include "lib.gdshaderinc"
uniform vec3 moon_to = vec3(0.4184, 0.3985, -0.8169);

void sky() {
	vec3 d = EYEDIR; if (AT_CUBEMAP_PASS) { COLOR = lin(air_haze); } else {
	float y = d.y, st = noise(vec3(d.x * 3.0 + d.z * 5.0, y * 46.0, d.z * 3.0)) - 0.5;
	vec3 c = mix(air_mid, air_top, smoothstep(0.08, 0.62, y + st * 0.06));
	vec3 q = d * 210.0, f = fract(q) - 0.5; c = mix(c, vec3(1.0), step(0.9965, hash(floor(q))) * smoothstep(0.32, 0.1, length(f)) * smoothstep(0.35, 0.8, y) * 0.8);
	// the world this one goes round: bands, a ring, and half of it in its own night
	float md = dot(d, moon_to), R = 0.235; vec3 across = normalize(cross(moon_to, vec3(0.32, 1.0, 0.1))), high = cross(across, moon_to); vec2 m = vec2(dot(d, across), dot(d, high));
	float r = length(m); vec2 ring = vec2(m.x, m.y * 3.6); float rr = length(ring);
	if (md > 0.0) {
		float band = noise(vec3(m.y * 34.0 + m.x * m.x * 9.0, 2.0, 1.0)) + (noise(vec3(m.x * 14.0, m.y * 70.0, 5.0)) - 0.5) * 0.5;
		vec3 ball = mix(mix(vec3(0.93, 0.62, 0.55), vec3(0.98, 0.84, 0.7), smoothstep(0.35, 0.38, band)), vec3(0.72, 0.42, 0.58), smoothstep(0.66, 0.69, band));
		vec3 nn = vec3(m / R, sqrt(max(1.0 - r * r / (R * R), 0.0))); float li = dot(nn, normalize(vec3(dot(sun_to, across), dot(sun_to, high), -dot(sun_to, moon_to) * 0.6 + 0.25)));
		ball = mix(ball * vec3(0.42, 0.4, 0.66), ball, smoothstep(-0.02, 0.06, li + st * 0.12));
		float rm = (rr - 0.33) / 0.2, bars = 0.55 + 0.45 * step(0.35, noise(vec3(rr * 90.0, 3.0, 3.0))), on = step(0.0, rm) * step(rm, 1.0) * bars; bool front = m.y < 0.0;
		float inside = smoothstep(R, R - 0.0018, r); vec3 rc = mix(vec3(0.98, 0.88, 0.78), vec3(0.85, 0.6, 0.62), step(0.6, noise(vec3(rr * 60.0, 1.0, 9.0))));
		vec3 k = c; if (!front) k = mix(k, rc, on * 0.75); k = mix(k, ball, inside); if (front) k = mix(k, rc, on * 0.85);
		c = mix(c, k, 0.62 * smoothstep(-0.02, 0.2, y));
	}
	// long clouds, laid on with the side of a brush
	if (y > 0.015) {
		vec2 p = (eye.xz + d.xz * ((1900.0 - eye.y * 0.6) / y)) * 0.00028 + vec2(now * 0.0011, 0.0); float far = smoothstep(0.02, 0.12, y);
		float k = fbm(vec3(p.x + p.y * 0.3, p.y * 2.6, 2.0)) + (noise(vec3(p.x * 6.0, p.y * 24.0, 4.0)) - 0.5) * 0.14;
		float body = smoothstep(0.56, 0.575, k), lit = smoothstep(0.62, 0.635, k + (noise(vec3(p * 9.0, 7.0)) - 0.5) * 0.1); vec3 cc = mix(mix(air_mid, vec3(1.0), 0.5), mix(air_glow, vec3(1.0), 0.6), lit);
		c = mix(c, cc, body * 0.85 * far);
	}
	float sun = dot(d, sun_to); vec3 h = air_colour(d), glow = vec3(0.0);
	c = mix(c, h, exp(-max(y, 0.0) * 9.0)); if (y < 0.0) c = h;
	c = mix(c, air_glow, smoothstep(0.93, 1.0, sun) * 0.45 + smoothstep(0.99, 1.0, sun) * 0.3); if (sun > 0.99955) { c = vec3(1.0, 0.99, 0.93); glow = air_glow * 1.5; }
	c = mix(c, air_haze * 0.5, air_how.w);
	if (night > 0.01 && y > 0.03) { // northern lights: folded curtains, three deep, that wander
		vec2 p = d.xz / (y + 0.16); float lay = 0.0, top = 0.0;
		for (int i = 0; i < 3; i++) { float n = float(i), x = p.x * 0.8 + p.y * 0.35 + n * 1.7, fold = noise(vec3(x * 0.9, now * 0.02 + n * 5.0, n)) * 2.2 + noise(vec3(x * 2.7, now * 0.05, n + 4.0)) * 0.5, e = p.y - p.x * 0.3 - fold + 0.6 + n * 1.1, ray = 0.45 + 0.55 * noise(vec3(x * 13.0 + fold * 3.0, now * 0.11, n + 9.0)); float b = smoothstep(-0.05, 0.02, e) * smoothstep(0.85, 0.0, e) * ray; lay += b; top += b * smoothstep(0.1, 0.6, e); }
		c += (mix(vec3(0.16, 0.62, 0.46), vec3(0.42, 0.26, 0.62), clamp(top / max(lay, 0.01), 0.0, 1.0)) * lay) * night * smoothstep(0.03, 0.2, y) * 0.62;
	}
	{ vec2 k = deck(eye + d * 24000.0); c = mix(c, cloud_colour(d, k.y), k.x); glow *= 1.0 - k.x; }
	COLOR = lin(c + glow); }
}
