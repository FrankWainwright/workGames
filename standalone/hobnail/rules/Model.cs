// A machine as it comes out of its file (assets/models/*.hob, written by tools/convert.cjs): what it is made of, how it moves, and
// where one can stand, climb or sit on it.
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text.Json;

namespace Hobnail.Rules;

public enum Kind { Slide, Hinge, Spin, Track, Load, Ball, Ram, Line }

/** How one bone moves against the one it hangs on. */
public sealed class Joint
{
    public string Name = ""; public Kind Kind; public V3 At, Axis, End; public string UpName = "", ToName = ""; public int Up, To = -1;
    public double Lo = double.NegativeInfinity, Hi = double.PositiveInfinity, Rate; public bool Heap; public char Grows = ' ';
    // for a ram or a rope: the eye it reaches for, how long it is at rest and how long now
    public int EyeBone; public V3 EyeAt; public double Rest, Now;
}
public sealed record Leg(string Name, V3 Hip, V3 Knee, V3 Ankle, V3 Pivot, double Sole);
public sealed record Seat(string Name, V3 At, string Bone);
public sealed record Ladder(V3 A, V3 B, V3 Face, int Bone);
public sealed record Belt(string Bone, double X, double Y, double Z0, double Z1, double R, double Wide, (string Bone, double R)[] Turn);
public sealed record Part(string Name, string Mat, int V0, int Nv, int T0, int Nt, int Bone, int Fine, string Cell, V3 O, double Grain) { public int From = T0; }
/** A piece that is made simpler by itself with distance. Lods: for each version the triangles, the first is the whole of it. */
public sealed class Bit { public int Bone; public V3 At; public double R; public readonly List<(int From, int Count)> Lods = new(); }
/** The corners and triangles of a machine, where it was built. */
public sealed class Shape
{
    public int N; public float[] Pos = []; public sbyte[] Nor = []; public byte[] Col = [], More = []; public float[] Uv = [];
    public int[] Tris = [], Index = []; public int Glass; public Bit[] Bits = [];
}
public sealed record Bed(double Y, double Z0, double Z1, V3 Eye, double WheelF, double WheelB, double Side);

public sealed class Model
{
    /** The number of a material is its place in this list; the shader has the same numbers. */
    public static readonly string[] Mats = ["cloth", "paint", "metal", "rubber", "leather", "fur", "skin", "eye", "hair", "hairmass", "lining", "light", "decal", "decal2", "key", "knot", "screen", "glass", "hose", "rock", "crystal", "gold", "lava", "rune", "hull", "lit", "pane", "link", "leaf", "bark", "plain", "wood", "weave", "rug", "ember"];
    /** How many metres each simple version may be off: the same as in dev/models/hobnail/lods.cjs. */
    public static readonly double[] Off = [0, 0.012, 0.03, 0.1, 0.4, 1.6, 6.4];

    public string Id = "", Title = ""; public double Tall; public string[] Bones = []; public readonly Dictionary<string, Joint> Move = new(); public readonly Dictionary<string, int> Index = new();
    public Leg[] Legs = []; public Seat[] Seats = []; public Ladder[] Ladders = []; public Belt[] Belts = []; public (string A, string B, double Lo, double Hi)[] Rams = [];
    public double[][] Fences = [], Ramps = []; public V3 Lo, Hi; public Dictionary<string, double> Stance = new(), Parked = new(); public Part[] Parts = []; public Bed? Bed;
    /** Half the way across it, from the middle of its own metres. */
    public double R;
    public JsonElement Head; byte[] raw = [], far = []; string[] colours = []; Shape? made;

    static V3 P(JsonElement e) => new(e[0].GetDouble(), e[1].GetDouble(), e[2].GetDouble());
    static double D(JsonElement e, string k, double or) => e.TryGetProperty(k, out var v) ? v.GetDouble() : or;
    static string S(JsonElement e, string k) => e.TryGetProperty(k, out var v) ? v.GetString() ?? "" : "";
    static IEnumerable<JsonElement> L(JsonElement e, string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray() : [];
    static Dictionary<string, double> Set(JsonElement e, string k) => e.TryGetProperty(k, out var v) ? v.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.GetDouble()) : new();
    static double[] Row(JsonElement e) => e.EnumerateArray().Select(v => v.GetDouble()).ToArray();

    /** The header and the blocks behind it. */
    public static (JsonElement Head, byte[][] Blocks) Open(byte[] file)
    {
        if (file.Length < 8 || file[0] != 'H' || file[1] != 'O' || file[2] != 'B' || file[3] != '1') throw new InvalidDataException("This is not a .hob file");
        var n = BitConverter.ToInt32(file, 4); var head = JsonDocument.Parse(file.AsMemory(8, n)).RootElement;
        return (head, head.GetProperty("blocks").EnumerateArray().Select(b => file.AsSpan(8 + n + b[0].GetInt32(), b[1].GetInt32()).ToArray()).ToArray());
    }
    public static byte[] Unzip(byte[] b) { using var z = new GZipStream(new MemoryStream(b), CompressionMode.Decompress); using var o = new MemoryStream(); z.CopyTo(o); return o.ToArray(); }

    public static Model Read(byte[] file)
    {
        var (h, blocks) = Open(file); var m = new Model { Head = h, raw = blocks[0], far = blocks[1], Id = S(h, "id"), Title = S(h, "title"), Tall = D(h, "tall", 1), colours = L(h, "colours").Select(c => c.GetString()!).ToArray(), Bones = L(h, "bones").Select(b => b.GetString()!).ToArray() };
        for (var i = 0; i < m.Bones.Length; i++) m.Index[m.Bones[i]] = i;
        if (h.TryGetProperty("move", out var move)) foreach (var p in move.EnumerateObject())
        {
            var j = p.Value; var k = S(j, "kind");
            m.Move[p.Name] = new Joint { Name = p.Name, Kind = k switch { "slide" => Kind.Slide, "hinge" or "swing" or "open" => Kind.Hinge, "spin" => Kind.Spin, "track" or "roll" => Kind.Track, "load" => Kind.Load, "ball" => Kind.Ball, "ram" => Kind.Ram, "line" => Kind.Line, _ => throw new InvalidDataException($"{m.Id}: no such joint: {k}") },
                At = P(j.GetProperty("at")), Axis = P(j.GetProperty("axis")), UpName = S(j, "up"), Up = m.Index[S(j, "up")], ToName = S(j, "to"), To = j.TryGetProperty("to", out var to) ? m.Index[to.GetString()!] : -1, End = j.TryGetProperty("end", out var end) ? P(end) : V3.Zero,
                Lo = D(j, "lo", double.NegativeInfinity), Hi = D(j, "hi", double.PositiveInfinity), Rate = D(j, "rate", 0), Heap = j.TryGetProperty("heap", out var heap) && heap.ValueKind == JsonValueKind.True, Grows = j.TryGetProperty("grows", out var g) ? (g.ValueKind == JsonValueKind.String ? g.GetString()![0] : 'z') : ' ' };
        }
        m.Legs = L(h, "legs").Select(l => new Leg(S(l, "name"), P(l.GetProperty("hip")), P(l.GetProperty("knee")), P(l.GetProperty("ankle")), P(l.GetProperty("pivot")), D(l, "sole", 0))).ToArray();
        m.Seats = L(h, "seats").Select(s => new Seat(S(s, "name"), P(s.GetProperty("at")), S(s, "bone"))).ToArray();
        m.Ladders = L(h, "ladders").Select(l => new Ladder(P(l.GetProperty("a")), P(l.GetProperty("b")), P(l.GetProperty("face")), m.Index[S(l, "bone")])).ToArray();
        m.Rams = L(h, "rams").Select(r => (S(r, "a"), S(r, "b"), D(r, "lo", 0), D(r, "hi", 0))).ToArray();
        m.Belts = L(h, "belts").Select(b => new Belt(S(b, "bone"), D(b, "x", 0), D(b, "y", 0), D(b, "z0", 0), D(b, "z1", 0), D(b, "r", 1), D(b, "wide", 1), L(b, "turn").Select(t => (t[0].GetString()!, t[1].GetDouble())).ToArray())).ToArray();
        m.Fences = L(h, "fences").Select(Row).ToArray(); m.Ramps = L(h, "ramps").Select(Row).ToArray(); m.Stance = Set(h, "stance"); m.Parked = Set(h, "parked");
        m.Lo = P(h.GetProperty("box")[0]); m.Hi = P(h.GetProperty("box")[1]); for (var i = 0; i < 3; i++) m.R = Math.Max(m.R, Math.Max(Math.Abs(m.Lo[i]), Math.Abs(m.Hi[i])));
        if (h.TryGetProperty("bed", out var bed)) m.Bed = new Bed(D(bed, "y", 0), bed.GetProperty("z")[0].GetDouble(), bed.GetProperty("z")[1].GetDouble(), P(bed.GetProperty("eye")), bed.GetProperty("wheels")[0].GetDouble(), bed.GetProperty("wheels")[1].GetDouble(), D(bed, "side", 1));
        // glass comes last, because it has to be drawn last; from here on T0 says where the triangles of a part are now, and From where they were
        var parts = L(h, "parts").Select(p => new Part(p[0].GetString()!, p[1].GetString()!, p[2].GetInt32(), p[3].GetInt32(), p[4].GetInt32(), p[5].GetInt32(), p[6].GetInt32(), p[7].GetInt32(), p[8].GetString() ?? "", new(p[9].GetDouble(), p[10].GetDouble(), p[11].GetDouble()), p[12].GetDouble())).ToArray();
        var at = 0; m.Parts = parts.Where(p => p.Mat != "glass").Concat(parts.Where(p => p.Mat == "glass")).Select(p => { var q = p with { T0 = at, From = p.T0 }; at += p.Nt; return q; }).ToArray();
        return m;
    }

    static int[] Steps(ReadOnlySpan<byte> b) { var n = b.Length / 3; var a = new int[n]; var was = 0; for (var i = 0; i < n; i++) { var z = b[i] | (b[n + i] << 8) | (b[2 * n + i] << 16); was += (z & 1) != 0 ? -((z + 1) >> 1) : z >> 1; a[i] = was; } return a; }

    /** Unpacks the corners and triangles, once. It takes a while for a giant, and may be done on any thread. */
    public Shape Shape()
    {
        lock (Bones) return made ??= Unpack();
    }
    Shape Unpack()
    {
        var buf = Unzip(raw); int n = Head.GetProperty("n").GetInt32(), tris = Head.GetProperty("tris").GetInt32(), at = n * 6; var P = new short[n * 3];
        for (var a = 0; a < 3; a++) { int lo = a * 2 * n, hi = lo + n, was = 0; for (var i = 0; i < n; i++) { var z = buf[lo + i] | (buf[hi + i] << 8); was += (z >> 1) ^ -(z & 1); P[a * n + i] = (short)was; } }
        int nor = at, col = nor + n * 3, ao = col + n, id = ao + n, uv = id + n, list = uv + n * 2; var old = Steps(buf.AsSpan(list)); var s = new Shape { N = n, Pos = new float[n * 3], Nor = new sbyte[n * 4], Col = new byte[n * 4], More = new byte[n * 4], Uv = new float[n * 2], Tris = new int[old.Length], Glass = tris };
        foreach (var p in Parts) Array.Copy(old, p.From * 3, s.Tris, p.T0 * 3, p.Nt * 3);
        var pal = colours.Select(c => new[] { Convert.ToByte(c[..2], 16), Convert.ToByte(c[2..4], 16), Convert.ToByte(c[4..6], 16) }).ToArray();
        foreach (var p in Parts)
        {
            var mat = Array.IndexOf(Mats, p.Mat); if (mat < 0) throw new InvalidDataException($"{Id}: no such material: {p.Mat} ({p.Name})"); if (p.Mat == "glass") s.Glass = Math.Min(s.Glass, p.T0);
            (float X, float Y, float W, float H)? cell = p.Cell == "" ? null : Atlas.Of(p.Cell); var belt = p.Mat == "link" ? Array.FindIndex(Belts, b => b.Bone == Bones[p.Bone]) : 0;
            for (var i = p.V0; i < p.V0 + p.Nv; i++)
            {
                var q = i * 4; var c = pal[buf[col + i]];
                for (var a = 0; a < 3; a++) { s.Pos[i * 3 + a] = (float)(P[a * n + i] * p.Grain + p.O[a]); s.Nor[q + a] = (sbyte)buf[nor + a * n + i]; s.Col[q + a] = c[a]; }
                s.Col[q + 3] = buf[ao + i]; s.More[q] = (byte)mat; s.More[q + 1] = buf[id + i]; s.More[q + 2] = (byte)p.Bone; s.More[q + 3] = (byte)p.Fine;
                float x = buf[uv + i], y = buf[uv + n + i];
                s.Uv[i * 2] = cell is { } r ? r.X + x / 255 * r.W : p.Mat == "link" ? x : x / 255; s.Uv[i * 2 + 1] = cell is { } r2 ? r2.Y + y / 255 * r2.H : p.Mat == "link" ? belt : y / 255;
            }
        }
        // the simple versions, for far away
        var L_ = Steps(Unzip(far)); var bits = L(Head, "bits").ToArray(); var own = bits.Sum(b => b[5].EnumerateArray().Sum(r => r[1].GetInt32())) * 3; s.Index = new int[own + L_.Length]; var to = 0;
        s.Bits = bits.Select(b => { var o = new Bit { Bone = b[0].GetInt32(), At = new(b[1].GetDouble(), b[2].GetDouble(), b[3].GetDouble()), R = b[4].GetDouble() }; var from = to; foreach (var r in b[5].EnumerateArray()) { int t0 = r[0].GetInt32() * 3, k = r[1].GetInt32() * 3; Array.Copy(old, t0, s.Index, to, k); to += k; } o.Lods.Add((from, to - from)); return o; }).ToArray();
        for (var l = 0; l < bits.Max(b => b[6].GetArrayLength()); l++) for (var i = 0; i < bits.Length; i++) { if (l >= bits[i][6].GetArrayLength()) continue; var k = bits[i][6][l].GetInt32(); if (k < 0) s.Bits[i].Lods.Add(s.Bits[i].Lods[l]); else { s.Bits[i].Lods.Add((to, k * 3)); to += k * 3; } }
        Array.Copy(L_, 0, s.Index, own, L_.Length); raw = far = []; return s;
    }
}

/** Where the little pictures are: numbers, tape, windows. The picture itself is painted by game/AtlasPicture.cs. */
public static class Atlas
{
    public const int Size = 1024;
    public static readonly Dictionary<string, (int X, int Y, int W, int H)> Cells = new() { ["windows"] = (0, 512, 512, 256), ["windows b"] = (512, 768, 512, 256), ["windows c"] = (512, 320, 512, 180), ["home"] = (0, 780, 160, 184), ["home dark"] = (170, 780, 160, 184), ["home round"] = (340, 780, 160, 160), ["home band"] = (170, 968, 160, 52), ["hazard"] = (0, 0, 1024, 128), ["hazard4"] = (0, 0, 512, 128), ["hazard2"] = (0, 0, 256, 128), ["arrow"] = (512, 512, 256, 256) };
    static Atlas() { for (var i = 0; i < 10; i++) Cells["n" + i] = (i * 96 + 8, 144, 84, 160); }
    /** In parts of the picture, counted from below like the models do. */
    public static (float X, float Y, float W, float H) Of(string id) { var (x, y, w, h) = Cells[id]; return ((x + 1.5f) / Size, 1 - (y + h - 1.5f) / Size, (w - 3f) / Size, (h - 3f) / Size); }
}
