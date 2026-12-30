// Flat pictures: the map (for the page M and for the table in the truck) and the papers on the walls.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Godot;
using Hobnail.Rules;
using static Hobnail.Rules.Maths;

namespace Hobnail.Game;

public static class Type
{
    static FontFile Read(string f) => new() { Data = Look.File($"fonts/{f}.font"), Antialiasing = TextServer.FontAntialiasing.Gray, GenerateMipmaps = true };
    public static readonly FontFile Big = Read("bebas-400"), Bold = Read("barlow-700"), Text = Read("barlow-500");
    public static readonly Color Bone = new("#ece6da"), Ink = new("#171a20"), Steel = new("#2a2f38"), Dim = new("#a9a79f"), Hot = new("#e8743b"), Air = new("#7fd8ff");
}

/** The land from above, 840 by 840. */
public static class Chart
{
    public const int N = 840; static readonly double[][] Tint = [[190, 196, 203], [150, 170, 178], [156, 113, 84], [92, 108, 74], [150, 140, 92], [82, 77, 78], [128, 74, 116]]; static Task<byte[]>? work; public static ImageTexture? Sheet; public static Image? Raw;
    public static Vector2 Spot(double x, double z) => new((float)(x / Land.Size + 0.5), (float)(z / Land.Size + 0.5));
    public static void Ask() => work ??= Task.Run(Paint);
    public static ImageTexture Of() { if (Sheet != null) return Sheet; Ask(); Raw = Image.CreateFromData(N, N, false, Image.Format.Rgb8, work!.Result); var m = (Image)Raw.Duplicate(); m.GenerateMipmaps(); return Sheet = ImageTexture.CreateFromImage(m); }
    static byte[] Paint()
    {
        var b = new byte[N * N * 3]; const double g = Land.Size / N; Parallel.For(0, N, j =>
        {
            Span<double> w = stackalloc double[7]; for (var i = 0; i < N; i++)
            {
                double x = (i + 0.5) * g - Land.Half, z = (j + 0.5) * g - Land.Half, a = Land.Plain(x, z); var pit = Hypot(x - Land.Hole.X, z - Land.Hole.Z) < Land.Hole.R - 10; double r = 0, gr = 0, bl = 0;
                if (a > 0 || pit) { Land.Kinds(x, z, w); var k = Within(1 + (Land.Plain(x + g, z) - a) * 0.02 + (Land.Plain(x, z + g) - a) * 0.02, 0.55, 1.35); if (pit) (r, gr, bl) = (70, 32, 68); else for (var q = 0; q < 7; q++) { r += w[q] * Tint[q][0]; gr += w[q] * Tint[q][1]; bl += w[q] * Tint[q][2]; } r *= k; gr *= k; bl *= k; }
                else { double d = Within(-a / 90, 0, 1), k = a > -2.5 ? 0.62 : 1; r = (112 - 62 * d) * k; gr = (140 - 68 * d) * k; bl = (146 - 62 * d) * k; }
                var road = a > 0 ? Land.Road(x, z) : 99; if (road < 14) (r, gr, bl) = (230, 217, 184); else if (road < 32) (r, gr, bl) = (r * 0.62, gr * 0.62, bl * 0.62); var o = (j * N + i) * 3; b[o] = (byte)Within(r, 0, 255); b[o + 1] = (byte)Within(gr, 0, 255); b[o + 2] = (byte)Within(bl, 0, 255);
            }
        }); return b;
    }
}

/** The papers in the truck share one sheet of 1024 by 1280. They are drawn once and again when the crew changes. */
public partial class Papers : SubViewport
{
    public static readonly new Vector2 Size = new(1024, 1280);
    public static readonly Dictionary<string, Rect2> Where = new() { ["cards"] = new(0, 0, 1024, 412), ["map"] = new(0, 420, 600, 584), ["job"] = new(610, 420, 400, 496), ["sheet"] = new(610, 924, 400, 343) };
    public readonly ImageTexture Board = ImageTexture.CreateFromImage(Image.CreateEmpty(1024, 1280, true, Image.Format.Rgba8)); readonly Drawing sheet = new(); int wait; string said = "";
    public Papers() { base.Size = new(1024, 1280); TransparentBg = true; RenderTargetUpdateMode = UpdateMode.Disabled; Disable3D = true; sheet.Size = Size; AddChild(sheet); }
    public void Say(IEnumerable<string> crew) { var s = string.Join("\n", crew); if (s == said) return; said = s; sheet.Crew = crew.ToArray(); sheet.QueueRedraw(); RenderTargetUpdateMode = UpdateMode.Once; wait = 3; }
    public override void _Process(double dt) { if (wait > 0 && --wait == 0 && DisplayServer.GetName() != "headless") { var i = GetTexture().GetImage(); if (i == null || i.IsEmpty()) return; i.Convert(Image.Format.Rgba8); i.GenerateMipmaps(); Board.Update(i); } }

    sealed partial class Drawing : Control
    {
        public string[] Crew = []; static readonly Color[] Tint = [new("#d8c6a0"), new("#c9d0c4"), new("#dcb793"), new("#cfc3cf"), new("#c2ced6"), new("#dccf9e"), new("#d6b9ac")];
        float Lines(string text, float x, float y, float wide, int size, float high, Font f, Color c, int most = 6) { var l = ""; foreach (var w in text.Split(' ')) { var n = l == "" ? w : $"{l} {w}"; if (l != "" && f.GetStringSize(n, fontSize: size).X > wide) { DrawString(f, new(x, y), l, fontSize: size, modulate: c); y += high; l = w; if (--most == 0) return y; } else l = n; } DrawString(f, new(x, y), l, fontSize: size, modulate: c); return y + high; }
        public override void _Draw()
        {
            var ink = new Color("#2b2a30"); var soft = new Color("#5a4a44");
            for (var i = 0; i < Land.Towns.Length && i < 7; i++)
            {
                var t = Land.Towns[i]; const float w = 218, h = 172; DrawSetTransform(new(138 + i % 4 * 246 + (i > 3 ? 122 : 0), i > 3 ? 304 : 106), MathF.Sin((i + 1) * 7.3f) * 0.07f); DrawRect(new(-w / 2 + 5, -h / 2 + 6, w, h), new(0.12f, 0.09f, 0.08f, 0.35f)); DrawRect(new(-w / 2, -h / 2, w, h), Tint[i]); DrawRect(new(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16), Tint[i].Lerp(new(1, 0.99f, 0.94f), 0.55f));
                DrawString(Type.Bold, new(-w / 2 + 18, -h / 2 + 48), t.Name, fontSize: 37, modulate: ink); Lines(t.About, -w / 2 + 18, -h / 2 + 82, w - 36, 25, 26, Type.Text, soft, 4); DrawCircle(new(0, -h / 2 + 6), 8, new("#a5402c"));
            }
            DrawSetTransform(Vector2.Zero); var m = Where["map"]; DrawRect(m, new("#d9caa4")); var at = new Rect2(m.Position + new Vector2(14, 6), new(m.Size.Y - 12, m.Size.Y - 12)); DrawTextureRect(Chart.Of(), at, false, new(0.93f, 0.86f, 0.71f)); foreach (var t in Land.Towns) { var p = at.Position + Chart.Spot(t.X, t.Z) * at.Size; DrawRect(new(p - new Vector2(5, 5), new(10, 10)), new("#f4ead0")); DrawString(Type.Bold, p + new Vector2(9, 6), t.Name, fontSize: 21, modulate: ink); } foreach (var k in new[] { 0.33f, 0.66f }) { DrawLine(new(m.Position.X + m.Size.X * k, m.Position.Y), new(m.Position.X + m.Size.X * k, m.End.Y), new(0.27f, 0.2f, 0.14f, 0.3f), 2); DrawLine(new(m.Position.X, m.Position.Y + m.Size.Y * k), new(m.End.X, m.Position.Y + m.Size.Y * k), new(0.27f, 0.2f, 0.14f, 0.3f), 2); }
            void Sheet(string name, float big, string head, IEnumerable<string> rows) { var r = Where[name]; DrawRect(r, new("#e8dcc0")); DrawRect(new(r.Position, new(r.Size.X, 66 * big)), new("#c99a3c")); DrawString(Type.Bold, r.Position + new Vector2(20, 49 * big), head, fontSize: (int)(48 * big), modulate: ink); var y = r.Position.Y + 112 * big; foreach (var l in rows) y = Lines(l, r.Position.X + 20, y, r.Size.X - 40, (int)(38 * big), 40 * big, Type.Bold, soft, 2) + 5; }
            Sheet("job", 1.15f, "THE CREW", Crew.Length > 0 ? Crew.Take(8) : ["Nobody yet"]); Sheet("sheet", 0.94f, "ON THE ROAD", ["Roads hold.", "Bog and drifts do not.", "Never stop on soft ground."]);
        }
    }
}
