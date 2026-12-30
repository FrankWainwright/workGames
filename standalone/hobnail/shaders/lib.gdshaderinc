// What every shader shares: the air, the clouds, the dice, and how marker ink lies on something.
//
// Colours are worked out the way they are seen (sRGB) all the way to the end, as in the browser game, and lin() turns the finished colour
// into what Godot wants. So a material does everything itself: it gives Godot white, and in light() it lays down the whole of its colour
// at once. The only lamp Godot knows of is the sun, for its shadows (ATTENUATION); all other lamps are lamp_at and lamp_col.
global uniform vec3 eye;
global uniform vec3 sun_to;   // the way to the sun
global uniform vec3 air_top;  // the sky above, half way up, and at the horizon; the light round the sun
global uniform vec3 air_mid;
global uniform vec3 air_haze;
global uniform vec3 air_glow;
global uniform vec3 air_dim;  // what shade does to a colour, one step and two
global uniform vec3 air_deep;
global uniform vec3 air_cloud;
global uniform vec4 air_how;  // how thick the air is, how high it reaches, its floor, how much of it is the cave's
global uniform vec4 deck_how; // the clouds: where they begin and end, how thick, how much of the sky they cover
global uniform vec4 gale;     // which way the wind goes, how much it carries along the ground, how much of a storm is here
global uniform vec2 wet;      // how wet the ground is, how far the wind has come
global uniform float now;
global uniform float pix;     // how wide a pixel is one metre away
global uniform float night;   // northern lights
global uniform float dusk;
uniform sampler3D dice : filter_linear, repeat_enable;

float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
// dice on the corners of a grid of 64, mixed in between by the graphics chip
float noise(vec3 x) { vec3 i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return textureLod(dice, fract(i / 64.0) + (f + 0.5) / 64.0, 0.0).r; }
float fbm(vec3 p) { return (noise(p) * 0.5 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.15) / 0.92; }
vec3 lin(vec3 c) { return mix(pow((max(c, vec3(0.0)) + 0.055) / 1.055, vec3(2.4)), max(c, vec3(0.0)) / 12.92, vec3(lessThan(c, vec3(0.04045)))); }

// what to add to the picture so that it gets lighter by c as one sees it; behind it is about as light as the air
vec3 over(vec3 c) { vec3 b = air_haze * 0.7; return lin(b + c) - lin(b); }

// air: thick below, thin above, worked out along the whole line of sight
float air(vec3 p) {
	vec3 d = p - eye; float L = length(d), a = (eye.y - air_how.z) / air_how.y, b = d.y / air_how.y;
	float low = exp(-clamp(a, -2.0, 30.0)) * (abs(b) < 0.001 ? 1.0 : (1.0 - exp(-clamp(b, -30.0, 30.0))) / b);
	return 1.0 - exp(-L * air_how.x * min(low, 4.0));
}
// how much of p is lost in the deck of clouds, and how light the cloud is there. Worked out from where the line of sight goes through the
// middle of the deck, so legs that go up into it fade out, and from above it is a floor
vec2 deck(vec3 p) {
	if (deck_how.w <= 0.0) return vec2(0.0);
	vec3 d = p - eye; float L = length(d), lo = min(p.y, eye.y), hi = max(p.y, eye.y), through = max(min(hi, deck_how.y) - max(lo, deck_how.x), 0.0); if (through <= 0.0) return vec2(0.0);
	float m = clamp((deck_how.x + deck_how.y) * 0.5, lo, hi); vec2 q = (eye.xz + d.xz * (m - eye.y) / (abs(d.y) < 0.01 ? 0.01 : d.y)) + vec2(now * 3.0, now);
	float far = L * abs(m - eye.y) / max(abs(d.y), 0.01), near = smoothstep(9000.0, 2500.0, far), n = noise(vec3(q * 0.0011, 1.0)) * 0.6 + noise(vec3(q * 0.0031, 4.0)) * 0.28 + noise(vec3(q * 0.0102, 8.0)) * 0.12;
	float some = smoothstep(1.0 - deck_how.w - 0.10, 1.0 - deck_how.w + 0.12, n); some = mix(deck_how.w, some, near);
	return vec2((1.0 - exp(-through * L / max(hi - lo, 0.01) * deck_how.z)) * some, mix(0.5, smoothstep(0.35, 0.66, noise(vec3(q * 0.0024 + 31.0, 2.0)) * 0.65 + noise(vec3(q * 0.009, 6.0)) * 0.35), near));
}
vec3 cloud_colour(vec3 way, float k) { float above = step(deck_how.y, eye.y), s = max(dot(way, sun_to), 0.0); vec3 c = mix(air_cloud * mix(0.9, 1.03, k), mix(air_cloud * 0.9, vec3(1.0), 0.35 + 0.5 * k), above); return mix(c, air_glow, s * s * s * 0.45); }
vec3 air_colour(vec3 way) { float s = max(dot(way, sun_to), 0.0); return mix(air_haze, air_glow, s * s * s * 0.75 + s * 0.08); }
