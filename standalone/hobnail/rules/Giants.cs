// The machines that go their own way. In the browser game each of them remembers where its feet are; here everything about them follows
// from the clock alone. Two players with the same clock see the same giant, and whoever joins after three hours needs to be told nothing.
//
//   var g = new Giant(model, Giant.All[0]);  g.At(t);      where it is, how it leans and where every foot stands at t seconds
//   g.Falls(a, b)                                          the feet that came down between a and b: for the ground to shake
//
// A foot that is down never moves (tested): step number n of leg k has one place, worked out from where the body will be half way
// through it. The body goes smoothly although the ground does not, because it follows the mean of a moment and not one moment.
using System;
using System.Collections.Generic;
using System.Linq;
using static System.Math;
using static Hobnail.Rules.Maths;

namespace Hobnail.Rules;

/** T: seconds for a step of every leg, Down: the share of it that a foot stands, Lift: metres, Drop: how far it crouches, Shift: metres the feet are ahead. */
public sealed record Gait(double T, double Down, double Lift, double Drop, double Bob, double Foot, double Shift, double Lean = 0.014);
public sealed record Way_(string Is, string Key, string Name, string Trod, double From, double Speed, double Ahead, double O, Gait? Gait, (double W, double L)? Lies = null);
public readonly record struct Footfall(V3 At, double When, int Leg);

/** A closed way through some knots, the same as loopOf in life.js. */
public sealed class Loop
{
    readonly double[][] p; public readonly double L;
    public Loop(double[][] knots)
    {
        var n = knots.Length; const int S = 48; p = new double[n * S][]; for (var i = 0; i < n; i++) for (var k = 0; k < S; k++) { double[] a = knots[(i + n - 1) % n], b = knots[i], c = knots[(i + 1) % n], d = knots[(i + 2) % n]; var t = (double)k / S; double Q(int j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); p[i * S + k] = [Q(0), Q(1), 0, 0]; }
        for (var i = 0; i < p.Length; i++) { var a = p[i]; var b = p[(i + 1) % p.Length]; var z = p[(i + p.Length - 1) % p.Length]; a[2] = L; a[3] = Atan2(b[0] - z[0], b[1] - z[1]); L += Hypot(b[0] - a[0], b[1] - a[1]); }
    }
    public static double[][] Ring(double x, double z, double rx, double rz) => Enumerable.Range(0, 10).Select(i => { var a = i / 10.0 * PI * 2; return new[] { x + Sin(a) * rx, z + Cos(a) * rz }; }).ToArray();
    public (double X, double Z, double Yaw) At(double u) { u = Mod(u, L); int lo = 0, hi = p.Length - 1; while (lo < hi) { var m = (lo + hi + 1) >> 1; if (p[m][2] <= u) lo = m; else hi = m - 1; } var a = p[lo]; var b = p[(lo + 1) % p.Length]; var s = (lo + 1 < p.Length ? b[2] : L) - a[2]; var k = (u - a[2]) / (s == 0 ? 1 : s); return (Mix(a[0], b[0], k), Mix(a[1], b[1], k), a[3] + Wrap(b[3] - a[3]) * k); }
}

public sealed class Giant : Body
{
    static readonly Gait Lamp = new(20, 0.74, 15, 3, 1.4, 8, 14); static readonly double[] Order = [0, 0.5, 0.75, 0.25];
    public static readonly Way_[] All = [
        new("cloudwader", "cloudwader", "Cloudwader", "cloudwader", 0, 6.4, 0, 0, new(26, 0.74, 62, 8, 4, 40, 12)),
        new("lamplighter", "lamplighter 1", "Lamplighter", "lamplighter1", 100, 3.6, 3, 0, Lamp), new("lamplighter", "lamplighter 2", "Lamplighter", "lamplighter2", 1700, 3.6, 11, 0.37, Lamp), new("lamplighter", "lamplighter 3", "Lamplighter", "lamplighter3", 1300, 3.6, 17, 0.71, Lamp), new("lamplighter", "lamplighter 4", "Lamplighter", "lamplighter4", 900, 3.6, 29, 0.2, Lamp),
        new("graveyard", "graveyard", "Graveyard Shift", "", 300, 0.7, 0, 0, null, (26, 56)),
    ];
    const double Tau = PI * 2; public readonly Way_ W; public readonly Loop Path; readonly Dictionary<(int, long), (V3 P, double Yaw)> kept = new(); readonly double mid; readonly V3[] foot; public double Short;

    public Giant(Model m, Way_ w) : base(m, w.Key)
    {
        W = w; if (w.Trod != "") Path = new Loop(Land.Knots(w.Trod)); else { var q = Land.World.GetProperty("mine"); Path = new Loop(Loop.Ring(q.GetProperty("x").GetDouble(), q.GetProperty("z").GetDouble(), 215, 215)); }
        foot = new V3[m.Legs.Length]; mid = foot.Length > 0 ? Rig.Legs.Average(l => l.Leg.Ankle.Z) : 0; if (foot.Length > 0) Rig.Flat = M4.One; At(0);
    }

    // ------------------------------------------------------------ feet
    double U(double t) => W.From + W.Speed * t;
    double Order_(int k) => k < 4 ? Order[k] : k / (double)foot.Length;
    static double Sole(double x, double z, double r) { double s = 0, t = -1e9; for (var i = 0; i < 6; i++) { var h = Land.At(x + Cos(i * 1.047) * r, z + Sin(i * 1.047) * r); s += h; if (h > t) t = h; } return s / 6 * 0.5 + t * 0.5; }
    /** Where leg k stands in its step number n. */
    (V3 P, double Yaw) Print(int k, long n)
    {
        if (kept.TryGetValue((k, n), out var was)) return was; if (kept.Count > 200) kept.Clear(); var g = W.Gait!; var at = (n - Order_(k) + g.Down / 2) * g.T - W.Ahead; var p = Path.At(U(at)); var l = Rig.Legs[k].Leg; double x = l.Ankle.X, z = l.Ankle.Z + g.Shift, a = Cos(p.Yaw), b = Sin(p.Yaw), px = p.X + x * a + z * b, pz = p.Z - x * b + z * a; return kept[(k, n)] = (new(px, Sole(px, pz, g.Foot), pz), p.Yaw);
    }
    /** Leg k at time t: where its foot is, how high above the line between its two places, and which way it points. */
    (V3 P, double Low, double Hop, double Yaw) Foot(int k, double t)
    {
        var g = W.Gait!; double c = (t + W.Ahead) / g.T + Order_(k), n = Floor(c), q = c - n; var a = Print(k, (long)n); if (q < g.Down) return (a.P, a.P.Y, 0, a.Yaw); var b = Print(k, (long)n + 1); double s = (q - g.Down) / (1 - g.Down), e = Soft((s - 0.08) / 0.84), hop = Pow(Sin(PI * Within(s * 1.02, 0, 1)), 0.8), low = Mix(a.P.Y, b.P.Y, e);
        return (new(Mix(a.P.X, b.P.X, e), low + g.Lift * hop, Mix(a.P.Z, b.P.Z, e)), low, hop, a.Yaw + Wrap(b.Yaw - a.Yaw) * e);
    }
    public IEnumerable<Footfall> Falls(double a, double b) { if (W.Gait is not { } g) yield break; for (var k = 0; k < foot.Length; k++) { double c0 = (a + W.Ahead) / g.T + Order_(k), c1 = (b + W.Ahead) / g.T + Order_(k); for (var n = (long)Floor(c0) + 1; n <= (long)Floor(c1); n++) yield return new(Print(k, n).P, (n - Order_(k)) * g.T - W.Ahead, k); } }

    // ------------------------------------------------------------ the body
    double time = double.NaN;
    public void At(double t)
    {
        if (t == time) return; time = t; Gone = U(t); var p = Path.At(Gone); X = p.X; Z = p.Z; Yaw = p.Yaw; if (W.Gait != null) Walks(t); else Crawls(t); Hands(t); Rig.Pose();
    }
    void Walks(double t)
    {
        var g = W.Gait!; var n = foot.Length; double y = 0, sway = 0, tip = 0, hx = 0, hz = 0, sum = 0; const int N = 7; Span<double> low = stackalloc double[n];
        for (var i = 0; i < N; i++) // the mean of the last half step, the middle of it counting most
        {
            double w = Sin(PI * (i + 0.5) / N), at = t - g.T * 0.42 * (i + 0.5) / N, b = 0, sx = 0, sz = 0, nx = 0, nz = 0; for (var k = 0; k < n; k++) { var f = Foot(k, at); low[k] = f.Low; b += f.Low / n; var l = Rig.Legs[k].Leg.Ankle; sway -= Sign(l.X) * f.Hop * w; tip -= Sign(l.Z) * f.Hop * w; }
            for (var k = 0; k < n; k++) { var l = Rig.Legs[k].Leg.Ankle; sx += l.X * (low[k] - b); nx += l.X * l.X; sz += (l.Z - mid) * (low[k] - b); nz += (l.Z - mid) * (l.Z - mid); } y += b * w; hx += Atan2(sz, nz == 0 ? 1 : nz) * w; hz += Atan2(sx, nx == 0 ? 1 : nx) * w; sum += w;
        }
        Y = y / sum - g.Drop - g.Bob * (0.5 + 0.5 * Cos((t + W.Ahead) / g.T * Tau * n)); Roll = -sway / sum * g.Lean + hz / sum * 0.85; Pitch = tip / sum * g.Lean * 0.7 - hx / sum * 0.85; Place();
        double c = Cos(Yaw), s = Sin(Yaw); var I = Inv; Rig.Flat = new M4(I.X * c - I.Z * s, I.Y, I.X * s + I.Z * c, V3.Zero); Short = 0; // the machine's lean, undone
        for (var k = 0; k < n; k++) { var f = Foot(k, t); foot[k] = f.P; var sole = Rig.Legs[k].Leg.Sole; var q = Local(new(f.P.X, f.P.Y + sole, f.P.Z)); Short = Max(Short, Rig.Plant(k, q with { Y = q.Y - sole }, Wrap(f.Yaw - Yaw))); }
    }
    public V3 FootAt(int k) => foot[k];
    void Crawls(double t)
    {
        var (w, l) = W.Lies!.Value; double y = 0, pitch = 0, roll = 0; const int N = 5; for (var i = 0; i < N; i++) { var p = Path.At(Gone + (i - 2) * l * 0.12); double a = Cos(p.Yaw), b = Sin(p.Yaw); double H(double x, double z) => Land.Foot(p.X + x * a + z * b, p.Z - x * b + z * a, 1e9); double fl = H(w, l), fr = H(-w, l), bl = H(w, -l), br = H(-w, -l); y += (fl + fr + bl + br) / 4 / N; pitch -= Atan2((fl + fr - bl - br) / 2, 2 * l) / N; roll += Atan2((fl + bl - fr - br) / 2, 2 * w) / N; }
        Y = y; Pitch = pitch; Roll = roll; Place(); double Round(double r) => Mod(Gone / (Tau * r), 1); foreach (var b in Model.Belts) { Rig.Set(b.Bone, -Gone); foreach (var (k, r) in b.Turn) Rig.Set(k, Round(r)); }
    }

    // ------------------------------------------------------------ what it does with its hands
    static double Wave(double t, double T, double a, double b, double o = 0) => a + (b - a) * (0.5 - 0.5 * Cos(Mod(t / T + o, 1) * Tau));
    static double Shuttle(double t, double T, double a, double b, double wait = 0.16, double o = 0) { double q = Mod(t / T + o, 1), k = q < 0.5 ? Soft((q - wait / 2) / (0.5 - wait)) : 1 - Soft((q - 0.5 - wait / 2) / (0.5 - wait)); return a + (b - a) * k; }
    void Hands(double t)
    {
        t += W.Ahead; var r = Rig; switch (W.Is)
        {
            case "cloudwader": r.Set("wing left", Wave(t, 31, -3, 8)); r.Set("wing right", -Wave(t, 31, -3, 8, 0.07)); r.Set("tail", Wave(t, 47, -14, 14)); r.Set("mill", t * 0.03); r.Set("lift 1", Shuttle(t, 150, -250, 280)); r.Set("lift 2", Shuttle(t, 150, -250, 280, 0.16, 0.3)); r.Set("lift 3", Shuttle(t, 150, -250, 280, 0.16, 0.55)); r.Set("lift 4", Shuttle(t, 150, -250, 280, 0.16, 0.8)); break;
            case "lamplighter": var o = W.O; r.Set("neck turn", Wave(t, 41, -40, 44, o)); r.Set("neck low", Wave(t, 29, -4, 10, o)); r.Set("neck high", Wave(t, 23, -8, 8, o)); r.Set("lamp turn", Wave(t, 17, -30, 30, o)); r.Set("lamp tilt", Wave(t, 26, 30, 50, o)); r.Set("tail", Wave(t, 19, -10, 10)); break;
            case "graveyard": r.Set("town", Wave(t, 170, -26, 26)); r.Set("boom", Wave(t, 74, -4, 12)); r.Set("bucket wheel", t * 0.05); r.Set("chute", Wave(t, 90, -8, 12)); break;
        }
    }
}
