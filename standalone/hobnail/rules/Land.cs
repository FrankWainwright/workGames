// The shape of the planet: 16 by 16 km, x to the east and z to the south, the sea at 0. The heights are made by
// dev/art/hobnail-land.cjs on a grid of 20 m; what lies between two points of it is added here, with the same sums as land.js.
//
//   Land.At(x, z)       how high the ground is, also under water      Land.Foot(x, z, d)  what one stands on who floats in more than d
//   Land.Wave(x, z, t)  how high the water stands there                Land.Wet(x, z)      how deep the water is there
//   Land.Road(x, z)     how far the middle of the nearest road is, up to 80 m; to its left it is negative
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text.Json;
using static Hobnail.Rules.Maths;

namespace Hobnail.Rules;

public sealed record Town(string Id, string Name, string About, double X, double Z, double R, double Y);
public sealed record Thing(string Is, string Town, double X, double Y, double Z, double Yaw);

/** A way through points, [x, z, how far along]: At(u) says where one is u metres along it. */
public sealed class Way
{
    public string Id = ""; public double[][] P = []; public double L;
    double YawAt(int i) { var a = P[Math.Max(0, i - 1)]; var b = P[Math.Min(P.Length - 1, i + 1)]; return Math.Atan2(b[0] - a[0], b[1] - a[1]); }
    public (double X, double Z, double Yaw) At(double u)
    {
        u = Within(u, 0, L); int lo = 0, hi = P.Length - 2; while (lo < hi) { var m = (lo + hi + 1) >> 1; if (P[m][2] <= u) lo = m; else hi = m - 1; }
        var a = P[lo]; var b = P[lo + 1]; var s = b[2] - a[2]; double k = (u - a[2]) / (s == 0 ? 1 : s), y0 = YawAt(lo), d = YawAt(lo + 1) - y0; return (Mix(a[0], b[0], k), Mix(a[1], b[1], k), y0 + Wrap(d) * k);
    }
    /** A smooth open way through some knots. */
    public static Way Through(string id, double[][] knots)
    {
        var n = knots.Length; var P = new List<double[]>(); double[] K(int i) => i < 0 ? [2 * knots[0][0] - knots[1][0], 2 * knots[0][1] - knots[1][1]] : i >= n ? [2 * knots[n - 1][0] - knots[n - 2][0], 2 * knots[n - 1][1] - knots[n - 2][1]] : knots[i];
        for (var i = 0; i < n - 1; i++) { double[] a = K(i - 1), b = K(i), c = K(i + 1), d = K(i + 2); var S = (int)Math.Ceiling(Hypot(c[0] - b[0], c[1] - b[1]) / 8); for (var k = 0; k < S; k++) { var t = (double)k / S; double Q(int j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); P.Add([Q(0), Q(1), 0]); } }
        P.Add([knots[n - 1][0], knots[n - 1][1], 0]); double L = 0; for (var i = 1; i < P.Count; i++) P[i][2] = L += Hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return new Way { Id = id, P = P.ToArray(), L = L };
    }
}

public static class Land
{
    public const double Size = 16000, Half = Size / 2, Grid = 20;
    public static (double X, double Z, double R) Hole; public static Town[] Towns = []; public static Way[] Ways = []; public static Thing[] Things = []; public static double[][] Yards = []; public static JsonElement World; public static readonly Dictionary<string, double[][]> Grows = new();
    static int N, M; static float[] high = []; static byte[] kinds = [], made = [];

    // ------------------------------------------------------------ noise: one table, whole numbers, the same everywhere
    static readonly float[] T = new float[65536];
    static Land() { var s = 1234567u; for (var i = 0; i < 65536; i++) { s = unchecked(s * 1664525u + 1013904223u); T[i] = (s >> 8) / 16777216f; } }
    static double Cell(int x, int z) => T[unchecked(x * 73 + z * 19417) & 65535];
    public static double Noise(double x, double z)
    {
        double fx = Math.Floor(x), fz = Math.Floor(z), f = x - fx, g = z - fz; int i = (int)fx, j = (int)fz; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
        double a = Cell(i, j), b = Cell(i + 1, j), c = Cell(i, j + 1), d = Cell(i + 1, j + 1); return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
    }
    public static double Fbm(double x, double z, int n = 4) { double a = 0.5, s = 0, t = 0; for (var i = 0; i < n; i++) { s += Noise(x, z) * a; t += a; a *= 0.5; var q = x * 1.62 - z * 1.18; z = x * 1.18 + z * 1.62 + 17.3; x = q; } return s / t; }
    public static double Ridge(double x, double z, int n = 4) { double a = 0.5, s = 0, t = 0; for (var i = 0; i < n; i++) { var r = 1 - Math.Abs(Noise(x, z) * 2 - 1); s += r * r * a; t += a; a *= 0.5; var q = x * 1.62 - z * 1.18; z = x * 1.18 + z * 1.62 + 9.1; x = q; } return s / t; }

    // ------------------------------------------------------------ unpacking
    public static void Load(byte[] land, byte[] world)
    {
        N = BitConverter.ToInt32(land, 0); M = N / BitConverter.ToInt32(land, 4); byte[] b; using (var z = new DeflateStream(new MemoryStream(land, 8, land.Length - 8), CompressionMode.Decompress)) using (var o = new MemoryStream()) { z.CopyTo(o); b = o.ToArray(); }
        var n = N * N; var q = new int[n]; high = new float[n];
        for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) { int o = j * N + i, z = b[o] * 256 + b[n + o], e = (int)((uint)z >> 1) ^ -(z & 1), l = i > 0 ? q[o - 1] : 0, u = j > 0 ? q[o - N] : 0; q[o] = e + l + u - (i > 0 && j > 0 ? q[o - N - 1] : 0); high[o] = (float)(q[o] / 10.0); }
        kinds = b.AsSpan(2 * n, M * M * 7).ToArray(); made = b.AsSpan(2 * n + M * M * 7).ToArray();
        World = JsonDocument.Parse(world).RootElement; var W = World; double D(JsonElement e, string k) => e.GetProperty(k).GetDouble(); string S(JsonElement e, string k) => e.TryGetProperty(k, out var v) ? v.GetString() ?? "" : ""; double[] Row(JsonElement e) => e.EnumerateArray().Select(v => v.ValueKind == JsonValueKind.Number ? v.GetDouble() : 0).ToArray();
        Hole = (D(W.GetProperty("hole"), "x"), D(W.GetProperty("hole"), "z"), D(W.GetProperty("hole"), "r")); Towns = W.GetProperty("towns").EnumerateArray().Select(t => new Town(S(t, "id"), S(t, "name"), S(t, "about"), D(t, "x"), D(t, "z"), D(t, "r"), D(t, "y"))).ToArray();
        Ways = W.GetProperty("roads").EnumerateArray().Select(r => Way.Through(S(r, "id"), r.GetProperty("way").EnumerateArray().Select(Row).ToArray())).ToArray(); Things = W.GetProperty("things").EnumerateArray().Select(t => new Thing(S(t, "is"), S(t, "town"), D(t, "x"), D(t, "y"), D(t, "z"), D(t, "yaw"))).ToArray();
        Yards = W.GetProperty("yards").EnumerateArray().Select(Row).ToArray(); foreach (var g in W.GetProperty("grows").EnumerateObject()) Grows[g.Name] = g.Value.EnumerateArray().Select(Row).ToArray(); Lay();
    }
    public static double[][] Knots(string trod) => World.GetProperty("trods").GetProperty(trod).EnumerateArray().Select(k => k.EnumerateArray().Select(v => v.GetDouble()).ToArray()).ToArray();

    /** Smooth between the points of the grid (Catmull and Rom). */
    public static double Plain(double x, double z)
    {
        double u = Within((x + Half) / Grid - 0.5, 1, N - 2.001), v = Within((z + Half) / Grid - 0.5, 1, N - 2.001); int i = (int)u, j = (int)v; double f = u - i, g = v - j;
        double a0 = f * (-0.5 + f * (1 - 0.5 * f)), a1 = 1 + f * f * (-2.5 + 1.5 * f), a2 = f * (0.5 + f * (2 - 1.5 * f)), a3 = f * f * (-0.5 + 0.5 * f), b0 = g * (-0.5 + g * (1 - 0.5 * g)), b1 = 1 + g * g * (-2.5 + 1.5 * g), b2 = g * (0.5 + g * (2 - 1.5 * g)), b3 = g * g * (-0.5 + 0.5 * g);
        var o = (j - 1) * N + i; var H = high; double R(int k) => a0 * H[k - 1] + a1 * H[k] + a2 * H[k + 1] + a3 * H[k + 2]; return b0 * R(o) + b1 * R(o + N) + b2 * R(o + 2 * N) + b3 * R(o + 3 * N);
    }
    /** How much of each country is here, together 1: snow, ice, canyon, forest, heath, cinder, pit. */
    public static void Kinds(double x, double z, Span<double> w)
    {
        double g = Size / M, u = Within((x + Half) / g - 0.5, 0, M - 1.001), v = Within((z + Half) / g - 0.5, 0, M - 1.001); int i = (int)u, j = (int)v; double f = u - i, h = v - j, a = (1 - f) * (1 - h), b = f * (1 - h), c = (1 - f) * h, d = f * h, t = 0; var q = j * M + i;
        for (var k = 0; k < 7; k++, q += M * M) t += w[k] = kinds[q] * a + kinds[q + 1] * b + kinds[q + M] * c + kinds[q + M + 1] * d; if (t == 0) t = 1; for (var k = 0; k < 7; k++) w[k] /= t;
    }
    /** 0: as nature left it, 1: levelled, by people or by the feet of giants. */
    public static double Calm(double x, double z)
    {
        double u = Within((x + Half) / Grid - 0.5, 0, N - 1.001), v = Within((z + Half) / Grid - 0.5, 0, N - 1.001); int i = (int)u, j = (int)v, o = j * N + i; double f = u - i, g = v - j; return Mix(Mix(made[o], made[o + 1], f), Mix(made[o + N], made[o + N + 1], f), g) / 240;
    }
    static double Fine(int kind, double x, double z) => kind switch
    {
        0 => (Noise(x / 210 + z / 900, z / 90) - 0.5) * 7 + (Noise(x / 37, z / 21) - 0.5) * 0.9, // snow: dunes
        1 => Step(0.93, 0.995, Ridge(x / 520, z / 520, 2)) * (2 + 4 * Noise(x / 9, z / 9)) + (Noise(x / 60, z / 60) - 0.5) * 0.3, // ice: where two sheets have met
        2 => (Noise(x / 14, z / 14) - 0.5) * 1.6 + (Noise(x / 52, z / 52) - 0.5) * 3,
        3 => (Noise(x / 46, z / 46) - 0.5) * 6 + (Noise(x / 11, z / 11) - 0.5) * 0.9,
        4 => (Noise(x / 70, z / 70) - 0.5) * 4 + (Noise(x / 9, z / 9) - 0.5) * 0.7 + Step(0.62, 0.8, Noise(x / 23 + 5, z / 23)) * 1.1, // heath: tussocks and knolls
        5 => (Ridge(x / 90, z / 90, 3) - 0.4) * 9 + (Noise(x / 8, z / 8) - 0.5) * 0.9, // cinder: lava that has set in folds
        _ => (Noise(x / 60, z / 60) - 0.5) * 5 + (Noise(x / 12, z / 12) - 0.5) * 0.9,
    };
    public static double At(double x, double z)
    {
        double h = Plain(x, z), k = 1 - Calm(x, z), s = 0; if (k < 0.02) return h; Span<double> w = stackalloc double[7]; Kinds(x, z, w);
        for (var i = 0; i < 7; i++) if (w[i] > 0.01) s += w[i] * Fine(i, x, z); return h + s * k * (h < 6 && h > 0 ? 0.25 + h * 0.125 : 1); // a beach is smooth
    }
    /** How high the water stands here at time t: the same sums as in the shader of the water. */
    public static double Wave(double x, double z, double t) => Math.Sin(x * 0.052 + z * 0.031 + t * 0.77) * 0.22 + Math.Sin(x * -0.071 + z * 0.104 + t * 1.1) * 0.11 + Math.Sin(x * 0.31 + z * 0.12 + t * 1.8) * 0.035;
    public static double Time;
    static bool DryHole(double x, double z) => Hypot(x - Hole.X, z - Hole.Z) < Hole.R + 45;
    public static double Foot(double x, double z, double deep = 0.92) { var h = At(x, z); return h > 0 || DryHole(x, z) ? h : Math.Max(h, Wave(x, z, Time) - deep); }
    public static double Wet(double x, double z) { var h = Plain(x, z); return h > 1 || DryHole(x, z) ? 0 : Math.Max(0, Wave(x, z, Time) - At(x, z)); }
    /** Which way the ground faces. */
    public static V3 Lie(double x, double z, double e = 1) { double a = At(x + e, z) - At(x - e, z), b = At(x, z + e) - At(x, z - e), l = Hypot(a, 2 * e, b); return new(-a / l, 2 * e / l, -b / l); }
    /** Which way somebody's floor faces: water is level. */
    public static V3 Slope(double x, double z, double e = 0.6) => At(x, z) < Foot(x, z) - 0.001 ? new(0, 1, 0) : Lie(x, z, e);
    public static bool Under(double x, double z) => !DryHole(x, z);

    // ------------------------------------------------------------ roads
    const double Bucket = 100; static readonly Dictionary<long, List<double[]>> near = new();
    static void Lay() { near.Clear(); foreach (var w in Ways) for (var i = 0; i + 1 < w.P.Length; i++) { var a = w.P[i]; var b = w.P[i + 1]; double[] s = [a[0], a[1], b[0] - a[0], b[1] - a[1]]; for (var q = -1; q <= 1; q++) for (var p = -1; p <= 1; p++) { var id = ((long)Math.Floor(a[0] / Bucket) + p) * 4096 + (long)Math.Floor(a[1] / Bucket) + q; if (!near.TryGetValue(id, out var l)) near[id] = l = new(); l.Add(s); } } }
    public static double Road(double x, double z)
    {
        double d = 80, side = 1; if (!near.TryGetValue((long)Math.Floor(x / Bucket) * 4096 + (long)Math.Floor(z / Bucket), out var L)) return d;
        foreach (var r in L) { double u = r[2], v = r[3], k = Within(((x - r[0]) * u + (z - r[1]) * v) / (u * u + v * v), 0, 1), p = x - r[0] - u * k, q = z - r[1] - v * k, l = Hypot(p, q); if (l < d) { d = l; side = p * v - q * u < 0 ? -1 : 1; } } return d * side;
    }
    public static Town? TownAt(double x, double z, double more = 0) => Array.Find(Towns, t => Hypot(x - t.X, z - t.Z) < t.R + more);
}
