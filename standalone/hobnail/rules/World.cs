// The whole world without a picture: the land, the machines on it, the truck with its room, and the clock. Every copy of the game has one
// of these, the one that hosts and the ones that joined. Which of them decides about what is in Post.cs.
//
//   var w = new World(id => model);     builds all of it, in the same order everywhere: Bodies[7] is the same machine for everybody
//                                       with false behind it only the truck, for a server: it keeps the truck, but nobody walks or drives there
//   w.Go(time)                          the clock: everything that goes by itself is where it is at that time
//   w.Step(dt, hands)                   the truck and the room. hands: only from whoever is at the wheel here
//   w.Told() / w.Hear(s)                the truck as numbers, and back
using System;
using System.Collections.Generic;
using System.Linq;
using static Hobnail.Rules.Maths;

namespace Hobnail.Rules;

public sealed class World
{
    public readonly Solids Solids = new(); public readonly List<Body> Bodies = new(); public readonly Body TruckBody, Dray; public readonly Truck Truck; public readonly Wagon Wagon; public readonly Room Room; public readonly Giant[] Giants; public readonly Body[] Things; public double Time;
    /** Trunks and rocks, in squares of 60 m: x, y, z, how thick, how high. */
    readonly Dictionary<(int, int), List<double[]>> trunks = new(); public readonly (double X, double Z, double Yaw) Home, StandAt;
    static readonly Dictionary<string, (double Size, double Fat, double Tall)> Herds = new() { ["trees"] = (175, 0.05, 0.9), ["stumps"] = (175, 0.045, 0.03), ["saplings"] = (175, 0.03, 0.9), ["spires"] = (150, 0.15, 1), ["bergs"] = (60, 0.24, 0.8), ["rocks"] = (2.6, 0.42, 0.5), ["stones"] = (1.5, 0.36, 3.2), ["crystals"] = (4.4, 0.12, 0.9) };

    public World(Func<string, Model> get, bool all = true)
    {
        if (all) foreach (var (name, h) in Herds) foreach (var r in Land.Grows[name]) { var size = h.Size; if (name == "rocks" && Kind(r[0], r[2]) == 2) size = 3.4; var fat = r[3] * size * h.Fat; if (fat < 0.4) continue; double[] q = [r[0], r[1], r[2], fat, r[3] * size * h.Tall]; int i = (int)Math.Floor(r[0] / 60), j = (int)Math.Floor(r[2] / 60); for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) { if (!trunks.TryGetValue((i + a, j + b), out var l)) trunks[(i + a, j + b)] = l = new(); l.Add(q); } }
        var at = Land.World.GetProperty("home"); double D(string k, int i) => at.GetProperty(k)[i].GetDouble(); Home = (D("truck", 0), D("truck", 1), at.GetProperty("yaw").GetDouble()); StandAt = (D("stand", 0), D("stand", 1), 0);
        TruckBody = new Body(get("burrow"), "truck"); Dray = new Body(get("dray"), "wagon"); Wagon = new Wagon(Dray); Truck = new Truck(TruckBody, Solids, Wagon) { Solid = Trunk, Own = ["house door", "steps", "pop-top", "canvas"] }; Bodies.Add(TruckBody); Bodies.Add(Dray);
        Giants = (all ? Giant.All : []).Select(g => new Giant(get(g.Is), g)).ToArray(); Bodies.AddRange(Giants); var n = 0; Things = (all ? Land.Things : []).Select(t => { var b = new Body(get(t.Is), $"{t.Is} {n++}") { X = t.X, Y = t.Y, Z = t.Z, Yaw = t.Yaw }; b.Place(); return b; }).ToArray(); Bodies.AddRange(Things);
        foreach (var b in Bodies) Solids.Add(b); Solids.Skip.Add(TruckBody); Solids.Skip.Add(Dray); foreach (var k in new[] { "hitch", "trailer", "front steer left", "front steer right" }) TruckBody.Rig.Set(k, 0); Truck.Put(Home.X, Home.Z, Home.Yaw); Room = new Room(get("snug"), TruckBody); Solids.Skip.Clear();
    }
    /** Which of the seven countries a place mostly belongs to. */
    public static int Kind(double x, double z) { Span<double> w = stackalloc double[7]; Land.Kinds(x, z, w); var b = 0; for (var i = 1; i < 7; i++) if (w[i] > w[b]) b = i; return b; }
    public (double X, double Z, double Deep)? Trunk(double x, double z, double y, double r)
    {
        if (!trunks.TryGetValue(((int)Math.Floor(x / 60), (int)Math.Floor(z / 60)), out var L)) return null; foreach (var q in L) { double dx = x - q[0], dz = z - q[2], d = Hypot(dx, dz); if (d < q[3] + r && y < q[1] + q[4] && y > q[1] - 30) return (dx / (d == 0 ? 1 : d), dz / (d == 0 ? 1 : d), q[3] + r - d); } return null;
    }

    public void Go(double time) { Time = Land.Time = time; foreach (var g in Giants) g.At(time); }
    /** The truck does not bump into itself or into its wagon. */
    public List<Happened> Drive(double dt, Hands hands) { Solids.Skip.Add(TruckBody); Solids.Skip.Add(Dray); Solids.Near(new(TruckBody.X, TruckBody.Y, TruckBody.Z), 60); var e = Truck.Step(dt, hands); Solids.Skip.Clear(); return e; }
    public string Couple() { Solids.Skip.Add(TruckBody); Solids.Skip.Add(Dray); Solids.Near(new(TruckBody.X, TruckBody.Y, TruckBody.Z), 60); var s = Truck.Couple(); Solids.Skip.Clear(); return s; }
    /** Goes through the feet that came down since the last time. */
    public IEnumerable<(Giant Who, Footfall Foot)> Falls(double a, double b) => Giants.SelectMany(g => g.Falls(a, b).Select(f => (g, f)));

    // ------------------------------------------------------------ the truck as numbers
    static readonly string[] Shown = ["hitch", "trailer", "front steer left", "front steer right", "steering wheel", "front arm left", "front arm right", "back arm left", "back arm right", "trailer arm left", "trailer arm right", "speed needle", "revs needle", "grip needle", "gear lever", "forge roof", "counter", "awning", "jack front left", "jack front right", "jack back left", "jack back right", "crane arm", "crane elbow"], ShownBack = ["drawbar", "front arm left", "front arm right", "back arm left", "back arm right"];
    public const int Parts = 2 * 6 + 9 + 24 + 5;
    public double[] Told()
    {
        double[] P(Body b) => [b.X, b.Y, b.Z, b.Yaw, b.Pitch, b.Roll]; var t = Truck; return [.. P(TruckBody), .. P(Dray), t.On ? 1 : 0, Wagon.Hooked ? 1 : 0, Wagon.Weight, t.Speed, t.Rolled, t.E.Rpm, t.E.Load, t.Spin, t.Back ? 1 : 0, .. Shown.Select(TruckBody.Rig.Get), .. ShownBack.Select(Dray.Rig.Get)];
    }
    public void Hear(double[] s)
    {
        void P(Body b, int i) { b.X = s[i]; b.Y = s[i + 1]; b.Z = s[i + 2]; b.Yaw = s[i + 3]; b.Pitch = s[i + 4]; b.Roll = s[i + 5]; b.Place(); } P(TruckBody, 0); P(Dray, 6); var t = Truck; t.On = s[12] > 0.5; Wagon.Hooked = s[13] > 0.5; Wagon.Weight = s[14]; t.Speed = s[15]; t.Rolled = s[16]; t.E.Rpm = s[17]; t.E.Load = s[18]; t.Spin = s[19]; t.Back = s[20] > 0.5;
        for (var i = 0; i < Shown.Length; i++) TruckBody.Rig.Set(Shown[i], s[21 + i]); for (var i = 0; i < ShownBack.Length; i++) Dray.Rig.Set(ShownBack[i], s[21 + Shown.Length + i]); t.Wheels(); TruckBody.Rig.Pose(); Dray.Rig.Pose();
    }
    /** Half way between two of those. Angles go round the short way. */
    public static double[] Between(double[] a, double[] b, double k) { var o = new double[a.Length]; for (var i = 0; i < a.Length; i++) o[i] = i is 12 or 13 or 20 ? b[i] : i < 12 && i % 6 >= 3 ? a[i] + Wrap(b[i] - a[i]) * k : a[i] + (b[i] - a[i]) * k; return o; }
}
