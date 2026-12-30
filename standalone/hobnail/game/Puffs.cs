// Dust, spray and smoke: up to 700 soft blots that turn to the eye. And the line of the line gun, and the flames of the boots.
//   puffs.Add(where, new Puff { N, Size, Wide, Up, Life, Strong, Tint })     Tint: -1 smoke, 0 snow and mist, 1 dust, 2 water, 3 earth
using System;
using Godot;
using Hobnail.Rules;
using static Hobnail.Rules.Maths;
using RS = Godot.RenderingServer;

namespace Hobnail.Game;

public record struct Puff(int N = 1, double Size = 1, double Wide = 0, double Up = 0.4, double Life = 2, double Strong = 0.8, int Tint = 0);
public sealed class Puffs
{
    const int Pool = 700; struct Bit { public V3 P, V; public double Size, Left, All, Seed, Strong; public int Tint; }
    readonly Bit[] bits = new Bit[Pool]; readonly float[] rows = new float[Pool * 16]; int turn, most; readonly Rid sheet; readonly QuadMesh quad; readonly Random dice = new(3); readonly Look look; readonly Rid at;
    public Puffs(Look look) { this.look = look; quad = new QuadMesh { Size = new(2, 2), Material = look.Material("puff", false) }; ((ShaderMaterial)quad.Material).RenderPriority = 110; // after the ink, or the lines of what is behind show through
        sheet = Look.KeepSheet(RS.MultimeshCreate()); RS.MultimeshAllocateData(sheet, Pool, RS.MultimeshTransformFormat.Transform3D, false, true); RS.MultimeshSetMesh(sheet, quad.GetRid()); at = look.Put(sheet, Transform3D.Identity, false); RS.InstanceSetIgnoreCulling(at, true); RS.MultimeshSetVisibleInstances(sheet, 0); }
    public void Add(V3 p, Puff q)
    {
        for (var i = 0; i < Math.Max(1, q.N); i++) { double a = dice.NextDouble() * Math.PI * 2, w = q.N > 1 ? (0.55 + 0.45 * dice.NextDouble()) * q.Wide : 0, l = q.Life * (0.7 + 0.6 * dice.NextDouble()); bits[turn] = new Bit { P = p + new V3(Math.Sin(a) * w * 0.55, q.Size * 0.25 * dice.NextDouble(), Math.Cos(a) * w * 0.55), V = new(Math.Sin(a) * w / q.Life, q.Up * q.Size * (0.5 + dice.NextDouble()) / q.Life, Math.Cos(a) * w / q.Life), Size = q.Size * (0.55 + 0.6 * dice.NextDouble()), Left = l, All = l, Seed = dice.NextDouble(), Strong = q.Strong, Tint = q.Tint }; turn = (turn + 1) % Pool; }
    }
    public void Step(double dt)
    {
        var n = 0; var drag = Math.Exp(-dt * 0.8); for (var i = 0; i < Pool; i++)
        {
            ref var b = ref bits[i]; if (b.Left <= 0) continue; b.Left -= dt; if (b.Left <= 0) continue; b.P += b.V * dt; b.V = new(b.V.X * drag, b.V.Y, b.V.Z * drag); double s = b.Left / b.All, k = Within(s * 1.4, 0, 1) * Within((1 - s) * 9 + 0.2, 0, 1) * b.Strong; var r = (float)(b.Size * (1 + (1 - s) * 1.6)); var o = n++ * 16; Array.Clear(rows, o, 12); rows[o] = rows[o + 5] = rows[o + 10] = 1; rows[o + 3] = (float)b.P.X; rows[o + 7] = (float)b.P.Y; rows[o + 11] = (float)b.P.Z; rows[o + 12] = (float)b.Seed; rows[o + 13] = b.Tint; rows[o + 14] = r; rows[o + 15] = (float)k;
        }
        if (n > 0) RS.MultimeshSetBuffer(sheet, rows); if (n != most) RS.MultimeshSetVisibleInstances(sheet, most = n);
    }
}

/** Something long and thin between two points: the line of the gun, or a flame. */
public sealed class Beam
{
    static readonly CylinderMesh tube = new() { TopRadius = 1, BottomRadius = 1, Height = 1, RadialSegments = 7, Rings = 12, CapTop = false, CapBottom = false }; readonly Rid at; bool on = true; readonly double wide; readonly ShaderMaterial kind;
    public Beam(Look look, bool flame, double wide) { this.wide = wide; kind = look.Material(flame ? "flame" : "line", false); at = look.Put(tube.GetRid(), Transform3D.Identity, false); RS.InstanceGeometrySetMaterialOverride(at, kind.GetRid()); RS.InstanceSetIgnoreCulling(at, true); Show(null, null); }
    public void Show(V3? from, V3? to) { var now = from != null && to != null && (to.Value - from.Value).Long > 0.01; if (now != on) RS.InstanceSetVisible(at, on = now); if (!now) return; V3 d = to!.Value - from!.Value, y = d.Unit(), x = (Math.Abs(y.Y) < 0.9 ? y.Cross(new(0, 1, 0)) : y.Cross(new(1, 0, 0))).Unit(), z = x.Cross(y); RS.InstanceSetTransform(at, Look.G(new M4(x * wide, d, z * wide, (from.Value + to.Value) * 0.5))); }
    public void Free() => Look.Drop(at);
}
