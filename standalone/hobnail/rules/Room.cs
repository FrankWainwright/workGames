// Living in the truck: the same room as home.js, where the reasons are written down. Everything here is in the metres of the truck.
//
//   var room = new Room(snug, truck);  walker.Home = room;     from now on he can walk in by the open door
//   room.Step(dt, packed, clock)       doors, fire, kettle and whatever hangs and swings
//   room.Look(eye, way, ...)           what he looks at and could use
//   room.Use(id)                       does it to the room: the host does this, so that everybody sees the same door
//
// What belongs to the room (State) is one for all who are in it. Sitting down belongs to one dwarf and is done by his own game.
using System;
using System.Collections.Generic;
using System.Linq;
using static System.Math;
using static Hobnail.Rules.Maths;

namespace Hobnail.Rules;

public sealed record Perch(V3 Eye, V3? Seat, double Yaw, double Pitch, (double X, double Z) Out, bool Lies = false);
/** At, R: where it is and how big. Reach: metres from his eye, Outside: from outside the truck. Does: what happens; nothing for what is only looked at. */
public sealed record Spot(string Id, V3 At, double R, double Reach, double Outside, Func<Room, string> Text, string Does);

public sealed class Room
{
    public const double F = 1.74, Cab = 1.82, WideIn = 0.2, PaceIn = 1.9, Eye = 1.12, Wall = -1.33, Out = -2.62, Door = 0.42;
    static readonly double[][] Blocks = [[-1.6, 1.6, -4, -2.07], [-1.6, -0.84, -2.1, -1.45], [-1.6, -0.82, -1.45, -0.1], [0.62, 1.6, -2.1, -1.42], [0.5, 1.6, -1.17, -0.01], [0.62, 1.6, 0.32, 1.0], [1.3, 2, -4, 4], [-1.7, Wall, -4, -0.02], [-1.7, Wall, 0.86, 4], [-3.2, -1.6, -1.5, 0.0], [-3.2, -1.6, 0.84, 2.4], [0.43, 1.6, 0.93, 1.21], [-1.6, -0.43, 0.93, 1.21], [0.27, 0.9, 1.66, 3], [-0.9, -0.27, 1.66, 3], [-1.6, 1.6, 2.06, 4], [1.08, 2, 1, 3], [-2, -1.08, 1, 3]];
    static readonly double[] ShutDoor = [-1.7, Wall, -0.1, 0.94];
    public static readonly Dictionary<string, Perch> Perches = new()
    {
        ["back"] = new(new(0.98, 2.87, -1.6), new(0.98, 1.83, -1.75), 0, 0, (0.3, -1.3)), ["front"] = new(new(0.98, 2.87, 0.5), new(0.98, 1.83, 0.65), PI, 0, (0.3, 0.16)), ["mate"] = new(new(-0.56, 3.0, 2.24), new(-0.56, 1.98, 2.1), 0, 0, (0, 1.5)),
        ["bed"] = new(new(-0.36, 2.72, -2.72), null, PI / 2, 0.12, (-0.2, -1.8), true), ["loft"] = new(new(-0.1, 3.98, 1.7), null, PI, -0.12, (0.3, 0.2), true), ["hearth"] = new(new(-0.16, 2.4, -1.72), null, -PI / 2, -0.14, (-0.3, -1.2)), ["step"] = new(new(-1.52, 2.72, Door), new(-1.38, 1.56, Door), -PI / 2, 0, (-1.0, Door)),
    };
    const double Fold = 0.17, Far = 0.78;
    static readonly Dictionary<string, (double Far, double Pace, string Sound, string Name, V3 At)> Moves_ = new()
    {
        ["drawer left"] = (0.38, 2.4, "drawer", "the drawer", new(0.785, 1.98, -2.07)), ["drawer right"] = (0.38, 2.4, "drawer", "the tool drawer", new(-0.245, 1.98, -2.07)), ["kitchen drawer"] = (0.23, 2.8, "drawer", "the drawer", new(-0.84, 2.26, -1.16)), ["cupboard left"] = (-96, 2.6, "latch", "the cupboard", new(-0.84, 2.1, -0.72)), ["cupboard right"] = (96, 2.6, "latch", "the cupboard", new(-0.84, 2.1, -0.34)), ["stove door"] = (-104, 1.8, "stove", "the stove", default),
    };
    static readonly (string X, string Z, double Long, double Damp)[] Hangs = [("lantern x", "lantern z", 0.45, 0.35), ("table lamp x", "table lamp z", 0.7, 0.3), ("charm x", "charm z", 0.16, 0.5), ("coats", "", 0.6, 1.4), ("", "pans", 0.3, 0.7), ("", "hung mugs", 0.12, 0.6)];
    static readonly string[] Curtains = ["bed curtain left", "bed curtain right", "window curtain back", "window curtain front"];

    public static readonly Spot[] Spots = [
        new("door", new(-1.42, 2.7, Door), 0.42, 2.1, 3.4, h => h.DoorTo > 0 ? "Shut the door" : "Open the door", "room"), new("step", new(-1.45, 1.78, Door), 0.16, 1.7, 0, _ => "Sit on the doorstep", "sit"),
        new("cab", new(1.5, 2.45, 2.0), 0.6, 0, 3.2, _ => "Climb in at the wheel", "drive"), new("wheel", new(0.56, 2.5, 1.98), 0.3, 1.9, 0, _ => "Take the wheel", "drive"), new("steering", new(0.56, 2.72, 2.72), 0.26, 1.7, 0, _ => "Take the wheel", "drive"),
        new("mate", new(-0.56, 2.5, 1.98), 0.3, 1.9, 0, _ => "Sit beside the wheel", "sit"), new("back", new(0.98, 2.2, -1.68), 0.3, 1.9, 0, _ => "Sit down", "sit"), new("front", new(0.98, 2.2, 0.58), 0.3, 1.9, 0, _ => "Sit down", "sit"), new("bed", new(0.35, 2.45, -2.5), 0.42, 2.1, 0, _ => "Lie down", "sit"), new("loft", new(1.1, 3.25, 0.84), 0.26, 2.2, 0, _ => "Climb up to the loft", "sit"), new("hearth", new(-0.48, 1.78, -1.66), 0.17, 1.7, 0, _ => "Sit by the fire", "sit"),
        new("lantern", new(0, 3.95, -0.72), 0.15, 2.2, 0, h => h.Lit["main"] ? "Put the lamps out" : "Light the lamps", "room"), new("switch main", new(-0.69, 2.86, 0.88), 0.045, 1.7, 0, h => h.Lit["main"] ? "Lamps off" : "Lamps on", "room"), new("switch fairy", new(-0.63, 2.86, 0.88), 0.045, 1.7, 0, h => h.Lit["fairy"] ? "String lights off" : "String lights on", "room"),
        new("reading", new(-0.92, 2.86, -2.75), 0.12, 2, 0, h => h.Lit["reading"] ? "Reading lamp off" : "Reading lamp on", "room"), new("loft lamp", new(0.98, 3.84, 1.86), 0.12, 1.6, 0, h => h.Lit["loft"] ? "Lamp off" : "Lamp on", "room"),
        new("stove door", new(-0.88, 2.24, -1.74), 0.2, 1.8, 0, h => h.To["stove door"] != 0 ? "Shut the stove" : h.Fuel < 0.7 ? "Put a log on" : "Open the stove", "room"), new("logs", new(-0.88, 1.86, -1.74), 0.14, 1.8, 0, h => h.Fuel > 0.9 ? "It has all it can burn" : "Put a log on", "room"),
        new("kettle", new(-1.05, 2.55, -1.8), 0.13, 1.8, 0, h => h.Heat >= 1 ? "Make tea" : h.Kettle ? h.Fire < 0.2 ? "The fire is too low for the kettle" : "The kettle is on" : "Put the kettle on", "room"), new("tea", new(0.63, 2.5, -0.74), 0.07, 1.9, 0, h => h.Tea > 0 ? "Drink your tea" : "Your mug, empty. The kettle is on the stove", "room"),
        new("curtain", new(1.3, 3.1, -0.53), 0.24, 2, 0, h => h.To["window curtain back"] < 0.5 ? "Draw the curtains" : "Open the curtains", "room"), new("bed curtain", new(1.02, 3.15, -1.97), 0.2, 2, 0, h => h.To["bed curtain left"] < 0.5 ? "Draw the curtain" : "Open the curtain", "room"), new("bed curtain 2", new(-1.02, 3.15, -1.97), 0.2, 2, 0, h => h.To["bed curtain left"] < 0.5 ? "Draw the curtain" : "Open the curtain", "room"),
        new("tap", new(-1.2, 2.62, -0.6), 0.11, 1.8, 0, h => h.Water > 0 ? "Shut the tap" : "Open the tap", "room"), new("crank", new(-0.56, 2.72, 0.85), 0.1, 1.7, 0, h => h.RoofTo > 0 ? "Wind the roof down" : "Wind the roof up", "room"),
        .. Moves_.Where(m => m.Key != "stove door").Select(m => new Spot(m.Key, m.Value.At, 0.15, 1.8, 0, h => $"{(h.To[m.Key] != 0 ? "Shut" : "Open")} {m.Value.Name}", "room")),
    ];

    public readonly Body Truck, Inside; readonly Rig rig; public readonly List<string> Events = new();
    // the state that is one for all
    public double DoorTo = 1, RoofTo = 1, Fuel = 0.85, Fire = 0.8, Feed, Heat, Tea, Warm, Water; public bool Kettle, Moving; public readonly Dictionary<string, bool> Lit = new() { ["main"] = true, ["fairy"] = true, ["reading"] = false, ["loft"] = false }; public readonly Dictionary<string, double> To = new();
    public double Open = 1, Up = 1; double crank; V3 pull = new(0, -9.8, 0); V3? was, v; readonly double[][] swing = Hangs.Select(_ => new double[4]).ToArray();

    public Room(Model snug, Body truck) { Truck = truck; Inside = new Body(snug, "snug"); rig = Inside.Rig; foreach (var k in Moves_.Keys) To[k] = 0; foreach (var k in Curtains) To[k] = Fold; foreach (var (k, x) in To) rig.Set(k, x); Step(0, false); }

    // ------------------------------------------------------------ what is told to the others
    public double[] Told() => [DoorTo, RoofTo, Fuel, Feed, Heat, Kettle ? 1 : 0, Tea, Warm, Water, .. Lit.Values.Select(b => b ? 1.0 : 0), .. To.Values];
    public void Hear(double[] s) { var i = 0; DoorTo = s[i++]; RoofTo = s[i++]; Fuel = s[i++]; Feed = s[i++]; Heat = s[i++]; Kettle = s[i++] > 0; Tea = s[i++]; Warm = s[i++]; Water = s[i++]; foreach (var k in Lit.Keys.ToArray()) Lit[k] = s[i++] > 0; foreach (var k in To.Keys.ToArray()) To[k] = s[i++]; }

    /** Something in the room is used. Gives what is said about it, if anything. */
    public string Use(string id)
    {
        void Do(string e) => Events.Add(e); void Flip(string k) { Lit[k] = !Lit[k]; Do("switch"); } void Log() { Feed = 2.2; To["stove door"] = Moves_["stove door"].Far; Do("stove"); }
        void Pull(string k) { To[k] = To[k] != 0 ? 0 : Moves_[k].Far; Do(Moves_[k].Sound); } void Veil(string a, string b) { To[a] = To[b] = To[a] < 0.5 ? 1 : Fold; Do("curtain"); }
        switch (id)
        {
            case "door": if (Moving) return "Not while it is under way"; DoorTo = DoorTo > 0 ? 0 : 1; Do("door"); break;
            case "lantern" or "switch main": Flip("main"); break; case "switch fairy": Flip("fairy"); break; case "reading": Flip("reading"); break; case "loft lamp": Flip("loft"); break;
            case "stove door": if (To[id] == 0 && Fuel < 0.7) Log(); else Pull(id); break;
            case "logs": if (Fuel > 0.9) return "It has all it can burn"; if (Feed <= 0) Log(); break;
            case "kettle": if (Heat >= 1) { Kettle = false; Heat = 0.55; Tea = 1; Warm = 1; Do("pour"); return "Your mug is on the table"; } if (Kettle) break; Kettle = true; Do("kettle"); return Fire < 0.2 ? "The fire is too low. Put a log on" : "";
            case "tea": if (Tea <= 0) break; Tea = Max(0, Tea - 0.34); if (Tea < 0.05) Tea = 0; Do("sip"); break;
            case "curtain": Veil("window curtain back", "window curtain front"); break; case "bed curtain" or "bed curtain 2": Veil("bed curtain left", "bed curtain right"); break;
            case "tap": Water = Water > 0 ? 0 : 6; Do("switch"); break; case "crank": if (Moving) return "Not while it is under way"; RoofTo = RoofTo > 0 ? 0 : 1; Do("crank"); break;
            default: if (Moves_.ContainsKey(id)) Pull(id); break;
        }
        return "";
    }

    // ------------------------------------------------------------ what happens by itself
    /** packed: the truck is under way, so door and roof stay shut. clock: hours, 0 to 24. */
    public void Step(double dt, bool packed, double clock = 0, double t = 0)
    {
        Moving = packed; if (packed) DoorTo = RoofTo = 0; double Go(double a, double b, double k) => a + Within(b - a, -dt * k, dt * k); var a = Truck.Rig; var roof = Up; Open = Go(Open, DoorTo, 0.95); Up = Go(Up, RoofTo, packed ? 0.7 : 0.32); crank += (Up - roof) * 7;
        rig.Set("house door", Open * 104); rig.Set("roof crank", crank); a.Set("house door", Open * 104); a.Set("steps", Open * 0.6); a.Set("pop-top", -15 * Up); a.Set("canvas", Up);
        if (Feed > 0) { var f = Feed; Feed -= dt; if (f > 1.1 && Feed <= 1.1) { Fuel = Min(1, Fuel + 0.45); Events.Add("log"); } if (Feed <= 0) { To["stove door"] = 0; Events.Add("stove"); } }
        foreach (var (k, to) in To) { var m = Moves_.TryGetValue(k, out var q); rig.Set(k, Go(rig.Get(k), to, (m ? q.Pace : 1.1) * (m ? Abs(q.Far) : 1))); }
        Fuel = Max(0.1, Fuel - dt / 900); Fire += (Within(0.12 + Fuel * 0.95, 0, 1) + (Feed > 0 && Feed < 1.1 ? 0.15 : 0) - Fire) * (1 - Exp(-dt * 0.5)); rig.Set("fire", Within(Fire, 0.05, 1));
        if (Kettle && Fire > 0.2 && Heat < 1) { Heat = Min(1, Heat + dt / 34 * (0.5 + Fire * 0.6)); if (Heat >= 1) Events.Add("boil"); } else if (!Kettle) Heat = Max(0, Heat - dt / 200); rig.Set("kettle lid", Heat >= 1 ? 0.006 + 0.006 * Sin(t * 31) * Sin(t * 7.3) : 0);
        Warm = Max(0, Warm - dt / 260); rig.Set("tea", Tea > 0 ? 1 : 0); if (Water > 0) Water = Max(0, Water - dt); rig.Set("water", Water > 0 ? 1 : 0); rig.Set("tap", Go(rig.Get("tap"), Water > 0 ? 74 : 0, 260));
        foreach (var (k, b) in new[] { ("main", "table lit"), ("main", "kitchen lit"), ("main", "lantern lit"), ("fairy", "fairy lit"), ("reading", "reading lit"), ("loft", "loft lit") }) rig.Set(b, Lit[k] ? 1 : 0); rig.Set("radio lit", 0); foreach (var k in new[] { "main", "fairy" }) rig.Set("switch " + k, Go(rig.Get("switch " + k), Lit[k] ? 20 : -20, 500));
        rig.Set("clock hour", -(clock % 12) / 12); rig.Set("clock minute", -(clock % 1)); rig.Set("compass", Wrap(PI - Truck.Yaw) / Rad); Sway(dt); rig.Pose(); a.Pose(); (Inside.X, Inside.Y, Inside.Z, Inside.Yaw, Inside.Pitch, Inside.Roll) = (Truck.X, Truck.Y, Truck.Z, Truck.Yaw, Truck.Pitch, Truck.Roll); Inside.Place();
    }
    /** What hangs feels what he feels: gravity, and the truck when it starts, stops, bends, climbs or is thrown about. */
    void Sway(double dt)
    {
        var p = Truck.World(new(0, 3, -0.5)); if (dt > 0 && was is { } w0) { var now = (p - w0) * (1 / dt); if (v is { } old && Hypot(p.X - w0.X, p.Z - w0.Z) < 8) { var w = (now - old) * (1 / dt); var g = Truck.Inv.Way(new(-Within(w.X, -14, 14), -9.8 - Within(w.Y, -14, 14) * 0.6, -Within(w.Z, -14, 14))); pull += (g - pull) * (1 - Exp(-dt * 9)); } v = now; } was = p; if (dt <= 0) return;
        double down = Max(3, -pull.Y), tx = Atan2(-pull.Z, down), tz = Atan2(pull.X, down); var n = (int)Ceiling(dt / 0.012); var h = dt / n;
        for (var i = 0; i < Hangs.Length; i++) { var (jx, jz, L, damp) = Hangs[i]; var s = swing[i]; var w = down / L; for (var q = 0; q < n; q++) { s[1] += (-(s[0] - tx) * w - s[1] * damp) * h; s[0] += s[1] * h; s[3] += (-(s[2] - tz) * w - s[3] * damp) * h; s[2] += s[3] * h; for (var c = 0; c < 4; c += 2) if (Abs(s[c]) > Far) { s[c] = Sign(s[c]) * Far; s[c + 1] *= -0.35; } } if (jx != "") rig.Set(jx, s[0] / Rad); if (jz != "") rig.Set(jz, s[2] / Rad); }
    }

    // ------------------------------------------------------------ what he looks at
    /** p, d: his eye and the way he looks, in the world. */
    public Spot? Look(V3 eye, V3 way, bool outside, string? perch)
    {
        V3 p = Truck.Local(eye), d = Truck.Inv.Way(way); Spot? best = null; var low = 1e9; foreach (var s in Spots)
        {
            var reach = outside ? s.Outside : s.Reach; if (reach == 0 || (s.Id == "step" && (DoorTo < 1 || p.X <= -1.4)) || (perch != null && (s.Id == perch || (perch == "step" && s.Id == "door")))) continue; var q = s.At - p; var l = q.Long; if (l > reach + (perch != null ? 0.7 : 0)) continue; var along = q.Dot(d); if (along < 0.05) continue;
            double off = Acos(Within(along / l, -1, 1)), size = Atan(s.R / l), k = off / size; if (k > 1.15 && off - size > 0.03) continue; var score = k + s.R * 1.6 + l * 0.06; if (score < low) { low = score; best = s; }
        }
        return best;
    }

    // ------------------------------------------------------------ him
    public void Put(Walker w, double x, double z, double yaw = 0) { w.Let(); w.Room = this; w.Mode = Mode.Room; w.Low = null; w.Q = new(x, Floor(w, x, z), z); w.V = V3.Zero; w.Yaw = Wrap(Truck.Yaw + yaw); w.Pace = 0; w.Was = null; w.Inside = null; Place(w); }
    public void Sit(Walker w, string name) { if (w.Room != this) { var o = Perches[name].Out; Put(w, o.X, o.Z); } w.Perch = name; w.Rose = 0; w.V = V3.Zero; w.Pace = 0; Place(w); }
    public void Rise(Walker w) { var p = Perches[w.Perch!]; w.Perch = null; w.Q = new(p.Out.X, F, p.Out.Z); w.Events.Add(new("seat")); Place(w); }
    /** On foot, by the steps, when the door is open. */
    public bool Enter(Walker w)
    {
        if (Open < 0.6 || w.Room != null || w.Mode != Mode.Walk) return false; var q = Truck.Local(w.P); if (q.X < -2.9 || q.X > -1.3 || Abs(q.Z - Door) > 0.42 || q.Y > F + 0.7 || q.Y < -1.2) return false; if (w.V.X * Cos(Truck.Yaw) - w.V.Z * Sin(Truck.Yaw) < 0.5) return false;
        var v = w.V; w.Let(); w.Room = this; w.Mode = Mode.Room; w.Q = new(q.X, q.Y, Within(q.Z, 0.22, 0.62)); w.V = v with { Y = 0 }; w.Low = null; w.Was = null; w.Inside = null; Place(w); return true;
    }
    /** Where the ground is below the steps, in the truck's metres. */
    double Ground(Walker w) { var p = Truck.World(new(Out - 0.1, 1.4, Door)); w.S.Near(p, 30); return Within((w.Floor(p, 1.2, 4)?.Y ?? Land.Foot(p.X, p.Z)) - Truck.World(new(Out - 0.1, 0, Door)).Y, -1.5, 1.6); }
    double Floor(Walker w, double x, double z) { if (z > 1.12) return Abs(x) < 0.24 ? 1.88 : Cab; if (x > -1.55) return F; w.Low ??= Ground(w); return F + (w.Low.Value - F) * Within((-1.55 - x) / (-1.55 - Out), 0, 1); }
    void Leave(Walker w) { var p = Truck.World(w.Q); var v = w.V; w.Let(); w.Mode = Mode.Fall; w.P = p + new V3(0, 0.06, 0); w.V = v with { Y = 0 }; }
    /** One step inside; he only walks, and gets up when he is told to go somewhere. */
    public void Walk(Walker w, double dt, Moves m)
    {
        w.Events.Clear(); var yaw = Truck.Yaw; w.Turned = w.Was is { } o ? Wrap(yaw - o) : 0; w.Was = yaw; w.Yaw = Wrap(w.Yaw + w.Turned); var n = (int)Ceiling(dt / 0.02); var l = Max(1, Hypot(m.X, m.Y)); double x = m.X / l, y = m.Y / l;
        if (w.Perch != null) { w.Pace = 0; w.Rose = Hypot(x, y) > 0.4 ? w.Rose + dt : 0; if (w.Rose > 0.12 || (m.Jump && !w.Jumped)) Rise(w); w.Jumped = m.Jump; Place(w); return; } w.Jumped = m.Jump;
        double L = Wrap(m.Yaw + w.Turned - yaw), s = Sin(L), c = Cos(L), go = PaceIn * (m.Fast ? 1.5 : 1), wx = (-c * x + s * y) * go, wz = (s * x + c * y) * go, k = 1 - Exp(-dt / n * 11), vx = w.Inside?.X ?? 0, vz = w.Inside?.Z ?? 0;
        for (var i = 0; i < n; i++) { vx += (wx - vx) * k; vz += (wz - vz) * k; double fx = w.Q.X, fz = w.Q.Z, qx = fx + vx * dt / n, qz = fz + vz * dt / n; Clear(ref qx, ref qz); w.Q = new(qx, w.Q.Y, qz); if (i == n - 1) w.Pace = Hypot(qx - fx, qz - fz) / dt * n; }
        w.Inside = (vx, vz); if (Hypot(wx, wz) > 0.1) w.Yaw = Wrap(m.Yaw + w.Turned); w.Gone += w.Pace * dt; if (w.Q.X > -1.5) w.Low = null; var f = Floor(w, w.Q.X, w.Q.Z); w.Q = w.Q with { Y = w.Q.Y + (f - w.Q.Y) * (1 - Exp(-dt * 14)) }; Place(w); double cy = Cos(yaw), sy = Sin(yaw); w.V = new(cy * vx + sy * vz, 0, -sy * vx + cy * vz); if (w.Q.X < Out) { w.Inside = null; Leave(w); }
    }
    void Clear(ref double x, ref double z)
    {
        for (var k = 0; k < 3; k++) { var hit = false; foreach (var b in Open < 0.55 && x > -1.6 ? Blocks.Append(ShutDoor) : Blocks) { double nx = Within(x, b[0], b[1]), nz = Within(z, b[2], b[3]), dx = x - nx, dz = z - nz, d = Hypot(dx, dz); if (d >= WideIn) continue; hit = true; if (d > 1e-6) { x = nx + dx / d * WideIn; z = nz + dz / d * WideIn; continue; } double[] o = [x - b[0], b[1] - x, z - b[2], b[3] - z]; switch (Array.IndexOf(o, o.Min())) { case 0: x = b[0] - WideIn; break; case 1: x = b[1] + WideIn; break; case 2: z = b[2] - WideIn; break; default: z = b[3] + WideIn; break; } } if (!hit) break; }
    }
    void Place(Walker w) { var P = w.Perch != null ? Perches[w.Perch] : null; w.P = Truck.World(P != null ? P.Seat ?? new(P.Out.X, F, P.Out.Z) : w.Q); w.High = 0; w.Wet = 0; w.On = null; }
    /** His eyes, in the world. */
    public V3 Eyes(Walker w) => Truck.World(w.Perch != null ? Perches[w.Perch].Eye : new(w.Q.X, w.Q.Y + Eye + 0.011 * Sin(w.Gone * 7.5) * Min(1, w.Pace), w.Q.Z));
}
