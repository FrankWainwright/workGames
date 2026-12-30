// What stands about on the planet: trees of 200 m, spires, bergs, boulders, crystals and marker poles, in herds: one shape drawn many
// times, whole near by and simple far away. The shapes come from the browser game (assets/country.hob, made by tools/convert.cjs).
using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using Godot;
using Hobnail.Rules;
using static Hobnail.Rules.Maths;
using RS = Godot.RenderingServer;

namespace Hobnail.Game;

public sealed class Country
{
    sealed record Shape(ArrayMesh Mesh, float R);
    readonly Look look; readonly Dictionary<string, Shape> shapes = new(); readonly List<GodotObject> keep = new();
    /** Where the lamps of the marked ways are. */
    public readonly List<V3> Poles = new();

    public Country(Look look, byte[] file)
    {
        this.look = look; var (head, blocks) = Model.Open(file); var n = 0;
        foreach (var s in head.GetProperty("shapes").EnumerateArray())
        {
            static Vector3[] Three(byte[] b) => MemoryMarshal.Cast<byte, Vector3>(b).ToArray(); var pos = Three(blocks[n]); var nor = Three(blocks[n + 1]); var col = Three(blocks[n + 2]).Select(c => new Color(c.X, c.Y, c.Z)).ToArray(); var idx = MemoryMarshal.Cast<byte, int>(blocks[n + 3]).ToArray(); n += 4; for (var i = 0; i < idx.Length; i += 3) (idx[i + 1], idx[i + 2]) = (idx[i + 2], idx[i + 1]);
            shapes[$"{s.GetProperty("name").GetString()} {s.GetProperty("kind").GetInt32()} {s.GetProperty("how").GetString()}"] = new(Look.Mesh(pos, nor, idx, null, col), pos.Max(p => p.Length()));
        }
        Herd(Land.Grows["trees"], "tree", 3, 175, tile: 350, whole: 620, sway: 0.004); Herd(Land.Grows["stumps"], "stump", 3, 175, whole: 500, gone: 5000); Herd(Land.Grows["saplings"], "tree", 3, 175, tile: 500, whole: 110, gone: 2600, sway: 0.01);
        Herd(Land.Grows["spires"], "spire", 2, 150, tile: 1400, whole: 900); Herd(Land.Grows["bergs"], "berg", 1, 60, tile: 1600, whole: 700);
        foreach (var g in Land.Grows["rocks"].GroupBy(r => World.Kind(r[0], r[2]))) Herd(g.ToArray(), "boulder", 3, g.Key == 2 ? 3.4 : 2.6, tile: 800, whole: 130, gone: 3200, cap: Caps[g.Key]);
        Herd(Land.Grows["stones"], "stone", 2, 1.5, tile: 600, whole: 170, gone: 3000); Herd(Land.Grows["crystals"], "crystal", 2, 4.4, tile: 600, whole: 160, gone: 3500, glow: 0.5);
        foreach (var r in Land.Grows["crystals"].OrderByDescending(r => r[3]).Take(46)) { var at = new V3(r[0], r[1] + r[3] * 2.2, r[2]); look.Lamps.Add((() => at, 9 + r[3] * 5, new(1, 0.42f, 0.78f))); }
        var poles = new List<double[]>(); foreach (var w in Land.Ways) { var k = 0; for (var u = 30.0; u < w.L; u += 58, k++) { var p = w.At(u); var side = (w.Id == "haul" ? 9.5 : 7.5) * (k % 2 == 1 ? 1 : -1); double x = p.X + Math.Cos(p.Yaw) * side, z = p.Z - Math.Sin(p.Yaw) * side; if (Land.TownAt(x, z, -30) != null) continue; poles.Add([x, Land.At(x, z) - 0.05, z, 1, p.Yaw, 0]); } }
        { var a = Land.Towns.First(t => t.Id == "thaw"); for (var i = 0; i < 26; i++) { double x = a.X + 130 + i * 52, z = a.Z - 60 - 210 * Math.Sin(i * 0.16); poles.Add([x, Land.At(x, z) - 0.05, z, 1, 1.4, 0]); } }
        Herd(poles.ToArray(), "pole", 1, 1, tile: 700, whole: 60, gone: 900); foreach (var p in poles) Poles.Add(new(p[0], p[1] + 3.42, p[2])); small = Small();
    }
    static readonly Vector4[] Caps = [new(0.8f, 0.82f, 0.85f, 0.9f), new(0.72f, 0.77f, 0.8f, 0.8f), new(0.6f, 0.45f, 0.34f, 0.95f), new(0.36f, 0.41f, 0.28f, 0.85f), new(0.46f, 0.45f, 0.3f, 0.8f), new(0.2f, 0.19f, 0.2f, 0.9f), new(0.42f, 0.24f, 0.4f, 0.8f)];

    ShaderMaterial Dress(double size, double sway, Vector4 cap, double glow) { var m = look.Material("country"); m.SetShaderParameter("size", size); m.SetShaderParameter("sway", sway); m.SetShaderParameter("cap", cap); m.SetShaderParameter("glows", glow); keep.Add(m); return m; }
    static void Row(Span<float> to, double x, double y, double z, double size, double yaw, double who) { float c = (float)(Math.Cos(yaw) * size), s = (float)(Math.Sin(yaw) * size); to[0] = c; to[1] = 0; to[2] = s; to[3] = (float)x; to[4] = 0; to[5] = (float)size; to[6] = 0; to[7] = (float)y; to[8] = -s; to[9] = 0; to[10] = c; to[11] = (float)z; to[12] = (float)who; to[13] = to[14] = to[15] = 0; }
    void Herd(double[][] rows, string what, int kinds, double size, double tile = 700, double whole = 700, double gone = 25000, double sway = 0, Vector4 cap = default, double glow = 0)
    {
        if (rows.Length == 0) return; var dress = Dress(size, sway, cap, glow).GetRid();
        foreach (var g in rows.Select((r, i) => (R: r, I: i)).GroupBy(q => ((int)q.R[5] % kinds, (int)Math.Floor(q.R[0] / tile), (int)Math.Floor(q.R[2] / tile))))
        {
            var L = g.ToArray(); double mx = L.Average(q => q.R[0]), my = L.Average(q => q.R[1]), mz = L.Average(q => q.R[2]); var buffer = new float[L.Length * 16]; for (var i = 0; i < L.Length; i++) { var r = L[i].R; Row(buffer.AsSpan(i * 16, 16), r[0] - mx, r[1] - my, r[2] - mz, r[3] * size, r[4], L[i].I * 0.618 % 1 + 0.001); }
            var near = shapes[$"{what} {g.Key.Item1} near"]; var far = shapes[$"{what} {g.Key.Item1} far"]; var cast = shapes.GetValueOrDefault($"{what} {g.Key.Item1} cast"); double R = L.Max(q => Hypot(q.R[0] - mx, q.R[1] - my, q.R[2] - mz) + q.R[3] * size * near.R), swap = whole + R;
            void Put(Shape s, double from, double to, int shadow)
            {
                var m = Look.KeepSheet(RS.MultimeshCreate()); RS.MultimeshAllocateData(m, L.Length, RS.MultimeshTransformFormat.Transform3D, false, true); RS.MultimeshSetMesh(m, s.Mesh.GetRid()); RS.MultimeshSetBuffer(m, buffer);
                var i = look.Put(m, new Transform3D(Basis.Identity, new((float)mx, (float)my, (float)mz))); RS.InstanceGeometrySetMaterialOverride(i, dress); RS.InstanceGeometrySetVisibilityRange(i, (float)from, (float)to, 0, 0, RS.VisibilityRangeFadeMode.Disabled); RS.InstanceGeometrySetCastShadowsSetting(i, shadow == 0 ? RS.ShadowCastingSetting.Off : shadow == 1 ? RS.ShadowCastingSetting.On : RS.ShadowCastingSetting.ShadowsOnly);
            }
            Put(near, 0, swap, cast != null ? 0 : 1); Put(far, swap, gone + R, 1); if (cast != null) Put(cast, 0, swap, 2);
        }
    }

    // ------------------------------------------------------------ underfoot: chips, ferns and grass on a grid that goes with whoever walks
    const double Gap = 2.1; const int Wide = 34; sealed class Bed_ { public Rid M, At; public float[] Buffer = new float[Wide * Wide * 16]; public int N; public double Size; } readonly Bed_[] small; int ci = int.MaxValue, cj;
    Bed_[] Small() => new[] { ("chip", 0.16, 0.0), ("fern", 0.55, 0.03), ("tuft", 0.6, 0.03) }.Select(q => { var b = new Bed_ { M = Look.KeepSheet(RS.MultimeshCreate()), Size = q.Item2 }; RS.MultimeshAllocateData(b.M, Wide * Wide, RS.MultimeshTransformFormat.Transform3D, false, true); RS.MultimeshSetMesh(b.M, shapes[$"{q.Item1} 0 near"].Mesh.GetRid()); b.At = look.Put(b.M, Transform3D.Identity, q.Item1 != "chip"); RS.InstanceGeometrySetMaterialOverride(b.At, Dress(1, q.Item3, default, 0).GetRid()); RS.InstanceSetIgnoreCulling(b.At, true); return b; }).ToArray();
    static double Dice(int i, int j, int k) { unchecked { var s = (uint)((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)); s = (s ^ (s >> 13)) * 1274126177u; return (s ^ (s >> 16)) / 4294967296.0; } }
    public void Follow(V3 eye)
    {
        var low = eye.Y - Land.At(eye.X, eye.Z) < 25; foreach (var b in small) RS.InstanceSetVisible(b.At, low); if (!low) return; int i0 = (int)Math.Floor(eye.X / Gap), j0 = (int)Math.Floor(eye.Z / Gap); if (i0 == ci && j0 == cj) return; ci = i0; cj = j0; foreach (var b in small) b.N = 0; Span<double> w = stackalloc double[7];
        for (var j = j0 - Wide / 2; j < j0 + Wide / 2; j++) for (var i = i0 - Wide / 2; i < i0 + Wide / 2; i++)
        {
            var a = Dice(i, j, 1); if (a < 0.45) continue; double x = (i + Dice(i, j, 2)) * Gap, z = (j + Dice(i, j, 3)) * Gap, b = Dice(i, j, 4); Land.Kinds(x, z, w); bool wood = w[3] > 0.5, moor = w[4] > 0.5; var s = small[wood && b < 0.75 ? 1 : moor && b < 0.9 ? 2 : 0]; if (!wood && !moor && a < 0.45 + 0.3 * w[0] + 0.25 * w[1]) continue;
            double h = Land.At(x, z), r = Math.Abs(Land.Road(x, z)); var stone = s == small[0]; if (h < 0.25 || (h < 3 && !stone) || (!stone ? r < 7.5 : r < 4 && a < 0.8) || Land.TownAt(x, z, stone ? -30 : -5) != null) continue;
            Row(s.Buffer.AsSpan(s.N++ * 16, 16), x, h - 0.02, z, s.Size * (0.5 + b * 1.5), Dice(i, j, 5) * Math.Tau, Dice(i, j, 6));
        }
        foreach (var b in small) { RS.MultimeshSetBuffer(b.M, b.Buffer); RS.MultimeshSetVisibleInstances(b.M, b.N); }
    }
}
