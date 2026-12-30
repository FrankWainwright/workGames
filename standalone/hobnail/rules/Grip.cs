// What the ground does to a wheel, with the same numbers as grip.js. Grip: how hard a wheel can push, brake or hold a bend, in parts of
// the weight. Drag: how much the ground holds the truck back, in metres a second, every second. Sink: how much wheels that spin dig
// themselves in. Roads are hard whatever country they cross, and that is what they are for.
using System;
using System.Collections.Generic;
using static Hobnail.Rules.Maths;

namespace Hobnail.Rules;

public record struct Surface(string Id, string Name, double Grip, double Drag, double Sink, double Soft = 0, double Hard = 0);

public static class Ground
{
    /** For each country firm ground and soft: the order is that of Land.Kinds. */
    static readonly (Surface Firm, Surface Soft)[] G =
    [
        (new("snow", "Snow", 0.36, 0.5, 0.35), new("drift", "Deep snow", 0.27, 1.35, 1)),
        (new("ice", "Ice", 0.15, 0.1, 0), new("ice", "Snow on ice", 0.24, 0.4, 0.2)),
        (new("dust", "Dust and rock", 0.66, 0.34, 0.1), new("sand", "Loose sand", 0.42, 1.25, 0.9)),
        (new("moss", "Forest floor", 0.55, 0.42, 0.25), new("mud", "Mud", 0.29, 1.3, 1)),
        (new("grass", "Heath", 0.58, 0.38, 0.2), new("mud", "Bog", 0.25, 1.6, 1.1)),
        (new("ash", "Cinder", 0.55, 0.42, 0.2), new("ash", "Deep ash", 0.36, 1.3, 0.9)),
        (new("grass", "Crust", 0.6, 0.34, 0.1), new("mud", "Spore mud", 0.3, 1.35, 1)),
    ];
    static Dictionary<long, List<double[]>>? yards; const double Box = 256;
    /** Is this a place where people work and drive about? 0 to 1. */
    static double Yard(double x, double z)
    {
        if (yards == null)
        {
            var cut = new Dictionary<long, List<double[]>>();
            foreach (var y in Land.Yards) for (var a = (long)Math.Floor((y[0] - y[2] - 20) / Box); a <= (y[0] + y[2] + 20) / Box; a++) for (var b = (long)Math.Floor((y[1] - y[2] - 20) / Box); b <= (y[1] + y[2] + 20) / Box; b++) { if (!cut.TryGetValue(a * 4096 + b, out var l)) cut[a * 4096 + b] = l = new(); l.Add(y); }
            yards = cut;
        }
        if (!yards.TryGetValue((long)Math.Floor(x / Box) * 4096 + (long)Math.Floor(z / Box), out var here)) return 0;
        double k = 0; foreach (var y in here) { var d = Hypot(x - y[0], z - y[1]); if (d < y[2] + 20) k = Math.Max(k, Math.Min(1, (y[2] + 20 - d) / 20)); } return k;
    }
    /** 0 to 1: how deep it is there. The ground is painted from the same number, so one sees what one drives into. ny: how flat it is, if that is known. */
    public static double SoftAt(double x, double z, double? ny = null)
    {
        var n = (Land.Fbm(x / 118 + 31, z / 118 + 7, 3) - 0.53) * 9; if (n <= 0) return 0; var r = Math.Abs(Land.Road(x, z)); if (r < 11) return 0;
        // the slope beside a road counts as levelled on the map, but nobody has rolled it
        var hard = 1 - Math.Max(Yard(x, z), Land.Calm(x, z) * 1.4 * Math.Min(1, Math.Max(0, (r - 58) / 20))); if (hard <= 0) return 0;
        return Math.Min(1, n) * Math.Min(1, (r - 11) / 7) * hard * Math.Min(1, Math.Max(0, ((ny ?? Land.Lie(x, z, 3).Y) - 0.945) * 32));
    }
    public static Surface At(double x, double z)
    {
        Span<double> w = stackalloc double[7]; Land.Kinds(x, z, w); var wet = Land.Wet(x, z); if (wet > 0.8) return new("water", "Afloat", 0.3, 0, 0);
        double r = Math.Abs(Land.Road(x, z)), road = Math.Min(1, Math.Max(0, (6.4 - r) / 1.8)), soft = road < 1 ? SoftAt(x, z) : 0, hard = Math.Max(road, Math.Max(Yard(x, z), Math.Min(1, Math.Max(0, (Land.Calm(x, z) - 0.55) * 4)) * Math.Min(1, Math.Max(0, (r - 58) / 20)) * (1 - Math.Min(1, soft * 3)))), most = 0, sum = 0;
        var o = new Surface("road", "", 0, 0, 0, soft, hard);
        if (hard < 1)
        {
            for (var i = 0; i < 7; i++) { if (w[i] < 0.02) continue; var (a, b) = G[i]; var q = w[i]; sum += q; o.Grip += (a.Grip + (b.Grip - a.Grip) * soft) * q; o.Drag += (a.Drag + (b.Drag - a.Drag) * soft) * q; o.Sink += (a.Sink + (b.Sink - a.Sink) * soft) * q; if (q > most) { most = q; var s = soft > 0.45 ? b : a; o.Id = s.Id; o.Name = s.Name; } }
            o.Grip /= sum; o.Drag /= sum; o.Sink /= sum;
        }
        if (hard > 0)
        {
            double cold = Math.Min(1, (w[0] + w[1]) * 1.2), grip = 0.82 + (0.56 - 0.82) * cold, drag = 0.1 + (0.14 - 0.1) * cold; o.Grip += (grip - o.Grip) * hard; o.Drag += (drag - o.Drag) * hard; o.Sink *= 1 - hard;
            if (hard > 0.5) { o.Id = "road"; o.Name = r < 8 ? cold > 0.6 ? "Snowy road" : "Road" : cold > 0.6 ? "Packed snow" : "Hard ground"; }
        }
        if (wet > 0.05) { var k = Math.Min(1, wet / 0.5); o.Grip += (0.5 - o.Grip) * k; o.Drag += (0.8 - o.Drag) * k; o.Sink *= 1 - k * 0.6; if (k > 0.5) { o.Id = "water"; o.Name = "Shallows"; } }
        return o;
    }
}
