// The inside of the truck on the screen. rules/Room.cs says how it is; this draws it, as indoors.js does in the browser game.
//
// The light of the room is worked out in room.gdshader from at most 20 lamps, all in the metres of the truck. The lamps of the model come
// first, as far as they are switched on, then the windows, which are lamps too: they shine with the colour of the sky.
using System;
using System.Collections.Generic;
using System.Linq;
using Godot;
using Hobnail.Rules;
using static Hobnail.Rules.Maths;
using RS = Godot.RenderingServer;

namespace Hobnail.Game;

public sealed class Indoors
{
    const double Far = 34; sealed record Window(V3 At, double R, double K, Func<Room, double> On);
    static readonly Window[] Windows = [
        new(new(1.2, 2.95, -0.55), 2.5, 0.62, r => 1 - 0.85 * r.Inside.Rig.Get("window curtain back")), new(new(1.2, 2.95, -2.35), 1.8, 0.42, _ => 1), new(new(-1.2, 2.95, -2.35), 1.8, 0.42, _ => 1), new(new(-1.2, 2.95, -0.6), 1.6, 0.34, _ => 1),
        new(new(0, 4.3, -1.1), 2.8, 0.75, r => 0.25 + 0.75 * r.Up), new(new(-1.35, 2.7, 0.42), 2.6, 0.85, r => r.Open), new(new(0, 2.9, 1.5), 2.1, 0.5, _ => 1), new(new(0.8, 3.9, 1.35), 1.6, 0.4, _ => 1), new(new(-0.8, 3.9, 1.35), 1.6, 0.4, _ => 1)];
    sealed record Bulb(string Group, V3 At, double R, double K, Vector3 Colour, int Bone);
    readonly Look look; readonly Room room; readonly Machines.Drawn body; readonly Bulb[] bulbs; readonly Vector4[] at = new Vector4[20]; readonly Vector3[] col = new Vector3[20]; readonly ShaderMaterial paper, steam, cosy; readonly Rid papers, steams, glows; readonly QuadMesh quad; readonly ArrayMesh sheet; public bool Shown { get; private set; } = true;

    public Indoors(Look look, Machines machines, Room room, Texture2D board)
    {
        this.look = look; this.room = room; body = machines.Put(room.Inside, look.Room, false, false, 0); var h = room.Inside.Model.Head;
        bulbs = h.GetProperty("bulbs").EnumerateArray().Select(b => { double D(int i) => b[i].GetDouble(); return new Bulb(b[0].GetString()!, new(D(1), D(2), D(3)), D(4), D(5), new((float)D(6), (float)D(7), (float)D(8)), room.Inside.Model.Index.TryGetValue(b[9].GetString()!, out var n) ? n : 0); }).ToArray();
        paper = look.Material("paper"); paper.SetShaderParameter("board", board); var pos = new List<Vector3>(); var nor = new List<Vector3>(); var uv = new List<Vector2>(); var index = new List<int>();
        foreach (var q in h.GetProperty("pictures").EnumerateArray()) { Vector3 P(int i) => new(q[i].GetSingle(), q[i + 1].GetSingle(), q[i + 2].GetSingle()); Vector3 c = P(1), u = P(4), v = P(7), n = u.Cross(v).Normalized(); var r = Papers.Where[q[0].GetString()!]; var k = pos.Count; foreach (var (i, j) in new[] { (-1, -1), (1, -1), (1, 1), (-1, 1) }) { pos.Add(c + u * i + v * j + n * 0.0015f); nor.Add(n); uv.Add(new((r.Position.X + r.Size.X * (i + 1) / 2) / Papers.Size.X, (r.Position.Y + r.Size.Y * (1 - j) / 2) / Papers.Size.Y)); } index.AddRange([k, k + 2, k + 1, k, k + 3, k + 2]); }
        sheet = Look.Mesh(pos.ToArray(), nor.ToArray(), index.ToArray(), paper, null, uv.ToArray()); papers = look.Put(sheet.GetRid(), Transform3D.Identity, false);
        // steam, from the kettle and the mug; and the windows from outside when it gets dark, so that one sees where home is
        quad = new QuadMesh { Size = new(2, 2) }; steam = look.Material("steam", false); cosy = look.Material("cosy", false); V3 S(string k) { var e = h.GetProperty("steam").GetProperty(k); return new(e[0].GetDouble(), e[1].GetDouble(), e[2].GetDouble()); } V3 kettle = S("kettle"), tea = S("tea");
        steams = Sheet(steam, Enumerable.Range(0, 18).Select(i => (i % 2 == 0 ? kettle : tea, new Color((i >> 1) * 0.618f % 1, i % 2, i * 0.37f % 1))).ToArray()); glows = Sheet(cosy, [(new(1.42, 2.95, -0.55), new(1.5f, 1, 1)), (new(1.42, 2.95, -2.35), new(0.9f, 1, 0)), (new(-1.42, 2.95, -2.35), new(0.9f, 0, 0)), (new(-1.42, 2.95, -0.6), new(0.7f, 0, 0)), (new(-1.45, 2.7, 0.42), new(1.3f, 0, 2))]);
    }
    /** A few squares that turn to the eye: where, in the metres of the truck, and three numbers for each. */
    Rid Sheet(ShaderMaterial m, (V3 At, Color How)[] all) { var a = Look.KeepSheet(RS.MultimeshCreate()); RS.MultimeshAllocateData(a, all.Length, RS.MultimeshTransformFormat.Transform3D, false, true); RS.MultimeshSetMesh(a, quad.GetRid()); for (var i = 0; i < all.Length; i++) { RS.MultimeshInstanceSetTransform(a, i, new Transform3D(Basis.Identity, Look.G(all[i].At))); RS.MultimeshInstanceSetCustomData(a, i, all[i].How); } var o = look.Put(a, Transform3D.Identity, false); RS.InstanceGeometrySetMaterialOverride(o, m.GetRid()); RS.InstanceSetIgnoreCulling(o, true); return o; }

    /** inside: he is in the truck himself. */
    public void Step(double t, bool inside)
    {
        var near = (look.Eye - new V3(room.Truck.X, room.Truck.Y, room.Truck.Z)).Long < Far; if (near != Shown) { Shown = near; body.Show(near); foreach (var i in new[] { papers, steams, glows }) RS.InstanceSetVisible(i, near); if (!near) foreach (var m in new[] { look.Room, look.Figure, paper }) m.SetShaderParameter("room_dim", Vector4.Zero); } if (!near) return;
        body.Wear(); var here = Look.G(room.Truck.M); foreach (var i in new[] { papers, steams, glows }) RS.InstanceSetTransform(i, here); var dusk = look.Dusk; var n = 0; void Put(V3 p, double r, double k, Vector3 c) { if (k < 0.01 || n >= at.Length) return; at[n] = new((float)p.X, (float)p.Y, (float)p.Z, (float)r); col[n++] = c * (float)k; }
        var flick = 0.86 + 0.1 * Math.Sin(t * 7.1) * Math.Sin(t * 4.3 + 1) + 0.06 * Math.Sin(t * 13.7); foreach (var b in bulbs) { var on = b.Group == "always" ? 1 : b.Group == "stove" ? room.Fire * flick * (1 + 0.35 * room.Inside.Rig.Get("stove door") / -100) : room.Lit[b.Group] ? 1 : 0; if (on > 0) Put(room.Inside.Rig.Bone[b.Bone].Point(b.At), b.R * 1.12, b.K * on * (1.5 + 0.3 * dusk), b.Colour); }
        var day = 1 - 0.8 * dusk; var haze = look.Haze; var sky = new Vector3(0.55f, 0.57f, 0.62f) + haze * 0.45f; foreach (var w in Windows) Put(w.At, w.R * 1.1, w.K * w.On(room) * day * 1.35, sky); for (var i = n; i < at.Length; i++) at[i] = default;
        // what comes back from the walls: a little of the day, and the warmth of what burns
        double low = 0.08 + 0.17 * day, warm = (room.Lit["main"] ? 0.13 : 0) + (room.Lit["fairy"] ? 0.04 : 0) + 0.05 * room.Fire * flick; var dim = new Vector4((float)(low * 1.03 + warm), (float)(low + warm * 0.76), (float)(low + warm * 0.48), 1); var sun = new Vector3(1, 0.9f, 0.7f) * (float)(0.85 * (1 - dusk * 0.6)); var back = new Projection(Look.G(room.Truck.Inv));
        foreach (var m in new[] { look.Room, look.Figure, paper }) { m.SetShaderParameter("room_m", back); m.SetShaderParameter("bulb_at", at); m.SetShaderParameter("bulb_col", col); m.SetShaderParameter("room_dim", dim); m.SetShaderParameter("sun_in", sun); m.SetShaderParameter("fire", (float)room.Fire); }
        steam.SetShaderParameter("much", new Vector2((float)(room.Heat > 0.75 ? (room.Heat - 0.75) * 4 : 0), (float)(room.Tea > 0 ? room.Warm * 0.9 : 0))); cosy.SetShaderParameter("much", new Vector3((float)(inside ? 0 : dusk * ((room.Lit["main"] ? 0.8 : 0) + (room.Lit["fairy"] ? 0.2 : 0) + room.Fire * 0.12)), (float)(1 - 0.8 * room.Inside.Rig.Get("window curtain back")), (float)room.Open));
    }
}
