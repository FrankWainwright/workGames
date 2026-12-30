// The dwarf on foot: the same as walk.js, where the reasons are written down.
//
//   var w = new Walker(solids) { Solid = ... };  w.Put(x, z);  w.Step(dt, new Moves { X, Y, Yaw, Jump, Line, Aim... });
//
// What stands on a machine goes with it: the place under his feet is remembered in the metres of the bone he stands on, and looked up
// again after everything has moved. In a game with others that same place is what is sent to them, never where he is in the world:
// see Post.cs. W.Mode: Walk, Fall, Climb (a ladder), Line (being reeled in), Hang (at the end of the line), Room (inside the truck).
using System;
using System.Collections.Generic;
using System.Linq;
using static System.Math;
using static Hobnail.Rules.Maths;

namespace Hobnail.Rules;

public enum Mode : byte { Walk, Fall, Climb, Line, Hang, Room }
/** X, Y: right and ahead, -1 to 1. Yaw: where the camera looks. Jump and Line: held or not. */
public record struct Moves(double X = 0, double Y = 0, double Yaw = 0, bool Jump = false, bool Line = false, bool Fast = false, V3 From = default, V3 Way = default);
/** A place on something that moves, or in the world when Who is nothing. */
public sealed class Hold { public V3 At, N; public Body? Who; public int Bone; public double Yaw, T; public V3? Was; }
public readonly record struct Ground_(double Y, V3 N, Body? Who, int Bone);

public sealed class Walker
{
    public const double Run = 4.6, StepUp = 0.62, Wide = 0.34, Tall = 1.42, G = 11, Falls = 62, Jump = 5.6, Burns = 24, Full = 1.5, Reach = 170, Reel = 34, Climbs = 4.2;
    public readonly Solids S; public Func<double, double, double, double, (double X, double Z, double Deep)?>? Solid;
    public V3 P, V, Drift; public double Yaw, Tank = Full, Gone, Pace, High, Wet, Climbed, Turned, Still; public Mode Mode = Mode.Fall; public Hold? On, Hook; public bool Burn; public int Lost; public readonly List<Happened> Events = new();
    /** The room he is in, and what he sits on there. */
    public Room? Room, Home; public string? Perch; public V3 Q; internal double? Low; internal double? Was; internal (double X, double Z)? Inside; internal double Rose; internal bool Jumped;
    bool jumpWas, lineWas, brakes; int wait; V3 spot; (Body Who, double U)? track; Hold? safe; (Body Who, int B, Ladder L, double U)? ladder;
    public Walker(Solids s) { S = s; }

    public void Put(double x, double z, double? y = null) { Let(); Mode = Mode.Fall; P = new(x, y ?? Land.Foot(x, z) + 0.05, z); V = V3.Zero; }
    public void Aboard(Body who, Seat seat) { var p = who.World(seat.At, seat.Bone); Put(p.X, p.Z, p.Y + 0.4); S.Near(P, 60); Ground_? f = null; foreach (var up in new[] { 0.2, 0.9, 3 }) if (f is not { } g || g.N.Y < 0.6) f = Floor(P, up, 1.5) ?? f; if (f is { } h) Stand(h); }
    public void Let() { Room = null; Perch = null; On = null; Hook = null; ladder = null; }
    /** Remember a place on something that moves. */
    public static Hold Keep(V3 at, Body? who, int bone) => who == null ? new Hold { At = at } : new Hold { Who = who, Bone = bone, At = who.Rig.Bone[bone].Back().Point(who.Local(at)), Yaw = Facing(who, bone) };
    public static V3 Now(Hold h) => h.Who == null ? h.At : h.Who.World(h.At, h.Bone);
    public static double Facing(Body who, int bone) { var f = who.M.Way(who.Rig.Bone[bone].Way(new(0, 0, 1))); if (Hypot(f.X, f.Z) > 0.3) return Atan2(f.X, f.Z); var r = who.M.Way(who.Rig.Bone[bone].Way(new(1, 0, 0))); return Atan2(r.X, r.Z) - PI / 2; }

    /** The floor under p: no more than up above it and down below. Land or machine, whichever is higher. */
    public Ground_? Floor(V3 p, double up = StepUp, double down = 0.4)
    {
        var g = Land.Foot(p.X, p.Z); var hit = S.Ray(new(p.X, p.Y + up, p.Z), new(0, -1, 0), up + down); Ground_? f = null;
        if (g <= p.Y + up + 0.4 && g >= p.Y - down) f = new(g, Land.Slope(p.X, p.Z), null, 0);
        if (hit != null && (f is not { } q || hit.At.Y > q.Y)) f = new(hit.At.Y, hit.N, hit.Who, hit.Bone); return f;
    }
    void Stand(Ground_ f) { if (Mode != Mode.Walk) { var hard = -V.Y; if (hard > 3) Events.Add(new("land", hard)); } Mode = Mode.Walk; P = P with { Y = f.Y }; V = V with { Y = 0 }; On = f.Who != null ? Keep(P, f.Who, f.Bone) : null; }

    public List<Happened> Step(double dt, Moves m)
    {
        if (Room != null) { Room.Walk(this, dt, m); return Events; }
        Events.Clear(); bool jump = m.Jump && !jumpWas, line = m.Line && !lineWas; jumpWas = m.Jump; lineWas = m.Line;
        S.Near(P, Reach + 20); Carry(dt); if (line) Shoot(m); if (!m.Line && Hook != null && Mode == Mode.Line) { Hook = null; Mode = Mode.Fall; Events.Add(new("let")); }
        var n = (int)Ceiling(dt / 0.017); for (var i = 0; i < n; i++) { var j = jump && i == 0; var d = dt / n; switch (Mode) { case Mode.Walk: Walk(d, m, j); break; case Mode.Fall: Fall(d, m); break; case Mode.Climb: Climb(d, m, j); break; case Mode.Line: Pull(d); break; case Mode.Hang: Hang(m, j); break; } }
        if (!P.Sane || !V.Sane) Back(); else if (Mode == Mode.Walk) safe = On != null ? new Hold { Who = On.Who, Bone = On.Bone, At = On.At } : new Hold { At = P };
        var v = Hypot(V.X, V.Z); if (Mode == Mode.Walk) { Gone += v * dt; Pace = v; } High = P.Y - Land.Foot(P.X, P.Z); Still = v < 0.2 && Mode == Mode.Walk ? Still + dt : 0; Home?.Enter(this); return Events;
    }
    /** Should he ever be nowhere (a sum that went wrong), he is put back where he last stood. */
    void Back() { var s = safe; Let(); P = s != null ? Now(s) : new(0, Land.Foot(0, 0), 0); if (!P.Sane) P = new(0, Land.Foot(0, 0), 0); P += new V3(0, 0.3, 0); V = Drift = V3.Zero; Turned = 0; if (!double.IsFinite(Yaw)) Yaw = 0; Mode = Mode.Fall; Lost++; }
    /** Everything has moved since the last step; go with what he stands on or hangs from. */
    void Carry(double dt)
    {
        Drift = V3.Zero; Turned = 0; var h = Mode == Mode.Climb ? null : Mode is Mode.Hang or Mode.Line ? Hook : On; if (h?.Who == null) return; if (Mode == Mode.Walk) Belt(h); var p = Now(h); if (Mode == Mode.Line) return;
        V3 was = Mode == Mode.Hang ? spot : P, to = Mode == Mode.Hang ? Below(p) : p; P = to; if (Mode == Mode.Hang) spot = to; if (dt > 0) Drift = (to - was) * (1 / dt); var y = Facing(h.Who, h.Bone); Turned = Wrap(y - h.Yaw); Yaw += Turned; h.Yaw = y;
    }
    /** A crawler track takes along whoever stands on it: on top it runs ahead at twice the speed of the machine. */
    void Belt(Hold h)
    {
        var who = h.Who!; var b = who.Model.Belts.FirstOrDefault(q => q.Bone == who.Model.Bones[h.Bone]); var was = track; track = b != null ? (who, who.Gone) : null; if (b == null || was is not { } w || w.Who != who) return; var go = who.Gone - w.U; if (go == 0 || Abs(go) > 3 || h.At.Y < b.Y) return;
        var z = h.At.Z + go; double y = h.At.Y, r = b.R * 1.08, over = Max(z - b.Z1, b.Z0 - z); if (over > 0) y = b.Y + Sqrt(Max(0, r * r - Pow(Min(over, r), 2))); h.At = new(h.At.X, y, z); // and down over the drum at the end
    }
    void Turn(double to, double dt, double k = 12) => Yaw = Wrap(Yaw + Wrap(to - Yaw) * (1 - Exp(-dt * k)));
    static (double X, double Z) Want(Moves m) { double a = Sin(m.Yaw), b = Cos(m.Yaw), l = Max(1, Hypot(m.X, m.Y)); return ((-b * m.X + a * m.Y) / l, (a * m.X + b * m.Y) / l); }

    void Walk(double dt, Moves m, bool jump)
    {
        var w = Want(m); double go = Hypot(w.X, w.Z), k = 1 - Exp(-dt * 11); Wet = On != null ? 0 : Min(1, Land.Wet(P.X, P.Z)); var speed = Run * (m.Fast ? 1.85 : 1) * (1 - 0.6 * Wet); V = V with { X = V.X + (w.X * speed - V.X) * k, Z = V.Z + (w.Z * speed - V.Z) * k }; if (go > 0.05) Turn(Atan2(w.X, w.Z), dt);
        Tank = Min(Full, Tank + dt * 1.6); if (jump) { Leave(); V += new V3(0, Jump, 0); Events.Add(new("jump")); Fall(dt, m); return; }
        var was = P; P += new V3(V.X * dt, 0, V.Z * dt); Clear(); var q = Floor(P, StepUp, 0.55);
        if (q is { } f && f.N.Y >= (f.Who != null ? 0.45 : 0.42)) { Stand(f); if (go > 0.3) Grab(w); }
        else if (q is { } s) { if (s.Y > was.Y + 0.05) { P = was; V = V with { X = 0, Z = 0 }; if (Floor(was, StepUp, 0.7) is { } g) Stand(g); } else { Leave(); V += new V3(s.N.X * 2, 0, s.N.Z * 2); } } // too steep: he slides off it
        else Leave();
        Squash();
    }
    void Leave() { Mode = Mode.Fall; V = new(V.X + Drift.X, V.Y + Max(-20, Drift.Y), V.Z + Drift.Z); On = null; }

    void Fall(double dt, Moves m)
    {
        var w = Want(m); double vx = V.X, vy = V.Y, vz = V.Z, sp = Hypot(vx, vz); var burn = m.Jump && Tank > 0;
        if (Hypot(w.X, w.Z) > 0.05) { double a = 9 * dt, x = vx + w.X * a, z = vz + w.Z * a, l0 = Hypot(x, z), cap = Max(sp, Run * (m.Fast ? 2.4 : 1.5)); vx = l0 > cap ? x / l0 * cap : x; vz = l0 > cap ? z / l0 * cap : z; Turn(Atan2(w.X, w.Z), dt, 5); }
        vy -= G * dt; if (burn) { vy += Burns * dt * (vy < 9 ? 1 : 0.4); Tank -= dt; }
        // the boots brake by themselves: nobody dies of falling here
        brakes = false; if (vy < -9) { var under = P.Y - Land.Foot(P.X, P.Z); if (S.Ray(new(P.X, P.Y + 0.5, P.Z), new(0, -1, 0), Reach) is { } h) under = Min(under, P.Y - h.At.Y); var least = -Sqrt(2 * 34 * Max(under - 0.8, 0) + 49); if (vy < least) { vy = least; brakes = true; } }
        Burn = burn || brakes; vy = Max(vy, -Falls); var drag = Exp(-dt * (sp > 14 ? 0.35 : 0.05)); vx *= drag; vz *= drag; V = new(vx, vy, vz); var from = P.Y; var d = V * dt; var l = d.Long;
        if (l > 0.2 && S.Ray(new(P.X, P.Y + 0.8, P.Z), d * (1 / l), l + Wide) is { } hit && hit.N.Y < 0.5) { d *= Max(0, hit.T - Wide) / l; var s = V.Dot(hit.N); if (s < 0) V -= hit.N * s; }
        P += d; Clear(true); if (V.Y > 0 && S.Ray(new(P.X, P.Y + 0.5, P.Z), new(0, 1, 0), Tall - 0.4) is { } up) { P = P with { Y = up.At.Y - Tall - 0.02 }; V = V with { Y = Min(0, V.Y) }; }
        if (V.Y <= 0.5 && Floor(P, Max(0.3, from - P.Y + 0.3), 0.06) is { } f) { if (f.N.Y > 0.45) { Stand(f); return; } P = P with { Y = Max(P.Y, f.Y) }; V += new V3(f.N.X * 8 * dt, 0, f.N.Z * 8 * dt); if (f.Who == null && P.Y <= Land.Foot(P.X, P.Z) + 0.02) V = V with { Y = Max(V.Y, -4) }; }
        var g = Land.Foot(P.X, P.Z); if (P.Y < g) { P = P with { Y = g }; if (V.Y < 0) { var n = Land.Slope(P.X, P.Z); if (n.Y > 0.42) Stand(new(g, n, null, 0)); else V = V with { Y = -3 }; } }
        if (Hypot(w.X, w.Z) > 0.3) Grab(w);
    }

    /** Out of the walls: two balls, at the hips and at the head. */
    void Clear(bool air = false)
    {
        for (var i = 0; i < 4; i++)
        {
            var moved = false;
            foreach (var h in new[] { 0.62, 1.12 }) { if (S.Push(new(P.X, P.Y + h, P.Z), Wide) is not { } o || o.Deep < 0.002) continue; var n = o.N; if (!air) { if (n.Y > 0.75) continue; var l = Hypot(n.X, n.Z); if (l < 0.15) continue; n = new(n.X / l, 0, n.Z / l); } P += n * o.Deep; var s = V.Dot(n); if (s < 0) V -= n * s; moved = true; }
            if (!moved) break;
        }
        if (Solid?.Invoke(P.X, P.Z, P.Y, Wide) is { } t) P += new V3(t.X * t.Deep, 0, t.Z * t.Deep);
    }
    /** Something heavy comes down on him: he is blown aside, not flattened. */
    void Squash()
    {
        if (Mode != Mode.Walk || S.Ray(new(P.X, P.Y + 0.3, P.Z), new(0, 1, 0), 1.0) is not { } c || (On != null && On.Who == c.Who && On.Bone == c.Bone)) return;
        var h = S.Here.FirstOrDefault(q => q.A.Who == c.Who && q.Bone == c.Bone); var m = h?.Mid ?? new(c.Who.X, 0, c.Who.Z); double x = P.X - m.X, z = P.Z - m.Z, l = Hypot(x, z); if (l == 0) l = 1; x /= l; z /= l; if (l < 0.5) x = 1;
        for (var i = 0; i < 60; i++) { double a = P.X + x * 1.5, b = P.Z + z * 1.5; P = new(a, Land.Foot(a, b), b); if (S.Ray(new(P.X, P.Y + 0.3, P.Z), new(0, 1, 0), 2.2) == null) break; }
        Let(); Mode = Mode.Fall; V = new(x * 9, 6, z * 9); Events.Add(new("blown"));
    }

    // ------------------------------------------------------------ ladders
    IEnumerable<(Ladder L, Body Who, int B, V3 A, V3 E, double Far)> Rungs()
    {
        var all = new List<(Ladder L, Body Who, int B, V3 A, V3 E, double Far)>();
        foreach (var who in S.Here.Select(q => q.A.Who).Distinct()) foreach (var l in who.Model.Ladders) { var b = l.Bone; V3 a = who.World(l.A, b), e = who.World(l.B, b); var y = e.Y - a.Y; var t = Within((P.Y - a.Y) / (y == 0 ? 1 : y), 0, 1); var q = a + (e - a) * t; var far = Hypot(P.X - q.X, P.Z - q.Z); if (far < 0.95 && P.Y > a.Y - 1.1 && P.Y < e.Y + 0.3) all.Add((l, who, b, a, e, far)); }
        return all.OrderBy(r => r.Far);
    }
    static V3 Face(Body who, int b, V3 f) => who.M.Way(who.Rig.Bone[b].Way(f));
    void Grab((double X, double Z) w)
    {
        if (--wait > 0) return; wait = 4;
        foreach (var r in Rungs()) { var f = Face(r.Who, r.B, r.L.Face); if (-(f.X * w.X + f.Z * w.Z) < 0.45 || P.Y > r.E.Y - 0.9) continue; Let(); Mode = Mode.Climb; ladder = (r.Who, r.B, r.L, Within(P.Y - r.A.Y, 0, 1e4)); V = V3.Zero; Events.Add(new("grab")); return; }
    }
    void Climb(double dt, Moves m, bool jump)
    {
        var (who, b, l, u) = ladder!.Value; V3 a = who.World(l.A, b), e = who.World(l.B, b), d = e - a, f = Face(who, b, l.Face); var L = d.Long; u += m.Y * Climbs * dt; ladder = (who, b, l, u); Tank = Full; V3 At(double s, double o) => new(a.X + d.X / L * s + f.X * o, a.Y + d.Y / L * s, a.Z + d.Z / L * s + f.Z * o);
        var p = At(Within(u, 0, L), 0.42); var dr = dt > 0 ? (p - P) * (1 / dt) : V3.Zero; P = p; Turn(Atan2(-f.X, -f.Z), dt, 16); Pace = m.Y; Climbed = u;
        if (jump) { Let(); Mode = Mode.Fall; V = new(f.X * 4 + Within(dr.X, -30, 30), Jump * 0.7, f.Z * 4 + Within(dr.Z, -30, 30)); wait = 30; return; }
        if (u >= L - 0.1 && m.Y > 0)
        {
            foreach (var r in Rungs()) if (r.L != l && r.A.Y < e.Y + 1.2 && r.E.Y > e.Y + 1.2) { ladder = (r.Who, r.B, r.L, Max(0.1, e.Y - r.A.Y)); return; }
            // step off: ahead over the edge first, then to a side, then back; a rim or a rail up to 1.8 m high is no hindrance
            double sx = f.Z, sz = -f.X; var top = At(L, 0); foreach (var (o, side) in new[] { (-0.7, 0), (-1.2, 0), (-1.9, 0), (-0.7, 0.9), (-0.7, -0.9), (0.3, 1.1), (0.3, -1.1), (1.0, 0), (1.6, 0), (-2.8, 0), (0.4, 1.9), (0.4, -1.9) }) { var q = new V3(top.X + f.X * o + sx * side, e.Y, top.Z + f.Z * o + sz * side); if (Floor(q, 1.9, 1.3) is not { } g || g.N.Y < 0.5 || (g.Who == null && o > 0) || S.Ray(new(q.X, g.Y + 0.2, q.Z), new(0, 1, 0), 1.0) != null) continue; Let(); P = new(q.X, g.Y, q.Z); V = V3.Zero; Stand(g); wait = 20; Events.Add(new("up")); return; }
            ladder = (who, b, l, L - 0.1);
        }
        if (u <= 0 && m.Y < 0) { Let(); Mode = Mode.Fall; V = V3.Zero; wait = 20; }
    }

    // ------------------------------------------------------------ the line
    /** What the line would catch. */
    public (V3 At, V3 N, Body? Who, int Bone, double Far, M4 Inv)? Aimed(V3 o, V3 d)
    {
        var hit = S.Ray(o, d, Reach + 8); (V3 At, V3 N, Body? Who, int Bone, double T, M4 Inv)? best = hit != null ? (hit.At, hit.N, hit.Who, hit.Bone, hit.T, hit.Inv) : null; double t = 0, last = o.Y - Land.Foot(o.X, o.Z);
        for (var i = 0; i < 90; i++) { var s = t + Within(last * 0.6, 0.6, 12); if (s > (best?.T ?? Reach + 8)) break; var h = o.Y + d.Y * s - Land.Foot(o.X + d.X * s, o.Z + d.Z * s); if (h < 0) { double k = t + (s - t) * last / (last - h), x = o.X + d.X * k, z = o.Z + d.Z * k; best = (new(x, Land.Foot(x, z), z), Land.Lie(x, z), null, 0, k, M4.One); break; } t = s; last = h; }
        if (best is not { } q) return null; var far = new V3(q.At.X - P.X, q.At.Y - P.Y - 1, q.At.Z - P.Z).Long; return far > Reach || far < 1.6 ? null : (q.At, q.N, q.Who, q.Bone, far, q.Inv);
    }
    void Shoot(Moves m) { if (Mode == Mode.Hang) { Mode = Mode.Fall; V = V3.Zero; } if (Aimed(m.From, m.Way) is not { } h) { Events.Add(new("miss")); return; } if (Mode == Mode.Walk) Leave(); Let(); Hook = Keep(h.At, h.Who, h.Bone); Hook.N = h.Who != null ? h.Inv.Way(h.N) : h.N; Mode = Mode.Line; Events.Add(new("shot", h.Far)); }
    V3 Side() => Hook!.Who != null ? Face(Hook.Who, Hook.Bone, Hook.N) : Hook.N;
    V3 Below(V3 p) { var n = Side(); return new(p.X + n.X * 0.45, p.Y - (n.Y < -0.5 ? Tall + 0.35 : 1.25) + Max(n.Y, 0) * 1.3, p.Z + n.Z * 0.45); }
    void Pull(double dt)
    {
        var h = Hook!; V3 at = Now(h), to = Below(at), d = to - P; var l = d.Long; h.T += dt; if (h.T < 0.12) { V += new V3(0, -G * dt * 0.3, 0); P += V * dt; return; }
        var vm = V3.Zero; if (h.Was is { } was && dt > 0) { var q = (at - was) * (1 / dt); vm = new(Within(q.X, -60, 60), Within(q.Y, -60, 60), Within(q.Z, -60, 60)); } h.Was = at; double fast = Min(Reel, Min(7 + l * 1.6, 6 + h.T * 60)), k = 1 - Exp(-dt * 7); V += (d * (fast / (l == 0 ? 1 : l)) + vm - V) * k; Turn(Atan2(d.X, d.Z), dt, 9); Tank = Min(Full, Tank + dt);
        var there = l < fast * dt * 1.2 || l < 0.5; P = there ? to : P + V * dt; if (!there && h.T > 0.5 && S.Push(new(P.X, P.Y + 0.8, P.Z), 0.4) is { } o) P += o.N * o.Deep; // round corners rather than through them
        var g = Land.Foot(P.X, P.Z); if (P.Y < g) P = P with { Y = g }; if (there) Arrive(at);
    }
    void Arrive(V3 at) { var n = Side(); Events.Add(new("arrive")); V = V3.Zero; if (n.Y > 0.55 && Floor(at, 0.5, 0.8) is { } f && f.N.Y > 0.5) { P = new(at.X, f.Y, at.Z); Hook = null; Stand(f); return; } if (Mantle(at, n)) return; Mode = Mode.Hang; spot = P; }
    /** Over the edge, if there is one close above. */
    bool Mantle(V3 at, V3 n) { var l = Hypot(n.X, n.Z); if (l < 0.3) return false; foreach (var deep in new[] { 0.5, 0.9 }) { double x = at.X - n.X / l * deep, z = at.Z - n.Z / l * deep; if (S.Ray(new(x, at.Y + 2.1, z), new(0, -1, 0), 2.6) is { } f && f.N.Y > 0.6 && f.T > 0.05 && S.Ray(new(x, f.At.Y + 0.2, z), new(0, 1, 0), 1.1) == null) { Let(); P = new(x, f.At.Y, z); Stand(new(f.At.Y, f.N, f.Who, f.Bone)); Events.Add(new("up")); return true; } } return false; }
    void Hang(Moves m, bool jump)
    {
        var n = Side(); if (n.Y >= -0.5) Yaw = Wrap(Atan2(-n.X, -n.Z)); Tank = Full; if (m.Y > 0.5 && Mantle(Now(Hook!), n)) return;
        if (jump) { var w = Want(m); Let(); Mode = Mode.Fall; V = new(n.X * 3 + w.X * 4 + Drift.X, Jump * 1.15 + Drift.Y, n.Z * 3 + w.Z * 4 + Drift.Z); wait = 12; Events.Add(new("jump")); } else if (m.Y < -0.5) { Let(); Mode = Mode.Fall; V = new(n.X * 1.5 + Drift.X, Drift.Y, n.Z * 1.5 + Drift.Z); }
    }
}
