// Draws machines and houses. A model is cut into its bits (rules/Model.cs), and every bit is a mesh of its own, because each hangs on
// one bone: when a joint moves, only the places of its bits have to be told. The simple versions of a bit go into the mesh as Godot's own
// levels of detail, with how many metres each is off, so Godot picks the one that is less than a pixel wrong.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Godot;
using Hobnail.Rules;
using RS = Godot.RenderingServer;

namespace Hobnail.Game;

public sealed class Machines(Look look)
{
    /** The lists of one bit, made on any thread. */
    sealed class Raw { public int Bone; public Vector3[] Pos = [], Nor = []; public Color[] Col = []; public Vector2[] Uv = []; public byte[] More = []; public int[][] Lods = []; public bool Glass, Link; }
    public sealed record Piece(ArrayMesh Mesh, int Bone, bool Glass, bool Link);
    public sealed record Lamp(V3 At, double Size, Color Tint, int Bone, bool Blinks);
    public sealed record Built(Model Model, Piece[] Pieces, Lamp[] Lamps, float Apart);
    readonly Dictionary<string, Built> built = new(); readonly Dictionary<string, Task<(Raw[] Bits, Lamp[] Lamps)>> cutting = new();

    /** Starts to unpack a model on another thread. */
    public void Ask(Model m) { if (!cutting.ContainsKey(m.Id)) cutting[m.Id] = Task.Run(() => (Cut(m), LampsOf(m))); }
    public bool Ready(Model m) => built.ContainsKey(m.Id) || (cutting.TryGetValue(m.Id, out var t) && t.IsCompleted);
    public Built Of(Model m, Material? material = null)
    {
        if (built.TryGetValue(m.Id, out var b)) return b; Ask(m); var (bits, lamps) = cutting[m.Id].Result; cutting.Remove(m.Id);
        var pieces = bits.Select(r => { var lods = new Godot.Collections.Dictionary(); for (var i = 1; i < r.Lods.Length; i++) if (r.Lods[i].Length < r.Lods[i - 1].Length) lods[(float)Model.Off[i]] = r.Lods[i]; return new Piece(Look.Mesh(r.Pos, r.Nor, r.Lods[0], r.Glass ? look.Glass : material ?? look.Made, r.Col, r.Uv, r.More, lods: lods), r.Bone, r.Glass, r.Link); }).ToArray();
        return built[m.Id] = new(m, pieces, lamps, (float)((m.Hi - m.Lo).Long / 2 * 1.6 / Math.Sqrt(Math.Max(1, lamps.Length))));
    }

    static Raw[] Cut(Model m)
    {
        var s = m.Shape(); var L = new List<Raw>(); var to = new int[s.N]; Array.Fill(to, -1);
        void Add(int bone, List<int[]> lods, bool glass)
        {
            var from = new List<int>(); int At(int v) { if (to[v] < 0) { to[v] = from.Count; from.Add(v); } return to[v]; }
            var made = new List<int[]>(); foreach (var l in lods) { if (made.Count > 0 && ReferenceEquals(l, lods[made.Count - 1])) { made.Add(made[^1]); continue; } var o = new int[Math.Max(3, l.Length)]; for (var i = 0; i + 2 < l.Length; i += 3) { o[i] = At(l[i]); o[i + 1] = At(l[i + 2]); o[i + 2] = At(l[i + 1]); } made.Add(o); } // the other way round: Godot's front is the side from which the corners run clockwise
            var n = from.Count; if (n == 0) return; var r = new Raw { Bone = bone, Glass = glass, Pos = new Vector3[n], Nor = new Vector3[n], Col = new Color[n], Uv = new Vector2[n], More = new byte[n * 4], Lods = made.ToArray() };
            for (var i = 0; i < n; i++) { var v = from[i]; to[v] = -1; r.Pos[i] = new(s.Pos[v * 3], s.Pos[v * 3 + 1], s.Pos[v * 3 + 2]); var q = new Vector3(s.Nor[v * 4], s.Nor[v * 4 + 1], s.Nor[v * 4 + 2]); r.Nor[i] = q == Vector3.Zero ? Vector3.Up : q.Normalized(); r.Col[i] = Color.Color8(s.Col[v * 4], s.Col[v * 4 + 1], s.Col[v * 4 + 2], s.Col[v * 4 + 3]); r.Uv[i] = new(s.Uv[v * 2], s.Uv[v * 2 + 1]); for (var c = 0; c < 4; c++) r.More[i * 4 + c] = s.More[v * 4 + c]; }
            r.Link = Array.IndexOf(Model.Mats, "link") == r.More[0]; L.Add(r);
        }
        /** The triangles of a bit that hangs on no bone of its own, sorted by the bone of their corners. */
        static IEnumerable<IGrouping<int, int>> ByBone(Shape s, IEnumerable<int> tris, Func<int, int> corner) => tris.GroupBy(t => (int)s.More[corner(t * 3) * 4 + 2]);
        foreach (var b in s.Bits)
        {
            var lods = new List<int[]>(); for (var i = 0; i < b.Lods.Count; i++) lods.Add(i > 0 && b.Lods[i] == b.Lods[i - 1] ? lods[^1] : s.Index.AsSpan(b.Lods[i].From, b.Lods[i].Count).ToArray());
            if (b.Bone >= 0) { Add(b.Bone, lods, false); continue; }
            var bones = lods.SelectMany(l => Enumerable.Range(0, l.Length / 3).Select(t => (int)s.More[l[t * 3] * 4 + 2])).Distinct().ToArray();
            foreach (var bone in bones) Add(bone, lods.Select(l => ByBone(s, Enumerable.Range(0, l.Length / 3), c => l[c]).Where(g => g.Key == bone).SelectMany(g => g).SelectMany(t => new[] { l[t * 3], l[t * 3 + 1], l[t * 3 + 2] }).ToArray()).ToList(), false);
        }
        foreach (var g in ByBone(s, Enumerable.Range(s.Glass, s.Tris.Length / 3 - s.Glass), c => s.Tris[c])) Add(g.Key, [g.SelectMany(t => new[] { s.Tris[t * 3], s.Tris[t * 3 + 1], s.Tris[t * 3 + 2] }).ToArray()], true);
        return L.ToArray();
    }
    /** Every loose piece of 'light' is a lamp. A 'dim' one glows by itself and lights nothing up. */
    static Lamp[] LampsOf(Model m)
    {
        var s = m.Shape(); var o = new List<Lamp>(); foreach (var p in m.Parts.Where(p => p.Mat == "light" && !p.Name.StartsWith("dim ")))
        {
            var up = Enumerable.Range(0, p.Nv).ToArray(); int Top(int i) { while (up[i] != i) i = up[i] = up[up[i]]; return i; }
            for (var i = p.T0 * 3; i < (p.T0 + p.Nt) * 3; i += 3) { var a = Top(s.Tris[i] - p.V0); up[Top(s.Tris[i + 1] - p.V0)] = a; up[Top(s.Tris[i + 2] - p.V0)] = a; }
            foreach (var g in Enumerable.Range(0, p.Nv).GroupBy(Top)) { V3 lo = new(1e9, 1e9, 1e9), hi = -lo; foreach (var i in g) { var k = (p.V0 + i) * 3; var q = new V3(s.Pos[k], s.Pos[k + 1], s.Pos[k + 2]); lo = new(Math.Min(lo.X, q.X), Math.Min(lo.Y, q.Y), Math.Min(lo.Z, q.Z)); hi = new(Math.Max(hi.X, q.X), Math.Max(hi.Y, q.Y), Math.Max(hi.Z, q.Z)); } var c = (p.V0 + g.First()) * 4; var tint = Color.Color8(s.Col[c], s.Col[c + 1], s.Col[c + 2]); o.Add(new((lo + hi) * 0.5, (hi - lo).Long / 3.46, tint, p.Bone, tint.G < 0.45 && tint.R > 0.6)); }
        }
        return o.ToArray();
    }

    // ------------------------------------------------------------ standing in the world
    /** What lies on things in each of the seven countries, and how much of it. */
    static readonly Color[] Cover = [Lies("#b9c0c6", 0.4f), Lies("#b9c0c6", 0.3f), Lies("#a98a68", 0.4f), Lies("#5d6b46", 0.35f), Lies("#77704a", 0.25f), Lies("#4a4444", 0.4f), Lies("#6e4a68", 0.25f)];
    static Color Lies(string c, float a) => new(new Color(c), a);

    public sealed class Drawn
    {
        public readonly Body Body; readonly Built b; readonly Rid[] at; readonly int[] idle; int turn = -1; M4 was; bool shown = true; readonly int[] links; readonly Look look;
        internal Drawn(Look look, Body body, Built built, bool shadow, bool covered, double dirty)
        {
            this.look = look; Body = body; b = built; at = new Rid[b.Pieces.Length]; var tall = (float)body.Model.Tall; var c = Cover[World.Kind(body.X, body.Z)];
            for (var i = 0; i < at.Length; i++)
            {
                var p = b.Pieces[i]; at[i] = look.Put(p.Mesh.GetRid(), Transform3D.Identity, shadow && !p.Glass); if (p.Glass) continue; RS.InstanceGeometrySetShaderParameter(at[i], "who", new Vector4(tall, tall * 6, 0, 0)); RS.InstanceGeometrySetShaderParameter(at[i], "dust", covered ? new Vector4(c.R, c.G, c.B, c.A) : default); if (dirty != 0.55) RS.InstanceGeometrySetShaderParameter(at[i], "dirt", new Vector4(0.478f, 0.29f, 0.173f, (float)dirty));
                if (p.Link) { var q = body.Model.Belts.First(t => t.Bone == body.Model.Bones[p.Bone]); RS.InstanceGeometrySetShaderParameter(at[i], "belt", new Vector4((float)q.Y, (float)q.R, (float)q.Z0, (float)q.Z1)); RS.InstanceSetExtraVisibilityMargin(at[i], (float)q.R * 2); }
            }
            idle = Enumerable.Range(0, body.Model.Bones.Length).Where(i => body.Model.Move.TryGetValue(body.Model.Bones[i], out var j) && j.Kind == Kind.Spin && j.Rate != 0).ToArray(); links = Enumerable.Range(0, at.Length).Where(i => b.Pieces[i].Link).ToArray(); Wear();
        }
        public Lamp[] Lamps => b.Lamps; public float Apart => b.Apart;
        /** What turns by itself on something that stands: the wheels of a windmill. */
        public void Idle(double t) { if (idle.Length == 0) return; foreach (var i in idle) Body.Rig.Set(i, t * Body.Model.Move[Body.Model.Bones[i]].Rate % 1); Body.Rig.Pose(); Wear(); }
        /** Puts every bit where its bone is. Does nothing if nothing has moved. */
        public void Wear()
        {
            var m = Body.M; if (turn == Body.Rig.Turn && was.O == m.O && was.X == m.X && was.Y == m.Y) return; turn = Body.Rig.Turn; was = m; var B = Body.Rig.Bone; var last = -1; Transform3D x = default;
            for (var i = 0; i < at.Length; i++) { var k = b.Pieces[i].Bone; if (k != last) { x = Look.G(m * B[k]); last = k; } RS.InstanceSetTransform(at[i], x); }
            foreach (var i in links) { var q = Body.Model.Belts.First(t => t.Bone == Body.Model.Bones[b.Pieces[i].Bone]); RS.InstanceGeometrySetShaderParameter(at[i], "turn_", new Vector4(LinksOf(q), (float)Body.Rig.Get(q.Bone), 0, 0)); }
        }
        float LinksOf(Belt q) => (float)Body.Model.Head.GetProperty("belts").EnumerateArray().First(e => e.GetProperty("bone").GetString() == q.Bone).GetProperty("n").GetDouble();
        public void Show(bool on) { if (on == shown) return; shown = on; foreach (var i in at) RS.InstanceSetVisible(i, on); }
        public void Free() { foreach (var i in at) Look.Drop(i); }
    }
    public Drawn Put(Body body, Material? material = null, bool shadow = true, bool covered = true, double dirty = 0.55) => new(look, body, Of(body.Model, material), shadow, covered, dirty);
}

/** The halos of all lamps, in one go: those that stand, and those that go about on something. */
public sealed class Halos
{
    readonly Rid still, moving; readonly List<(Machines.Drawn D, Machines.Lamp L)> goes = new(); readonly float[] row; readonly Look look;
    /** also: lamps that belong to nothing, such as those along the roads: where, how big, what colour. */
    public Halos(Look look, IEnumerable<Machines.Drawn> stands, IEnumerable<Machines.Drawn> go, IEnumerable<(V3 At, double Size, Color Tint)> also)
    {
        this.look = look; var quad = new QuadMesh { Size = new(2, 2), Material = look.Halo }; keep = quad;
        var a = stands.SelectMany(d => d.Lamps.Select(l => (d, l))).ToArray(); goes.AddRange(go.SelectMany(d => d.Lamps.Select(l => (d, l)))); var more = also.ToArray(); still = Sheet(quad, a.Length + more.Length, a.SelectMany(q => Row(q.d, q.l)).Concat(more.SelectMany(q => new[] { 1, 0, 0, (float)q.At.X, 0, 1, 0, (float)q.At.Y, 0, 0, 1, (float)q.At.Z, q.Tint.R, q.Tint.G, q.Tint.B, 1, (float)q.Size, 30, 0, 0 })).ToArray()); row = new float[goes.Count * 20]; moving = Sheet(quad, goes.Count, goes.SelectMany(q => Row(q.D, q.L)).ToArray());
        // and what they light up
        foreach (var (d, l) in a.Concat(goes)) { var r = Maths.Within(5 + l.Size * 42, 6, 60); look.Lamps.Add((() => d.Body.World(l.At, l.Bone), r, new(l.Tint.R, l.Tint.G, l.Tint.B))); }
    }
    readonly QuadMesh keep;
    Rid Sheet(QuadMesh quad, int n, float[] rows) { var m = Look.KeepSheet(RS.MultimeshCreate()); if (n == 0) return m; RS.MultimeshAllocateData(m, n, RS.MultimeshTransformFormat.Transform3D, true, true); RS.MultimeshSetMesh(m, quad.GetRid()); RS.MultimeshSetBuffer(m, rows); var i = look.Put(m, Transform3D.Identity, false); RS.InstanceSetIgnoreCulling(i, true); return m; }
    static float[] Row(Machines.Drawn d, Machines.Lamp l) { var p = d.Body.World(l.At, l.Bone); return [1, 0, 0, (float)p.X, 0, 1, 0, (float)p.Y, 0, 0, 1, (float)p.Z, l.Tint.R, l.Tint.G, l.Tint.B, 1, (float)l.Size, d.Apart, l.Blinks ? 1 : 0, 0]; }
    public void Step() { if (goes.Count == 0) return; for (var i = 0; i < goes.Count; i++) Row(goes[i].D, goes[i].L).CopyTo(row, i * 20); RS.MultimeshSetBuffer(moving, row); }
}
