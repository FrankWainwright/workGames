// The picture: what every other part of it needs. The camera, the sun, the sky, the materials, the lamps, the air of a place, and the lines.
// Things in the world are not nodes: they are handed to Godot's RenderingServer directly, because there are thousands of them and most
// never change. Each of the others (Machines, Ground, Country, Sea, Figure) makes its own.
using System;
using System.Collections.Generic;
using Godot;
using Hobnail.Rules;
using static Hobnail.Rules.Maths;
using Env = Godot.Environment;
using RS = Godot.RenderingServer;

namespace Hobnail.Game;

public sealed class Look
{
    public readonly Node3D All = new() { Name = "World" }; public readonly Camera3D Camera; public readonly DirectionalLight3D Sun; public readonly Env Env; public Rid Scenario;
    public readonly ShaderMaterial Made, Room, Figure, Glass, Ground, Sea, Halo, Ink, Sky; public readonly List<ShaderMaterial> Lit = new(); readonly ImageTexture3D dice; readonly MeshInstance3D sheet;
    public V3 Eye, SunTo = new(-0.5, 0.5, -0.7); public double Dusk, Sight = 600; public Vector3 Haze; readonly double[] air = new double[9]; bool fresh = true;
    /** Lamps that light up what is round them: where, how far, what colour. The nearest twelve count. */
    public readonly List<(Func<V3> At, double R, Vector3 Colour)> Lamps = new();

    public static Shader Load(string name) => GD.Load<Shader>($"res://shaders/{name}.gdshader");
    public static byte[] File(string path) { var b = FileAccess.GetFileAsBytes("res://assets/" + path); return b.Length > 0 ? b : throw new System.IO.FileNotFoundException(path); }
    public ShaderMaterial Material(string shader, bool lit = true) { var m = new ShaderMaterial { Shader = Load(shader) }; m.SetShaderParameter("dice", dice); if (lit) Lit.Add(m); return m; }

    public Look()
    {
        var roll = new Random(7); var sides = new Godot.Collections.Array<Image>(); for (var i = 0; i < 64; i++) { var b = new byte[64 * 64]; roll.NextBytes(b); sides.Add(Image.CreateFromData(64, 64, false, Image.Format.R8, b)); } dice = new ImageTexture3D(); dice.Create(Image.Format.R8, 64, 64, 64, false, sides);
        var pic = new Image(); pic.LoadPngFromBuffer(File("atlas.pic")); pic.GenerateMipmaps(); var atlas = ImageTexture.CreateFromImage(pic);
        Made = Material("made"); Room = Material("room"); Figure = Material("figure"); Glass = Material("glass", false); Ground = Material("ground"); Sea = Material("sea"); Halo = Material("halo", false); Ink = Material("ink", false); Sky = Material("sky", false); foreach (var m in new[] { Made, Room, Figure }) m.SetShaderParameter("atlas", atlas);
        Camera = new Camera3D { Near = 0.05f, Far = 30000, Fov = 62, KeepAspect = Camera3D.KeepAspectEnum.Height }; All.AddChild(Camera);
        Sun = new DirectionalLight3D { ShadowEnabled = true, DirectionalShadowMode = DirectionalLight3D.ShadowMode.Parallel4Splits, DirectionalShadowMaxDistance = 2400, DirectionalShadowSplit1 = 0.008f, DirectionalShadowSplit2 = 0.035f, DirectionalShadowSplit3 = 0.18f, DirectionalShadowFadeStart = 0.9f, ShadowBias = 0.04f, ShadowNormalBias = 1.2f, LightSpecular = 0, SkyMode = DirectionalLight3D.SkyModeEnum.LightOnly }; All.AddChild(Sun);
        Env = new Env { BackgroundMode = Env.BGMode.Sky, Sky = new Sky { SkyMaterial = Sky, RadianceSize = Godot.Sky.RadianceSizeEnum.Size32, ProcessMode = Godot.Sky.ProcessModeEnum.Quality }, AmbientLightSource = Env.AmbientSource.Disabled, ReflectedLightSource = Env.ReflectionSource.Disabled, TonemapMode = Env.ToneMapper.Linear, GlowEnabled = true, GlowHdrThreshold = 1, GlowIntensity = 0.55f, GlowStrength = 1, GlowBloom = 0, GlowBlendMode = Env.GlowBlendModeEnum.Additive };
        All.AddChild(new WorldEnvironment { Environment = Env });
        sheet = new MeshInstance3D { Mesh = new QuadMesh { Size = new(2, 2) }, MaterialOverride = Ink, ExtraCullMargin = 16384, CastShadow = GeometryInstance3D.ShadowCastingSetting.Off }; Ink.RenderPriority = 100; Camera.AddChild(sheet); sheet.Position = new(0, 0, -1);
    }
    /** The ink lines on or off. The sheet stays, because it also puts the picture together. */
    public void Lines(bool on) => Ink.SetShaderParameter("lines", on ? 1f : 0f);
    public void Start() => Scenario = All.GetWorld3D().Scenario;

    public static Vector3 G(V3 p) => new((float)p.X, (float)p.Y, (float)p.Z);
    public static Vector3 G(double[] p) => new((float)p[0], (float)p[1], (float)p[2]);
    public static V3 G(Vector3 p) => new(p.X, p.Y, p.Z);
    public static Transform3D G(in M4 m) => new(G(m.X), G(m.Y), G(m.Z), G(m.O));
    static Vector3 Hex(string c) { var q = new Color(c); return new(q.R, q.G, q.B); }

    // ------------------------------------------------------------ the air: the same tables as AIRS in the browser game's look.js
    sealed record Air(Vector3 Top, Vector3 Mid, Vector3 Haze, Vector3 Glow, Vector3 Dim, Vector3 Deep, Vector3 Cloud, double Thick, double High, double Floor);
    static Air Of(string top, string mid, string haze, string glow, float[] dim, float[] deep, double thick, double high, double floor, string cloud) => new(Hex(top), Hex(mid), Hex(haze), Hex(glow), new(dim[0], dim[1], dim[2]), new(deep[0], deep[1], deep[2]), Hex(cloud), thick, high, floor);
    static readonly Air[] Airs = [
        Of("#56667a", "#94a2ae", "#b9c2c9", "#efe6d6", [0.6f, 0.66f, 0.78f], [0.36f, 0.41f, 0.54f], 430, 120, 0, "#aeb7bf"), Of("#3d5062", "#76899a", "#9fb0ba", "#e6dcc4", [0.55f, 0.62f, 0.74f], [0.32f, 0.38f, 0.52f], 560, 120, 0, "#98a5ae"),
        Of("#5b6470", "#a89684", "#c0a88e", "#f0d9b0", [0.66f, 0.56f, 0.6f], [0.4f, 0.32f, 0.4f], 700, 190, 0, "#c3b29d"), Of("#4a5e66", "#879a92", "#9eae9f", "#e9e3bd", [0.5f, 0.59f, 0.6f], [0.29f, 0.36f, 0.4f], 420, 130, 0, "#a3b0a6"),
        Of("#4f6276", "#929e9f", "#b1b4a7", "#f3e3b8", [0.58f, 0.61f, 0.68f], [0.35f, 0.37f, 0.46f], 620, 150, 0, "#a9afa9"), Of("#3a3d48", "#726a68", "#8b7d76", "#e79a63", [0.56f, 0.52f, 0.6f], [0.32f, 0.29f, 0.38f], 470, 170, 0, "#6f6664"),
        Of("#40405a", "#84748e", "#a592a2", "#eccbc6", [0.58f, 0.54f, 0.7f], [0.34f, 0.29f, 0.46f], 560, 140, 0, "#9c8c9b"), Of("#1d2635", "#3a4656", "#566371", "#c98e58", [0.5f, 0.56f, 0.7f], [0.28f, 0.32f, 0.46f], 380, 120, 0, "#3f4a58"),
        Of("#241630", "#4a2450", "#74386a", "#d08a9c", [0.56f, 0.44f, 0.64f], [0.32f, 0.23f, 0.44f], 620, 2000, -300, "#74386a")];
    static readonly V3 Day = new V3(-0.5, 0.5, -0.7).Unit(), Eve = new V3(0.62, 0.24, -0.75).Unit();
    static void Set(StringName n, Variant v) => RS.GlobalShaderParameterSet(n, v);

    /** The clock decides whether it is evening: 7 minutes of day, 3 1/3 of evening, for everybody at once. */
    public static double DuskAt(double t) { var u = Mod(t, 620); return Step(420, 434, u) * (1 - Step(606, 620, u)); }

    /** The eye has jumped: no slow change from one air to the next. */
    public void Fresh() { fresh = true; lampAt = 0; }
    /** Once a frame, after the camera has been put where it belongs. */
    public void Frame(double dt, double t)
    {
        var P = Camera.GlobalPosition; Eye = G(P); Span<double> w = stackalloc double[7]; Land.Kinds(Eye.X, Eye.Z, w); Dusk = DuskAt(t); var d = Dusk * 0.85; double r = Hypot(Eye.X - Land.Hole.X, Eye.Z - Land.Hole.Z), cave = Within((Land.Hole.R + 60 - r) / 90, 0, 1) * Within((30 - Eye.Y) / 60, 0, 1), k = fresh ? 1 : Follow(dt, 1.4); fresh = false;
        { var off = Within(-Land.Plain(Eye.X, Eye.Z) / 40, 0, 0.75); for (var i = 0; i < 7; i++) w[i] *= 1 - off; w[1] += off; } // out at sea it is sea air, whatever land is near
        for (var i = 0; i < 7; i++) air[i] += (w[i] * (1 - d) * (1 - cave) - air[i]) * k; air[7] += (d * (1 - cave) - air[7]) * k; air[8] += (cave - air[8]) * k;
        Vector3 top = default, mid = default, haze = default, glow = default, dim = default, deep = default, cloud = default; double sum = 0, thin = 0, high = 0, floor = 0; foreach (var a in air) sum += a; if (sum == 0) sum = 1;
        for (var i = 0; i < 9; i++) { var q = (float)(air[i] / sum); if (q <= 0) continue; var a = Airs[i]; top += a.Top * q; mid += a.Mid * q; haze += a.Haze * q; glow += a.Glow * q; dim += a.Dim * q; deep += a.Deep * q; cloud += a.Cloud * q; thin += q / a.Thick; high += q * a.High; floor += q * a.Floor; }
        // how far one can see comes and goes over some minutes; from high up the air is thinner still
        double clear = 1.5 + 0.9 * Math.Sin(t * 0.021 + 1.2) + 0.35 * Math.Sin(t * 0.057), lift = Within((Eye.Y - 120) / 700, 0, 1), over = Within((Eye.Y - 430) / 200, 0, 1), north = Soft(Dusk) * Within(air[0] + air[1] + w[0] + w[1] * 0.8, 0, 1), open = (0.72 + 0.16 * Math.Sin(t * 0.011)) * (1 - 0.42 * over) * (1 - 0.5 * north);
        Haze = haze; Sight = 1 / thin * clear * (1 + lift * 4.5); SunTo = (Day * (1 - Dusk) + Eve * Dusk).Unit(); var s = G(SunTo); Sun.LookAtFromPosition(s, Vector3.Zero, Vector3.Up);
        Set("eye", P); Set("sun_to", s); Set("air_top", top); Set("air_mid", mid); Set("air_haze", haze); Set("air_glow", glow); Set("air_dim", dim); Set("air_deep", deep); Set("air_cloud", cloud); Set("air_how", new Vector4((float)(1 / Sight), (float)(high * 1.5), (float)floor, (float)(air[8] / sum))); Set("deck_how", new Vector4((float)(390 + 40 * Math.Sin(t * 0.013)), (float)(520 + 40 * Math.Sin(t * 0.017)), (float)(0.009 - 0.004 * over), (float)open));
        Set("gale", new Vector4(0.86f, 0.5f, 0.35f, 0)); Set("wet", new Vector2(0, (float)Mod(t * 9, 4096))); Set("now", (float)t); Set("night", (float)(north * 0.9)); Set("dusk", (float)Dusk);
        var tall = Math.Max(1, All.GetViewport().GetVisibleRect().Size.Y); Set("pix", (float)(2 * Math.Tan(Camera.Fov * Rad / 2) / tall)); Ink.SetShaderParameter("dark", (float)(air[7] / sum));
        if ((lampAt -= dt) <= 0) { lampAt = 0.25; Shine(); } for (var i = 0; i < 12; i++) if (i < near.Count) { var p = near[i].At(); at[i] = new((float)p.X, (float)p.Y, (float)p.Z, (float)near[i].R); } else at[i] = default; foreach (var m in Lit) { m.SetShaderParameter("lamp_at", at); m.SetShaderParameter("lamp_col", col); }
    }
    double lampAt; readonly List<(Func<V3> At, double R, Vector3 Colour)> near = new(); readonly Vector4[] at = new Vector4[12]; readonly Vector3[] col = new Vector3[12];
    void Shine()
    {
        near.Clear(); var all = new List<(double D, int I)>(); for (var i = 0; i < Lamps.Count; i++) { var d = (Lamps[i].At() - Eye).Long - Lamps[i].R; if (d < 260) all.Add((d, i)); } all.Sort((a, b) => a.D.CompareTo(b.D)); for (var i = 0; i < Math.Min(12, all.Count); i++) near.Add(Lamps[all[i].I]);
        var strong = (float)(0.55 + 0.45 * Dusk); for (var i = 0; i < 12; i++) col[i] = i < near.Count ? near[i].Colour * strong : default;
    }

    // ------------------------------------------------------------ things
    /** What was made by hand in the engine has to be given back by hand, or it crashes when the game closes: Keep it, Drop it, and Empty at the end. */
    static readonly HashSet<Rid> kept = new(); public static Rid Keep(Rid r) { kept.Add(r); return r; } public static void Drop(Rid r) { if (kept.Remove(r)) RS.FreeRid(r); }
    static readonly List<Rid> last = new(); public static Rid KeepSheet(Rid r) { last.Add(r); return r; } public static void Empty() { foreach (var r in kept) RS.FreeRid(r); kept.Clear(); foreach (var r in last) RS.FreeRid(r); last.Clear(); }
    public Rid Put(Rid mesh, Transform3D at, bool shadow = true) { var i = Keep(RS.InstanceCreate2(mesh, Scenario)); RS.InstanceSetTransform(i, at); if (!shadow) RS.InstanceGeometrySetCastShadowsSetting(i, RS.ShadowCastingSetting.Off); return i; }

    /** A mesh out of plain lists. first, second, third: what CUSTOM0 to CUSTOM2 of the shader get; numbers are four bytes or four floats a corner. */
    public static ArrayMesh Mesh(Vector3[] pos, Vector3[] nor, int[] index, Material? material, Color[]? colour = null, Vector2[]? uv = null, Variant first = default, Variant second = default, Variant third = default, int[]? bones = null, float[]? weights = null, Godot.Collections.Dictionary? lods = null)
    {
        var a = new Godot.Collections.Array(); a.Resize((int)Godot.Mesh.ArrayType.Max); a[(int)Godot.Mesh.ArrayType.Vertex] = pos; a[(int)Godot.Mesh.ArrayType.Normal] = nor; a[(int)Godot.Mesh.ArrayType.Index] = index; if (colour != null) a[(int)Godot.Mesh.ArrayType.Color] = colour; if (uv != null) a[(int)Godot.Mesh.ArrayType.TexUV] = uv; if (bones != null) { a[(int)Godot.Mesh.ArrayType.Bones] = bones; a[(int)Godot.Mesh.ArrayType.Weights] = weights!; }
        long flags = 0; void C(Variant v, Godot.Mesh.ArrayType to, int shift) { if (v.VariantType == Variant.Type.Nil) return; a[(int)to] = v; flags |= (long)(v.VariantType == Variant.Type.PackedByteArray ? Godot.Mesh.ArrayCustomFormat.Rgba8Unorm : Godot.Mesh.ArrayCustomFormat.RgbaFloat) << shift; }
        C(first, Godot.Mesh.ArrayType.Custom0, (int)Godot.Mesh.ArrayFormat.FormatCustom0Shift); C(second, Godot.Mesh.ArrayType.Custom1, (int)Godot.Mesh.ArrayFormat.FormatCustom1Shift); C(third, Godot.Mesh.ArrayType.Custom2, (int)Godot.Mesh.ArrayFormat.FormatCustom2Shift);
        var m = new ArrayMesh(); m.AddSurfaceFromArrays(Godot.Mesh.PrimitiveType.Triangles, a, null, lods, (Godot.Mesh.ArrayFormat)flags); if (material != null) m.SurfaceSetMaterial(0, material); return m;
    }
}
