// The game plays by itself, for tests: --play=<file>, with one thing to do on every line. What it writes is read by tests/together.cjs.
//   go <seconds> [w a s d jump line fast down]    holds these keys for so long
//   press <key>                                   a key of Godot's list: E, F, V, G, C
//   look <yaw> <pitch>, face <x> <z>, tail        where he looks; tail: as much as the truck, plus this
//   use <thing>                                   something in the truck, as if he looked at it: kettle, cab, mate, bed ...
//   put <x> <z> | truck | giant <n> | room <x> <z> | foot [wet]     where he is; foot: where a giant steps next, and waits for it
//   cam <n>, page <name>, shot <file>, crew <n> (waits for so many players), say <words>, log, save, load, quit, die (as if the power went)
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Godot;
using Hobnail.Rules;

namespace Hobnail.Game;

public partial class Script : Node
{
    readonly Main main; readonly Play play; readonly Net net; readonly Stage stage; readonly Menu menu; readonly Queue<string[]> lines; double left; Play.Wish keys; bool logs, joined; int still; string shot = ""; double before = double.NaN, until = -1; readonly Dictionary<string, V3> was = new(); double waits;
    const double Every = 0.25, Late = 0.12;
    static double N(string s) => double.Parse(s, CultureInfo.InvariantCulture); static string F(double v) => v.ToString("0.###", CultureInfo.InvariantCulture);

    public Script(Main main, Play play, Net net, Stage stage, Menu menu, string file)
    {
        Name = "Script"; (this.main, this.play, this.net, this.stage, this.menu) = (main, play, net, stage, menu); lines = new(System.IO.File.ReadAllLines(file).Select(l => l.Split('#')[0].Split(' ', StringSplitOptions.RemoveEmptyEntries)).Where(l => l.Length > 0)); play.Script = () => keys; if (Main.Args.TryGetValue("name", out var n)) Prefs.Name = Prefs.Clean(n); if (Main.Args.TryGetValue("suit", out var s)) Prefs.Suit = s; Prefs.Pass = Main.Args.GetValueOrDefault("password", ""); Prefs.Cam = 1;
        var lost = net.Lost; net.Lost = why => { GD.Print($"LOST {why}"); lost(why); GetTree().Quit(); }; var word = net.Word; net.Word = w => { GD.Print($"WORD {F(play.T)} {w}"); word(w); }; if (DisplayServer.GetName() == "headless") Godot.Engine.MaxFps = 60;
    }
    public override void _Ready()
    {
        if (Main.Args.TryGetValue("join", out var at)) { var e = net.Join(at); if (e != "") { GD.Print($"LOST {e}"); GetTree().Quit(); } return; } if (Main.Args.TryGetValue("host", out var p)) { var e = net.Host(p == "1" ? Net.Port : int.Parse(p), Prefs.Pass); if (e != "") { GD.Print($"LOST {e}"); GetTree().Quit(); return; } GD.Print("HOSTS"); } play.Start(false); joined = true;
    }
    public override void _Process(double dt)
    {
        RenderingServer.RenderLoopEnabled = still > 0; // only pictures that are kept get drawn: a software renderer is slow
        if (!joined) { if (play.Mode == Play.Do.Title) { if ((waits += dt) > 25) GetTree().Quit(); return; } joined = true; GD.Print($"IN {F(play.T)}"); } if (logs) Log(); before = play.T; if (still > 0 && --still == 0) { GetViewport().GetTexture().GetImage().SavePng(shot); main.Say($"{shot}: {main.Count()}. Eye {F(play.Eye.X)} {F(play.Eye.Y)} {F(play.Eye.Z)}, he {F(play.Me.P.X)} {F(play.Me.P.Y)} {F(play.Me.P.Z)} {play.Me.Mode}"); } if (still > 0) return;
        if (play.T < until || (left -= dt) > 0) return; keys = default; while (lines.Count > 0) if (!Do(lines.Peek())) return; GetTree().Quit();
    }
    /** False: it goes on from here in a later frame. */
    bool Do(string[] l)
    {
        if (l[0] == "crew") { if (net.Crew.Count != int.Parse(l[1])) return false; lines.Dequeue(); return true; } lines.Dequeue();
        switch (l[0])
        {
            case "go": left = N(l[1]); bool K(string k) => l.Contains(k); keys = new((K("d") ? 1 : 0) - (K("a") ? 1 : 0), (K("w") ? 1 : 0) - (K("s") ? 1 : 0), K("jump"), K("line"), K("fast"), K("down")); return false;
            case "press": play.Press(Enum.Parse<Key>(l[1])); break; case "look": play.See(N(l[1]), N(l[2])); break; case "tail": play.See(stage.World.TruckBody.Yaw + N(l[1]), N(l[2])); break; case "face": play.See(Math.Atan2(N(l[1]) - play.Me.P.X, N(l[2]) - play.Me.P.Z), 0.02); break;
            case "use": play.UseThis(l[1..].Aggregate((a, b) => a + " " + b)); break; case "put": if (l[1] == "truck") play.GoTruck(); else if (l[1] == "giant") play.GoGiant(stage.World.Giants[int.Parse(l[2])]); else if (l[1] == "foot") { var (g, f) = stage.World.Falls(play.T + 3, play.T + 40).First(q => q.Who.Model.Tall > 200 && q.Foot.At.Y > 1 == (l.Length < 3)); play.Me.Put(f.At.X + 95, f.At.Z + 60); play.See(Math.Atan2(-95, -60), 0.16); until = f.When + 0.7; return false; } else if (l[1] == "room") stage.World.Room.Put(play.Me, N(l[2]), N(l[3])); else play.Me.Put(N(l[1]), N(l[2])); break;
            case "cam": Prefs.Cam = int.Parse(l[1]); break; case "page": if (l[1] == "none") menu.Shut(); else menu.Open(l[1]); break; case "shot": shot = l[1]; still = 3; return false; case "say": GD.Print("SAY " + string.Join(' ', l[1..]) + $" {F(play.T)} me {F(play.Me.P.X)} {F(play.Me.P.Y)} {F(play.Me.P.Z)} truck {F(stage.World.TruckBody.X)} {F(stage.World.TruckBody.Z)} {F(stage.World.TruckBody.Yaw)}"); break; case "log": logs = true; break; case "save": play.Save(); break; case "load": play.Start(true); break; case "quit": lines.Clear(); if (l.Length > 1) { play.Stop(); left = 0.3; } break; case "die": System.Diagnostics.Process.GetCurrentProcess().Kill(); break; default: GD.PrintErr($"What is {l[0]}?"); break;
        }
        return true;
    }
    /** Where I am, where I see the others, and where the truck is, at times that are the same in every copy. */
    void Log()
    {
        void At(string what, V3 p, double late) { if (was.TryGetValue(what, out var q) && play.T > before) { var n = Math.Floor((play.T - late) / Every); var g = n * Every + late; if (before < g && play.T >= g) { var k = (g - before) / (play.T - before); var o = q + (p - q) * k; GD.Print($"AT {F(n * Every)} {what} {F(o.X)} {F(o.Y)} {F(o.Z)}"); } } was[what] = p; }
        var w = stage.World; V3 On(V3 p, int who, int bone) => who < 0 ? p : who == 0 ? w.TruckBody.Local(p) : w.Bodies[who].Rig.Bone[bone].Back().Point(w.Bodies[who].Local(p)); // on a machine it counts where he is on it: everybody sees the machine itself at a slightly different moment
        var me = Dwarf.Of(w, play.Me, 0, 0, play.Mode == Play.Do.Drive, play.T); if (play.Mode != Play.Do.Fly) At("me", On(play.Me.P, me.Who, me.Bone), 0); else was.Remove("me"); foreach (var o in play.Others.Values) if (o.Seen) At($"see:{o.Who.Name}", On(o.P, o.Last.Who, o.Last.Bone), Late); var late = net.Driver == net.Id || net.Driver == 0 ? 0 : Late; At("truck", new(w.TruckBody.X, w.TruckBody.Y, w.TruckBody.Z), late); At("wagon", new(w.Dray.X, w.Dray.Y, w.Dray.Z), late); foreach (var g in w.Giants) if (g.Key == "cloudwader") At("giant", new(g.X, g.Y, g.Z), 0);
        if (Math.Floor(play.T) > Math.Floor(before)) GD.Print($"STATE {F(Math.Floor(play.T))} driver={(net.Driver == 0 ? "-" : net.NameOf(net.Driver))} mode={play.Mode} {play.Me.Mode} room={string.Join(',', w.Room.Told().Select(F))}");
    }
}
