// Where it starts: it loads, shows the menu, and starts a game. What comes after `--` on the command line is for tests:
//   --tour=<file>          takes pictures. A line is `picture x,y,z x,y,z seconds` (where the eye is, where it looks, the time; a height that
//                          begins with + is above the ground), or `picture page <name>` for a page of the menus
//   --play=<file>          plays by itself, as game/Script.cs says; --host and --join=<address> with it play together with others
//   --server               no player and no picture, only the world: see game/Serve.cs
using System;
using System.Collections.Generic;
using System.Linq;
using Godot;
using Hobnail.Rules;

namespace Hobnail.Game;

public partial class Main : Node
{
    public static readonly Dictionary<string, string> Args = OS.GetCmdlineUserArgs().Where(a => a.StartsWith("--")).Select(a => a[2..].Split('=', 2)).ToDictionary(a => a[0], a => a.Length > 1 ? a[1] : "1");
    public static readonly Door Door = new(); readonly Stage stage = new(); IEnumerator<(string What, double Done)>? work; Net net = null!; Hud hud = null!; Menu menu = null!; Sound sound = null!; Play? play; int wait = 3; readonly ulong began = Time.GetTicksMsec();
    public void Say(string s) => GD.Print($"{(Time.GetTicksMsec() - began) / 1000.0:0.00} s  {s}");

    public override void _Ready()
    {
        if (Args.ContainsKey("server")) { net = new Net(); AddChild(net); AddChild(new Serve(net)); SetProcess(false); return; }
        Prefs.Load(); GetTree().AutoAcceptQuit = false; var over = new CanvasLayer { Layer = 5 }; AddChild(over); hud = new Hud { Visible = false }; over.AddChild(hud); menu = new Menu { Hud = hud, Stage = stage }; over.AddChild(menu); net = new Net(); AddChild(net); sound = new Sound(); AddChild(sound); menu.Doing = "Hobnail"; menu.Show_("loading"); Apply(menu, null);
    }
    public override void _ExitTree() => Look.Empty();
    public override void _Notification(int what) { if (what == NotificationWMCloseRequest) { play?.Stop(); Door.Shut(); Prefs.Save(); GetTree().Quit(); } }

    /** What is set on the page Settings. */
    public static void Apply(Node on, Stage? s)
    {
        var v = on.GetViewport(); v.Scaling3DScale = (float)Prefs.Sharp; if (DisplayServer.GetName() != "headless" && !Args.ContainsKey("tour") && !Args.ContainsKey("play")) { var full = DisplayServer.WindowGetMode() is DisplayServer.WindowMode.Fullscreen or DisplayServer.WindowMode.ExclusiveFullscreen; if (full != Prefs.Full) DisplayServer.WindowSetMode(Prefs.Full ? DisplayServer.WindowMode.Fullscreen : DisplayServer.WindowMode.Maximized); } if (s?.Look == null) return; s.Look.Sun.ShadowEnabled = Prefs.Shadows; s.Look.Lines(Prefs.Lines);
    }
    public override void _Process(double dt)
    {
        if (play != null) { if (Args.ContainsKey("tour")) Tour(); return; } if (wait-- > 0) return; work ??= stage.Build(this).GetEnumerator(); if (work.MoveNext()) { (menu.Doing, menu.Done) = work.Current; return; }
        play = new Play(stage, net, sound, hud) { Menu = () => menu.Open("pause"), Map = () => menu.Open("map") }; menu.Play = play; menu.Net = net; AddChild(play); Apply(this, stage); Say($"{stage.World.Bodies.Count} machines and houses"); net.Lost = why => { play.Stop(); menu.Say(why, "title"); }; var welcome = net.Welcome; net.Welcome = (t, a, b) => { menu.Show_(""); welcome(t, a, b); };
        if (Args.ContainsKey("tour")) { play.ProcessMode = ProcessModeEnum.Disabled; menu.Show_(""); hud.Visible = false; RenderingServer.RenderLoopEnabled = false; wait = 0; } else if (Args.TryGetValue("play", out var f)) { menu.Show_(""); AddChild(new Script(this, play, net, stage, menu, f)); } else menu.Show_("title");
    }

    // ------------------------------------------------------------ pictures
    static double[] Row(string s) => s.Split(',').Select(v => double.Parse(v, System.Globalization.CultureInfo.InvariantCulture)).ToArray();
    static V3 Place(string s) { var p = s.Split(','); var q = Row(s.Replace("+", "")); return new(q[0], p[1].StartsWith('+') ? Math.Max(Land.At(q[0], q[2]), 0) + q[1] : q[1], q[2]); }
    string[][]? tour; int stop, still; double t;
    public string Count() => $"{Performance.GetMonitor(Performance.Monitor.RenderTotalPrimitivesInFrame) / 1e6:0.00} million triangles, {Performance.GetMonitor(Performance.Monitor.RenderTotalDrawCallsInFrame)} calls";
    void Tour()
    {
        tour ??= System.IO.File.ReadAllLines(Args["tour"]).Where(l => l.Trim() != "").Select(l => l.Split(' ', StringSplitOptions.RemoveEmptyEntries)).ToArray(); if (still > 0 && --still == 0) { GetViewport().GetTexture().GetImage().SavePng(tour[stop][0]); Say($"{tour[stop][0]}: {Count()}"); stop++; }
        if (still == 0) { if (stop == tour.Length) { GetTree().Quit(); return; } var q = tour[stop]; if (q[1] == "page") menu.Show_(q[2]); else { menu.Show_(""); hud.Visible = false; stage.Look.Camera.LookAtFromPosition(Look.G(Place(q[1])), Look.G(Place(q[2]))); t = double.Parse(q[3], System.Globalization.CultureInfo.InvariantCulture); stage.Land_.Follow(Place(q[1]), true); stage.Look.Fresh(); } still = 3; RenderingServer.RenderLoopEnabled = true; }
        stage.World.Go(t); stage.World.Room.Step(0, false, 9, t); stage.Draw(0, t, false);
    }
}
