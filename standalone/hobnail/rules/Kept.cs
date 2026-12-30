// A world on disk: the time, the truck, its room, and where the player was. A server keeps the same file as a player does, so either can take
// over the other's world: copy it.
//   Kept.Of(world, t, …).Write(path)         Kept.Read(path, world)?.Into(world)      Read gives null when the file is not a good one
using System;
using System.IO;
using System.Linq;
using System.Text.Json;

namespace Hobnail.Rules;

public sealed record Kept(int Version, double T, double[] Truck, double[] Room, double[] Me, bool Inside)
{
    /** me: where he is, inside the truck in its own metres; null for a server, where nobody is. */
    public static Kept Of(World w, double t, V3? me = null, double yaw = 0, bool inside = true) => new(1, t, w.Told(), w.Room.Told(), me is { } p ? [p.X, p.Y, p.Z, yaw] : [0, 0, 0, 0], inside);
    /** Written beside it first, so that a power cut never leaves half a file. */
    public void Write(string path) { var s = JsonSerializer.Serialize(this); using (var f = new FileStream(path + ".new", FileMode.Create)) { f.Write(System.Text.Encoding.UTF8.GetBytes(s)); f.Flush(true); } File.Move(path + ".new", path, true); }
    public static Kept? Read(string path, World w)
    {
        if (!File.Exists(path)) return null; Kept? k; try { k = JsonSerializer.Deserialize<Kept>(File.ReadAllText(path)); } catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException) { return null; }
        return k is { Version: 1, Truck: not null, Room: not null, Me.Length: 4 } && k.Truck.Length == World.Parts && k.Room.Length == w.Room.Told().Length && k.Truck.Concat(k.Room).Concat(k.Me).Append(k.T).All(v => double.IsFinite(v) && Math.Abs(v) < 1e7) ? k : null;
    }
    public void Into(World w) { w.Go(T); w.Hear(Truck); w.Truck.Stop(); w.Room.Hear(Room); w.Room.Step(0, false, 9, T); }
}
