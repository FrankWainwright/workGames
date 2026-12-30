// The game while it is played: what the keys do, where the camera is, how the dwarves move on the screen, and what is told to the others.
// The rules are in rules/, the picture in Stage, the line to the others in Net. One copy moves its own dwarf, and the truck when he drives it.
using System;
using System.Collections.Generic;
using System.Linq;
using Godot;
using Hobnail.Rules;
using static Hobnail.Rules.Maths;

namespace Hobnail.Game;

public partial class Play : Node
{
    public enum Do { Title, Walk, Drive, Fly }
    /** What he wants to do, from the keys or from a script. */
    public record struct Wish(double X, double Y, bool Jump, bool Line, bool Fast, bool Down);
    /** Another player, as he is seen here. */
    public sealed class Other(Friend who, Figure figure) { public Friend Who = who; public readonly Figure Figure = figure; public readonly Later<Dwarf> News = new(); public readonly Extras More = new(figure.Look); public V3 P; public Dwarf Last; public bool Seen; public double Yaw; internal int Foot; }
    /** The line and the flames that go with a dwarf. */
    public sealed class Extras(Look look)
    {
        readonly Beam line = new(look, false, 0.014); readonly Beam[] jets = [new(look, true, 0.12), new(look, true, 0.12)]; readonly Random dice = new();
        public void Show(Figure f, V3? hook, V3 p, double yaw, bool burns) { line.Show(hook != null ? Look.G(f.Now("handR")) : null, hook); for (var i = 0; i < 2; i++) { var s = i == 0 ? 0.15 : -0.15; V3 a = p + new V3(-Math.Sin(yaw) * 0.34 + Math.Cos(yaw) * s, 0.5, -Math.Cos(yaw) * 0.34 - Math.Sin(yaw) * s), b = a + new V3(-Math.Sin(yaw) * 0.14, -1, -Math.Cos(yaw) * 0.14) * (0.75 + 0.1 * dice.NextDouble()); jets[i].Show(burns ? a : null, b); } }
        public void Free() { line.Free(); foreach (var j in jets) j.Free(); }
    }

    static readonly V3 SeatAt = new(0.56, 1.98, 2.16), EyesAt = new(0.56, 3.0, 2.27); static readonly (string Name, double Far, double Up)[] Cams = [("Close", 2.3, 0.95), ("Behind", 3.5, 1.05), ("Far", 9, 1.6), ("First person", 0, 1.12)];
    readonly Stage S; readonly World w; readonly Net net; readonly Sound sound; readonly Hud hud; readonly Look look; public readonly Walker Me; public readonly Dictionary<int, Other> Others = new(); public Do Mode { get; private set; } = Do.Title; public double T = 100; public bool Paused = true; public Func<Wish>? Script; public Action Menu = () => { }, Map = () => { };
    Figure? mine; string suit = ""; Extras? more; readonly Later<double[]> rolls = new(); readonly Clock clock = new(); readonly Random dice = new(); double yaw, pitch = 0.05, wheel = 1, shake, looked = 99, reach, tell, roomTell, still, puffed, beep, saveAt = 30, peekK, camBack = 3.4; V3 eye, fly; bool tight, wants, peek; Spot? spot; int foot; string place = "", ride = ""; bool lineHeld;
    public V3 Eye => eye; public double Yaw => yaw; bool First => Cams[Prefs.Cam].Far == 0; Truck Truck => w.Truck; Body Cab => w.TruckBody; bool Drives => Mode == Do.Drive; bool Inside => (Mode == Do.Walk && Me.Room != null) || (Drives && First && !peek);

    public Play(Stage s, Net net, Sound sound, Hud hud)
    {
        Name = "Play"; S = s; w = s.World; look = s.Look; this.net = net; this.sound = sound; this.hud = hud; Me = new Walker(w.Solids) { Solid = w.Trunk, Home = w.Room };
        net.Now = () => T; net.Truck = w.Told; net.RoomNow = w.Room.Told; net.Used = id => { w.Room.Events.Clear(); var said = w.Room.Use(id); var heard = w.Room.Events.ToArray(); w.Room.Events.Clear(); return (said, heard); };
        net.Left = t => { if (t.Length > 0) w.Hear(t); Truck.Stop(); }; net.Told = (sent, theirs) => clock.Hear(sent, Net.Ticks(), theirs); net.Word = s => hud.Say(s, 4); net.CrewIs = CrewIs; net.Moved = (who, d) => { if (Others.TryGetValue(who, out var o)) o.News.Add(d.T, d); }; net.Rolled = (_, t, d) => rolls.Add(t, d);
        net.Room = (told, heard) => { if (told.Length > 0) w.Room.Hear(told); foreach (var h in heard) Ring(h); }; net.Wheel = Wheel;
        net.Welcome = (t, truck, room) => { T = t; clock.Hear(Net.Ticks(), Net.Ticks(), t); w.Go(T); w.Hear(truck); w.Room.Hear(room); w.Room.Open = w.Room.DoorTo; w.Room.Up = w.Room.RoofTo; Arrive(); Begin(); };
    }

    // ------------------------------------------------------------ coming and going
    void Wear() { if (suit == Prefs.Suit && mine != null) return; mine?.Free(); more?.Free(); suit = Prefs.Suit; mine = new Figure(look, Figure.Read(look, suit)); more = new Extras(look); }
    void CrewIs()
    {
        foreach (var k in Others.Keys.ToArray()) if (!net.Crew.Exists(c => c.Id == k)) { Others[k].Figure.Free(); Others[k].More.Free(); Others.Remove(k); }
        foreach (var c in net.Crew) if (c.Id != net.Id && !Others.ContainsKey(c.Id)) Others[c.Id] = new Other(c, new Figure(look, Figure.Read(look, c.Suit))); S.Papers.Say(net.Crew.Count > 0 ? net.Crew.Select(c => c.Name == "" ? "You" : c.Name) : [Prefs.Name == "" ? "You" : Prefs.Name]);
    }
    /** Beside the truck, a little apart from whoever is there already. */
    void Arrive() { var a = Cab.Yaw - 1.1 + 0.5 * Others.Count; Me.Put(Cab.X + Math.Sin(a) * 6.5, Cab.Z + Math.Cos(a) * 6.5); var (x, z) = Free(Me.P.X, Me.P.Z); Me.Put(x, z); Face(new(Cab.X, Cab.Y + 1.5, Cab.Z)); }
    void Face(V3 p) { yaw = Me.Yaw = Math.Atan2(p.X - Me.P.X, p.Z - Me.P.Z); pitch = 0.04; look.Fresh(); }
    /** The nearest place to x, z where a dwarf has room to stand. */
    (double X, double Z) Free(double x, double z)
    {
        w.Solids.Near(new(x, Land.Foot(x, z), z), 70); for (var i = 0; i < 160; i++) { double a = i * 2.4, r = Math.Sqrt(i) * 1.6, px = x + Math.Sin(a) * r, pz = z + Math.Cos(a) * r, y = Land.Foot(px, pz); if (Land.At(px, pz) < 0.4 || Land.Slope(px, pz).Y < 0.8 || w.Trunk(px, pz, y, 0.6) != null || w.Solids.Push(new(px, y + 0.9, pz), 0.8) != null || w.Solids.Ray(new(px, y + 0.3, pz), new(0, 1, 0), 12) != null) continue; return (px, pz); } return (x, z);
    }
    /** A world of one's own, or one that others can join. saved: go on where it was left. */
    public void Start(bool saved) { T = 100; w.Go(T); Truck.Stop(); w.Wagon.Hooked = true; Truck.Put(w.Home.X, w.Home.Z, w.Home.Yaw); rolls.Clear(); if (!(saved && Load())) { Me.Put(w.StandAt.X, w.StandAt.Z); Face(new(Cab.X, Cab.Y + 1.5, Cab.Z)); } CrewIs(); Begin(); saveAt = T + 30; }
    void Begin() { Wear(); Mode = Do.Walk; Paused = false; peek = false; place = ride = ""; hud.PlaceAt = -99; look.Fresh(); Grip(true); }
    /** Back to the menu. */
    public void Stop() { if (Mode == Do.Title) return; if (Drives) Leave(true); if (net.Decides) Save(); net.Close(); foreach (var o in Others.Values) { o.Figure.Free(); o.More.Free(); } Others.Clear(); rolls.Clear(); Truck.Stop(); Mode = Do.Title; Paused = true; Grip(false); look.Fresh(); shotAt = -99; }
    /** The mouse belongs to the game, or to the menus. */
    public void Grip(bool on) { if (Script == null) Input.MouseMode = on ? Input.MouseModeEnum.Captured : Input.MouseModeEnum.Visible; lineHeld = false; }

    // ------------------------------------------------------------ kept between games
    const string File = "user://world.json"; public static bool HasSave => FileAccess.FileExists(File);
    public void Save()
    {
        if (Script != null || Mode == Do.Title) return; if (!Me.P.Sane) return; var q = Me.Room != null ? Me.Q : Me.P; var s = System.Text.Json.JsonSerializer.Serialize(new Kept(1, T, w.Told(), w.Room.Told(), [q.X, q.Y, q.Z, yaw], Me.Room != null || Drives)); using (var f = FileAccess.Open(File + ".new", FileAccess.ModeFlags.Write)) { if (f == null) { hud.Say("The world could not be saved"); return; } f.StoreString(s); } DirAccess.RenameAbsolute(ProjectSettings.GlobalizePath(File + ".new"), ProjectSettings.GlobalizePath(File)); // written beside it first, so that a power cut never leaves half a file
    }
    record Kept(int Version, double T, double[] Truck, double[] Room, double[] Me, bool Inside);
    bool Load()
    {
        try
        {
            var k = System.Text.Json.JsonSerializer.Deserialize<Kept>(FileAccess.GetFileAsString(File)); if (k == null || k.Version != 1 || k.Truck.Length != World.Parts || k.Room.Length != w.Room.Told().Length || k.Me.Length != 4 || !k.Truck.Concat(k.Room).Concat(k.Me).Append(k.T).All(double.IsFinite)) return false;
            T = k.T; w.Go(T); w.Hear(k.Truck); Truck.Stop(); w.Room.Hear(k.Room); w.Room.Step(0, false, 9, T); if (k.Inside) { w.Room.Put(Me, 0, 0.2); yaw = Cab.Yaw; } else { Me.Put(k.Me[0], k.Me[2], k.Me[1] + 0.2); yaw = k.Me[3]; } return true;
        }
        catch (Exception e) { GD.PrintErr($"The saved world cannot be read: {e.Message}"); return false; }
    }

    // ------------------------------------------------------------ going somewhere at once, from the map
    bool Bound() { if (!Drives) return false; hud.Say("Leave the wheel first"); return true; }
    public void GoTruck() { if (Bound()) return; Mode = Do.Walk; Me.Let(); Arrive(); }
    public void GoTown(Town t) { if (Bound()) return; Mode = Do.Walk; var (x, z) = Free(t.X, t.Z); Me.Put(x, z); yaw = Me.Yaw; look.Fresh(); }
    public void GoGiant(Giant g) { if (Bound() || g.Model.Seats.Length == 0) return; Mode = Do.Walk; Me.Aboard(g, g.Model.Seats[0]); yaw = Me.Yaw = Math.Atan2(Me.P.X - g.X, Me.P.Z - g.Z); look.Fresh(); }
    public void GoFriend(int id) { if (Bound() || !Others.TryGetValue(id, out var o) || !o.Seen) return; Mode = Do.Walk; if (o.Last.Who == 0 && (o.Last.Mode == Rules.Mode.Room || (o.Last.Does & Does.Drives) != 0)) { w.Room.Put(Me, 0, 0.2); yaw = Cab.Yaw; } else { var p = o.P; Me.Put(p.X + 0.8, p.Z, p.Y + 0.5); Face(p + new V3(0, 1, 0)); } look.Fresh(); }

    // ------------------------------------------------------------ keys and mouse
    static bool Down(Key k) => Input.IsPhysicalKeyPressed(k);
    Wish Wants() => Paused ? default : Script != null ? Script() : new((Down(Key.D) || Down(Key.Right) ? 1 : 0) - (Down(Key.A) || Down(Key.Left) ? 1 : 0), (Down(Key.W) || Down(Key.Up) ? 1 : 0) - (Down(Key.S) || Down(Key.Down) ? 1 : 0), Down(Key.Space), lineHeld || Down(Key.R), Down(Key.Shift), Down(Key.Ctrl));
    public override void _UnhandledInput(InputEvent e)
    {
        if (Paused || Mode == Do.Title) return;
        if (e is InputEventMouseMotion m && Input.MouseMode == Input.MouseModeEnum.Captured) { var k = 0.0023 * look.Camera.Fov / 72 * Prefs.Mouse; yaw = Wrap(yaw - m.ScreenRelative.X * k); pitch = Within(pitch - m.ScreenRelative.Y * k, -1.5, 1.5); looked = 0; }
        else if (e is InputEventMouseButton b) { if (b.ButtonIndex == MouseButton.WheelUp && b.Pressed) wheel = Math.Min(8, wheel * 1.25); else if (b.ButtonIndex == MouseButton.WheelDown && b.Pressed) wheel = Math.Max(0.1, wheel / 1.25); else if (b.ButtonIndex is MouseButton.Left or MouseButton.Right) { if (Mode == Do.Walk && Me.Room != null) { if (b.Pressed) Use(); } else lineHeld = b.Pressed; } }
        else if (e is InputEventKey { Pressed: true, Echo: false } q) Press(q.PhysicalKeycode);
    }
    public void Press(Key k)
    {
        switch (k)
        {
            case Key.E: Use(); break; case Key.F: if (Drives) hud.Say("Leave the wheel first"); else if (Mode == Do.Fly) { var (x, z) = (eye.X, eye.Z); var y = Math.Min(eye.Y, Land.Foot(x, z) + 120); Me.Put(x, z, y); Mode = Do.Walk; } else { Me.Let(); Mode = Do.Fly; fly = eye + new V3(0, 1, 0); hud.Say("Flying. F lets you down again"); } break;
            case Key.V: if (Me.Room != null && !Drives) break; peek = false; Prefs.Cam = (Prefs.Cam + 1) % Cams.Length; Prefs.Save(); hud.Say(Cams[Prefs.Cam].Name, 1.5); break; case Key.M or Key.Tab: Map(); break; case Key.Escape: Menu(); break;
            case Key.C: if (Drives) { peek = !peek; yaw = peek ? Wrap(Tail() + Math.PI) : Cab.Yaw; pitch = peek ? -0.42 : First ? -0.05 : -0.2; look.Fresh(); } break;
            case Key.G: if (!Drives) break; if (Math.Abs(Truck.Speed) > 1.2) { hud.Say("Stop first", 2); break; } var did = w.Couple(); if (did is "on" or "off") sound.Play("hit", 0.8); hud.Say(did switch { "on" => "The wagon is hooked on", "off" => "The wagon stays here. G hooks it on again", _ => "Back the truck up to the bar of the wagon" }); break;
        }
    }
    public void See(double y, double p) { yaw = Wrap(y); pitch = p; looked = 0; }
    /** For tests: as if he looked at it. */
    public void UseThis(string id) { spot = Room.Spots.First(q => q.Id == id); Use(); }
    bool Taken(string perch) => Others.Values.Any(o => o.Seen && o.Last.Perch >= 0 && Dwarf.Perches[o.Last.Perch] == perch);
    public void Use()
    {
        if (Drives) { Leave(false); return; } if (Mode != Do.Walk) return; if (spot is not { } s) { if (Me.Perch != null) w.Room.Rise(Me); return; }
        if (s.Does == "drive") { if (net.Driver != 0 && net.Driver != net.Id) hud.Say($"{net.NameOf(net.Driver)} is at the wheel"); else { wants = true; net.Grab(); } } else if (s.Does == "sit") { if (Taken(s.Id)) hud.Say("Somebody sits there"); else { w.Room.Sit(Me, s.Id); yaw = Wrap(Cab.Yaw + Room.Perches[s.Id].Yaw); pitch = Room.Perches[s.Id].Pitch; sound.Play("seat"); } } else net.Use(s.Id);
    }
    /** The wheel has changed hands. truck: how it stood at that moment. */
    void Wheel(double[] truck)
    {
        rolls.Clear(); if (Drives && net.Driver != net.Id) { Mode = Do.Walk; w.Room.Put(Me, 0, 1.52, Math.PI); } if (net.Driver == 0) { w.Hear(truck); Truck.Stop(); return; } if (net.Driver != net.Id) { w.Hear(truck); return; }
        if (!wants) { net.Give(truck); return; } wants = false; w.Hear(truck); Me.Let(); w.Room.Put(Me, 0, 1.52); Truck.Start(); Mode = Do.Drive; peek = false; yaw = Cab.Yaw; pitch = First ? -0.05 : -0.2; sound.Play("seat"); if (!First) look.Fresh();
    }
    void Leave(bool now) { if (!now && Math.Abs(Truck.Speed) > 1.2) { hud.Say("Stop first", 2); return; } Truck.Stop(); Mode = Do.Walk; peek = false; w.Room.Put(Me, 0, 1.52, Math.PI); yaw = Wrap(Cab.Yaw + Math.PI); pitch = 0; sound.Play("seat"); net.Give(w.Told()); }

    // ------------------------------------------------------------ one frame
    public override void _Process(double raw)
    {
        var dt = Math.Min(raw, 0.1); var before = T; if (net.State == Net.Is.Joined && clock.Set && Mode != Do.Title) T = Math.Max(T - 0.5, clock.Now(Net.Ticks(), raw)); else if (net.State == Net.Is.Hosts) T += raw; else if (!Paused || Mode == Do.Title) T += dt; else dt = 0;
        w.Go(T); var wish = Wants(); var turn = Cab.Yaw; if (Drives) Drive(dt, wish); else if (net.Driver != 0 && rolls.At(T) is { } r) w.Hear(World.Between(r.A, r.B, r.K)); w.Room.Step(dt, Truck.On, Hour(T), T); foreach (var e in w.Room.Events) Ring(e); w.Room.Events.Clear(); if (Drives) Me.P = Cab.World(SeatAt);
        if (Mode == Do.Walk) Walks(dt, wish); looked += dt; shake *= Math.Exp(-dt * 3.2); Camera(dt, wish, Wrap(Cab.Yaw - turn)); if (T - before is > 0 and < 2) Falls(before, T);
        Dust(dt); if (Mode != Do.Title) { Poses(dt); foreach (var o in Others.Values) Seen(o, dt); Tell(raw); Words(); } else mine?.Show(false); Hears(dt, wish); S.Draw(dt, T, Inside); if (Mode != Do.Title && net.Decides && T > saveAt) { saveAt = T + 30; Save(); }
    }
    /** What the clock on the wall shows: evening from six until seven in the morning. */
    static double Hour(double t) { var u = Mod(t, 620); return Mod(u < 420 ? 7 + u / 420 * 11 : 18 + (u - 420) / 200 * 13, 24); }
    void Ring(string what) { var d = (Cab.World(new(0, 2.5, -0.5)) - eye).Long; if (Mode != Do.Title && d < 30) sound.Play(what == "boil" ? "boil!" : what, Inside ? 1 : 0.6, d > 4 ? d : 0); }

    void Walks(double dt, Wish i)
    {
        if (dt <= 0) return; var f = Me.Room != null ? Leaning() : Facing(); foreach (var e in Me.Step(dt, new Moves(i.X, i.Y, yaw, i.Jump, i.Line && Me.Room == null, i.Fast, eye, f)))
            switch (e.Kind)
            {
                case "land": sound.Play("hit", Math.Min(1, e.Hard / 30)); if (e.Hard > 9) { Shake(Math.Min(0.12, e.Hard * 0.004)); S.Puffs.Add(Me.P, new(8, 0.5, 1.4, 0.6, 1.1, 0.5, Ground.At(Me.P.X, Me.P.Z).Id is "snow" or "drift" ? 0 : 1)); } break;
                case "shot": sound.Play("line"); break; case "arrive": sound.Play("hit", 0.4); break; case "miss": hud.Say("Nothing there to hold on to", 1.5); break; case "blown": Shake(0.2); sound.Play("hit"); break; case "seat": sound.Play("seat"); break;
            }
        if (Me.Turned != 0) yaw = Wrap(yaw + Me.Turned); still = Me.Pace < 0.2 && Me.Mode == Rules.Mode.Walk ? still + dt : 0; if (!Me.P.Sane) Arrive();
        var n = (int)Math.Floor(Me.Gone / 1.05); if (n != foot && Me.Pace > 0.6 && Me.Mode is Rules.Mode.Walk or Rules.Mode.Room) { foot = n; sound.Play(Me.Room != null ? "wood" : Step(Me.P, Me.On?.Who != null, Me.Wet)); if (Me.Room == null && Me.Wet > 0.15) S.Puffs.Add(Me.P + new V3(0, Math.Min(0.9, Me.Wet), 0), new(2, 0.35, 0.7, 0.4, 0.6, 0.7, 2)); else if (Me.Room == null && Me.On == null && Me.Pace > 6) S.Puffs.Add(Me.P, new(1, 0.35, 0, 0.4, 0.7, 0.35)); }
        var from = Me.Room != null || First || tight ? eye : Me.P + new V3(0, 1.12, 0); spot = Me.Room != null || (eye - Cab.World(new(0, 2, 0))).Long < 16 ? w.Room.Look(from, f, Me.Room == null, Me.Perch) : null;
    }
    static string Step(V3 p, bool iron, double wet) { if (iron) return "iron"; if (wet > 0.08) return "water"; if (Land.TownAt(p.X, p.Z, -20) != null || Land.Road(p.X, p.Z) < 7) return "stone"; return World.Kind(p.X, p.Z) switch { 0 => "snow", 1 => "ice", _ => "earth" }; }
    void Shake(double k) { if (Prefs.Shake) shake = Math.Max(shake, k); }

    void Drive(double dt, Wish i)
    {
        if (dt <= 0) return; foreach (var e in w.Drive(dt, new Hands(peek && Truck.Back ? -i.X : i.X, i.Y, i.Jump)))
            if (e.Kind == "shift") sound.Play("gear"); else { sound.Play("hit", Math.Min(1, 0.35 + 0.4 * e.Hard)); Shake(e.Hard * (e.Kind == "hit" ? 0.3 : 0.06)); if (e.Kind == "fold") hud.Say("Folded up. Pull forward until it is straight again"); else if (e.Kind == "behind") hud.Say("Something stands in the way behind"); }
        if (peek && Truck.Speed > 4) { peek = false; yaw = Cab.Yaw; pitch = First ? -0.05 : -0.2; }
    }
    /** What the wheels throw up and what comes out of the stack, whoever drives. */
    void Dust(double dt)
    {
        if (dt <= 0 || !Truck.On || (Cab.World(V3.Zero) - eye).Long > 900) return; double pace = Math.Abs(Truck.Speed); var g = Ground.At(Cab.X, Cab.Z); var (tint, much) = Truck.Wet > 0.3 || Land.Wet(Cab.X, Cab.Z) > 0.3 ? (2, 0.8) : g.Id switch { "road" => (1, 0.4), "snow" => (0, 0.8), "drift" => (0, 1.4), "ice" => (0, 0.35), "dust" => (1, 1), "sand" => (1, 1.3), "moss" => (3, 0.35), "mud" => (3, 0.8), "ash" => (-1, 1), _ => (1, 0.35) };
        void Behind(double z, double big) => S.Puffs.Add(Cab.World(new(dice.NextDouble() < 0.5 ? 1.2 : -1.2, 0.25, z)), new(1, big, 0.5, 0.5 + big * 0.3, 1.4 + big * 0.7, Math.Min(0.75, 0.25 + 0.4 * much), tint)); if (pace > 2.5 && dice.NextDouble() < dt * (3 + pace * 1.5) * much) Behind(dice.NextDouble() < 0.5 ? -2.6 : -7, 0.5 + pace * 0.045 * much); if (Truck.Spin > 0.12 && g.Id != "road" && dice.NextDouble() < dt * 26 * Truck.Spin) Behind(-2.4, 0.9);
        var E = Truck.E; puffed += dt * (1.2 + E.Rpm / 2100 * 3 + E.Load * 9); if (puffed > 1) { puffed = 0; S.Puffs.Add(Cab.World(new(-1.6, 4.86, 1.16)), new(1, 0.22 + 0.42 * E.Load, 0.15, 1.5 + E.Load * 1.6, 1.1 + E.Load * 1.4, 0.16 + 0.5 * E.Load, E.Load > 0.45 ? -1 : 0)); }
    }
    readonly List<(double At, double K)> due = new();
    /** The giants' feet: a cloud where they come down, and later the noise and the shaking. */
    void Falls(double a, double b)
    {
        foreach (var (g, f) in w.Falls(a, b)) { var tall = g.Model.Tall; var d = (f.At - eye).Long; var r = (g.W.Gait!.Foot > 0 ? g.W.Gait.Foot : tall * 0.05) * 1.1; if (d < 2600) sound.Foot(d, tall / 10); if (tall > 60 && f.At.Y > 1) S.Land_.Print(f.At, r * 2.2, T, g.Yaw); if (f.At.Y < -1) { if (d < 3200) { var at = f.At with { Y = 0.5 }; S.Puffs.Add(at, new(tall > 300 ? 34 : 14, r * 0.7, r * 2.4, 1.5, 2.4 + r * 0.07, 0.95, 2)); S.Puffs.Add(at, new(6, r * 1.1, r * 0.5, 2.4, 2 + r * 0.05, 0.9, 2)); } } else if (d < 1800) S.Puffs.Add(f.At, new(tall > 300 ? 26 : 12, r * 0.55, r * 2.2, 0.5, 3 + r * 0.12, 0.75, World.Kind(f.At.X, f.At.Z) < 2 ? 0 : 1)); if (d < 900) due.Add((T + d / 900, Within(tall / 1000 * (90 / (d + 60)) * 0.55, 0, 0.4))); }
        for (var i = due.Count - 1; i >= 0; i--) if (due[i].At <= T) { Shake(due[i].K); due.RemoveAt(i); }
    }

    // ------------------------------------------------------------ the camera
    V3 Facing() => new(Math.Sin(yaw) * Math.Cos(pitch), Math.Sin(pitch), Math.Cos(yaw) * Math.Cos(pitch));
    /** In the truck his head goes along when it pitches and leans, most of the way. */
    Basis Tilt() => Basis.FromEuler(new((float)(Cab.Pitch * 0.85), (float)Cab.Yaw, (float)(Cab.Roll * 0.75)), EulerOrder.Yxz);
    V3 Leaning() { var a = Wrap(yaw - Cab.Yaw); return Look.G(Tilt() * new Vector3((float)(Math.Sin(a) * Math.Cos(pitch)), (float)Math.Sin(pitch), (float)(Math.Cos(a) * Math.Cos(pitch)))); }
    double Tail() => w.Wagon.Hooked ? w.Dray.Yaw : Wrap(Cab.Yaw + (Cab.Rig.Get("hitch") + Cab.Rig.Get("trailer")) * Rad);
    void Camera(double dt, Wish i, double turned)
    {
        if (Mode == Do.Title) { Showing(); Aim(Facing(), Vector3.Up); return; }
        if (Mode == Do.Fly)
        {
            var f = Facing(); var side = new V3(-Math.Cos(yaw), 0, Math.Sin(yaw)); var high = Math.Max(0, fly.Y - Land.Foot(fly.X, fly.Z)); var go = f * i.Y + side * i.X + new V3(0, (i.Jump ? 1 : 0) - (i.Down ? 1 : 0), 0); if (go.Long > 1) go = go.Unit(); fly += go * ((14 + Math.Min(high, 900) * 0.35) * wheel * (i.Fast ? 5 : 1) * dt); fly = new(Within(fly.X, -11000, 11000), Within(fly.Y, Math.Max(Land.Foot(fly.X, fly.Z), 0) + 0.7, 3000), Within(fly.Z, -11000, 11000)); eye = fly; tight = false; Aim(f, Vector3.Up); return;
        }
        if (Mode == Do.Walk && Me.Room != null) { eye = w.Room.Eyes(Me); tight = true; Aim(Leaning(), Tilt() * Vector3.Up); return; }
        if (Drives)
        {
            // when he has not turned his head for a while his eyes come back: ahead, or behind the last trailer when it goes back
            var rear = Truck.Back && Truck.Speed < -0.3; peekK += ((rear ? 1 : 0) - peekK) * Follow(dt, 2.2); if (First) yaw = Wrap(yaw + turned); if (looked > (First ? 5 : 1.6) && !peek && (peekK > 0.5 ? !First : Math.Abs(Truck.Speed) > 3)) yaw = Wrap(yaw + Wrap((peekK > 0.5 ? Tail() : Cab.Yaw) - yaw) * Follow(dt, 1.6));
            if (peek) { eye = w.Wagon.Hooked ? w.Dray.World(new(0, 3.1, -4.6)) : Cab.World(new(0, 3.5, -8.55), "trailer"); Aim(Facing(), Vector3.Up); return; }
            if (First) { var e = Truck.E; var q = Prefs.Shake ? 0.0011 + 0.0016 * e.Load : 0; eye = Cab.World(EyesAt) + new V3(Math.Sin(T * (e.Rpm / 60) * 1.1 + 1) * q * 0.7, Math.Sin(T * (e.Rpm / 60) * 2.2) * q, 0); Aim(Leaning(), Tilt() * Vector3.Up); return; }
            var h = w.Wagon.Hooked ? 1 : 0; V3 c = Cab.World(new(0, 3.4 + 1.3 * h, -5 * h)), back = w.Wagon.Hooked ? w.Dray.World(new(0, 2.2, -1.5)) : Cab.World(new(0, 2.2, -6.6), "trailer"), way = Facing(); c += (back - c) * peekK; var l = Math.Max(11, Cams[Prefs.Cam].Far * 3) + 7 * h; l += (15 - l) * peekK; eye = c - way * l; var low = Land.Foot(eye.X, eye.Z, -0.05) + 0.8; if (eye.Y < low) eye = eye with { Y = low }; Aim(way, Vector3.Up); return;
        }
        {
            var (_, far, up) = Cams[Prefs.Cam]; var f = Facing(); V3 c = Me.P + new V3(0, up, 0), side = new(-Math.Cos(yaw), 0, Math.Sin(yaw)); var l = far; tight = false;
            if (l > 0) { w.Solids.Near(c, 190); var back = f * -1 + side * 0.2; var k = back.Long; back *= 1 / k; if (w.Solids.Ray(c, back, l * k + 0.4) is { } hit) l = Math.Max(0, (hit.T - 0.3) / k); for (var q = 0.5; q < l; q += 0.2) { var p = c + back * (q * k); if (w.Trunk(p.X, p.Z, p.Y, 0.2) != null) { l = Math.Max(0, q - 0.3); break; } } camBack = l < camBack ? l : Math.Min(l, camBack + dt * 6); l = camBack; tight = l < Math.Min(far, 1.45); if (tight) { l = 0; c = Me.P + new V3(0, 1.12, 0); } eye = c + back * (l * k); }
            else eye = c; var low = Land.Foot(eye.X, eye.Z, -0.05) + 0.24; if (eye.Y < low && l > 0) eye = eye with { Y = low }; Aim(f, Vector3.Up);
        }
    }
    void Aim(V3 way, Vector3 up) { var e = eye; if (shake > 0.002) e += new V3(Math.Sin(T * 61) * shake * 0.5, Math.Sin(T * 73 + 1) * shake, Math.Cos(T * 57) * shake * 0.5); if (Math.Abs(way.Y) > 0.9995) up = Look.G(new V3(Math.Sin(yaw), 0, Math.Cos(yaw))); look.Camera.LookAtFromPosition(Look.G(e), Look.G(e + way), up); }
    static readonly (string Who, double Far, double Up, double High)[] Shots = [("cloudwader", 1.05, 0.05, 0.5), ("graveyard", 1.3, 0.12, 0.35), ("lamplighter", 1.1, 0.04, 0.5)]; int shot; double shotAt = -99;
    /** Behind the menu: one giant after another, from near the ground. */
    void Showing() { if (T - shotAt > 14) { if (shotAt > 0) shot = (shot + 1) % Shots.Length; shotAt = T; look.Fresh(); } var (id, far, up, high) = Shots[shot]; var a = w.Giants.First(g => g.Model.Id == id); double R = Math.Max(Math.Max(a.Model.Hi.X, a.Model.Hi.Z), a.Model.Tall * 0.5), k = a.Yaw + 0.6 + shot + (T - shotAt) * 0.008, x = a.X + Math.Sin(k) * R * (far + 0.6), z = a.Z + Math.Cos(k) * R * (far + 0.6); eye = new(x, Math.Max(Land.At(x, z), 0) + Math.Max(2, a.Model.Tall * up), z); var d = new V3(a.X, a.Y + a.Model.Tall * high, a.Z) - eye; yaw = Math.Atan2(d.X, d.Z) + 0.34; pitch = Math.Atan2(d.Y, Hypot(d.X, d.Z)); }

    // ------------------------------------------------------------ the dwarves on the screen
    static (Vector3, Vector3) HandsOn(double steer, double shift) { var a = Within(steer * Math.PI * 2, -1.05, 1.05); Vector3 At(double q) { double c = Math.Cos(q) * 0.225, s = Math.Sin(q) * 0.225; return new((float)c, (float)(0.72 - s * 0.65 + 0.02), (float)(0.46 - s * 0.76 - 0.1)); } return (At(-0.35 + a), At(Math.PI + 0.35 + a).Lerp(new(-0.35f, 0.56f, 0.27f), (float)shift)); }
    Transform3D OnTruck(V3 p, double turn) => new(Basis.FromEuler(new((float)Cab.Pitch, (float)Cab.Yaw, (float)Cab.Roll), EulerOrder.Yxz) * new Basis(Vector3.Up, (float)turn), Look.G(p));
    static Transform3D Stands(V3 p, double turn) => new(new Basis(Vector3.Up, (float)turn), Look.G(p));
    /** On his back, with his eyes where the camera would be. */
    Transform3D Lies(Perch q) { var see = new Vector3((float)Math.Sin(q.Yaw), 0, (float)Math.Cos(q.Yaw)); var b = new Basis((-see).Cross(Vector3.Up), -see, Vector3.Up); return OnTruck(V3.Zero, 0) with { Origin = Vector3.Zero } * new Transform3D(b, Vector3.Zero) with { Origin = Look.G(Cab.World(q.Eye + Look.G(see) * 1.12 + new V3(0, -0.14, 0))) }; }
    void Poses(double dt)
    {
        var m = mine!; reach += ((Drives && Truck.E.Shift > 0 ? 1 : 0) - reach) * Follow(dt, 14); if (Mode == Do.Fly) { m.Show(false); more!.Show(m, null, V3.Zero, 0, false); return; }
        var own = Drives ? First && !peek : First || tight || Me.Room != null; m.Own(own); m.Show(true); if (Drives) { m.At(OnTruck(Cab.World(SeatAt), 0)); m.Pose("drive", T, dt, new(Look: Within(Truck.Steer * 0.01, -0.4, 0.4), Hands: HandsOn(Cab.Rig.Get("steering wheel"), reach))); more!.Show(m, null, V3.Zero, 0, false); return; }
        if (Me.Room != null)
        {
            var q = Me.Perch != null ? Room.Perches[Me.Perch] : null; m.Show(q == null || q.Seat != null); if (q != null) { m.At(OnTruck(Me.P, q.Yaw)); m.Pose("sit", T, dt, default); } else { var a = Wrap(yaw - Cab.Yaw); m.At(OnTruck(Cab.World(new(Me.Q.X - Math.Sin(a) * 0.17, Me.Q.Y, Me.Q.Z - Math.Cos(a) * 0.17)), a)); m.Pose(Waves ? "wave" : Me.Pace > 0.3 ? "walk" : "stand", T, dt, new(Me.Gone, Me.Pace)); } more!.Show(m, null, V3.Zero, 0, false); return;
        }
        { var a = own && Me.Mode == Rules.Mode.Walk ? yaw : Me.Yaw; var b = own ? 0.17 : 0; m.At(Stands(new(Me.P.X - Math.Sin(a) * b, Me.P.Y, Me.P.Z - Math.Cos(a) * b), a)); } var up = Me.V.Y > 1 || Me.Burn; Pose(m, dt, Me.Mode, Me.Pace, Me.Gone, Me.Climbed, up, still > 40, Wrap(yaw - Me.Yaw), pitch, Waves);
        more!.Show(m, Me.Mode is Rules.Mode.Line or Rules.Mode.Hang && Me.Hook != null ? Walker.Now(Me.Hook) : null, Me.P, Me.Yaw, Me.Mode == Rules.Mode.Fall && Me.Burn);
    }
    bool Waves => !Paused && Script == null && Down(Key.Q);
    void Pose(Figure f, double dt, Mode mode, double pace, double gone, double climbed, bool up, bool rests, double turn, double nod, bool waves)
    {
        nod = Within(-nod * 0.55, -0.6, 0.3); turn = Within(turn * 0.6, -0.9, 0.9); var what = mode switch { Rules.Mode.Walk or Rules.Mode.Room => pace > 0.35 ? "walk" : waves ? "wave" : rests ? "sit" : "stand", Rules.Mode.Climb => "climb", Rules.Mode.Line or Rules.Mode.Hang => "hang", _ => up ? "rise" : "fall" };
        f.Pose(what, T, dt, new(gone, pace, what is "stand" or "hang" or "wave" ? turn : 0, what == "walk" ? 0 : nod, climbed));
    }
    /** Somebody else, a tenth of a second late, half way between two pieces of news about him. */
    void Seen(Other o, double dt)
    {
        if (o.News.At(T) is not { } n) { o.Figure.Show(false); return; } var d = n.K < 0.5 ? n.A : n.B; var (pa, ya) = n.A.In(w); var (pb, yb) = n.B.In(w); var p = (pb - pa).Long < 12 ? pa + (pb - pa) * n.K : pb; var turn = Wrap(ya + Wrap(yb - ya) * n.K); double M(double a, double b) => a + (b - a) * n.K; var up = pb.Y > pa.Y + 0.02 || (d.Does & Does.Burns) != 0; o.Last = d; o.Seen = true; o.Yaw = turn; var drives = (d.Does & Does.Drives) != 0; o.P = drives ? Cab.World(SeatAt) : p;
        var far = (o.P - eye).Long; var on = far < 900 && (d.Does & Does.Flies) == 0; o.Figure.Show(on); if (!on) { o.More.Show(o.Figure, null, V3.Zero, 0, false); return; }
        if (drives) { o.Figure.At(OnTruck(o.P, 0)); o.Figure.Pose("drive", T, dt, new(Look: Within(d.Look, -0.9, 0.9), Hands: HandsOn(Cab.Rig.Get("steering wheel"), 0))); }
        else if (d.Mode == Rules.Mode.Room && d.Perch >= 0) { var q = Room.Perches[Dwarf.Perches[d.Perch]]; if (q.Lies) { o.Figure.At(Lies(q)); o.Figure.Pose("stand", T, dt, default); } else { o.Figure.At(OnTruck(o.P, q.Yaw)); o.Figure.Pose("sit", T, dt, new(Look: Within(Wrap(d.Look) * 0.6, -0.9, 0.9))); } }
        else { o.Figure.At(d.Mode == Rules.Mode.Room ? OnTruck(o.P, Wrap(turn - Cab.Yaw)) : Stands(o.P, turn)); Pose(o.Figure, dt, d.Mode, d.Pace, M(n.A.Gone, n.B.Gone), M(n.A.Climbed, n.B.Climbed), up, false, d.Look, d.Nod, (d.Does & Does.Waves) != 0); }
        o.More.Show(o.Figure, d.Hook(w), o.P, turn, (d.Does & Does.Burns) != 0); var k = (int)Math.Floor(M(n.A.Gone, n.B.Gone) / 1.05); if (k != o.Foot && d.Pace > 0.6 && far < 40) sound.Play(d.Mode == Rules.Mode.Room ? "wood" : Step(o.P, d.Who >= 0, 0), 0.7, far); o.Foot = k;
    }

    // ------------------------------------------------------------ what the others are told, what one hears and reads
    void Tell(double dt)
    {
        if (net.State == Net.Is.Alone) return; if ((roomTell -= dt) < 0) { roomTell = 4; net.TellRoom(); } if ((tell -= dt) > 0) return; tell = Math.Max(0, tell + 0.05); var d = Dwarf.Of(w, Me, yaw, pitch, Drives, T); if (Mode == Do.Fly) d = d with { Does = Does.Flies, Who = -1, At = eye, Mode = Rules.Mode.Fall }; else if (Waves) d = d with { Does = d.Does | Does.Waves }; net.Here(d); if (Drives) net.Rolls(T, w.Told());
    }
    void Hears(double dt, Wish i)
    {
        var alt = Math.Max(0, eye.Y - Land.Foot(eye.X, eye.Z)); double hum = 0; foreach (var g in w.Giants) { var d = (new V3(g.X, g.Y + g.Model.Tall * 0.45, g.Z) - eye).Long - g.Model.Tall * 0.4; hum = Math.Max(hum, Within(1 - d / 500, 0, 1)); } var shut = Mode == Do.Walk && Me.Room != null ? Me.Q.X < -1.5 ? 0.2 : 1 - 0.55 * w.Room.Open : Drives && First && !peek ? 0.8 : 0; var jet = Mode == Do.Walk && Me.Burn && Me.Mode == Rules.Mode.Fall;
        sound.Air(dt, 0.35 + 0.2 * Math.Sin(T * 0.13) + 0.15 * Math.Sin(T * 0.31), Within(alt / 400, 0, 1), hum, jet ? 1 : 0, Mode == Do.Walk && Me.Wet > 0.1 ? Math.Min(1, Me.Pace / 3) : 0, shut); var near = (Cab.World(new(0, 2, 0)) - eye).Long; sound.Engine(dt, Truck.E.Rpm, Truck.E.Load, !Truck.On || Mode == Do.Title ? 0 : Inside ? 0.75 : 1 / (1 + near / 14)); sound.Home(dt, Mode == Do.Title ? 0 : Mode == Do.Walk && Me.Room != null ? 1 : Inside ? 0.5 : Within(1 - near / 9, 0, 0.35) * (0.3 + 0.7 * w.Room.Open), w.Room.Fire, w.Room.Heat, w.Room.Water > 0);
        if (Truck.On && Truck.Back && Truck.Speed < -0.2) { if ((beep -= dt) < 0) { beep = 1.15; sound.Play("beep", Inside ? 0.6 : 1, near > 12 ? near : 0); } } else beep = 0.3;
    }
    static string Far(double m) => m < 1000 ? $"{Math.Round(m / 5) * 5:0} m" : $"{m / 1000:0.0} km";
    void Words()
    {
        var c = look.Camera; hud.Tags.Clear(); void Mark(V3 p, string name, bool mark, double from) { var g = Look.G(p); var d = (p - eye).Long; if (d < from || c.IsPositionBehind(g)) return; hud.Tags.Add(new(c.UnprojectPosition(g), name, d > 40 ? Far(d) : "", mark, 1)); }
        foreach (var o in Others.Values) if (o.Seen) Mark(o.P + new V3(0, (o.Last.Does & Does.Flies) != 0 ? 0 : 1.75, 0), (o.Last.Does & Does.Flies) != 0 ? $"{o.Who.Name}, flying" : o.Who.Name, false, 0.9); if (!Drives && Me.Room == null) Mark(Cab.World(new(0, 5.6, 0)), "The truck", true, 45);
        hud.Look = hud.LookKey = ""; hud.Cross = 0; if (Mode == Do.Walk) { hud.Cross = 1; if (spot is { } s) { hud.Look = s.Text(w.Room); hud.LookKey = "E"; hud.Cross = 2; if (s.Does == "drive" && net.Driver != 0) hud.Look = $"{net.NameOf(net.Driver)} is at the wheel"; } }
        hud.Tank = Mode == Do.Walk && Me.Room == null ? Me.Tank / Walker.Full : 1; hud.Info = Drives ? $"{Math.Abs(Truck.Speed) * 3.6:0} km/h" : Mode == Do.Fly ? $"{Math.Max(0, eye.Y - Math.Max(0, Land.At(eye.X, eye.Z))):0} m up" : Me.High > 3 && Me.Room == null ? $"{Me.High:0} m up" : ""; hud.Under = Drives ? $"{(Truck.Back ? "Reverse" : $"Gear {Truck.E.Gear}")}, {Ground.At(Cab.X, Cab.Z).Name}" : "";
        var P = Mode == Do.Fly ? eye : Me.P; var t = Land.TownAt(P.X, P.Z); if (t != null && t.Name != place) Show(t.Name); if (t != null || Land.TownAt(P.X, P.Z, 60) == null) place = t?.Name ?? ""; var on = Me.On?.Who ?? Me.Hook?.Who; if (Mode == Do.Walk && on is Giant g2 && g2.W.Name != ride) Show(ride = g2.W.Name); else if (on == null && Me.Mode == Rules.Mode.Walk) ride = ""; void Show(string s) { hud.Place = s; hud.PlaceAt = hud.Clock; }
        hud.Keys.Clear(); void K(string k, string d) => hud.Keys.Add((k, d)); if (Drives) { K("W S", "Drive, back"); K("A D", Truck.Back ? "Which way the tail goes" : "Steer"); K("Space", "Brake"); K("C", "Look back"); K("G", "Wagon on or off"); K("E", "Leave the wheel"); } else if (Mode == Do.Fly) { K("W A S D", "Fly"); K("Shift", "Faster"); K("Space Ctrl", "Up, down"); K("F", "Land here"); } else if (Me.Room != null) { K("W A S D", "Walk"); K("E", "Use what you look at"); K("Q", "Wave"); } else { K("W A S D", "Walk"); K("Shift", "Run"); K("Space", "Jump, hold for jets"); K("Click", "Line gun, hold"); K("F", "Fly"); K("V", "View"); } K("M", "Map"); K("Esc", net.State == Net.Is.Alone ? "Pause" : "Menu");
        hud.Task = net.State == Net.Is.Alone ? "" : $"{net.Crew.Count} of {Net.Most} in this world{(net.Driver != 0 && net.Driver != net.Id ? $". {net.NameOf(net.Driver)} drives" : "")}";
    }
}
