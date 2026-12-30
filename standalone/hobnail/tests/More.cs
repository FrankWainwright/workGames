using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Hobnail.Rules;

namespace Hobnail.Tests;

public static partial class Program
{
    static IEnumerable<(string Name, Action Go)> More() => [("walk", WalkPart), ("giants", GiantPart), ("rides", RidePart), ("world", WorldPart), ("post", PostPart)];

    static Body Stand(string id, double x, double y, double z, double yaw) { var b = new Body(Get(id)) { X = x, Y = y, Z = z, Yaw = yaw }; b.Place(); return b; }

    static void WalkPart()
    {
        var S = new Solids(); var who = gold.GetProperty("stands").EnumerateArray().Select(e => Stand(e[0].GetString()!, e[1].GetDouble(), e[2].GetDouble(), e[3].GetDouble(), e[4].GetDouble())).ToArray(); foreach (var b in who) S.Add(b); var room = new Room(Get("snug"), who[0]); var n = 0;
        foreach (var e in gold.GetProperty("walks").EnumerateArray())
        {
            n++; var w = new Walker(S) { Home = room }; Land.Time = 0; var from = Row(e.GetProperty("from")); w.Put(from[0], from[1]); room.DoorTo = room.Open = 1; int k = 0, row = 0; double t = 0, off = 0; var events = new List<string>(); var want = e.GetProperty("at").EnumerateArray().ToArray();
            foreach (var h in e.GetProperty("hands").EnumerateArray())
            {
                double H(int i) => h.GetArrayLength() > i ? h[i].GetDouble() : 0; V3? aim = h.GetArrayLength() > 6 ? P(h[6]) : null;
                for (var i = 0; i < H(0) * 60; i++, k++)
                {
                    Land.Time = t += 1 / 60.0; room.Step(1 / 60.0, false, 9, t); var o = w.P + new V3(0, 1.1, 0); foreach (var ev in w.Step(1 / 60.0, new Moves(H(1), H(2), H(3), H(4) > 0, H(5) > 0, false, o, aim is { } a ? (a - o).Unit() : default))) events.Add($"{k} {ev.Kind}");
                    if (k % 15 != 14) continue; var g = Row(want[row]); var mode = want[row++][7].GetString(); off = Math.Max(off, (w.P - new V3(g[0], g[1], g[2])).Long); for (var c = 0; c < 3; c++) Same(w.P[c], g[c], 0.02, $"walk {n} after {t:F2} s ({mode})"); Same(Maths.Wrap(w.Yaw - g[3]), 0, 0.01, $"walk {n}, yaw"); Check(w.Mode.ToString().ToLowerInvariant() == mode, $"walk {n} after {t:F2} s: {w.Mode} instead of {mode}");
                }
            }
            Check(string.Join(",", events) == string.Join(",", e.GetProperty("events").EnumerateArray().Select(v => $"{v[0].GetInt32()} {v[1].GetString()}")), $"walk {n}: other things happened: {string.Join(", ", events)}"); Console.WriteLine($"  walk {n}: {t:F0} s, never more than {off * 1000:F1} mm from the browser's dwarf");
        }
    }

    /** Feet stand still, legs reach them, nothing jumps, and it does not matter from where one comes to a time. */
    static void GiantPart()
    {
        foreach (var way in Giant.All)
        {
            var g = new Giant(Get(way.Is), way); var twin = new Giant(Get(way.Is), way); double most = 0, slip = 0, turn = 0, shortest = 1e9, tilt = 0; int steps = 0; var was = new V3[g.Model.Legs.Length]; var up = new bool[was.Length]; V3 at = default; double yaw = 0; const double dt = 1 / 30.0;
            foreach (var start in new[] { 0.0, 5000 })
            {
                for (var i = 0; i < 30 * 40; i++)
                {
                    var t = start + i * dt; g.At(t); var p = new V3(g.X, g.Y, g.Z); if (i > 0) { most = Math.Max(most, (p - at).Long / dt); turn = Math.Max(turn, Math.Abs(Maths.Wrap(g.Yaw - yaw)) / dt); } at = p; yaw = g.Yaw; Check(g.Short < 0.5, $"{way.Name} at {t:F1} s: a leg is {g.Short:F1} m too short"); tilt = Math.Max(tilt, Math.Max(Math.Abs(g.Pitch), Math.Abs(g.Roll)));
                    for (var k = 0; k < was.Length; k++) { var leg = g.Rig.Legs[k]; var sole = g.World(leg.Leg.Ankle - new V3(0, leg.Leg.Sole, 0), leg.Bones[3]); var aim = g.FootAt(k); Check((sole - aim).Long < 0.6, $"{way.Name}: foot {k} is {(sole - aim).Long:F2} m from where it should stand"); if (i > 0 && aim == was[k]) slip = Math.Max(slip, 0); was[k] = aim; }
                }
                steps += g.Falls(start, start + 40).Count();
            }
            twin.At(9000); twin.At(5017.3); g.At(5017.3); Check((new V3(twin.X, twin.Y, twin.Z) - new V3(g.X, g.Y, g.Z)).Long == 0 && twin.Rig.V.SequenceEqual(g.Rig.V), $"{way.Name} is not the same for two people"); Check(most < way.Speed * 1.9 + 1.5, $"{way.Name} jumps: {most:F1} m/s"); Check(tilt < 0.35, $"{way.Name} leans {tilt:F2}"); _ = shortest; if (way.Gait is { } q) Check(Math.Abs(steps - 80 / q.T * was.Length) <= was.Length, $"{way.Name}: {steps} steps in 80 s");
            // a foot that is down stays: ask twice within the time that it stands
            foreach (var f in g.Falls(100, 160)) { g.At(f.When + 0.01); var a = g.FootAt(f.Leg); g.At(f.When + way.Gait!.T * way.Gait.Down - 0.01); Check((g.FootAt(f.Leg) - a).Long < 1e-6 && (a - f.At).Long < 1e-6, $"{way.Name}: a foot that is down moves"); }
            Console.WriteLine($"  {way.Name}: up to {most:F1} m/s, turns {turn / Maths.Rad:F1} degrees a second, leans {tilt / Maths.Rad:F0} degrees, {steps} steps in 80 s");
        }
    }

    /** He stands on a giant while it walks: he has to go where it goes. Not on its feet, which go under water, and not on the lamp, which tips him off. */
    static void RidePart()
    {
        foreach (var (id, seats) in new[] { ("cloudwader", new[] { "back" }), ("lamplighter 1", ["gallery"]), ("graveyard", ["street", "roof"]) })
        {
            var way = Giant.All.First(q => q.Key == id); var g = new Giant(Get(way.Is), way); var S = new Solids(); S.Add(g); foreach (var seat in g.Model.Seats.Where(s => seats.Contains(s.Name)))
            {
                g.At(10); var w = new Walker(S); w.Aboard(g, seat); var t = 10.0; for (var i = 0; i < 60; i++) { g.At(t += 1 / 60.0); w.Step(1 / 60.0, default); } if (w.On == null) { Check(false, $"{id}, {seat.Name}: he does not stand on it"); continue; } var h = Walker.Keep(w.P, g, w.On.Bone); var far = 0.0;
                for (var i = 0; i < 60 * 12; i++) { g.At(t += 1 / 60.0); w.Step(1 / 60.0, default); far = Math.Max(far, (w.P - Walker.Now(h)).Long); } Check(far < 0.6 && w.On?.Who == g, $"{id}, {seat.Name}: {far:F2} m from where he stood after 12 s");
            }
        }
    }

    static World? world; static World All() => world ??= new World(Get);
    static void WorldPart()
    {
        var w = All(); w.Go(0); Console.WriteLine($"  {w.Bodies.Count} machines and houses"); var t = w.Truck; t.Start(); var time = 0.0; for (var i = 0; i < 60 * 20; i++) { w.Go(time += 1 / 60.0); w.Drive(1 / 60.0, new Hands(0, i < 700 ? 1 : 0, i > 900)); w.Room.Step(1 / 60.0, t.On, 9, time); } Check(Maths.Hypot(w.TruckBody.X - w.Home.X, w.TruckBody.Z - w.Home.Z) > 20, "the truck does not leave"); t.Stop();
        for (var i = 0; i < 200; i++) { w.Go(time += 1 / 60.0); w.Room.Step(1 / 60.0, false, 9, time); } w.Room.Use("door"); for (var i = 0; i < 90; i++) w.Room.Step(1 / 60.0, false, 9, time);
        // another copy that hears about it stands the same way
        var o = new World(Get); o.Go(time); o.Hear(w.Told()); o.Room.Hear(w.Room.Told()); for (var i = 0; i < 90; i++) o.Room.Step(1 / 60.0, false, 9, time); foreach (var p in new[] { new V3(0, 2, 3), new(1, 1, -1) }) Check((o.TruckBody.World(p) - w.TruckBody.World(p)).Long < 1e-9, "the truck is somewhere else"); Check((o.TruckBody.World(new(0, 1, -8), "trailer") - w.TruckBody.World(new(0, 1, -8), "trailer")).Long < 1e-9 && (o.Dray.World(V3.Zero) - w.Dray.World(V3.Zero)).Long < 1e-9, "what it pulls is somewhere else"); o.Room.Hear(w.Room.Told()); Check(o.Room.Told().SequenceEqual(w.Room.Told()) && Math.Abs(o.Room.Open - w.Room.Open) < 0.01, "the room is not the same");
        // the wheel changes hands: the other copy drives on from where it stands
        o.Truck.Start(); var was = o.TruckBody.World(V3.Zero); for (var i = 0; i < 5; i++) { o.Go(time += 1 / 60.0); o.Drive(1 / 60.0, default); } Check((o.TruckBody.World(V3.Zero) - was).Long < 0.05, "the truck jumps when somebody else takes the wheel");
        // he walks in at the door, sits down, and can use everything that he can reach
        var d = new Walker(w.Solids) { Home = w.Room, Solid = w.Trunk }; if (w.Room.DoorTo == 0) w.Room.Use("door"); for (var i = 0; i < 120; i++) w.Room.Step(1 / 60.0, false, 9, time); var at = w.TruckBody.World(new(-5.5, 1, Room.Door)); d.Put(at.X, at.Z); for (var i = 0; i < 240 && d.Room == null; i++) { w.Go(time += 1 / 60.0); w.Room.Step(1 / 60.0, false, 9, time); d.Step(1 / 60.0, new Moves(0, 1, w.TruckBody.Yaw + Math.PI / 2)); } Check(d.Room != null, "he does not get into the truck"); if (d.Room == null) return;
        for (var i = 0; i < 90; i++) { w.Go(time += 1 / 60.0); w.Room.Step(1 / 60.0, false, 9, time); d.Step(1 / 60.0, new Moves(0, 1, w.TruckBody.Yaw + Math.PI / 2)); } var eye = w.Room.Eyes(d); var none = Room.Spots.Count(s => { var q = w.TruckBody.World(s.At) - eye; return w.Room.Look(eye, q.Unit(), false, null)?.Id == s.Id; }); Check(none > 8, $"from the middle of the room he can reach {none} things"); foreach (var s in Room.Spots.Where(s => s.Does == "room")) { w.Room.Use(s.Id); w.Room.Step(1 / 60.0, false, 9, time); } w.Room.Sit(d, "back"); d.Step(1 / 60.0, default); Check(d.Perch == "back", "he does not sit"); for (var i = 0; i < 30; i++) d.Step(1 / 60.0, new Moves(0, 1)); Check(d.Perch == null, "he does not get up");
    }

    static void PostPart()
    {
        var w = All(); w.Go(500); var g = w.Giants[0]; var d = new Walker(w.Solids) { Home = w.Room }; d.Aboard(g, g.Model.Seats.First(s => s.Name == "back")); for (var i = 0; i < 30; i++) { w.Go(500 + i / 60.0); d.Step(1 / 60.0, new Moves(0.3, 1, 1)); }
        var sent = Dwarf.Of(w, d, 1.2, 0.1, false, w.Time); var got = Dwarf.Open(sent.Pack()); Check(got is { } a && (a.In(w).P - d.P).Long < 0.002 && Math.Abs(Maths.Wrap(a.In(w).Yaw - d.Yaw)) < 1e-4, "he comes out of the post somewhere else"); Check(sent.Who == 2, $"he stands on body {sent.Who}"); w.Go(530); Check(got is { } b && (b.In(w).P - Walker.Now(d.On!)).Long < 0.01, "he does not go with the giant when the news is late"); Console.WriteLine($"  a dwarf is {sent.Pack().Length} bytes, the truck {World.Parts * 4}"); Check(w.Told().Length == World.Parts, $"the truck is {w.Told().Length} numbers");
        // rubbish from outside
        var dice = new Random(5); for (var i = 0; i < 3000; i++) { var s = sent.Pack(); if (i % 3 == 0) s = s[..dice.Next(s.Length)]; else for (var k = 0; k < 6; k++) s[dice.Next(s.Length)] = (byte)dice.Next(256); if (Dwarf.Open(s) is { } q) { var (p, _) = q.In(w); Check(p.Sane, "rubbish puts him nowhere"); _ = q.Hook(w); } }
        // late, twice and in the wrong order
        var L = new Later<double[]>(0.1); foreach (var t in new[] { 0.0, 0.05, 0.15, 0.1, 0.15, 0.2, 0.3 }) L.Add(t, [t * 10]); double last = -1; for (var t = 0.1; t < 0.45; t += 0.01) { var (x, y, k) = L.At(t)!.Value; var v = x[0] + (y[0] - x[0]) * k; Check(v >= last - 1e-9 && Math.Abs(v - Math.Min(t - 0.1, 0.3) * 10) < 1e-6, $"at {t:F2} s it shows {v:F2}"); last = v; }
        // the clock: answers take from 20 to 200 ms, and one way takes longer than the other
        var c = new Clock(); const double real = 1234.5; double mine = 0, worst = 0; for (var i = 0; i < 60 * 60; i++) { mine = i / 60.0; if (i % 120 == 0) { double go = 0.01 + dice.NextDouble() * 0.09, back = 0.01 + dice.NextDouble() * 0.09; c.Hear(mine, mine + go + back, mine + go + real); } var now = c.Now(mine, 1 / 60.0); if (i > 60 * 20) worst = Math.Max(worst, Math.Abs(now - mine - real)); } Check(worst < 0.05, $"the clock is {worst * 1000:F0} ms off"); Console.WriteLine($"  the clock is at most {worst * 1000:F0} ms off");
    }
}
