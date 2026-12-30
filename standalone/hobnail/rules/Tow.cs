// Pushing trailers: what they do when the truck goes backwards, who holds the wheel meanwhile, and where the tail will go. The same
// sums as tow.js, where it is explained: pushed, a trailer goes to the other side than the wheel, and every bend grows by itself.
// For going back, rams hold the turntable of the forge. By hand they lock it; the help steers with them too.
using System;
using System.Collections.Generic;
using static System.Math;
using static Hobnail.Rules.Maths;

namespace Hobnail.Rules;

/** How the train stands, in radians: the front wheels, the bar against the truck, the forge against the bar, the wagon against the forge (null without one), and its length. */
public struct Train { public double Steer, Bar, Table, Long; public double? Wag; }

public static class Tow
{
    public const double Base = 4.34, M1 = 1.63, Bar = 1.9, Tail = 1.35, M2 = 1.82, L1 = Bar + Tail, FoldBar = 0.96, FoldTable = 1.2, FoldWag = 1.25, Lock = 0.7, Most = 0.56;
    /** How a trailer stands to what pushes it on a steady bend. k: 1 / metres; l: its length; m: from the wheels in front to its hook. */
    static double Lean(double k, double l, double m) { if (k == 0) return 0; double r1 = 1 / Abs(k), r0 = Sqrt(Max(0.01, r1 * r1 + l * l - m * m)); return Sign(k) * (Atan(l / r1) + Atan(m / r0)); }

    /** The train after ds metres back, in which the truck turned by dyaw. */
    public static void Push(ref Train s, double ds, double dyaw)
    {
        double t = s.Bar + s.Table, turn = (-ds * Sin(-t) - M1 * dyaw * Cos(t)) / (Bar * Cos(s.Table) + Tail);
        if (s.Wag is { } g) { double back = ds * Cos(t) + M1 * dyaw * Sin(-t), w = (-back * Sin(-g) - M2 * turn * Cos(g)) / s.Long; s.Wag = g + w - turn; }
        s.Bar += turn - dyaw;
    }
    /** The turntable goes towards an angle, as fast as its rams can; not into the wagon. */
    public static void Rams(ref Train s, double to, double dt)
    {
        double g = Within(Within(to, -FoldTable, FoldTable) - s.Table, -Lock * dt, Lock * dt), b = Tail * g / (Bar * Cos(s.Table) + Tail);
        if (s.Wag is { } a) { var w = a - (g - b) * (1 + M2 * Cos(a) / s.Long); if (Abs(w) > FoldWag * 0.97 && Abs(w) > Abs(a)) return; s.Wag = w; } s.Table += g; s.Bar -= b;
    }
    static double Aim(in Train s, double ask)
    {
        var k = -ask * (s.Wag is null ? 0.105 : 0.075); if (s.Wag is { } g) { double d = -g, to = Lean(k, s.Long, M2); k = Within((Sin(d) / s.Long + 0.24 * (d - to)) / (1 + M2 / s.Long * Cos(d)), -0.125, 0.125); } return Lean(k, L1, M1);
    }
    /** The line from the hook to the wheels of the forge, against the truck. Turning the table bends the bar but not this line, so the help steers by it. */
    static double Kink(double table) => Atan2(Tail * Sin(table), Bar + Tail * Cos(table));
    static double Line(in Train s) => s.Bar + Kink(s.Table);
    static double Need(in Train s, double ask, double table, double firm = 0.75) { double p = Line(s), t = p - Kink(table) + table, l = Bar * Cos(table) + Tail; return Base * (-Sin(t) / l - firm * (p + Aim(s, ask))) / (1 + M1 / l * Cos(t)); }
    /** How to steer so that the tail goes where he asks; ask: right is +1. */
    public static double Wheel(in Train s, double ask) => Within(Atan(Need(s, ask, s.Table)), -Most, Most);
    /** The rams help when the front wheels alone cannot bring the line back, as far as the wagon behind has room for it. */
    public static double Table(in Train s, double ask) { double n = Need(s, ask, 0, 0.3), most = s.Wag is { } g ? Within(0.9 + Sign(n) * g, 0, FoldTable) : FoldTable; return n * Line(s) < 0 ? Sign(n) * Within(1.6 * (Abs(n) - 0.45), 0, most) : 0; }
    /** How fast the help lets it go, given where the front wheels are now. */
    public static double Pace(in Train s, double ask, double steer = 0) { double k = Within(Max(Bent(s) - 0.45, (Abs(Wheel(s, ask) - steer) - 0.12) * 1.2) / 0.4, 0, 1), g = Within((Abs(Table(s, ask) - s.Table) - 0.15) / 0.4, 0, 1); return (3.4 - 2.3 * k) * (1 - 0.92 * g); }
    /** 0 straight, 1 folded up; from about 0.6 on only pulling forward helps. */
    public static double Bent(in Train s) => Max(Abs(s.Bar + s.Table * 0.6) / FoldBar, s.Wag is { } g ? Abs(g) / FoldWag : 0);
    /** Where the last wheels go, seen from the truck: with the wheel as it is, or with the help if there is an ask. */
    public static List<(double X, double Z, double Yaw, double Bent)> Path(Train q, double metres, double step = 0.4, double? ask = null)
    {
        var o = new List<(double, double, double, double)>(); const int Fine = 6; double ds = step / Fine, dt = ds / 2.4, x = 0, z = 0, yaw = 0, steer = q.Steer; // as if it went at a walk
        for (double d = 0; d <= metres + 1e-6; d += step)
        {
            double b = yaw + q.Bar, t = b + q.Table, px = x - Sin(yaw) * M1 - Sin(b) * Bar - Sin(t) * Tail, pz = z - Cos(yaw) * M1 - Cos(b) * Bar - Cos(t) * Tail, w = t; if (q.Wag is { } g) { w = t + g; px -= Sin(t) * M2 + Sin(w) * q.Long; pz -= Cos(t) * M2 + Cos(w) * q.Long; }
            var f = Bent(q); o.Add((px, pz, w, f)); if (f >= 1) break;
            for (var i = 0; i < Fine; i++) { Rams(ref q, ask is { } a ? Table(q, a) : 0, dt); if (ask is { } a2) steer += Within((Wheel(q, a2) - steer) * (1 - Exp(-dt * 9)), -1.08 * dt, 1.08 * dt); var dyaw = -Tan(steer) / Base * ds; Push(ref q, ds, dyaw); x -= Sin(yaw) * ds; z -= Cos(yaw) * ds; yaw += dyaw; }
        }
        return o;
    }
}
