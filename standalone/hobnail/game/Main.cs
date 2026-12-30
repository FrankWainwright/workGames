// Where it starts: it loads, shows the menu, and starts a game. What comes after `--` on the command line is for tests:
//   --shot=<file> --at=x,y,z --to=x,y,z --time=<seconds> --frames=<n>     takes a picture and quits
//   --tour=<file>     takes many: every line of it is `picture x,y,z x,y,z seconds`. A height that begins with + is above the ground
using System;
using System.Collections.Generic;
using System.Linq;
using Godot;
using Hobnail.Rules;
using RS = Godot.RenderingServer;

namespace Hobnail.Game;

public partial class Main : Node
{
    public static readonly Dictionary<string, string> Args = OS.GetCmdlineUserArgs().Where(a => a.StartsWith("--")).Select(a => a[2..].Split('=', 2)).ToDictionary(a => a[0], a => a.Length > 1 ? a[1] : "1");
    Look look = null!; Machines machines = null!; Terrain land = null!; Country country = null!; World world = null!; readonly List<Machines.Drawn> stands = new(), goes = new(); Halos halos = null!; double t = 100; int frames; readonly ulong began = Time.GetTicksMsec();

    static double[] Row(string s) => s.Split(',').Select(v => double.Parse(v, System.Globalization.CultureInfo.InvariantCulture)).ToArray();
    void Say(string s) => GD.Print($"{(Time.GetTicksMsec() - began) / 1000.0:0.00} s  {s}");

    public override void _Ready()
    {
        look = new Look(); AddChild(look.All); look.Start(); Say("look"); Land.Load(Look.File("land.bin"), Look.File("world.json")); Say("land"); var roads = System.Threading.Tasks.Task.Run(Terrain.Roads); var bed = System.Threading.Tasks.Task.Run(() => Terrain.Bed());
        var models = new Dictionary<string, Model>(); Model Get(string id) { if (!models.TryGetValue(id, out var m)) models[id] = m = Model.Read(Look.File($"models/{id}.hob")); return m; } world = new World(Get); Say("world"); machines = new Machines(look); foreach (var m in models.Values) machines.Ask(m);
        Terrain.Sea(look, roads.Result, bed.Result); Say("sea"); land = new Terrain(look); country = new Country(look, Look.File("country.hob")); Say("country");
        world.Go(t); foreach (var b in world.Things) stands.Add(machines.Put(b)); foreach (var b in world.Giants) goes.Add(machines.Put(b)); goes.Add(machines.Put(world.TruckBody, covered: false)); goes.Add(machines.Put(world.Dray, covered: false)); halos = new Halos(look, stands, goes, country.Poles.Select(p => (p, 0.1, new Color("#ffc27a")))); Say($"{world.Bodies.Count} machines and houses");
        if (Args.TryGetValue("time", out var s)) t = Row(s)[0]; var at = Args.TryGetValue("at", out var a) ? Row(a) : [world.Home.X + 12, Land.At(world.Home.X, world.Home.Z) + 3, world.Home.Z + 14]; var to = Args.TryGetValue("to", out var o) ? Row(o) : [world.Home.X, Land.At(world.Home.X, world.Home.Z) + 2, world.Home.Z];
        look.Camera.LookAtFromPosition(Look.G(at), Look.G(to)); if (Args.TryGetValue("fov", out var f)) look.Camera.Fov = (float)Row(f)[0]; world.Go(t); land.Follow(V3.Of(at), true); Say("ground");
    }
    /** x,y,z; +y is above whatever is there, ground or water. */
    static V3 Place(string s) { var p = s.Split(','); var q = Row(s.Replace("+", "")); return new(q[0], p[1].StartsWith('+') ? Math.Max(Land.At(q[0], q[2]), 0) + q[1] : q[1], q[2]); }
    string[][]? tour; int stop, wait;
    bool Tour()
    {
        if (tour == null) { if (!Args.TryGetValue("tour", out var f)) return false; tour = System.IO.File.ReadAllLines(f).Where(l => l.Trim() != "").Select(l => l.Split(' ', StringSplitOptions.RemoveEmptyEntries)).ToArray(); RS.RenderLoopEnabled = false; }
        if (wait > 0 && --wait == 0) { var i = GetViewport().GetTexture().GetImage(); i.SavePng(tour[stop][0]); Say($"{tour[stop][0]}: {Performance.GetMonitor(Performance.Monitor.RenderTotalPrimitivesInFrame) / 1e6:0.00} million triangles, {Performance.GetMonitor(Performance.Monitor.RenderTotalDrawCallsInFrame)} calls"); stop++; }
        if (wait == 0) { if (stop == tour.Length) { GetTree().Quit(); return true; } var q = tour[stop]; look.Camera.LookAtFromPosition(Look.G(Place(q[1])), Look.G(Place(q[2]))); t = double.Parse(q[3], System.Globalization.CultureInfo.InvariantCulture); land.Follow(Place(q[1]), true); look.Fresh(); wait = 3; RS.RenderLoopEnabled = true; }
        return true;
    }
    public override void _Process(double dt)
    {
        if (Tour()) dt = 0;
        t += dt; world.Go(t); foreach (var g in goes) g.Wear(); foreach (var g in stands) g.Idle(t); halos.Step(); look.Frame(dt, t); land.Follow(look.Eye); country.Follow(look.Eye);
        if (Args.TryGetValue("shot", out var file) && ++frames == (Args.TryGetValue("frames", out var n) ? int.Parse(n) : 4)) { Say($"{frames} frames, {Performance.GetMonitor(Performance.Monitor.RenderTotalPrimitivesInFrame) / 1e6:0.00} million triangles, {Performance.GetMonitor(Performance.Monitor.RenderTotalDrawCallsInFrame)} calls"); GetViewport().GetTexture().GetImage().SavePng(file); GetTree().Quit(); }
    }
}
