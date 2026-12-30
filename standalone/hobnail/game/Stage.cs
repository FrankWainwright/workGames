// Everything there is to look at, loaded once: the land, the machines on it, the truck and its room, dust and papers.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Godot;
using Hobnail.Rules;

namespace Hobnail.Game;

public sealed class Stage
{
    public Look Look = null!; public World World = null!; public Machines Machines = null!; public Terrain Land_ = null!; public Country Country = null!; public Halos Halos = null!; public Puffs Puffs = null!; public Indoors Indoors = null!; public Papers Papers = null!; public readonly List<Machines.Drawn> Stands = new(), Goes = new();

    /** Loads it a piece at a time, so that there is a picture in between: what it is at, and how far it has got. */
    public IEnumerable<(string What, double Done)> Build(Node on)
    {
        yield return ("The land", 0.02); Look = new Look(); on.AddChild(Look.All); Look.Start(); Land.Load(Look.File("land.bin"), Look.File("world.json")); Chart.Ask(); var roads = Task.Run(Terrain.Roads); var bed = Task.Run(() => Terrain.Bed());
        yield return ("The machines", 0.15); var models = new Dictionary<string, Model>(); Model Get(string id) { if (!models.TryGetValue(id, out var m)) models[id] = m = Model.Read(Look.File($"models/{id}.hob")); return m; } World = new World(Get); Machines = new Machines(Look); foreach (var m in models.Values) Machines.Ask(m);
        yield return ("The sea", 0.4); Terrain.Sea(Look, roads.Result, bed.Result); yield return ("The ground", 0.5); Land_ = new Terrain(Look); Country = new Country(Look, Look.File("country.hob"));
        yield return ("The towns", 0.62); World.Go(100); var n = 0; foreach (var b in World.Things) { Stands.Add(Machines.Put(b)); if (++n % 40 == 0) yield return ("The towns", 0.62 + 0.18 * n / World.Things.Length); } foreach (var b in World.Giants) Goes.Add(Machines.Put(b)); Goes.Add(Machines.Put(World.TruckBody, covered: false)); Goes.Add(Machines.Put(World.Dray, covered: false)); Halos = new Halos(Look, Stands, Goes, Country.Poles.Select(p => (p, 0.1, new Color("#ffc27a"))));
        yield return ("The dwarves", 0.82); foreach (var s in Figure.Suits) { Figure.Read(Look, s); yield return ("The dwarves", 0.85); } yield return ("The truck", 0.95); Papers = new Papers(); on.AddChild(Papers); Papers.Say([]); Indoors = new Indoors(Look, Machines, World.Room, Papers.Board); Puffs = new Puffs(Look);
        yield return ("", 1);
    }
    V3 seen = new(1e9, 0, 0);
    /** Once a frame, after the camera is where it belongs. When the eye has jumped, it waits until the ground is there. */
    public void Draw(double dt, double t, bool inside) { var e = Look.G(Look.Camera.GlobalPosition); var far = (e - seen).Long > 80; seen = e; if (far) Land_.Follow(e, true); foreach (var g in Goes) g.Wear(); foreach (var g in Stands) g.Idle(t); Halos.Step(); Puffs.Step(dt); Look.Frame(dt, t); Indoors.Step(t, inside); Land_.Follow(Look.Eye); Country.Follow(Look.Eye); }
}
