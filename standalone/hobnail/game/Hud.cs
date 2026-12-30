// What lies over the picture while one plays: words, names, marks. Play.cs fills in the fields every frame; this only draws them.
using System;
using System.Collections.Generic;
using Godot;

namespace Hobnail.Game;

public partial class Hud : Control
{
    public record struct Tag(Vector2 At, string Name, string More, bool Mark, float Strong);
    /** 0 nothing, 1 a dot, 2 a ring: there is something to use, or something the line can catch. */
    public int Cross; public string Look = "", LookKey = "", Place = "", Info = "", Under = "", Task = ""; public double PlaceAt = -99, Tank = 1, Lids; public readonly List<(string Key, string Does)> Keys = new(); public readonly List<Tag> Tags = new(); string say = ""; double until; double t;
    public void Say(string s, double seconds = 3.5) { say = s; until = t + seconds; }
    public string Said => t < until ? say : "";

    public override void _Ready() { SetAnchorsAndOffsetsPreset(LayoutPreset.FullRect); MouseFilter = MouseFilterEnum.Ignore; TextureFilter = TextureFilterEnum.LinearWithMipmaps; }
    public double Clock => t;
    public override void _Process(double dt) { t += dt; if (Visible) QueueRedraw(); }

    static readonly Color Edge = new(0.06f, 0.07f, 0.09f, 0.72f);
    void Words(Font f, Vector2 at, string s, int size, Color c, HorizontalAlignment how = HorizontalAlignment.Left) { var w = how == HorizontalAlignment.Left ? 0 : f.GetStringSize(s, fontSize: size).X; if (how == HorizontalAlignment.Center) at.X -= w / 2; else if (how == HorizontalAlignment.Right) at.X -= w; at = at.Round(); DrawStringOutline(f, at, s, fontSize: size, size: Math.Max(3, size / 5), modulate: Edge with { A = Edge.A * c.A }); DrawString(f, at, s, fontSize: size, modulate: c); }

    public override void _Draw()
    {
        var W = Size; var u = Math.Clamp(W.Y / 900, 0.7f, 2.4f); int S(float n) => (int)MathF.Round(n * u); var mid = W / 2;
        foreach (var g in Tags) { var c = Type.Bone with { A = g.Strong }; if (g.Mark) { DrawColoredPolygon([g.At + new Vector2(-8, -16) * u, g.At + new Vector2(8, -16) * u, g.At], Type.Hot with { A = g.Strong }); } Words(Type.Bold, g.At + new Vector2(0, g.Mark ? -24 * u : 0), g.More == "" ? g.Name : $"{g.Name}  {g.More}", S(20), c, HorizontalAlignment.Center); }
        if (Cross == 1) { DrawCircle(mid, 4.6f * u, Edge); DrawCircle(mid, 3 * u, Type.Bone); } else if (Cross == 2) { DrawArc(mid, 9 * u, 0, MathF.Tau, 32, Edge, 6.5f * u, true); DrawArc(mid, 9 * u, 0, MathF.Tau, 32, Type.Hot, 3 * u, true); }
        if (Look != "") { var size = S(25); var w = Type.Bold.GetStringSize(Look, fontSize: size).X; var k = LookKey == "" ? 0 : Type.Bold.GetStringSize(LookKey, fontSize: size).X + 16 * u; var x = mid.X - (w + (k > 0 ? k + 9 * u : 0)) / 2; var y = mid.Y + 52 * u; if (k > 0) { DrawRect(new(x, y - size * 0.92f, k, size * 1.24f), Type.Hot); DrawString(Type.Bold, new(x + 8 * u, y), LookKey, fontSize: size, modulate: Type.Ink); x += k + 9 * u; } Words(Type.Bold, new(x, y), Look, size, Type.Bone); }
        { var age = t - PlaceAt; var k = (float)(Math.Clamp(age / 0.8, 0, 1) * Math.Clamp((5 - age) / 1.2, 0, 1)); if (k > 0) Words(Type.Big, new(mid.X, W.Y * 0.3f), Place, S(84), Type.Bone with { A = k * 0.94f }, HorizontalAlignment.Center); }
        if (Said != "") Words(Type.Bold, new(mid.X, W.Y - 78 * u), say, S(25), Type.Bone with { A = (float)Math.Clamp((until - t) / 0.3, 0, 1) }, HorizontalAlignment.Center);
        if (Info != "") { Words(Type.Big, new(W.X - 26 * u, W.Y - (Under != "" ? 48 : 26) * u), Info, S(38), Type.Bone, HorizontalAlignment.Right); if (Under != "") Words(Type.Bold, new(W.X - 26 * u, W.Y - 22 * u), Under, S(20), Type.Bone, HorizontalAlignment.Right); }
        if (Task != "") Words(Type.Bold, new(24 * u, 38 * u), Task, S(20), Type.Bone);
        if (Tank < 0.995) { var r = new Rect2(mid.X - 75 * u, W.Y - 44 * u, 150 * u, 7 * u); DrawRect(r.Grow(2), Edge); DrawRect(new(r.Position, new(r.Size.X * (float)Tank, r.Size.Y)), Type.Air); }
        { var size = S(19); var y = W.Y - 22 * u - (Keys.Count - 1) * size * 1.42f; float wide = 0; foreach (var (k, _) in Keys) wide = Math.Max(wide, Type.Bold.GetStringSize(k, fontSize: size).X); foreach (var (k, d) in Keys) { DrawRect(new(22 * u, y - size * 0.95f, wide + 14 * u, size * 1.28f), new(0.09f, 0.1f, 0.125f, 0.74f)); DrawString(Type.Bold, new(22 * u + 7 * u, y), k, fontSize: size, modulate: Type.Bone); Words(Type.Bold, new(22 * u + wide + 24 * u, y), d, size, Type.Bone); y += size * 1.42f; } }
        if (Lids > 0) DrawRect(new(Vector2.Zero, W), new(0.043f, 0.04f, 0.055f, (float)Lids));
    }
}
