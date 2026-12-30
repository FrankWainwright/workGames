// How a machine moves: every joint has a value, and from those follows where every bone is. The same sums as joints.js.
//
//   rig.Set("boom", 20)        degrees for a hinge, metres for a slide or a track, turns for a wheel; kept within its limits
//   rig.Plant(0, p, turn)      puts the foot of leg 0 there (the machine's own metres); yaw, thigh and shin follow
//   rig.Bone[i]                where bone i is now, against where it was built. It is worked out when somebody asks, and not before
//
// Rams and ropes have no value of their own: they reach from one eye to the other, wherever those have gone.
using System;
using System.Collections.Generic;
using System.Linq;
using static Hobnail.Rules.Maths;

namespace Hobnail.Rules;

public sealed class Rig
{
    public sealed class Limb
    {
        public required Leg Leg; public V3 Out; public double Yaw0, L1, L2, A1, A2, S, Short, Turn; public int[] Bones = [];
    }

    public readonly Model Model; public readonly double[] V; public readonly Limb[] Legs; readonly Joint?[] joints; readonly int[] order, aims; readonly M4[] bone; bool old = true;
    /** The feet stay level with the world when the machine leans: a turn that undoes its lean. */
    public M4? Flat;
    /** Goes up each time something has moved, so that whoever draws it knows whether there is anything to do. */
    public int Turn { get; private set; }

    public Rig(Model model)
    {
        Model = model; var n = model.Bones.Length; V = new double[n]; bone = new M4[n]; Array.Fill(bone, M4.One); joints = model.Bones.Select(b => model.Move.TryGetValue(b, out var j) ? Copy(j) : null).ToArray();
        for (var i = 0; i < n; i++) if (joints[i] is { Kind: Kind.Load }) V[i] = 1;
        bool Aims(Joint j) => j.Kind is Kind.Ram or Kind.Line; int Deep(int i) { var d = 0; while (joints[i] is { } j) { i = j.Up; d++; } return d; }
        order = Enumerable.Range(0, n).Where(i => joints[i] is { } j && !Aims(j)).OrderBy(Deep).ToArray(); aims = Enumerable.Range(0, n).Where(i => joints[i] is { } j && Aims(j)).ToArray();
        foreach (var i in aims) { var j = joints[i]!; if (j.Kind == Kind.Ram) { var o = joints[j.To]!; j.EyeBone = o.Up; j.EyeAt = o.At; } else { j.EyeBone = j.To; j.EyeAt = j.End; } j.Rest = (j.EyeAt - j.At).Long; }
        Legs = model.Legs.Select(Study).ToArray();
    }
    static Joint Copy(Joint j) => new() { Name = j.Name, Kind = j.Kind, At = j.At, Axis = j.Axis, End = j.End, Up = j.Up, To = j.To, Lo = j.Lo, Hi = j.Hi, Rate = j.Rate, Heap = j.Heap, Grows = j.Grows };

    Limb Study(Leg l)
    {
        var o = new V3(l.Ankle.X - l.Pivot.X, 0, l.Ankle.Z - l.Pivot.Z).Unit(); (double, double) Flat_(V3 a, V3 b) { var d = b - a; return (d.X * o.X + d.Z * o.Z, d.Y); } double Phi((double X, double Y) v) => Math.Atan2(-v.Y, v.X);
        var u = Flat_(l.Hip, l.Knee); var w = Flat_(l.Knee, l.Ankle); int Id(string p) => Model.Index[$"{l.Name} {p}"];
        return new Limb { Leg = l, Out = o, Yaw0 = Math.Atan2(o.X, o.Z), L1 = Hypot(u.Item1, u.Item2), L2 = Hypot(w.Item1, w.Item2), A1 = Phi(u), A2 = Phi(w), S = Math.Sin(Phi(w) - Phi(u)) >= 0 ? 1 : -1, Bones = [Id("yaw"), Id("thigh"), Id("shin"), Id("foot")] };
    }

    public bool Has(string name) => Model.Index.TryGetValue(name, out var i) && joints[i] != null;
    public double Get(string name) => V[Model.Index[name]];
    public double Get(int i) => V[i];
    public void Set(string name, double value) => Set(Model.Index[name], value);
    public void Set(int i, double value) { var j = joints[i] ?? throw new ArgumentException($"{Model.Id} has no joint {Model.Bones[i]}"); V[i] = Within(value, j.Lo, j.Hi); }
    public void Set(Dictionary<string, double> values) { foreach (var (k, v) in values) Set(k, v); }

    /** Puts the ankle of a leg where the foot stands on p; turn: which way the foot points, 0 is as built. Gives how far it falls short. */
    public double Plant(int k, V3 p, double turn = 0)
    {
        var l = Legs[k]; var g = l.Leg; double x = p.X - g.Pivot.X, z = p.Z - g.Pivot.Z, y = p.Y + g.Sole; Joint jy = joints[l.Bones[0]]!, jt = joints[l.Bones[1]]!, js = joints[l.Bones[2]]!;
        var yaw = Within(Wrap(Math.Atan2(x, z) - l.Yaw0), jy.Lo * Rad, jy.Hi * Rad);
        // in the plane of the leg, from its hip
        double far = Math.Cos(Math.Atan2(x, z) - l.Yaw0 - yaw) * Hypot(x, z) - ((g.Hip.X - g.Pivot.X) * l.Out.X + (g.Hip.Z - g.Pivot.Z) * l.Out.Z), up = y - g.Hip.Y, d = Within(Hypot(far, up), Math.Abs(l.L1 - l.L2) * 1.001, (l.L1 + l.L2) * 0.9995), b0 = Math.Atan2(-up, far);
        double a = Math.Acos(Within((l.L1 * l.L1 + d * d - l.L2 * l.L2) / (2 * l.L1 * d), -1, 1)), b = Math.Acos(Within((l.L2 * l.L2 + d * d - l.L1 * l.L1) / (2 * l.L2 * d), -1, 1));
        double t1 = Within(Wrap(b0 - l.S * a - l.A1), jt.Lo * Rad, jt.Hi * Rad), t2 = Within(Wrap(b0 + l.S * b - l.A2 - t1), js.Lo * Rad, js.Hi * Rad);
        V[l.Bones[0]] = yaw / Rad; V[l.Bones[1]] = t1 / Rad; V[l.Bones[2]] = t2 / Rad; l.Turn = turn;
        double p1 = l.A1 + t1, p2 = l.A2 + t1 + t2; return l.Short = Hypot(l.L1 * Math.Cos(p1) + l.L2 * Math.Cos(p2) - far, -l.L1 * Math.Sin(p1) - l.L2 * Math.Sin(p2) - up);
    }

    /** Everything has moved. */
    public void Pose() { old = true; Turn++; }
    public M4[] Bone { get { if (old) Work(); return bone; } }
    public V3 At(string name, V3 p) => Bone[Model.Index[name]].Point(p);
    /** How far each ram is out: 0 all the way in, 1 all the way out. Anything outside says that the machine tears itself apart. */
    public IEnumerable<(string Name, double Out)> Rams() { if (old) Work(); return Model.Rams.Select(r => (r.A, (joints[Model.Index[r.A]]!.Now - r.Lo) / Math.Max(r.Hi - r.Lo, 1e-6))); }

    void Work()
    {
        old = false;
        foreach (var i in order)
        {
            var j = joints[i]!; ref readonly var up = ref bone[j.Up]; var v = V[i];
            switch (j.Kind)
            {
                case Kind.Slide: bone[i] = up * M4.At(j.Axis * v); break;
                case Kind.Hinge: bone[i] = up * M4.About(j.Axis, j.At, v * Rad); break;
                case Kind.Spin: bone[i] = up * M4.About(j.Axis, j.At, v * 2 * Math.PI); break;
                case Kind.Track: bone[i] = up; break;
                case Kind.Load: // what it carries: gone at 0; a heap sinks onto its floor as it gets less
                    if (v <= 0.001) { bone[i] = new(V3.Zero, V3.Zero, V3.Zero, up.Point(j.At)); break; }
                    var a = M4.One; if (j.Heap) { a.Y = new(0, v, 0); a.O = new(0, j.At.Y * (1 - v), 0); }
                    if (j.Grows == 'x') { a.X = new(v, 0, 0); a.O = new(j.At.X * (1 - v), a.O.Y, a.O.Z); } else if (j.Grows != ' ') { a.Z = new(0, 0, v); a.O = new(a.O.X, a.O.Y, j.At.Z * (1 - v)); }
                    bone[i] = up * a; break;
                case Kind.Ball: // a foot goes where the leg takes it, but does not lean with it
                    var at = up.Point(j.At); var l = Array.Find(Legs, g => g.Bones[3] == i); var m = M4.About(new(0, 1, 0), V3.Zero, l?.Turn ?? 0); if (Flat is { } f) m = f * m;
                    m.O = at - m.Way(j.At); bone[i] = m; break;
            }
        }
        foreach (var i in aims)
        {
            var j = joints[i]!; ref readonly var up = ref bone[j.Up]; V3 from = up.Point(j.At), to = bone[j.EyeBone].Point(j.EyeAt), d = to - from; var L = d.Long; if (L == 0) L = 1e-6; j.Now = L;
            var m = M4.Swing(up.Way(j.Axis).Unit(), d * (1 / L)) * new M4(up.X, up.Y, up.Z, V3.Zero);
            if (j.Kind == Kind.Line) { var k = L / j.Rest - 1; var a = j.Axis; m *= new M4(new(1 + k * a.X * a.X, k * a.Y * a.X, k * a.Z * a.X), new(k * a.X * a.Y, 1 + k * a.Y * a.Y, k * a.Z * a.Y), new(k * a.X * a.Z, k * a.Y * a.Z, 1 + k * a.Z * a.Z), V3.Zero); } // stretched along its own axis
            m.O = V3.Zero; m.O = from - m.Way(j.At); bone[i] = m;
        }
    }
}

/** A machine that stands or goes somewhere in the world. */
public class Body
{
    public readonly Model Model; public readonly Rig Rig; public string Key; public double X, Y, Z, Yaw, Pitch, Roll; public M4 M = M4.One, Inv = M4.One;
    /** Which way a crawler has gone, in metres: its tracks take along whoever stands on them. */
    public double Gone;
    public Body(Model model, string? key = null) { Model = model; Key = key ?? model.Id; Rig = new Rig(model); Rig.Set(model.Stance); Rig.Pose(); }
    public void Place() { M = M4.Stand(new(X, Y, Z), Yaw, Pitch, Roll); Inv = M.Back(); }
    public V3 World(V3 p) => M.Point(p);
    public V3 World(V3 p, int bone) => M.Point(Rig.Bone[bone].Point(p));
    public V3 World(V3 p, string bone) => M.Point(Rig.At(bone, p));
    public V3 Local(V3 p) => Inv.Point(p);
}
