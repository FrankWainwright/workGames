// What a machine is to the touch: what one stands on, bumps into and shoots a line at. The same as solid.js, where it is explained.
// Every bone has a tree of boxes round its triangles, in the place where the machine was built; a question is turned into that place,
// so a leg 700 m long that swings costs no more than a wall that stands still.
//
//   var s = new Solids(); s.Add(body);
//   s.Near(p, r)                once a step: which bones are within r metres of p, and where they are now. Everything else only asks those
//   s.Ray(from, way, far)       what is hit first
//   s.Push(p, r)                a ball at p: how it has to move to be clear of everything. Railings only count here
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using static Hobnail.Rules.Maths;

namespace Hobnail.Rules;

public sealed record Hit(double T, V3 N, V3 At, Body Who, int Bone, M4 Inv);

public sealed class Tree
{
    const int Leaf = 6; public readonly int N; public readonly float[] Pos; readonly int[] tri = [], first = [], num = []; readonly float[] box = []; public readonly bool Soft; public readonly V3 Mid; public readonly double R;

    /** Has this triangle a size? One with none has no direction to push anybody. */
    static bool Real(float[] P, int a, int b, int c)
    {
        a *= 3; b *= 3; c *= 3; double ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], l = Math.Max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz);
        return Hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > l * 1e-6;
    }
    public Tree(float[] pos, List<int> all, bool soft)
    {
        Pos = pos; Soft = soft; var tris = new List<int>(all.Count); for (var i = 0; i < all.Count; i += 3) if (Real(pos, all[i], all[i + 1], all[i + 2])) { tris.Add(all[i]); tris.Add(all[i + 1]); tris.Add(all[i + 2]); }
        N = tris.Count / 3; if (N == 0) return; var B = new float[N * 6]; var C = new float[N * 3]; var order = new int[N];
        for (var i = 0; i < N; i++) { order[i] = i; for (var c = 0; c < 3; c++) { float a = pos[tris[i * 3] * 3 + c], b = pos[tris[i * 3 + 1] * 3 + c], d = pos[tris[i * 3 + 2] * 3 + c]; B[i * 6 + c] = Math.Min(a, Math.Min(b, d)); B[i * 6 + 3 + c] = Math.Max(a, Math.Max(b, d)); C[i * 3 + c] = B[i * 6 + c] + B[i * 6 + 3 + c]; } }
        var cap = Math.Max(1, (N + Leaf - 1) / Leaf * 4 + 8); box = new float[cap * 6]; first = new int[cap]; num = new int[cap]; var used = 0;
        int Build(int a, int b)
        {
            var me = used++; Span<float> x = stackalloc float[6], u = stackalloc float[6]; for (var c = 0; c < 3; c++) { x[c] = u[c] = 1e30f; x[c + 3] = u[c + 3] = -1e30f; }
            for (var i = a; i < b; i++) for (var c = 0; c < 3; c++) { int q = order[i] * 6 + c, k = order[i] * 3 + c; x[c] = Math.Min(x[c], B[q]); x[c + 3] = Math.Max(x[c + 3], B[q + 3]); u[c] = Math.Min(u[c], C[k]); u[c + 3] = Math.Max(u[c + 3], C[k]); }
            x.CopyTo(box.AsSpan(me * 6)); if (b - a <= Leaf) { first[me] = a; num[me] = b - a; return me; }
            float e0 = u[3] - u[0], e1 = u[4] - u[1], e2 = u[5] - u[2]; var ax = e0 > e1 && e0 > e2 ? 0 : e1 > e2 ? 1 : 2; var cut = u[ax] + (u[ax + 3] - u[ax]) / 2; int l = a, r = b - 1;
            while (l <= r) { if (C[order[l] * 3 + ax] < cut) l++; else { (order[l], order[r]) = (order[r], order[l]); r--; } }
            if (l == a || l == b) l = (a + b) >> 1; Build(a, l); first[me] = Build(l, b); num[me] = 0; return me; // all in one place: cut the list in half
        }
        Build(0, N); tri = new int[N * 3]; for (var i = 0; i < N; i++) for (var c = 0; c < 3; c++) tri[i * 3 + c] = tris[order[i] * 3 + c];
        Mid = new((box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2); R = Hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2;
    }

    public bool Ray(V3 o, V3 d, ref double far, ref V3 n)
    {
        if (N == 0) return false; var P = Pos; var b = box; double ix = 1 / (d.X == 0 ? 1e-12 : d.X), iy = 1 / (d.Y == 0 ? 1e-12 : d.Y), iz = 1 / (d.Z == 0 ? 1e-12 : d.Z); Span<int> stack = stackalloc int[128]; var sp = 0; stack[sp++] = 0; var hit = false;
        while (sp > 0)
        {
            int k = stack[--sp], q = k * 6; double x0 = (b[q] - o.X) * ix, x1 = (b[q + 3] - o.X) * ix, y0 = (b[q + 1] - o.Y) * iy, y1 = (b[q + 4] - o.Y) * iy, z0 = (b[q + 2] - o.Z) * iz, z1 = (b[q + 5] - o.Z) * iz;
            if (Math.Max(Math.Max(Math.Min(x0, x1), Math.Min(y0, y1)), Math.Max(Math.Min(z0, z1), 0)) > Math.Min(Math.Min(Math.Max(x0, x1), Math.Max(y0, y1)), Math.Min(Math.Max(z0, z1), far))) continue;
            if (num[k] == 0) { stack[sp++] = first[k]; stack[sp++] = k + 1; continue; }
            for (var i = first[k]; i < first[k] + num[k]; i++)
            {
                int a = tri[i * 3] * 3, c = tri[i * 3 + 1] * 3, e = tri[i * 3 + 2] * 3; double ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[c] - ax, uy = P[c + 1] - ay, uz = P[c + 2] - az, vx = P[e] - ax, vy = P[e + 1] - ay, vz = P[e + 2] - az;
                double px = d.Y * vz - d.Z * vy, py = d.Z * vx - d.X * vz, pz = d.X * vy - d.Y * vx, det = ux * px + uy * py + uz * pz; if (Math.Abs(det) < 1e-12) continue;
                double inv = 1 / det, sx = o.X - ax, sy = o.Y - ay, sz = o.Z - az, u = (sx * px + sy * py + sz * pz) * inv; if (u < -1e-5 || u > 1.00001) continue;
                double qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (d.X * qx + d.Y * qy + d.Z * qz) * inv; if (v < -1e-5 || u + v > 1.00001) continue;
                var s = (vx * qx + vy * qy + vz * qz) * inv; if (s < 0 || s >= far) continue; far = s; hit = true;
                double nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Hypot(nx, ny, nz) * (nx * d.X + ny * d.Y + nz * d.Z > 0 ? -1 : 1); n = new(nx / l, ny / l, nz / l);
            }
        }
        return hit;
    }

    /** The place on a triangle that is nearest to p. */
    static V3 Nearest(V3 p, V3 a, V3 b, V3 c)
    {
        V3 ab = b - a, ac = c - a, ap = p - a; double d1 = ab.Dot(ap), d2 = ac.Dot(ap); if (d1 <= 0 && d2 <= 0) return a;
        var bp = p - b; double d3 = ab.Dot(bp), d4 = ac.Dot(bp); if (d3 >= 0 && d4 <= d3) return b; var vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return a + ab * (d1 / (d1 - d3));
        var cp = p - c; double d5 = ab.Dot(cp), d6 = ac.Dot(cp); if (d6 >= 0 && d5 <= d6) return c; var vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return a + ac * (d2 / (d2 - d6));
        var va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { var w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return a + ab * (1 - w) + ac * w; }
        var sum = va + vb + vc; var den = 1 / (sum == 0 ? 1 : sum); return a + ab * (vb * den) + ac * (vc * den);
    }
    /** The deepest place where a ball sits in something. */
    public bool Push(V3 p, double r, ref double deep, ref V3 n)
    {
        if (N == 0) return false; var P = Pos; var b = box; Span<int> stack = stackalloc int[128]; var sp = 0; stack[sp++] = 0; var hit = false; V3 At(int i) => new(P[i], P[i + 1], P[i + 2]);
        while (sp > 0)
        {
            int k = stack[--sp], q = k * 6; if (p.X + r < b[q] || p.X - r > b[q + 3] || p.Y + r < b[q + 1] || p.Y - r > b[q + 4] || p.Z + r < b[q + 2] || p.Z - r > b[q + 5]) continue;
            if (num[k] == 0) { stack[sp++] = first[k]; stack[sp++] = k + 1; continue; }
            for (var i = first[k]; i < first[k] + num[k]; i++) { var v = p - Nearest(p, At(tri[i * 3] * 3), At(tri[i * 3 + 1] * 3), At(tri[i * 3 + 2] * 3)); double l = v.Long, by = r - l; if (!(by > deep) || l < 1e-7) continue; deep = by; n = v * (1 / l); hit = true; } // written so that no number at all is no push either
        }
        return hit;
    }
}

public sealed class Solids
{
    /** What nobody can stand on or bump into. */
    static readonly Regex Thin = new("rail|^stairs$|ladder|lamp|clip|rope|cable|stay|antenna|window|bracket|hose|wire|strand", RegexOptions.IgnoreCase | RegexOptions.Compiled); static readonly HashSet<string> NoMat = ["light", "decal", "decal2", "lit", "link"];
    static readonly Dictionary<Model, Tree[]> kept = new();
    public sealed class Entry { public required Body Who; public required Tree[] Trees; }
    public sealed class Close { public required Entry A; public required int Bone; public required Tree T; public M4 M, Inv; public V3 Mid; }
    public readonly List<Entry> All = new(); public List<Close> Here = new(); public readonly HashSet<Body> Skip = new();

    /** The trees of a machine: made once for each kind. It takes a while for a giant and may be done on any thread. */
    public static Tree[] TreesOf(Model m)
    {
        lock (kept) if (kept.TryGetValue(m, out var t)) return t; var made = Make(m); lock (kept) return kept[m] = made;
    }
    static Tree[] Make(Model m)
    {
        var s = m.Shape(); var n = m.Bones.Length; List<int>[] hard = Enumerable.Range(0, n).Select(_ => new List<int>()).ToArray(), soft = Enumerable.Range(0, n).Select(_ => new List<int>()).ToArray(); var pos = new List<float>();
        foreach (var p in m.Parts) { if (NoMat.Contains(p.Mat) || Thin.IsMatch(p.Name)) continue; for (var i = p.T0 * 3; i < (p.T0 + p.Nt) * 3; i++) hard[p.Bone].Add(s.Tris[i]); }
        // railings, stairs and tracks as the few triangles they are to the touch: a railing is a wall, stairs a smooth slope, a track a belt
        int Corner(double x, double y, double z) { pos.Add((float)x); pos.Add((float)y); pos.Add((float)z); return s.N + pos.Count / 3 - 1; }
        void Quad(List<int> l, V3 a, V3 b, V3 c, V3 d) { int i = Corner(a.X, a.Y, a.Z), j = Corner(b.X, b.Y, b.Z), k = Corner(c.X, c.Y, c.Z), e = Corner(d.X, d.Y, d.Z); l.AddRange([i, j, k, i, k, e]); }
        foreach (var f in m.Fences) { V3 a = new(f[0], f[1], f[2]), d = new(f[3], f[4], f[5]), up = new(0, f[6], 0); Quad(soft[(int)f[7]], a, d, d + up, a + up); }
        foreach (var r in m.Ramps) { V3 a = new(r[0], r[1], r[2]), d = new(r[3], r[4], r[5]); var l = Hypot(d.X - a.X, d.Z - a.Z); if (l == 0) l = 1; var o = new V3((d.Z - a.Z) / l * r[6] * 0.5, 0, -(d.X - a.X) / l * r[6] * 0.5); Quad(hard[(int)r[7]], a - o, a + o, d + o, d - o); }
        foreach (var b in m.Belts)
        {
            var l = hard[m.Index[b.Bone]]; double r = b.R * 1.08, w = b.Wide / 2; var line = new List<(double Y, double Z)>(); for (var i = 0; i <= 8; i++) line.Add((b.Y - Math.Cos(i / 8.0 * Math.PI) * r, b.Z1 + Math.Sin(i / 8.0 * Math.PI) * r)); for (var i = 0; i <= 8; i++) line.Add((b.Y + Math.Cos(i / 8.0 * Math.PI) * r, b.Z0 - Math.Sin(i / 8.0 * Math.PI) * r));
            for (var i = 0; i < line.Count; i++) { var p = line[i]; var q = line[(i + 1) % line.Count]; Quad(l, new(b.X - w, p.Y, p.Z), new(b.X + w, p.Y, p.Z), new(b.X + w, q.Y, q.Z), new(b.X - w, q.Y, q.Z)); foreach (var k in new[] { -w, w }) l.AddRange([Corner(b.X + k, p.Y, p.Z), Corner(b.X + k, q.Y, q.Z), Corner(b.X + k, b.Y, (b.Z0 + b.Z1) / 2)]); }
        }
        var all = pos.Count > 0 ? [.. s.Pos, .. pos] : s.Pos; bool Aims(int i) => m.Move.TryGetValue(m.Bones[i % n], out var j) && j.Kind is Kind.Line or Kind.Ram;
        return Enumerable.Range(0, n * 2).Select(i => new Tree(all, Aims(i) ? new() : i < n ? hard[i] : soft[i - n], i >= n)).ToArray();
    }

    public void Add(Body who) => All.Add(new Entry { Who = who, Trees = TreesOf(who.Model) });

    public void Near(V3 p, double r)
    {
        Here = new();
        foreach (var a in All)
        {
            var c = a.Who; if (Skip.Contains(c) || Hypot(p.X - c.X, p.Y - c.Y, p.Z - c.Z) > r + c.Model.R * 1.8) continue; var bones = c.Rig.Bone;
            for (var k = 0; k < a.Trees.Length; k++) { var t = a.Trees[k]; if (t.N == 0) continue; var i = k % bones.Length; var m = c.M * bones[i]; var q = m.Point(t.Mid); if ((p - q).Long > r + t.R) continue; Here.Add(new Close { A = a, Bone = i, T = t, M = m, Inv = m.Back(), Mid = q }); }
        }
    }
    public Hit? Ray(V3 o, V3 d, double far)
    {
        Close? who = null; V3 n = default;
        foreach (var h in Here)
        {
            if (h.T.Soft) continue; var v = h.Mid - o; var s = Within(v.Dot(d), 0, far); if ((v - d * s).Long > h.T.R) continue; if (h.T.Ray(h.Inv.Point(o), h.Inv.Way(d), ref far, ref n)) who = h;
        }
        return who == null ? null : new Hit(far, who.M.Way(n), o + d * far, who.A.Who, who.Bone, who.Inv);
    }
    public (double Deep, V3 N, Body Who, int Bone)? Push(V3 p, double r)
    {
        Close? who = null; double deep = 0; V3 n = default; foreach (var h in Here) { if ((p - h.Mid).Long > h.T.R + r) continue; if (h.T.Push(h.Inv.Point(p), r, ref deep, ref n)) who = h; }
        return who == null ? null : (deep, who.M.Way(n), who.A.Who, who.Bone);
    }
}
