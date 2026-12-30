// Sound out of nothing: noise, filters and simple waves, worked out once when the game starts. No sound file is read.
using System;
using System.Linq;

namespace Hobnail.Game;

/** A stretch of sound, 32,000 numbers a second. What is added to it starts at `at` seconds. */
public sealed class Tape(double seconds)
{
    public const int Rate = 32000; public readonly float[] S = new float[(int)(seconds * Rate)]; static readonly Random dice = new(5);
    public enum Kind { Low, High, Band }

    /** One pass of a filter that keeps what is below, above or about f. */
    public static void Filter(float[] x, Kind kind, Func<double, double> f, double q)
    {
        double x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0; for (var i = 0; i < x.Length; i++)
        {
            if (i % 32 == 0) { double w = 2 * Math.PI * Math.Clamp(f((double)i / x.Length), 10, Rate * 0.47) / Rate, c = Math.Cos(w), al = Math.Sin(w) / (2 * q), a0 = 1 + al; (b0, b1, b2) = kind switch { Kind.Low => ((1 - c) / 2, 1 - c, (1 - c) / 2), Kind.High => ((1 + c) / 2, -1 - c, (1 + c) / 2), _ => (al, 0, -al) }; b0 /= a0; b1 /= a0; b2 /= a0; a1 = -2 * c / a0; a2 = (1 - al) / a0; }
            var y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = (float)y;
        }
    }
    /** Noise with weight in the low end, as wind and gravel have. */
    static float[] Noise(int n) { var o = new float[n]; double b = 0; for (var i = 0; i < n; i++) { var w = dice.NextDouble() * 2 - 1; b = 0.97 * b + 0.03 * w; o[i] = (float)(w * 0.35 + b * 3); } return o; }
    void Mix(float[] x, double at, Func<double, double> loud) { var o = (int)(at * Rate); for (var i = 0; i < x.Length && o + i < S.Length; i++) S[o + i] += (float)(x[i] * loud((double)i / Rate)); }
    static double Decay(double t, double up, double l) => t < up ? t / up : Math.Exp(-6.9 * (t - up) / Math.Max(l - up, 1e-3));

    public Tape Burst(double at, double f, double q, double l, double loud, Kind kind = Kind.Band) { var x = Noise((int)(l * 1.1 * Rate)); Filter(x, kind, _ => f, q); Mix(x, at, t => loud * (1 + q * 0.4) * Decay(t, 0.005, l)); return this; }
    /** Noise that goes from a to b: cloth, a drawer, water. */
    public Tape Swish(double at, double a, double b, double l, double loud) { var x = Noise((int)(l * Rate)); Filter(x, Kind.Band, k => a + (b - a) * k, 0.9); Mix(x, at, t => loud * (t < l * 0.3 ? t / (l * 0.3) : Math.Max(0, 1 - (t - l * 0.3) / (l * 0.7)))); return this; }
    /** wave: 0 a sine, 1 a triangle, 2 a saw. */
    public Tape Tone(double at, double f0, double f1, double l, double loud, int wave = 0, double up = 0.01) { var n = (int)(l * 1.1 * Rate); var x = new float[n]; double p = 0; for (var i = 0; i < n; i++) { p += f0 * Math.Pow(f1 / f0, Math.Min(1, i / (l * Rate))) / Rate; var u = p - Math.Floor(p); x[i] = (float)(wave == 0 ? Math.Sin(p * Math.PI * 2) : wave == 1 ? 1 - 4 * Math.Abs(u - 0.5) : 2 * u - 1); } Mix(x, at, t => loud * Decay(t, up, l)); return this; }
    public Tape Creak(double at, double f, double l, double loud) { var n = (int)(l * Rate); var x = new float[n]; double p = 0; for (var i = 0; i < n; i++) { var k = (double)i / n; p += f * (k < 0.6 ? 1 + 0.5 * k / 0.6 : 1.5 - 0.3 * (k - 0.6) / 0.4) / Rate; x[i] = (float)(2 * (p - Math.Floor(p)) - 1); } Filter(x, Kind.Band, _ => f * 9, 5); Mix(x, at, t => loud * (t < l * 0.3 ? t / (l * 0.3) : Math.Max(0, 1 - (t - l * 0.3) / (l * 0.7)))); return this; }

    /** Something that goes on for ever: the end is laid over the beginning, so that nobody hears where it is joined. */
    public static Tape Loop(double seconds, Kind kind, double f, double q, double loud, double gusts = 0) { const double over = 0.4; var x = Noise((int)((seconds + over) * Rate)); Filter(x, kind, _ => f, q); var t = new Tape(seconds); var n = t.S.Length; var m = x.Length - n; for (var i = 0; i < n; i++) { double k = i < m ? (double)i / m : 1, v = x[i] * Math.Sqrt(k) + (i < m ? x[n + i] * Math.Sqrt(1 - k) : 0), u = (double)i / n * Math.PI * 2; t.S[i] = (float)(v * loud * (1 + gusts * (0.5 * Math.Sin(u * 2) + 0.5 * Math.Sin(u * 5 + 1)))); } return t; }
    /** Six big cylinders at 600 turns a minute: 30 times a second one fires, and no two of them are quite alike. hard: pulling, or only turning over. */
    public static Tape Diesel(bool hard)
    {
        var t = new Tape(1.6); var n = t.S.Length; var knock = Noise(n); Filter(knock, Kind.Band, _ => hard ? 1250 : 850, 0.8); double[] own = [1, 0.86, 0.95, 0.8, 1.04, 0.9]; for (var i = 0; i < n; i++)
        {
            double s = (double)i / Rate, p = s * 30, u = p - Math.Floor(p), a = own[(int)p % 6]; double Saw(double f) { var q = s * f; return 2 * (q - Math.Floor(q)) - 1; } var bang = Math.Exp(-u * (hard ? 7 : 10));
            t.S[i] = (float)((Math.Sin(u * Math.PI * 2 * 1.5) * bang * a * 0.55 + Saw(15) * 0.16 + Saw(30) * 0.12 + Math.Sin(s * 7.5 * Math.PI * 2) * 0.12) * 0.7 + knock[i] * bang * a * (hard ? 0.5 : 0.28));
        }
        var x = t.S.Concat(t.S).ToArray(); Filter(x, Kind.Low, _ => hard ? 820 : 330, 0.7); Array.Copy(x, n, t.S, 0, n); return t; // filtered twice round, so that the filter has settled where it joins
    }

    /** Sixteen-bit numbers for the sound card. most: how loud the loudest moment is. */
    public byte[] Bytes(double most) { var top = Math.Max(1e-6, S.Max(v => Math.Abs(v))); var k = Math.Min(most / top, 40); var b = new byte[S.Length * 2]; for (var i = 0; i < S.Length; i++) BitConverter.TryWriteBytes(b.AsSpan(i * 2), (short)Math.Clamp(S[i] * k * 32767, -32767, 32767)); return b; }
}
