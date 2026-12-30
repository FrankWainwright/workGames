// Numbers, points and turns. Nothing in rules/ knows about Godot: it is plain C#, so the tests can run it without the engine and a
// server without a screen can play the whole world. Everything is in metres and seconds: y up, front towards +z, left at +x.
using System;

namespace Hobnail.Rules;

public static class Maths
{
    public const double Rad = Math.PI / 180;
    public static double Within(double v, double a, double b) => v < a ? a : v > b ? b : v;
    public static double Mix(double a, double b, double k) => a + (b - a) * k;
    public static double Wrap(double a) => Math.Atan2(Math.Sin(a), Math.Cos(a));
    /** 0 to 1, slow at both ends. */
    public static double Soft(double k) { k = Within(k, 0, 1); return k * k * (3 - 2 * k); }
    public static double Step(double a, double b, double v) => Soft((v - a) / (b - a));
    public static double Hypot(double a, double b) => Math.Sqrt(a * a + b * b);
    public static double Hypot(double a, double b, double c) => Math.Sqrt(a * a + b * b + c * c);
    /** What is left after going round: always from 0 up to l. */
    public static double Mod(double u, double l) => (u % l + l) % l;
    /** The part of the way that is done after dt seconds, for something that follows at rate k: the same at any frame rate. */
    public static double Follow(double dt, double k) => 1 - Math.Exp(-dt * k);
}

public readonly record struct V3(double X, double Y, double Z)
{
    public static readonly V3 Zero = new(0, 0, 0);
    public static V3 operator +(V3 a, V3 b) => new(a.X + b.X, a.Y + b.Y, a.Z + b.Z);
    public static V3 operator -(V3 a, V3 b) => new(a.X - b.X, a.Y - b.Y, a.Z - b.Z);
    public static V3 operator *(V3 a, double k) => new(a.X * k, a.Y * k, a.Z * k);
    public static V3 operator -(V3 a) => new(-a.X, -a.Y, -a.Z);
    public double Long => Math.Sqrt(X * X + Y * Y + Z * Z);
    public double Dot(V3 b) => X * b.X + Y * b.Y + Z * b.Z;
    public V3 Cross(V3 b) => new(Y * b.Z - Z * b.Y, Z * b.X - X * b.Z, X * b.Y - Y * b.X);
    public V3 Unit() { var l = Long; return l == 0 ? this : this * (1 / l); }
    public double this[int i] => i == 0 ? X : i == 1 ? Y : Z;
    public bool Sane => double.IsFinite(X) && double.IsFinite(Y) && double.IsFinite(Z);
    public static V3 Of(double[] a) => new(a[0], a[1], a[2]);
}

/** Where something is and which way it is turned: three axes and a place. */
public struct M4
{
    public V3 X, Y, Z, O;
    public M4(V3 x, V3 y, V3 z, V3 o) { X = x; Y = y; Z = z; O = o; }
    public static readonly M4 One = new(new(1, 0, 0), new(0, 1, 0), new(0, 0, 1), V3.Zero);
    public readonly V3 Way(V3 p) => new(X.X * p.X + Y.X * p.Y + Z.X * p.Z, X.Y * p.X + Y.Y * p.Y + Z.Y * p.Z, X.Z * p.X + Y.Z * p.Y + Z.Z * p.Z);
    public readonly V3 Point(V3 p) => Way(p) + O;
    public static M4 operator *(in M4 a, in M4 b) => new(a.Way(b.X), a.Way(b.Y), a.Way(b.Z), a.Point(b.O));
    public static M4 At(V3 o) => new(new(1, 0, 0), new(0, 1, 0), new(0, 0, 1), o);

    /** The way back. Only for a turn and a move, not when something is stretched. */
    public readonly M4 Back() { var m = new M4(new(X.X, Y.X, Z.X), new(X.Y, Y.Y, Z.Y), new(X.Z, Y.Z, Z.Z), V3.Zero); m.O = -m.Way(O); return m; }

    /** A turn about an axis through a point. */
    public static M4 About(V3 axis, V3 at, double rad)
    {
        double x = axis.X, y = axis.Y, z = axis.Z, c = Math.Cos(rad), s = Math.Sin(rad), t = 1 - c;
        var m = new M4(new(t * x * x + c, t * x * y + s * z, t * x * z - s * y), new(t * x * y - s * z, t * y * y + c, t * y * z + s * x), new(t * x * z + s * y, t * y * z - s * x, t * z * z + c), V3.Zero);
        m.O = at - m.Way(at); return m;
    }

    /** The shortest turn that takes direction a to direction b. */
    public static M4 Swing(V3 a, V3 b)
    {
        var c = a.Dot(b); if (c < -0.99999) return About((Math.Abs(a.X) < 0.9 ? a.Cross(new(1, 0, 0)) : a.Cross(new(0, 1, 0))).Unit(), V3.Zero, Math.PI);
        var v = a.Cross(b); var k = 1 / (1 + c);
        return new(new(v.X * v.X * k + c, v.X * v.Y * k + v.Z, v.X * v.Z * k - v.Y), new(v.X * v.Y * k - v.Z, v.Y * v.Y * k + c, v.Y * v.Z * k + v.X), new(v.X * v.Z * k + v.Y, v.Y * v.Z * k - v.X, v.Z * v.Z * k + c), V3.Zero);
    }

    /** First the roll, then the pitch, then the yaw: how a machine stands in the world. */
    public static M4 Stand(V3 o, double yaw, double pitch = 0, double roll = 0)
    {
        double a = Math.Cos(yaw), b = Math.Sin(yaw), c = Math.Cos(pitch), d = Math.Sin(pitch), e = Math.Cos(roll), f = Math.Sin(roll);
        return new(new(a * e + b * d * f, c * f, -b * e + a * d * f), new(-a * f + b * d * e, c * e, b * f + a * d * e), new(b * c, -d, a * c), o);
    }
}
