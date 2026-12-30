// A dwarf on the screen: his suit, his skeleton, and how he moves. The same sums as dwarf.js: feet and hands are put where they have to
// be, knees and elbows follow. All suits share the same 18 bones, so any of them can do anything.
//
//   var f = new Figure(look, Figure.Read("visor"));  f.At(place);  f.Pose("walk", t, dt, new Figure.How { Gone, Speed });
//
// What there is: stand, walk (it becomes a run by itself), rise and fall (in the air), climb (a ladder), hang (on a line), wave, sit,
// and drive (sitting, with his wrists at Hands).
using System;
using System.Collections.Generic;
using System.Linq;
using Godot;
using Hobnail.Rules;
using RS = Godot.RenderingServer;

namespace Hobnail.Game;

public sealed class Figure
{
    public static readonly string[] Suits = ["visor", "plated", "driller", "snow"], Names = ["Long visor", "Plated", "Heavy driller", "White"];
    /** Gone: metres walked, so that the feet keep to the ground at any speed. Hands: where his wrists are, in his own metres. */
    public record struct How(double Gone = 0, double Speed = 0, double Look = 0, double Nod = 0, double Climb = 0, (Vector3 L, Vector3 R)? Hands = null);

    /** One suit: made once, worn by as many as like. */
    public sealed class Suit { public string Id = ""; public string[] Bones = []; public readonly Dictionary<string, Vector3> Joints = new(); public ArrayMesh? Solid, Glass; }
    static readonly System.Text.RegularExpressions.Regex Fine = new("console|rivet|bolt|screw|lamp|key|button|grille|louvre|buckle|tab|eyes|brows|moustache|beard|headband|mark|vent|fin|muzzle|valve|screen|cross|computer|clasp|guard|panel|light|knob|dial|stencil|pin|claw tip|strip|socket|tip");
    static readonly Dictionary<string, Suit> read = new();
    public static Suit Read(Look look, string id)
    {
        if (read.TryGetValue(id, out var have)) return have; var (h, blocks) = Model.Open(Look.File($"dwarves/{id}.hob")); var buf = Model.Unzip(blocks[0]); var s = new Suit { Id = id, Bones = h.GetProperty("bones").EnumerateArray().Select(b => b.GetString()!).ToArray() }; foreach (var j in h.GetProperty("joints").EnumerateObject()) s.Joints[j.Name] = new(j.Value[0].GetSingle(), j.Value[1].GetSingle(), j.Value[2].GetSingle());
        foreach (var glass in new[] { false, true })
        {
            var pos = new List<Vector3>(); var nor = new List<Vector3>(); var col = new List<Color>(); var uv = new List<Vector2>(); var more = new List<byte>(); var rest = new List<float>(); var on = new List<float>(); var bones = new List<int>(); var weights = new List<float>(); var index = new List<int>(); var number = -1;
            foreach (var p in h.GetProperty("parts").EnumerateArray())
            {
                number++; var name = p.GetProperty("name").GetString()!; var made = p.GetProperty("mat").GetString()!; if (made == "glass" != glass) continue; int n = p.GetProperty("n").GetInt32(), t = p.GetProperty("t").GetInt32(), v0 = pos.Count; int O(string k) => p.GetProperty(k).GetInt32(); int P = O("pos"), N = O("nor"), C = O("col"), A = O("ao"), B = O("bend"), I = O("bones"), W = O("weights"), X = O("idx"); var mat = Array.IndexOf(Model.Mats, made); if (mat < 0) throw new System.IO.InvalidDataException("No such material: " + made); var plain = p.TryGetProperty("edge", out _);
                for (var i = 0; i < n; i++)
                {
                    float Q(int a) => BitConverter.ToInt16(buf, P + (a * n + i) * 2) / 20000f; var q = new Vector3(Q(0), Q(1), Q(2)); pos.Add(q); var m = new Vector3((sbyte)buf[N + i], (sbyte)buf[N + n + i], (sbyte)buf[N + 2 * n + i]); m = m == Vector3.Zero ? Vector3.Up : m.Normalized(); nor.Add(m); col.Add(Color.Color8(buf[C + i], buf[C + n + i], buf[C + 2 * n + i], buf[A + i])); uv.Add(Vector2.Zero); more.AddRange([(byte)mat, (byte)(number * 37 % 251 + 2), 0, (byte)(Fine.IsMatch(name) ? 1 : 0)]);
                    float mine = 0, sum = 0; for (var a = 0; a < 4; a++) { int b = buf[I + a * n + i]; var w = buf[W + a * n + i] / 255f; bones.Add(b); weights.Add(w); sum += w; if (b is > 1 and < 5) mine += w; } if (sum > 0) for (var a = 0; a < 4; a++) weights[^(a + 1)] /= sum; rest.AddRange([q.X, q.Y, q.Z, (buf[B + i] - 128) / 127f]); on.AddRange([m.X, m.Y, m.Z, mine]); // mine: how much of it belongs to his head, which he does not see himself
                }
                for (var i = 0; i < t * 3; i += 3) { int V(int k) => v0 + (plain ? k : n < 65536 ? BitConverter.ToUInt16(buf, X + k * 2) : BitConverter.ToInt32(buf, X + k * 4)); index.Add(V(i)); index.Add(V(i + 2)); index.Add(V(i + 1)); }
            }
            if (index.Count == 0) continue; var mesh = Look.Mesh(pos.ToArray(), nor.ToArray(), index.ToArray(), glass ? look.Glass : look.Figure, col.ToArray(), uv.ToArray(), more.ToArray(), rest.ToArray(), on.ToArray(), bones.ToArray(), weights.ToArray()); if (glass) s.Glass = mesh; else s.Solid = mesh;
        }
        return read[id] = s;
    }

    // ------------------------------------------------------------ the bones
    readonly Suit suit; readonly Dictionary<string, Vector3> bind = new(), p = new(); readonly Dictionary<string, Quaternion> q = new(); Dictionary<string, (Vector3 P, Quaternion Q)>? old; readonly (float, float) arm, leg; float lagX, lagZ, mix = 1; string what = ""; readonly Rid bones; readonly Rid[] things; readonly Rid glass, shade; bool own, shown = true;
    public readonly Look Look; public Transform3D Place = Transform3D.Identity;

    public Figure(Look look, Suit suit)
    {
        Look = look; this.suit = suit; Vector3 J(string n) => suit.Joints[n]; Vector3 S(string n, int s) => new(J(n).X * s, J(n).Y, J(n).Z); bind["hips"] = J("hips"); bind["chest"] = J("waist"); bind["head"] = J("neck"); bind["beardA"] = J(suit.Joints.ContainsKey("beard") ? "beard" : "neck"); bind["beardB"] = J(suit.Joints.ContainsKey("beardB") ? "beardB" : "neck"); bind["tool"] = Vector3.Zero;
        foreach (var (n, s) in new[] { ("L", 1), ("R", -1) }) { bind["arm" + n] = S("shoulder", s); bind["fore" + n] = S("elbow", s); bind["hand" + n] = S("wrist", s); bind["thigh" + n] = S("hip", s); bind["shin" + n] = S("knee", s); bind["foot" + n] = S("ankle", s); } foreach (var (n, v) in bind) { p[n] = v; q[n] = Quaternion.Identity; }
        float Far(string a, string b) => bind[a].DistanceTo(bind[b]); arm = (Far("armL", "foreL"), Far("foreL", "handL")); leg = (Far("thighL", "shinL"), Far("shinL", "footL"));
        bones = Look.Keep(RS.SkeletonCreate()); RS.SkeletonAllocateData(bones, suit.Bones.Length); var L = new List<Rid>();
        Rid Put(ArrayMesh m, bool shadow) { var i = look.Put(m.GetRid(), Transform3D.Identity, shadow); RS.InstanceAttachSkeleton(i, bones); RS.InstanceSetCustomAabb(i, new Aabb(new(-1.6f, -0.8f, -1.6f), new(3.2f, 3.4f, 3.2f))); L.Add(i); return i; }
        // his shadow is a picture of its own: it has a head also when he looks out of it
        var body = Put(suit.Solid!, false); RS.InstanceGeometrySetShaderParameter(body, "who", new Vector4(1.4f, 8.4f, 0, 0)); RS.InstanceGeometrySetShaderParameter(body, "dirt", new Vector4(0.478f, 0.29f, 0.173f, 0.2f)); shade = Put(suit.Solid!, true); RS.InstanceGeometrySetCastShadowsSetting(shade, RS.ShadowCastingSetting.ShadowsOnly); glass = suit.Glass != null ? Put(suit.Glass, false) : default; things = L.ToArray(); Pose("stand", 0, 0, default);
    }
    public void Free() { foreach (var i in things) Look.Drop(i); Look.Drop(bones); }
    public void Show(bool on) { if (on == shown) return; shown = on; foreach (var i in things) RS.InstanceSetVisible(i, on); if (on) Glass(); }
    /** Seen with his own eyes: no head, no visor in front of the camera. */
    public void Own(bool on) { if (on == own) return; own = on; RS.InstanceGeometrySetShaderParameter(things[0], "who", new Vector4(1.4f, 8.4f, on ? 1 : 0, 0)); Glass(); }
    void Glass() { if (suit.Glass != null) RS.InstanceSetVisible(glass, shown && !own); }
    public void At(Transform3D at) { Place = at; foreach (var i in things) RS.InstanceSetTransform(i, at); }
    /** A place on him now, in the world: "head", "handL" and so on. */
    public Vector3 Now(string bone, Vector3 of = default) => Place * (q[bone] * of + p[bone]);

    static Quaternion E(float x, float y, float z) => Quaternion.FromEuler(new(x, y, z)); // first the roll, then the pitch, then the yaw
    static float Soft(float k) { k = Mathf.Clamp(k, 0, 1); return k * k * (3 - 2 * k); }
    static Quaternion Arc(Vector3 a, Vector3 b) { a = a.Normalized(); b = b.Normalized(); var d = a.Dot(b); if (d > 0.999999f) return Quaternion.Identity; if (d < -0.99999f) return new Quaternion((Mathf.Abs(a.X) < 0.9f ? a.Cross(Vector3.Right) : a.Cross(Vector3.Up)).Normalized(), Mathf.Pi); var c = a.Cross(b); return new Quaternion(c.X, c.Y, c.Z, 1 + d).Normalized(); }
    Vector3 On(string bone, Vector3 point) => q[bone] * (point - bind[bone]) + p[bone];
    void Child(string bone, string of, Quaternion turn) { p[bone] = On(of, bind[bone]); q[bone] = (q[of] * turn).Normalized(); }
    /** Two bones from a joint to a goal; pole is where the middle joint would rather be. */
    void Reach(string a, string b, string c, string of, Vector3 goal, Vector3 pole, (float A, float B) l)
    {
        Vector3 from = On(of, bind[a]), d = goal - from; var far = Mathf.Max(Mathf.Min(d.Length(), (l.A + l.B) * 0.999f), Mathf.Abs(l.A - l.B) * 1.02f); d = d.Normalized(); float x = (l.A * l.A - l.B * l.B + far * far) / (2 * far), h = Mathf.Sqrt(Mathf.Max(0, l.A * l.A - x * x)); var side = (pole - d * pole.Dot(d)).Normalized();
        Vector3 mid = from + d * x + side * h, end = from + d * far; Quaternion Swing(Quaternion q0, Vector3 r0, Vector3 r1) => (Arc(q0 * r0, r1) * q0).Normalized(); p[a] = from; q[a] = Swing(q[of], bind[b] - bind[a], mid - from); p[b] = mid; q[b] = Swing(q[a], bind[c] - bind[b], end - mid); p[c] = end;
    }
    void Hand(string n, Vector3 wrist, Vector3 pole, float twist = 0) { Reach("arm" + n, "fore" + n, "hand" + n, "chest", wrist, pole, arm); var f = (p["hand" + n] - p["fore" + n]).Normalized(); q["hand" + n] = (new Quaternion(f, twist) * q["fore" + n]).Normalized(); }
    void Foot(string n, Vector3 ankle, float pitch) { var s = n == "L" ? 1 : -1; Reach("thigh" + n, "shin" + n, "foot" + n, "hips", ankle, new(s * 0.35f, 0, 1), leg); q["foot" + n] = E(pitch, 0, 0); }

    public void Pose(string now, double time, double step, How how)
    {
        if (now != what) { old = bind.Keys.ToDictionary(n => n, n => (p[n], q[n])); what = now; mix = 0; } float t = (float)(time % 3600), dt = (float)step, gone = (float)how.Gone, speed = (float)how.Speed, look = (float)how.Look, nod = (float)how.Nod; static float Sin(float a) => Mathf.Sin(a); static float Cos(float a) => Mathf.Cos(a);
        var A = bind["footL"]; float H0 = bind["hips"].Y, breath = Sin(t * 1.7f); float swayX = breath * 0.01f, swayZ = Sin(t * 0.6f) * 0.012f; var both = new[] { ("L", 1), ("R", -1) };
        if (what == "walk")
        {
            // up to about 2.4 m/s one foot is always down; faster, both leave the ground for a moment
            float run = Soft((speed - 1.6f) / 1.6f), stride = 0.3f + Mathf.Min(speed, 6) * 0.095f, w = (float)(how.Gone / (stride * 2) % 1) * Mathf.Tau, down = 0.56f - run * 0.2f;
            p["hips"] = new(Sin(w) * 0.028f * (1 - run), H0 - 0.03f - run * 0.03f + Mathf.Abs(run > 0.5f ? Sin(w + 0.6f) : Cos(w)) * (0.02f + run * 0.055f), 0); q["hips"] = E(0.05f + run * 0.12f, -Cos(w) * (0.13f + run * 0.07f), -Sin(w) * 0.045f); Child("chest", "hips", E(0.04f + run * 0.08f, Cos(w) * (0.2f + run * 0.14f), Sin(w) * 0.06f)); Child("head", "chest", E(-0.05f - run * 0.16f + nod, -Cos(w) * 0.07f + look, -Sin(w) * 0.03f));
            foreach (var (n, s, f) in new[] { ("L", 1, w), ("R", -1, w + Mathf.Pi) }) { var u = Mathf.PosMod(f / Mathf.Tau, 1); var up = u > down; float k = up ? (u - down) / (1 - down) : u / down, half = stride * down, z = up ? -half + 2 * half * Soft(k) : half - 2 * half * k, y = up ? Sin(k * Mathf.Pi) * (0.075f + run * 0.13f) : 0; Foot(n, new(A.X * (0.93f - run * 0.1f) * s, A.Y + y, z), up ? Sin(k * Mathf.Pi) * (0.35f + run * 0.5f) - k * 0.15f : 0); }
            var sw = Cos(w) * (0.13f + run * 0.13f); foreach (var (n, s) in both) Hand(n, On("chest", new(s * (0.585f - run * 0.08f), 0.52f + run * 0.13f + Mathf.Max(0, -sw * s) * run * 0.5f, 0.06f + run * 0.12f)) + new Vector3(0, 0, -sw * s), new(s * 0.9f, 0.1f, -0.7f), s * 0.55f); swayX = 0.06f + Sin(w * 2) * (0.05f + run * 0.12f); swayZ = Sin(w) * 0.09f;
        }
        else if (what is "rise" or "fall")
        {
            float f = what == "fall" ? 1 : 0, wob = Sin(t * 9) * 0.05f * f; p["hips"] = new(0, H0, 0); q["hips"] = E(0.1f - f * 0.05f, 0, wob * 0.5f); Child("chest", "hips", E(0.12f + f * 0.06f, 0, wob)); Child("head", "chest", E(-0.12f + f * 0.3f + nod, look, 0)); Foot("L", new(A.X * 1.1f, A.Y + 0.17f - f * 0.05f, 0.13f), 0.35f); Foot("R", new(-A.X * 1.15f, A.Y + 0.05f, -0.12f - f * 0.05f), 0.6f);
            foreach (var (n, s) in both) Hand(n, On("chest", new(s * (0.6f + f * 0.04f), 0.78f + f * 0.22f + Sin(t * 11 + s) * 0.04f * f, 0.12f)), new(s * 0.9f, -0.2f, -0.7f), s * 0.5f); swayX = -0.5f * f - 0.1f; swayZ = wob;
        }
        else if (what == "climb")
        {
            var w = (float)(how.Climb / 0.8 % 1) * Mathf.Tau; p["hips"] = new(Sin(w) * 0.03f, H0, -0.1f); q["hips"] = E(0, Sin(w) * 0.06f, 0); Child("chest", "hips", E(0.06f, -Sin(w) * 0.1f, Sin(w) * 0.04f)); Child("head", "chest", E(-0.22f + nod, look, 0)); foreach (var (n, s, f) in new[] { ("L", 1, w), ("R", -1, w + Mathf.Pi) }) { var k = Cos(f); Foot(n, new(A.X * 0.72f * s, A.Y + 0.12f + k * 0.11f, 0.17f), 0.1f); Hand(n, new(s * 0.24f, 1.18f - k * 0.12f, 0.3f), new(s * 0.9f, -0.5f, -0.4f), s * 0.4f); }
        }
        else if (what == "hang")
        {
            var w = Sin(t * 2.1f) * 0.12f; p["hips"] = new(0, H0, 0); q["hips"] = E(0.12f + w * 0.4f, 0, w); Child("chest", "hips", E(-0.05f, 0, -w * 0.4f)); Child("head", "chest", E(-0.35f + nod, look, 0)); Foot("L", new(A.X * 0.9f, A.Y + 0.06f + w * 0.2f, 0.1f + w), 0.5f); Foot("R", new(-A.X * 0.9f, A.Y + 0.02f - w * 0.2f, -0.05f - w), 0.6f); Hand("R", new(-0.1f, 1.5f, 0.16f), new(-0.9f, 0, -0.3f), -0.4f); Hand("L", On("chest", new(0.56f, 0.62f, 0.12f)), new(0.9f, 0.1f, -0.7f), 0.5f); swayX = -0.15f; swayZ = -w;
        }
        else
        {
            var sit = what is "sit" or "drive"; p["hips"] = new(Sin(t * 0.6f) * 0.006f, H0 - 0.012f + breath * 0.0025f - (sit ? 0.2f : 0), sit ? -0.02f : 0); q["hips"] = E(0.02f, 0, Sin(t * 0.6f) * 0.008f); Child("chest", "hips", E(0.045f + breath * 0.008f, Sin(t * 0.37f) * 0.025f, 0)); Child("head", "chest", E(-breath * 0.005f + Sin(t * 0.43f) * 0.02f + nod, Sin(t * 0.31f) * 0.14f + Sin(t * 0.83f) * 0.04f + look, 0));
            if (sit) { Foot("L", new(A.X * 1.1f, A.Y, 0.34f), 0); Foot("R", new(-A.X * 1.1f, A.Y, 0.36f), 0); } else { Foot("L", new(A.X * 1.04f, A.Y, 0.02f), 0); Foot("R", new(-A.X * 1.04f, A.Y, -0.02f), 0); }
            Hand("L", On("chest", new(0.575f, 0.485f + breath * 0.003f, 0.085f)), new(0.9f, 0.1f, -0.6f), 0.6f);
            if (how.Hands is { } g) { Hand("L", g.L, new(0.9f, -0.5f, -0.4f), 0.9f); Hand("R", g.R, new(-0.9f, -0.5f, -0.4f), -0.9f); } else if (what == "wave") Hand("R", On("chest", new(-0.52f + Sin(t * 9) * 0.09f, 1.28f, 0.18f)), new(-0.9f, -0.4f, -0.2f), -0.4f); else Hand("R", On("chest", new(-0.575f, 0.485f + breath * 0.003f, 0.085f)), new(-0.9f, 0.1f, -0.6f), -0.6f);
        }
        var lag = dt > 0 ? 1 - Mathf.Exp(-dt * 7) : 1; lagX += (swayX - lagX) * lag; lagZ += (swayZ - lagZ) * lag; Child("beardA", "head", E(-lagX, 0, lagZ)); Child("beardB", "beardA", E(-lagX * 1.3f, 0, lagZ * 1.4f));
        // from one movement into the next within a sixth of a second
        mix = dt > 0 ? Mathf.Min(1, mix + dt * 6) : 1; var into = Soft(mix); for (var i = 0; i < suit.Bones.Length; i++) { var n = suit.Bones[i]; Vector3 at = p[n]; var turn = q[n]; if (into < 1 && old != null) { at = old[n].P.Lerp(at, into); turn = old[n].Q.Slerp(turn, into); } RS.SkeletonBoneSetTransform(bones, i, new Transform3D(new Basis(turn), at - turn * bind[n])); }
    }
}
