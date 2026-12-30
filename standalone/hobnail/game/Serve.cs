// A world that is always there, on a computer without a screen: hobnail --headless -- --server. It has no player and no picture. It keeps the
// clock, the truck and the room, says who is at the wheel, and passes on what the players say about themselves.
//   --port=24555               --bind=10.0.0.5 (only this address of the computer; otherwise all of them)
//   --world=/path/world.json   where the world is kept. A player's own world.json works too
//   --password=…               better in the environment as HOBNAIL_PASSWORD, because everybody on a computer can read its command lines
// Nobody in: the world stands still and costs next to nothing. It is saved every half a minute, when the last one leaves, and when it is stopped.
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using Godot;
using Hobnail.Rules;

namespace Hobnail.Game;

public partial class Serve(Net net) : Node
{
    World w = null!; double T = 100, last, saveAt, tellAt; string path = ""; int stop, were; readonly List<PosixSignalRegistration> ends = new();
    static void Say(string s) => GD.Print($"{DateTime.Now:yyyy-MM-dd HH:mm:ss}  {s}"); static string Arg(string k, string or) => Main.Args.TryGetValue(k, out var v) ? v : or;

    public override void _Ready()
    {
        Name = "Serve"; Land.Load(Look.File("land.bin"), Look.File("world.json")); w = new World(id => Model.Read(Look.File($"models/{id}.hob")), false); w.Go(T); w.Truck.Stop(); w.Wagon.Hooked = true; w.Truck.Put(w.Home.X, w.Home.Z, w.Home.Yaw);
        path = Path.GetFullPath(Arg("world", ProjectSettings.GlobalizePath("user://server.json"))); var k = Kept.Read(path, w); if (k != null) { T = k.T; k.Into(w); Say($"The world is {path}"); } else if (File.Exists(path)) { Say($"{path} is not a world this version can read. I leave it alone and stop here"); GetTree().Quit(1); return; } else Say($"A new world, kept in {path}");
        try { Save(); } catch (Exception e) { Say($"The world cannot be saved there: {e.Message}"); GetTree().Quit(1); return; }
        net.Now = () => T; net.Truck = w.Told; net.RoomNow = w.Room.Told; net.Word = Say; net.Rolled = (_, _, d) => w.Hear(d); net.Left = t => { if (t.Length > 0) w.Hear(t); w.Truck.Stop(); }; net.Used = id => { w.Room.Events.Clear(); var said = w.Room.Use(id); var heard = w.Room.Events.ToArray(); w.Room.Events.Clear(); return (said, heard); };
        var password = Arg("password", System.Environment.GetEnvironmentVariable("HOBNAIL_PASSWORD") ?? ""); if (!int.TryParse(Arg("port", $"{Net.Port}"), out var port) || port is < 1 or > 65535) { Say("That is not a port"); GetTree().Quit(1); return; }
        var wrong = net.Host(port, password, false, Arg("bind", "*")); if (wrong != "") { Say(wrong); GetTree().Quit(1); return; }
        foreach (var s in new[] { PosixSignal.SIGTERM, PosixSignal.SIGINT, PosixSignal.SIGHUP }) ends.Add(PosixSignalRegistration.Create(s, c => { c.Cancel = true; Interlocked.Exchange(ref stop, 1); })); last = Net.Ticks(); GC.Collect(GC.MaxGeneration, GCCollectionMode.Aggressive, true, true); Say($"{Net.Version} waits on port {port} (UDP) for up to {Net.Most} players{(password == "" ? ". There is no password: whoever finds the port can come in" : ", with a password")}");
    }
    void Save() { Kept.Of(w, T).Write(path); saveAt = T + 30; }
    public override void _Process(double _)
    {
        if (path == "" || net.State != Net.Is.Hosts) return; var now = Net.Ticks(); var dt = Math.Clamp(now - last, 0, 60); last = now; var here = net.Crew.Count;
        if (stop == 1) { stop = 2; Trying(); Say("Stopped, and the world is saved"); net.Close(); foreach (var e in ends) e.Dispose(); GetTree().Quit(); return; }
        if (here == 0) { if (were > 0) { Trying(); Say("Nobody is in. The world waits"); } were = 0; Godot.Engine.MaxFps = 10; return; } were = here; Godot.Engine.MaxFps = 40;
        T += dt; for (var left = dt; left > 0; left -= 0.25) w.Room.Step(Math.Min(left, 0.25), w.Truck.On, Play.Hour(T), T); w.Room.Events.Clear(); if (now > tellAt) { tellAt = now + 4; net.TellRoom(); } if (T > saveAt) Trying();
    }
    void Trying() { try { Save(); } catch (Exception e) { saveAt = T + 30; Say($"The world could not be saved: {e.Message}"); } }
}
