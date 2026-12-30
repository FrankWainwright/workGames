// Checks the rules without the engine: dotnet run -c Release --project tests [part …]
// What the browser game answers is in golden.json (tools/golden.cjs); the C# rules have to say the same.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.Json;
using Hobnail.Rules;

namespace Hobnail.Tests;

public static partial class Program
{
    static string root = ""; static JsonElement gold; static int failed;
    static readonly Dictionary<string, Model> models = new();
    static Model Get(string id) { lock (models) return models.TryGetValue(id, out var m) ? m : models[id] = Model.Read(File.ReadAllBytes(Path.Combine(root, "assets/models", id + ".hob"))); }
    static double[] Row(JsonElement e) => e.EnumerateArray().Where(v => v.ValueKind == JsonValueKind.Number).Select(v => v.GetDouble()).ToArray();
    static V3 P(JsonElement e) => V3.Of(Row(e));
    static void Check(bool ok, string what) { if (ok) return; failed++; if (failed < 30) Console.WriteLine("  WRONG: " + what); }
    static void Same(double a, double b, double by, string what) => Check(Math.Abs(a - b) <= by, $"{what}: {a:G7} instead of {b:G7}");

    public static int Main(string[] args)
    {
        for (root = AppContext.BaseDirectory; !File.Exists(Path.Combine(root, "assets/land.bin")); root = Path.GetDirectoryName(root) ?? throw new Exception("Where is assets/?")) { }
        Land.Load(File.ReadAllBytes(Path.Combine(root, "assets/land.bin")), File.ReadAllBytes(Path.Combine(root, "assets/world.json"))); gold = JsonDocument.Parse(File.ReadAllText(Path.Combine(root, "tests/golden.json"))).RootElement;
        var parts = new (string Name, Action Go)[] { ("land", LandPart), ("rigs", RigPart), ("solid", SolidPart), ("tow", TowPart), ("drive", DrivePart) }.Concat(More()).ToArray(); var bad = new List<string>();
        foreach (var (name, go) in parts.Where(p => args.Length == 0 || args.Contains(p.Name))) { failed = 0; var t = Stopwatch.StartNew(); try { go(); } catch (Exception e) { failed++; Console.WriteLine(e); } Console.WriteLine($"{(failed == 0 ? "pass" : "FAIL")}  {name} ({t.ElapsedMilliseconds} ms){(failed > 0 ? $", {failed} wrong" : "")}"); if (failed > 0) bad.Add(name); }
        Console.WriteLine(bad.Count == 0 ? "All rules agree." : "Failed: " + string.Join(", ", bad)); return bad.Count;
    }

    static void LandPart()
    {
        Land.Time = 12.5;
        foreach (var e in gold.GetProperty("land").EnumerateArray())
        {
            var r = Row(e); double x = r[0], z = r[1]; var n = Land.Lie(x, z); var g = Ground.At(x, z); var w = $"at {x:F0}, {z:F0}: ";
            Same(Land.At(x, z), r[2], 1e-4, w + "height"); Same(Land.Foot(x, z), r[3], 1e-4, w + "foot"); Same(Land.Wet(x, z), r[4], 1e-4, w + "wet"); Same(Land.Calm(x, z), r[5], 1e-5, w + "calm"); Same(Land.Road(x, z), r[6], 1e-4, w + "road"); Same(n.X, r[7], 1e-4, w + "slope"); Same(n.Y, r[8], 1e-4, w + "slope"); Same(n.Z, r[9], 1e-4, w + "slope");
            Same(Ground.SoftAt(x, z), r[10], 1e-3, w + "soft"); Same(g.Grip, r[11], 1e-3, w + "grip"); Same(g.Drag, r[12], 1e-3, w + "drag"); Same(g.Sink, r[13], 1e-3, w + "sink"); Check(g.Name == e[14].GetString(), $"{w}{g.Name} instead of {e[14].GetString()}");
        }
        var i = 0; foreach (var w in Land.Ways) for (var k = 0; k < 5; k++) { var r = Row(gold.GetProperty("ways")[i++]); var p = w.At(r[0]); Same(p.X, r[1], 1e-3, w.Id); Same(p.Z, r[2], 1e-3, w.Id); Same(Maths.Wrap(p.Yaw - r[3]), 0, 1e-4, w.Id); }
    }

    static void RigPart()
    {
        foreach (var e in gold.GetProperty("rigs").EnumerateArray())
        {
            var id = e.GetProperty("id").GetString()!; var m = Get(id); var r = new Rig(m); foreach (var s in e.GetProperty("sets").EnumerateArray()) r.Set(s[0].GetString()!, s[1].GetDouble());
            foreach (var l in e.GetProperty("legs").EnumerateArray()) Same(r.Plant(l[0].GetInt32(), P(l[1]), l[2].GetDouble()), l[3].GetDouble(), 1e-3, id + ": how far a leg falls short");
            r.Pose(); var i = 0; foreach (var b in e.GetProperty("bones").EnumerateArray()) { var g = Row(b); var q = r.Bone[i]; double[] mine = [q.X.X, q.X.Y, q.X.Z, q.Y.X, q.Y.Y, q.Y.Z, q.Z.X, q.Z.Y, q.Z.Z, q.O.X, q.O.Y, q.O.Z]; for (var k = 0; k < 12; k++) Same(mine[k], g[k], k < 9 ? 2e-5 : 2e-3 + m.Tall * 1e-6, $"{id}, {m.Bones[i]}, {k}"); i++; }
            i = 0; foreach (var q in r.Rams()) Same(q.Out, gold.GetProperty("rigs").EnumerateArray().First(x => x.GetProperty("id").GetString() == id).GetProperty("rams")[i++].GetDouble(), 1e-3, id + ": " + q.Name);
        }
    }

    static void SolidPart()
    {
        var S = new Solids(); foreach (var (id, x, z, yaw) in new[] { ("burrow", 0.0, 0.0, 0.4), ("bench", 8, 2, 1) }) { var m = Get(id); var b = new Body(m) { X = x, Y = 3, Z = z, Yaw = yaw }; for (var i = 0; i < m.Bones.Length; i++) if (m.Move.TryGetValue(m.Bones[i], out var j) && j.Kind is not (Kind.Ram or Kind.Line or Kind.Ball)) b.Rig.Set(i, j.Kind == Kind.Load ? 1 : 0); b.Rig.Pose(); b.Place(); S.Add(b); }
        S.Near(new(0, 4, 0), 40);
        foreach (var e in gold.GetProperty("rays").EnumerateArray()) { var h = S.Ray(P(e[0]), P(e[1]), 30); var none = e[2].ValueKind == JsonValueKind.Null; Check(h == null == none, $"ray from {P(e[0])}: {(none ? "nothing" : e[3].GetString())} is there"); if (h == null || none) continue; var r = Row(e[2]); Same(h.T, r[0], 1e-3, "how far a ray goes"); }
        foreach (var e in gold.GetProperty("pushes").EnumerateArray()) { var h = S.Push(P(e[0]), 0.6); var none = e[1].ValueKind == JsonValueKind.Null; Check(h == null == none, $"push at {P(e[0])}"); if (h is not { } q || none) continue; var r = Row(e[1]); Same(q.Deep, r[0], 1e-3, "how deep"); }
    }

    static void TowPart()
    {
        foreach (var e in gold.GetProperty("paths").EnumerateArray())
        {
            var j = e.GetProperty("s"); double D(string k) => j.GetProperty(k).GetDouble(); var s = new Train { Steer = D("steer"), Bar = D("bar"), Table = D("table"), Long = D("long"), Wag = j.GetProperty("wag").ValueKind == JsonValueKind.Null ? null : D("wag") }; double? ask = e.GetProperty("ask").ValueKind == JsonValueKind.Null ? null : e.GetProperty("ask").GetDouble();
            Same(Tow.Wheel(s, ask ?? 0), e.GetProperty("wheel").GetDouble(), 1e-6, "the wheel"); var path = Tow.Path(s, 14, 0.4, ask).Where((_, k) => k % 5 == 0).ToArray(); var want = e.GetProperty("path").EnumerateArray().Select(Row).ToArray(); Check(path.Length == want.Length, $"a path of {path.Length} instead of {want.Length}");
            for (var i = 0; i < Math.Min(path.Length, want.Length); i++) { Same(path[i].X, want[i][0], 1e-5, "path"); Same(path[i].Z, want[i][1], 1e-5, "path"); Same(path[i].Yaw, want[i][2], 1e-5, "path"); Same(path[i].Bent, want[i][3], 1e-5, "path"); }
        }
    }

    static void DrivePart()
    {
        var n = 0;
        foreach (var e in gold.GetProperty("drives").EnumerateArray())
        {
            var at = Row(e.GetProperty("at0")); var wagon = e.GetProperty("wagon").GetBoolean(); double x = at[0], z = at[1], yaw = at[2]; Land.Time = 0; n++;
            var a = new Body(Get("burrow")) { X = x, Z = z, Yaw = yaw, Y = Land.Foot(x, z, 0.85) }; foreach (var k in new[] { "hitch", "trailer", "front steer left", "front steer right" }) a.Rig.Set(k, 0); a.Rig.Pose(); a.Place();
            var w = new Body(Get("dray")) { X = x - Math.Sin(yaw) * 14, Z = z - Math.Cos(yaw) * 14, Yaw = yaw }; w.Y = Land.Foot(w.X, w.Z, 0.85); w.Place(); var haul = new Wagon(w) { Weight = e.GetProperty("weight").GetDouble() };
            var t = new Truck(a, null, wagon ? haul : null) { Help = e.GetProperty("help").GetString()! }; t.Start(); var want = e.GetProperty("at").EnumerateArray().Select(Row).ToArray(); var events = new List<string>(); int step = 0, row = 0; double time = 0, off = 0;
            foreach (var h in e.GetProperty("hands").EnumerateArray()) for (var i = 0; i < h[0].GetDouble() * 60; i++, step++)
            {
                Land.Time = time += 1 / 60.0; foreach (var ev in t.Step(1 / 60.0, new Hands(h[1].GetDouble(), h[2].GetDouble(), h.GetArrayLength() > 3 && h[3].GetDouble() > 0))) events.Add($"{step} {ev.Kind}");
                if (step % 30 != 29) continue; var g = want[row++]; double[] mine = [a.X, a.Y, a.Z, a.Yaw, a.Pitch, a.Roll, t.Speed, t.E.Gear, t.E.Rpm, a.Rig.Get("hitch"), a.Rig.Get("trailer"), wagon ? w.X : 0, wagon ? w.Y : 0, wagon ? w.Z : 0]; double[] by = [0.02, 0.02, 0.02, 0.002, 0.002, 0.002, 0.01, 0, 3, 0.1, 0.1, 0.03, 0.03, 0.03]; string[] name = ["x", "y", "z", "yaw", "pitch", "roll", "speed", "gear", "rpm", "hitch", "trailer", "wagon x", "wagon y", "wagon z"];
                for (var k = 0; k < 14; k++) Same(mine[k], g[k], by[k], $"drive {n} after {time:F1} s, {name[k]}"); off = Math.Max(off, Maths.Hypot(a.X - g[0], a.Z - g[2]));
            }
            Check(string.Join(",", events) == string.Join(",", e.GetProperty("events").EnumerateArray().Select(v => $"{v[0].GetInt32()} {v[1].GetString()}")), $"drive {n}: other things happened: {string.Join(", ", events.Take(6))}"); Console.WriteLine($"  drive {n}: {time:F0} s, never more than {off * 1000:F1} mm from where the browser's truck is");
        }
    }
}
