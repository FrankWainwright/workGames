// The ground on screen: squares of land, small near the camera and large far away, all from the same Land.At() that everybody walks on.
// Each is worked out on another thread; only when all four quarters of a square are there does it make way for them. And the sea.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Godot;
using Hobnail.Rules;
using static Hobnail.Rules.Maths;
using RS = Godot.RenderingServer;

namespace Hobnail.Game;

public sealed class Terrain
{
    const int N = 48, W = N + 3, Least = 128, Big = 2048, Busy = 4;
    sealed class Raw { public Vector3[] Pos = [], Nor = []; public byte[] Mix = [], More = []; public double Lo = 1e9, Hi = -1e9; }
    sealed class Square { public double X, Z, Size, Lo, Hi; public Square[]? Kids; public Task<Raw>? Work; public ArrayMesh? Mesh; public Rid At; public bool Shown; }
    readonly Look look; readonly Square root = new() { Size = 16384 }; readonly List<(double D, Square Q)> jobs = new(); static readonly int[] Index = Grid(); int busy;
    readonly List<(V3 At, double R, double T, double Yaw)> prints = new(); readonly Vector4[] shown = new Vector4[14];

    public Terrain(Look look) { this.look = look; look.Ground.SetShaderParameter("hole_at", new Vector4((float)Land.Hole.X, (float)Land.Hole.Z, (float)Land.Hole.R, 0)); root.Work = Task.Run(() => Work(root)); root.Work.Wait(); Finish(root); }
    static int[] Grid() { var l = new List<int>(); for (var j = 0; j < W - 1; j++) for (var i = 0; i < W - 1; i++) { var a = j * W + i; l.AddRange([a, a + 1, a + W, a + 1, a + W + 1, a + W]); } return l.ToArray(); }

    /** Roads and towns as a picture of the whole map. Red: to which side of the middle of a road, and how far (half metres from 128); green:
        paved; blue: how far, whatever the side; alpha: a wide road for heavy trucks. */
    public static byte[] Roads()
    {
        var px = new byte[Big * Big * 4]; var g = Land.Size / Big; for (var o = 0; o < px.Length; o += 4) { px[o] = 255; px[o + 2] = 255; }
        foreach (var w in Land.Ways) for (var i = 0; i + 1 < w.P.Length; i++)
        {
            double a = w.P[i][0], b = w.P[i][1], c = w.P[i + 1][0], d = w.P[i + 1][1], u = c - a, v = d - b, l = u * u + v * v; var heavy = (byte)(w.Id is "haul" or "gorge" or "pass" or "skid" or "drag" ? 255 : 0);
            for (var q = Math.Max(0, (int)((Math.Min(b, d) - 64 + Land.Half) / g)); q <= Math.Min(Big - 1, (Math.Max(b, d) + 64 + Land.Half) / g); q++) for (var p = Math.Max(0, (int)((Math.Min(a, c) - 64 + Land.Half) / g)); p <= Math.Min(Big - 1, (Math.Max(a, c) + 64 + Land.Half) / g); p++)
            {
                double x = (p + 0.5) * g - Land.Half, z = (q + 0.5) * g - Land.Half, k = Within(((x - a) * u + (z - b) * v) / l, 0, 1), e = x - a - u * k, f = z - b - v * k, r = Hypot(e, f); var o = (q * Big + p) * 4; if (r * 4 >= px[o + 2]) continue;
                px[o + 2] = (byte)(r * 4); px[o] = (byte)Within(128 + (e * v - f * u < 0 ? -r : r) * 2, 0, 255); px[o + 3] = heavy;
            }
        }
        foreach (var t in Land.Towns) for (var q = (int)((t.Z - t.R + Land.Half) / g); q <= (t.Z + t.R + Land.Half) / g; q++) for (var p = (int)((t.X - t.R + Land.Half) / g); p <= (t.X + t.R + Land.Half) / g; p++) px[(q * Big + p) * 4 + 1] = (byte)(255 * Within((t.R * 0.94 - Hypot((p + 0.5) * g - Land.Half - t.X, (q + 0.5) * g - Land.Half - t.Z)) / 40, 0, 1));
        return px;
    }
    /** How deep the sea is and how cold, for its shader. */
    public static byte[] Bed(int n = 800)
    {
        var px = new byte[n * n * 2]; Parallel.For(0, n, j => { Span<double> w = stackalloc double[7]; for (var i = 0; i < n; i++) { double x = ((i + 0.5) / n - 0.5) * Land.Size, z = ((j + 0.5) / n - 0.5) * Land.Size, h = Land.Plain(x, z); var o = (j * n + i) * 2; px[o] = (byte)Within((-h + 4) / 32 * 255, 0, 255); if (h >= 3) continue; double c = 0; foreach (var (a, b) in Round) { Land.Kinds(x + a, z + b, w); c += w[1] / 5; } px[o + 1] = (byte)Math.Min(255, c * (1 - 0.55 * Land.Calm(x, z)) * 235); } });
        return px;
    }
    static readonly (double, double)[] Round = [(0, 0), (260, 0), (-260, 0), (0, 260), (0, -260)];
    public static void Sea(Look look, byte[] roads, byte[] bed)
    {
        look.Ground.SetShaderParameter("roads", ImageTexture.CreateFromImage(Image.CreateFromData(Big, Big, false, Image.Format.Rgba8, roads))); look.Sea.SetShaderParameter("bed_map", ImageTexture.CreateFromImage(Image.CreateFromData(800, 800, false, Image.Format.Rg8, bed))); look.Sea.SetShaderParameter("hole_at", new Vector4((float)Land.Hole.X, (float)Land.Hole.Z, (float)Land.Hole.R + 45, 0));
        const int rings = 74, round = 88; var pos = new List<Vector3> { Vector3.Zero }; var idx = new List<int>(); for (var r = 0; r < rings; r++) { var R = 0.7 * Math.Pow(26000 / 0.7, r / (rings - 1.0)); for (var a = 0; a < round; a++) pos.Add(new((float)(Math.Sin(a * Math.Tau / round) * R), 0, (float)(Math.Cos(a * Math.Tau / round) * R))); }
        for (var a = 0; a < round; a++) { idx.AddRange([0, 1 + (a + 1) % round, 1 + a]); for (var r = 0; r < rings - 1; r++) { int p = 1 + r * round + a, q = 1 + r * round + (a + 1) % round; idx.AddRange([p, q, p + round, q, q + round, p + round]); } }
        sea = Look.Mesh(pos.ToArray(), Enumerable.Repeat(Vector3.Up, pos.Count).ToArray(), idx.ToArray(), look.Sea); RS.InstanceSetIgnoreCulling(look.Put(sea.GetRid(), Transform3D.Identity, false), true);
    }
    static ArrayMesh? sea;

    static Raw Work(Square q)
    {
        var s = q.Size / N; double x0 = q.X - q.Size / 2, z0 = q.Z - q.Size / 2; var h = new double[(N + 3) * (N + 3)]; for (var j = -1; j <= N + 1; j++) for (var i = -1; i <= N + 1; i++) h[(j + 1) * W + i + 1] = Land.At(x0 + i * s, z0 + j * s);
        var r = new Raw { Pos = new Vector3[W * W], Nor = new Vector3[W * W], Mix = new byte[W * W * 4], More = new byte[W * W * 4] }; Span<double> m = stackalloc double[7];
        for (var j = 0; j < W; j++) for (var i = 0; i < W; i++)
        {
            int ci = Math.Clamp(i - 1, 0, N), cj = Math.Clamp(j - 1, 0, N), k = j * W + i, o = (cj + 1) * W + ci + 1; var edge = i == 0 || j == 0 || i == W - 1 || j == W - 1; double y = h[o], a = h[o + 1] - h[o - 1], b = h[o + W] - h[o - W], l = Hypot(a, 2 * s, b), x = x0 + ci * s, z = z0 + cj * s, up = 2 * s / l;
            Land.Kinds(x, z, m); r.Pos[k] = new((float)(x - q.X), (float)(edge ? y - s * 3 - 1 : y), (float)(z - q.Z)); r.Nor[k] = new((float)(-a / l), (float)up, (float)(-b / l)); for (var c = 0; c < 4; c++) r.Mix[k * 4 + c] = (byte)(m[c] * 255); for (var c = 0; c < 3; c++) r.More[k * 4 + c] = (byte)(m[c + 4] * 255); r.More[k * 4 + 3] = (byte)(up > 0.945 ? Within(Rules.Ground.SoftAt(x, z, up), 0, 1) * 255 : 0); r.Lo = Math.Min(r.Lo, y); r.Hi = Math.Max(r.Hi, y);
        }
        return r;
    }
    void Finish(Square q)
    {
        var r = q.Work!.Result; q.Work = null; q.Lo = r.Lo; q.Hi = r.Hi; q.Mesh = Look.Mesh(r.Pos, r.Nor, Index, look.Ground, first: r.Mix, second: r.More); q.At = look.Put(q.Mesh.GetRid(), new Transform3D(Basis.Identity, new((float)q.X, 0, (float)q.Z))); RS.InstanceSetVisible(q.At, false); q.Shown = false;
    }
    void Show(Square q, bool on) { if (q.Mesh == null || q.Shown == on) return; q.Shown = on; RS.InstanceSetVisible(q.At, on); }
    void Hide(Square q) { Show(q, false); if (q.Kids != null) foreach (var k in q.Kids) Hide(k); }
    void Drop(Square q) { if (q.Kids != null) { foreach (var k in q.Kids) Drop(k); q.Kids = null; } if (q.Mesh != null) { RS.FreeRid(q.At); q.Mesh.Dispose(); q.Mesh = null; } }
    bool Visit(Square q, V3 eye) // true: something is shown for this square
    {
        double dy = q.Mesh != null ? Math.Max(Math.Max(eye.Y - q.Hi, q.Lo - eye.Y), 0) : 0, d = Hypot(Math.Max(Math.Abs(eye.X - q.X) - q.Size / 2, 0), Math.Max(Math.Abs(eye.Z - q.Z) - q.Size / 2, 0), dy);
        if (q.Mesh == null) { jobs.Add((d / q.Size, q)); return false; }
        if (q.Size > Least && d < q.Size * 1.15)
        {
            if (q.Kids == null) { var s = q.Size / 2; q.Kids = [new() { X = q.X - s / 2, Z = q.Z - s / 2, Size = s }, new() { X = q.X + s / 2, Z = q.Z - s / 2, Size = s }, new() { X = q.X - s / 2, Z = q.Z + s / 2, Size = s }, new() { X = q.X + s / 2, Z = q.Z + s / 2, Size = s }]; }
            var ok = true; foreach (var k in q.Kids) ok &= Visit(k, eye); if (ok) { Show(q, false); return true; } foreach (var k in q.Kids) Hide(k);
        }
        else if (q.Kids != null && d > q.Size * 1.6) { if (!q.Kids.Any(Working)) { foreach (var k in q.Kids) Drop(k); q.Kids = null; } else foreach (var k in q.Kids) Hide(k); }
        else if (q.Kids != null) foreach (var k in q.Kids) Hide(k);
        Show(q, true); return true;
    }
    static bool Working(Square q) => q.Work != null || (q.Kids != null && q.Kids.Any(Working));
    /** Once a frame. all: wait until everything is there (behind the loading screen). True: nothing is missing. */
    public bool Follow(V3 eye, bool all = false)
    {
        while (true)
        {
            jobs.Clear(); Visit(root, eye); if (jobs.Count == 0) { Prints(eye); return true; } jobs.Sort((a, b) => a.D.CompareTo(b.D)); busy = jobs.Count(j => j.Q.Work != null); var made = 0;
            foreach (var (_, q) in jobs) if (q.Work == null && busy < (all ? 64 : Busy)) { busy++; q.Work = Task.Run(() => Work(q)); }
            foreach (var (_, q) in jobs) if (q.Work != null && (all || q.Work.IsCompleted) && (all || made < 3)) { made++; Finish(q); }
            if (!all) { Prints(eye); return false; }
        }
    }
    /** A giant has put its toes down here, r metres from the middle. */
    public void Print(V3 at, double r, double t, double yaw) { prints.Add((at, r, t, yaw)); if (prints.Count > 90) prints.RemoveAt(0); }
    void Prints(V3 eye)
    {
        var t = Land.Time; var near = prints.Where(p => t - p.T < 240).OrderBy(p => Hypot(p.At.X - eye.X, p.At.Z - eye.Z) - p.R * 3).Take(14).ToArray(); if (near.Length == 0 && shown[0].Z == 0) return;
        for (var i = 0; i < 14; i++) shown[i] = i < near.Length ? new((float)near[i].At.X, (float)near[i].At.Z, (float)near[i].R, (float)(Math.Floor(near[i].T) + Mod(near[i].Yaw / Math.Tau, 1) * 0.999)) : default; look.Ground.SetShaderParameter("prints", shown);
    }
}
