// Driving the Burrow, the camper with the forge behind it, and the wagon behind that. The same sums as drive.js, where all of it is
// explained; the tests drive both with the same hands and compare every place they come to.
//
//   var t = new Truck(body, solids, wagon) { Solid = ... };  t.Start();  t.Step(dt, new Hands { X, Y, Brake, Stick });  t.Stop();
//
// The truck goes where its back wheels point and its front wheels steer. The trailer hangs on a bar with a pivot at each end, the
// wagon on the tail of the forge. Going back is another craft: Tow.cs.
using System;
using System.Collections.Generic;
using System.Linq;
using static System.Math;
using static Hobnail.Rules.Maths;

namespace Hobnail.Rules;

/** What the driver does. X: right is +1; Y: forward is +1; Stick: X is a place, not a key. */
public record struct Hands(double X = 0, double Y = 0, bool Brake = false, bool Stick = false);
public record struct Happened(string Kind, double Hard = 0, bool Up = false);

/** The wagon. It can be left anywhere. */
public sealed class Wagon(Body body) { public readonly Body Body = body; public bool Hooked = true, Busy; public double Weight; internal readonly double[] Bounce = new double[4]; public Bed Bed => Body.Model.Bed!; }

public sealed class Engine { public int Gear = 1; public double Rpm = Truck.Idle, Throttle, Load, Shift; }

public sealed class Truck
{
    const double Front = 2.62, Rear = -1.72, Base = Front - Rear, Hitch = -3.35, Bar = 1.9, Tail = 1.35, Wheel = 0.93, Side = 1.2, Arm = 0.8, Top = 25, Draft = 0.85, G = 9.8, Lift = 38;
    /** How it stands when it is driven: everything folded away. */
    static readonly string[] Packed = ["pop-top", "house door", "steps", "forge roof", "counter", "awning", "jack front left", "jack front right", "jack back left", "jack back right", "crane arm", "crane elbow"];
    /** These belong to whoever lives in it, and stay as they are. */
    public HashSet<string> Own = new(); static readonly double[] Creep = [1.8, 1.2];
    // a big slow diesel: it always gives the same power, so what it pulls with follows from the speed and the gear, and a load halves it
    public const double Power = 12.5, Pull = 6.4, Idle = 600, Redline = 2100, ShiftTime = 0.42, Air = 0.0006, Stopping = 5.6; public static readonly double[] Gears = [2.6, 4.8, 8.2, 12.6, 18, 25.5]; static readonly V3 Hook = new(0, 1.12, -8.42);
    static double PullOf(int g, double v) => Min(g == 0 ? Pull : 3.1, Power / Max(v, Gears[g] * 0.62)) * Within((Gears[g] * 1.04 - v) / (Gears[g] * 0.06), 0, 1);

    public readonly Body A; public readonly Wagon? W; readonly Solids? S; readonly Rig rig;
    /** Trunks and rocks: which way a ball at x, z has to go, and how far; or nothing. */
    public Func<double, double, double, double, (double X, double Z, double Deep)?>? Solid;
    public double Speed, Steer, Rolled, Brake, Slide, Wide, Spin, Sunk, Lever, Ask, Bent, Wet; public bool On, Back; public string Held = "", Help = "tail"; public readonly Engine E = new(); public Surface Under; public readonly List<Happened> Events = new(); public readonly double[] Sway = new double[4], Lean = new double[2], Dial = new double[3];
    (double X, double Z) R, T, F, Q; double fold, gap, tail; bool read; Dictionary<string, double> was = new(); readonly double[] bounce = new double[6];

    public Truck(Body a, Solids? s = null, Wagon? w = null) { A = a; S = s; W = w; rig = a.Rig; }
    static (double X, double Z) From((double X, double Z) p, double w, double z, double x = 0) => (p.X + Sin(w) * z + Cos(w) * x, p.Z + Cos(w) * z - Sin(w) * x);
    static (double X, double Z) Drag((double X, double Z) p, (double X, double Z) q, double l) { double x = q.X - p.X, z = q.Z - p.Z, r = Hypot(x, z); if (r == 0) r = 1; return (p.X + x / r * l, p.Z + z / r * l); }
    static double Floor(double x, double z) => Land.Foot(x, z, Draft);
    double Tailed => read ? tail : A.Yaw; double AX => (W!.Bed.WheelF + W.Bed.WheelB) / 2;

    /** Read the places of the bar and the forge off the joints. */
    void Read() { var o = (A.X, A.Z); var h = From(o, A.Yaw, Hitch); double b = A.Yaw + rig.Get("hitch") * Rad, t = b + rig.Get("trailer") * Rad; R = From(o, A.Yaw, Rear); T = From(h, b, -Bar); F = From(T, t, -Tail); if (W != null) Q = From((W.Body.X, W.Body.Z), W.Body.Yaw, AX); tail = t; read = true; }
    (double X, double Z) HookAt() { var p = A.World(Hook, "trailer"); return (p.X, p.Z); }
    /** How far behind the hook the wheels of the wagon run: less on a slope. */
    double Long() { double p = W!.Body.Pitch, up = A.World(Hook, "trailer").Y - (W.Body.Y + 1.14 * Cos(p) - 4.3 * Sin(p)); return (4.3 - AX) * Cos(p) + 1.14 * Sin(p) + Sqrt(Max(0.8, 1.82 * 1.82 - up * up)); }

    /** Sets the wagon down on the ground where it is: wheels, bar and lean. */
    public static void Lie(Wagon haul, double dt, Body? truck)
    {
        var w = haul.Body; var r = w.Rig; var b = haul.Bed; double Fl(double z, double x) { var p = From((w.X, w.Z), w.Yaw, z, x); return Land.Foot(p.X, p.Z, Draft); } double k = dt > 0 ? Follow(dt, 9) : 1, f = b.WheelF, bk = b.WheelB; const double F_ = 2.6; double[] h = [Fl(F_, b.Side), Fl(F_, -b.Side), Fl(f, b.Side), Fl(f, -b.Side), Fl(bk, b.Side), Fl(bk, -b.Side)];
        double back = (h[2] + h[3] + h[4] + h[5]) / 4, mid = (f + bk) / 2, rise = Within(((h[0] + h[1]) / 2 - back) / (F_ - mid), -0.6, 0.6);
        w.Pitch += (-Atan2(rise, 1) - w.Pitch) * k; w.Roll += (Within(Atan2((h[2] + h[4] - h[3] - h[5]) / 2, 2 * b.Side), -0.4, 0.4) - w.Roll) * k; w.Y += (back - rise * mid - w.Y) * k; w.Place();
        // over a sharp edge the bar gets to its end: then the hook lifts the wagon's nose, or holds it down
        if (haul.Hooked && truck != null) { double e = truck.World(Hook, "trailer").Y, over = e - w.World(new(0, 1.14, 4.3)).Y, most = 1.82 * Sin(Lift * Rad + Abs(w.Pitch) * 0.5); if (Abs(over) > most) { double was = w.Pitch, y = w.Y - Sin(was) * mid; w.Pitch = Within(was - (over - Sign(over) * most) / (4.3 - mid), -0.9, 0.9); w.Y = y + Sin(w.Pitch) * mid; w.Place(); } }
        var q = haul.Bounce; for (var j = 0; j < 2; j++) for (var e = 0; e < 2; e++) { double z = j == 0 ? f : bk; var p = w.World(new(b.Side * (e == 1 ? -1 : 1), 0, z)); var v = Within((h[(j == 0 ? 2 : 4) + e] - p.Y) / 0.62, -0.2, 0.2); q[j * 2 + e] += (v - q[j * 2 + e]) * (dt > 0 ? Follow(dt, 16) : 1); r.Set($"{(j == 0 ? "front" : "back")} arm {(e == 0 ? "left" : "right")}", Asin(q[j * 2 + e]) / Rad); }
        double bar; if (haul.Hooked && truck != null) { var e = w.Local(truck.World(Hook, "trailer")); bar = -Atan2(e.Y - 1.14, e.Z - 4.3) / Rad; } else { var p = w.World(new(0, 0, b.Eye.Z)); bar = Asin(Within((1.14 - 0.12 - w.Local(new(p.X, Land.Foot(p.X, p.Z, Draft), p.Z)).Y) / 1.82, -0.4, 0.4)) / Rad; }
        var old = r.Get("drawbar"); r.Set("drawbar", haul.Hooked ? bar : old + (bar - old) * k); // on the hook it goes where the hook goes
    }

    /** The wagon, dragged by the tail of the forge. It gives way to trees and walls, or the truck would pull it through them; going back, they stop it instead. */
    void Follows(double dt)
    {
        var w = W!.Body; var e = HookAt(); gap = Max(0, gap - dt * 2.5); var l = Long() + gap; Q = Drag(e, Q, l); var wag = Within(Wrap(Atan2(e.X - Q.X, e.Z - Q.Z) - tail), -1.25, 1.25); Q = From(e, tail + wag, -l); double px = 0, pz = 0;
        if (!Back) foreach (var z in new[] { 2.2, -3.6 }) { var p = From(Q, tail + wag, z - AX); var h = Floor(p.X, p.Z); if (Solid?.Invoke(p.X, p.Z, h, 1.35) is { } t) { px += t.X * t.Deep; pz += t.Z * t.Deep; } if (S?.Push(new(p.X, h + 1.7, p.Z), 1.2) is { } q && Abs(q.N.Y) < 0.8) { px += q.N.X * q.Deep; pz += q.N.Z * q.Deep; } }
        if (px != 0 || pz != 0) { Q = Drag(e, (Q.X + px * 1.6, Q.Z + pz * 1.6), l); wag = Within(Wrap(Atan2(e.X - Q.X, e.Z - Q.Z) - tail), -1.25, 1.25); Q = From(e, tail + wag, -l); Speed *= Exp(-dt * 1.5); }
        w.Yaw = Wrap(tail + wag); (w.X, w.Z) = From(Q, w.Yaw, -AX); WagonWheels(); Lie(W, dt, A); w.Rig.Pose();
    }
    void WagonWheels() { foreach (var k in WheelsBack) W!.Body.Rig.Set(k, Rolled * Wheel / 0.7 % 1); }
    /** Turns every wheel to where Rolled says. */
    public void Wheels() { foreach (var k in AllWheels) rig.Set(k, Rolled % 1); if (W is { Hooked: true }) WagonWheels(); }
    static readonly string[] WheelsBack = ["front wheel left", "front wheel right", "back wheel left", "back wheel right"], AllWheels = [.. WheelsBack, "trailer wheel left", "trailer wheel right"];

    /** How the train stands, for Tow. */
    public Train Train() { var z = W is { Hooked: true }; return new Train { Steer = Steer * Rad, Bar = rig.Get("hitch") * Rad, Table = rig.Get("trailer") * Rad, Wag = z ? Within(Wrap(W!.Body.Yaw - Tailed), -1.25, 1.25) : null, Long = z ? Long() + gap : 7.5 }; }
    /** What is behind the truck if the forge stood at P and looked along t: how the wagon stands to it, and how deep any of it is in trees and walls. */
    (double Deep, double? Wag) Behind((double X, double Z) P, double t)
    {
        double n = 0; double? wag = null; void At((double X, double Z) p, double r) { var h = Floor(p.X, p.Z); if (Solid?.Invoke(p.X, p.Z, h, r) is { } q) n = Max(n, q.Deep); if (S?.Push(new(p.X, h + 1.7, p.Z), r - 0.1) is { } k && Abs(k.N.Y) < 0.8) n = Max(n, k.Deep); }
        At(From(P, t, -0.55), 1.3); if (W is { Hooked: true }) { var e = From(P, t, -Tow.M2); var q = Drag(e, Q, Long() + gap); var w = Atan2(e.X - q.X, e.Z - q.Z); wag = Wrap(w - t); At(From(q, w, 2.2 - AX), 1.35); At(From(q, w, -3.6 - AX), 1.35); } return (n, wag);
    }
    public bool CanCouple() { if (W == null || W.Hooked) return false; var h = A.World(Hook, "trailer"); var e = From((W.Body.X, W.Body.Z), W.Body.Yaw, W.Bed.Eye.Z); return Hypot(h.X - e.X, h.Z - e.Z) < 3.2 && Abs(Wrap(W.Body.Yaw - Tailed)) < 1.2; }
    /** Hooks the wagon on, or leaves it where it is; says what it did. */
    public string Couple() { if (W == null || W.Busy) return ""; if (W.Hooked) { W.Hooked = false; Lie(W, 0, A); W.Body.Rig.Pose(); return "off"; } Read(); if (!CanCouple()) return "far"; var e = HookAt(); gap = Hypot(e.X - Q.X, e.Z - Q.Z) - Long(); W.Hooked = true; return "on"; }

    void Settle(double dt)
    {
        var o = (A.X, A.Z); double At(double z, double x) { var p = From(o, A.Yaw, z, x); return Floor(p.X, p.Z); } double[] w = [At(Front, Side), At(Front, -Side), At(Rear, Side), At(Rear, -Side)]; double fr = (w[0] + w[1]) / 2, bk = (w[2] + w[3]) / 2, k = dt > 0 ? Follow(dt, 10) : 1, y = bk + (fr - bk) * -Rear / Base;
        double pitch = -Atan2(fr - bk, Base), roll = Within(Atan2((w[0] + w[2] - w[1] - w[3]) / 2, 2 * Side), -0.5, 0.5); A.Y += (y - A.Y) * k; Lean[0] += (pitch - Lean[0]) * k; Lean[1] += (roll - Lean[1]) * k; A.Pitch = Lean[0] + Sway[0]; A.Roll = Lean[1] + Sway[1]; A.Place();
        double Up(int i, double z, double x) => Within((w[i] - A.World(new(x, 0, z)).Y) / Arm, -0.2, 0.2); double Go(int i, double v) => bounce[i] += (v - bounce[i]) * (dt > 0 ? Follow(dt, 16) : 1);
        rig.Set("front arm left", -Asin(Go(0, Up(0, Front, Side))) / Rad); rig.Set("front arm right", -Asin(Go(1, Up(1, Front, -Side))) / Rad); rig.Set("back arm left", Asin(Go(2, Up(2, Rear, Side))) / Rad); rig.Set("back arm right", Asin(Go(3, Up(3, Rear, -Side))) / Rad);
        double sx = Cos(Tailed) * Side, sz = -Sin(Tailed) * Side; for (var i = 0; i < 2; i++) { var s = i == 0 ? 1 : -1; double x = F.X + sx * s, z = F.Z + sz * s; var p = A.Local(new(x, Floor(x, z), z)); rig.Set(i == 0 ? "trailer arm left" : "trailer arm right", Asin(Go(4 + i, Within(p.Y / Arm, -0.2, 0.2))) / Rad); }
    }
    /** Put down somewhere, standing still. */
    public void Put(double x, double z, double yaw) { A.X = x; A.Z = z; A.Yaw = yaw; Lean[0] = Lean[1] = 0; Array.Clear(Sway); Read(); Settle(0); rig.Pose(); if (W is { Hooked: true }) { var e = HookAt(); W.Body.Pitch = 0; W.Body.Y = A.Y; W.Body.Yaw = tail; Q = From(e, tail, -Long()); gap = 0; Follows(0); } }

    public void Start() { On = true; Speed = Steer = Slide = Spin = Sunk = Brake = Wide = Ask = Bent = 0; Back = false; Held = ""; E.Gear = 1; E.Rpm = Idle; E.Throttle = E.Load = E.Shift = 0; Array.Clear(Sway); Lean[0] = A.Pitch; Lean[1] = A.Roll; Read(); was = Packed.Where(rig.Has).ToDictionary(k => k, rig.Get); fold = 0; }
    public void Stop() { On = false; Speed = Slide = Spin = 0; }
    void Hit(double v) { if (v > 3) Events.Add(new("hit", Min(1, v / 14))); }

    public List<Happened> Step(double dt, Hands h)
    {
        var (x, go, brake, stick) = h; Events.Clear();
        if (fold < 1) { fold = Min(1, fold + dt / 1.6); foreach (var (k, v0) in was) if (!Own.Contains(k)) rig.Set(k, v0 + (0 - v0) * fold); if (fold < 1 && Speed == 0) go = 0; }
        if (W is { Busy: true }) { go = 0; brake = true; }
        double v = Speed, way = Sign(v), pace = Abs(v); var g = Under = Ground.At(A.X, A.Z); double wet = Wet = Min(1, Land.Wet(A.X, A.Z) / Draft); var hooked = W is { Hooked: true }; var mass = hooked ? 1.2 + W!.Weight / 48 : 1;
        // the wheel is heavy: it takes most of a second from side to side, and longer the faster it goes
        double most = 34 * (1 - 0.82 * Pow(Min(1, pace / 17), 0.8)), turn = (62 - 30 * Min(1, pace / Top)) * dt, to = Within(-x, -1, 1) * most; Back = v < -0.03 || (go < 0 && v < 0.3); var s = Back ? Train() : default;
        if (!Back) { Ask = 0; Steer += Within((to - Steer) * Follow(dt, 7), -turn, turn); }
        else if (Help == "tail") { Ask += Within(Within(x, -1, 1) - Ask, -1.4 * dt, 1.4 * dt); Steer += Within((Tow.Wheel(s, Ask) / Rad - Steer) * Follow(dt, 9), -62 * dt, 62 * dt); } // he says where the tail goes, and the wheel turns by itself
        else if (stick) Steer += Within((-Within(x, -1, 1) * 32 - Steer) * Follow(dt, 7), -62 * dt, 62 * dt);
        else { var n0 = Steer - Within(x, -1, 1) * 45 * dt; Steer = Steer != 0 && x != 0 && Sign(n0) != Sign(Steer) ? 0 : Within(n0, -32, 32); } // by hand it stays where he leaves it
        // the pedal: the engine follows it slowly. While it stands on the brake there is no power
        var stop = brake || (go != 0 && pace > 0.3 && Sign(go) != way); double ask = stop ? 0 : Abs(go), dir = pace > 0.3 ? way : Sign(go == 0 ? 1 : go); E.Throttle += Within(ask - E.Throttle, -dt * 3.5, dt * 1.35); Brake += Within((stop ? 1 : 0) - Brake, -dt * 6, dt * 3.4);
        // what holds it back: the ground, the air, the water, the slope
        double sunk = Sunk, soft = g.Drag * (1 + 1.4 * sunk) + g.Sink * sunk * 1.5, hold = soft * (1 - wet) + Air * v * v + wet * 0.0085 * v * v, up = -Sin(A.Pitch), hill = G * up * (E.Throttle > 0.1 || pace > 0.6 ? 0.72 : 0); // up: the nose points uphill
        // gears: up when the engine runs out of breath and the next one can still pull, down when it labours
        if (E.Shift > 0) E.Shift -= dt;
        else
        {
            var need = hold + hill * dir + 0.05; double Can(int k_) => PullOf(k_, pace) / mass; var k = E.Gear; if (dir < 0 || wet > 0.6) k = wet > 0.6 ? 3 : 1; else if (k < 5 && pace > Gears[k] * 0.93 && (Can(k + 1) > need * 1.03 || k == 0)) k++; else if (k > 0 && (pace < Gears[k - 1] * 0.62 || (Can(k) < need && pace < Gears[k - 1] * 0.97 && Can(k - 1) > Can(k)))) k--;
            if (k != E.Gear) { E.Gear = k; if (pace > 0.8) { E.Shift = ShiftTime; Events.Add(new("shift", 0, k > E.Gear)); } }
        }
        // the tyres: what they can push with, and whether they spin. Wheels that spin throw the ground out behind them and sink
        double grip = g.Grip * G * (hooked ? 1 / (1 + (mass - 1) * 0.45) : 1), want = E.Shift > 0 ? 0 : E.Throttle * PullOf(E.Gear, pace) / mass, spin = wet > 0.6 ? 0 : Within((want - grip) / grip, 0, 1), thrust = Min(want, grip * (1 - 0.18 * spin)) * (wet > 0.6 ? 1.15 : 1);
        Spin += (Max(spin, 0) - Spin) * Follow(dt, 8); Sunk = Within(sunk + (Spin * g.Sink * 0.42 + (g.Sink > 0.5 && pace < 0.4 && E.Throttle > 0.3 ? 0.06 : 0) - pace * (0.012 + 0.1 * (1 - Min(1, g.Sink)))) * dt, 0, 1);
        double bite = Min(Stopping / (hooked ? 1 + (mass - 1) * 0.35 : 1), grip * 0.94) * Brake, acc = thrust * dir - (go != 0 || pace > 0.3 ? hill : 0) - way * (hold + (ask > 0 ? 0 : 0.22 + 0.012 * pace) + bite);
        if (ask > 0.3 && pace < 1.9 && E.Shift <= 0 && Abs(up) < 0.42) acc = dir * Max(acc * dir, 0.62 - pace * 0.33); // it never gets stuck for good: in the crawler it always digs itself forward, at a walk
        var n = v + acc * dt; if ((stop || go == 0) && way != 0 && Sign(n) != way) n = 0; if (go == 0 && Abs(n) < 0.12) n = 0;
        if (Back) { var m_ = Help == "tail" ? Tow.Pace(s, Ask, Steer * Rad) : Abs(s.Table) > 0.06 ? 0.4 : Creep[hooked ? 1 : 0] * (1 - 0.6 * Within((Bent - 0.2) / 0.5, 0, 1)); n = v < -m_ ? Min(n + 4 * dt, Min(v + 4 * dt, 0)) : Max(n, -m_); }
        Speed = Within(n, -6, Top + 9);
        E.Rpm += ((E.Shift > 0 ? 0.62 : 1) * Max(Idle + 520 * E.Throttle * (pace < 2 ? 1 : 0), Idle + (Redline - Idle) * Min(1.08, pace * (1 + Spin * 1.6) / Gears[E.Gear])) + (E.Shift > 0 ? 0.3 * Idle : 0) - E.Rpm) * Follow(dt, 6); E.Load = E.Throttle * (E.Shift > 0 ? 0.1 : 1) * Min(1, 0.35 + want / 2.2);
        var o0 = (A.X, A.Z); double yaw0 = A.Yaw; var R0 = R; double m = Speed * dt, side = (wet > 0.6 ? 3.4 : g.Grip * G * Cos(A.Roll)) * Sqrt(Max(0.12, 1 - Pow((thrust + bite) / (grip + 0.01), 2) * 0.8));
        // a bend needs grip too. When the front wheels run out of it the truck goes straight on, and when all of them do it slides sideways
        var w1 = Speed / Base * Tan(Steer * Rad); double bend = Abs(Speed * w1), top = side * 1.14; Wide = bend > top ? 1 - top / bend : 0; if (bend > top) w1 *= top / bend; var dy = w1 * dt; A.Yaw = Wrap(A.Yaw + dy); double wx = Sin(A.Yaw), wz = Cos(A.Yaw), rx = Cos(A.Yaw), rz = -Sin(A.Yaw);
        var u = Slide - Speed * Sin(dy) - G * Sin(A.Roll) * dt * 0.8; u -= Within(u, -side * dt, side * dt); if (wet > 0.6) u *= Exp(-dt * 2.2); Slide = Within(u, -9, 9); var ms = Slide * dt; (double X, double Z) R1 = (R.X + wx * m + rx * ms, R.Z + wz * m + rz * ms);
        var next = From(R1, A.Yaw, -Rear);
        // a step in the ground that no wheel gets up
        var nose = From(next, A.Yaw, m >= 0 ? Front + 0.6 : Hitch); var rise = Floor(nose.X, nose.Z) - Floor(next.X, next.Z); if (rise / (Front + 0.6) > 1.05 && m >= 0) { Hit(Abs(Speed)); Speed = 0; } else R = R1;
        var o = From(R, A.Yaw, -Rear); double px = 0, pz = 0;
        foreach (var z in new[] { 2.6, -1.4 }) { var p = From(o, A.Yaw, z); var fl = Floor(p.X, p.Z); if (Solid?.Invoke(p.X, p.Z, fl, 1.35) is { } t) { px += t.X * t.Deep; pz += t.Z * t.Deep; } if (S?.Push(new(p.X, fl + 1.9, p.Z), 1.3) is { } q && Abs(q.N.Y) < 0.8) { var l = Hypot(q.N.X, q.N.Z); if (l == 0) l = 1; px += q.N.X / l * q.Deep; pz += q.N.Z / l * q.Deep; } }
        if (px != 0 || pz != 0) { R = (R.X + px, R.Z + pz); o = From(R, A.Yaw, -Rear); var into = -(px * wx + pz * wz) * Sign(Speed == 0 ? 1 : Speed); if (into > 0) { Hit(Abs(Speed)); Speed *= Exp(-dt * 40); } Slide *= Exp(-dt * 20); }
        const double lim = Land.Half - 300; o = (Within(o.X, -lim, lim), Within(o.Z, -lim, lim)); A.X = o.X; A.Z = o.Z; R = From(o, A.Yaw, Rear);
        // the bar, then the forge. Forward each is dragged by its front end; backwards the rams hold the turntable, so both are one piece whose wheels only roll
        var hx = From(o, A.Yaw, Hitch); double bar, tl;
        if (!Back) { Held = ""; T = Drag(hx, T, Bar); bar = Within(Wrap(Atan2(hx.X - T.X, hx.Z - T.Z) - A.Yaw), -1.15, 1.15); T = From(hx, A.Yaw + bar, -Bar); F = Drag(T, F, Tail); tl = Within(Wrap(Atan2(T.X - F.X, T.Z - F.Z) - A.Yaw - bar), -1.2, 1.2); }
        else
        {
            var bent0 = Tow.Bent(s); Tow.Rams(ref s, Help == "tail" ? Tow.Table(s, Ask) : 0, dt); tl = s.Table;
            var h0 = From(o0, yaw0, Hitch); double t = yaw0 + s.Bar + tl, side_ = (hx.X - h0.X) * Cos(t) - (hx.Z - h0.Z) * Sin(t); bar = s.Bar + side_ / (Bar * Cos(tl) + Tail) - Wrap(A.Yaw - yaw0);
            void Put_() { T = From(hx, A.Yaw + bar, -Bar); F = From(T, A.Yaw + bar + tl, -Tail); } var F0 = F; var t0 = read ? tail : t; Put_();
            var now = Behind(F, A.Yaw + bar + tl); var bent = Tow.Bent(new Train { Bar = bar, Table = tl, Wag = now.Wag }); bool folds = bent >= 1 && bent > bent0 - 1e-4, hits = !folds && now.Deep > 0.02 && now.Deep > Behind(F0, t0).Deep + 1e-4;
            if (folds || hits) { var kind = folds ? "fold" : "behind"; if (Held != kind) Events.Add(new(kind, Min(1, Abs(Speed) / 4))); Held = kind; Speed = Slide = 0; A.Yaw = yaw0; R = R0; o = o0; A.X = o.X; A.Z = o.Z; hx = h0; bar = s.Bar; Put_(); } else if (Speed < -0.3) Held = "";
        }
        tail = A.Yaw + bar + tl; read = true; F = From(T, tail, -Tail); rig.Set("hitch", bar / Rad); rig.Set("trailer", tl / Rad);
        var real = Hypot(A.X - o0.X, A.Z - o0.Z) * Sign(Speed == 0 ? 1 : Speed); Rolled += (real * (1 - 0.7 * Brake * (bite > grip * 0.9 ? 1 : 0)) + Spin * dir * 5 * dt) / Wheel / (PI * 2); Wheels(); rig.Set("front steer left", Steer); rig.Set("front steer right", Steer); rig.Set("steering wheel", Steer / 34 * 0.8);
        // the instruments: up to 100 km/h, up to 2,400 turns, and how much the ground holds
        Dial[0] += (Abs(Speed) * (1 + Spin * 1.2) * 9 - Dial[0]) * Follow(dt, 6); Dial[1] += (E.Rpm / 9.6 - Dial[1]) * Follow(dt, 14); Dial[2] += (g.Grip * 165 - Dial[2]) * Follow(dt, 2); Lever += ((E.Shift > 0 ? 0 : E.Gear % 2 == 1 ? -13 : 13) - Lever) * Follow(dt, 16);
        rig.Set("speed needle", Within(Dial[0], 0, 250)); rig.Set("revs needle", Within(Dial[1], 0, 250)); rig.Set("grip needle", Within(Dial[2], 0, 140)); rig.Set("gear lever", Lever);
        // the body leans on its springs: back when it pulls, forward when it brakes, out of a bend. It swings a little afterwards
        double al = dt > 0 ? Within((Speed - v) / dt, -7, 5) : 0, at = Within(Speed * w1, -6, 6), jolt = Min(1, pace / 9) * (1 - g.Hard) * (0.6 + g.Soft * 0.4), h_ = Min(dt, 0.05) / 2;
        void Swing(int k, double to_, double q, double z) { for (var i = 0; i < 2; i++) { Sway[k + 2] += ((to_ - Sway[k]) * q - Sway[k + 2] * z) * h_; Sway[k] = Within(Sway[k] + Sway[k + 2] * h_, -0.12, 0.12); } }
        Swing(0, -al * 0.0115 + (Sin(Rolled * 7.3) + Sin(Rolled * 11.9 + 1)) * 0.007 * jolt, 46, 4.2); Swing(1, at * 0.0125 + (Sin(Rolled * 5.1 + 2) + Sin(Rolled * 9.7)) * 0.009 * jolt, 38, 3.6);
        Settle(dt); rig.Pose(); if (W is { Hooked: true }) Follows(dt); Bent = Tow.Bent(Train()); return Events;
    }
}
