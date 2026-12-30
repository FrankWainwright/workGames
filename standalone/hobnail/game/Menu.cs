// The pages: loading, the start, hosting and joining, the dwarf, settings, pause and the map. Charcoal, bone and one orange, like stencils.
//   menu.Show_("title")      loading, title, join, host, you, settings, pause, map, word (something the player has to know); "" is none
using System;
using System.Collections.Generic;
using System.Linq;
using Godot;
using Hobnail.Rules;

namespace Hobnail.Game;

public partial class Menu : Control
{
    public string Page { get; private set; } = ""; public Play? Play; public Net? Net; public Hud? Hud; public Stage? Stage; string back = "title", word = ""; public double Done; public string Doing = ""; VBoxContainer? list; double age; Label? bar;
    static readonly Theme look = Make(); float U => Math.Clamp(GetViewportRect().Size.Y / 900, 0.72f, 2.4f);

    static Theme Make()
    {
        var t = new Theme { DefaultFont = Type.Bold, DefaultFontSize = 24 }; StyleBoxFlat Box(Color c, float left = 0, Color? edge = null) { var b = new StyleBoxFlat { BgColor = c, ContentMarginLeft = 18, ContentMarginRight = 18, ContentMarginTop = 9, ContentMarginBottom = 9, BorderColor = edge ?? Type.Hot }; b.BorderWidthLeft = (int)left; return b; }
        foreach (var k in new[] { "Button", "OptionButton" }) { t.SetStylebox("normal", k, Box(Type.Steel with { A = 0.92f }, 4, Type.Steel)); t.SetStylebox("hover", k, Box(new Color("#3b424e"), 4)); t.SetStylebox("pressed", k, Box(Type.Hot, 4)); t.SetStylebox("focus", k, new StyleBoxFlat { DrawCenter = false, BorderColor = Type.Hot, BorderWidthLeft = 4, BorderWidthRight = 2, BorderWidthTop = 2, BorderWidthBottom = 2 }); t.SetStylebox("disabled", k, Box(Type.Steel with { A = 0.4f }, 4, Type.Steel)); t.SetColor("font_color", k, Type.Bone); t.SetColor("font_hover_color", k, Type.Bone); t.SetColor("font_focus_color", k, Type.Bone); t.SetColor("font_pressed_color", k, Type.Ink); t.SetColor("font_disabled_color", k, Type.Dim with { A = 0.6f }); }
        t.SetStylebox("normal", "LineEdit", Box(new Color("#0f1116"), 4, Type.Dim)); t.SetStylebox("focus", "LineEdit", Box(new Color("#0f1116"), 4)); t.SetColor("font_color", "LineEdit", Type.Bone); t.SetColor("font_placeholder_color", "LineEdit", Type.Dim); t.SetColor("caret_color", "LineEdit", Type.Hot); t.SetColor("font_color", "Label", Type.Bone); t.SetConstant("separation", "VBoxContainer", 8); t.SetConstant("separation", "HBoxContainer", 8);
        t.SetStylebox("slider", "HSlider", new StyleBoxFlat { BgColor = Type.Steel, ContentMarginTop = 4, ContentMarginBottom = 4 }); t.SetStylebox("grabber_area", "HSlider", new StyleBoxFlat { BgColor = Type.Hot, ContentMarginTop = 4, ContentMarginBottom = 4 }); t.SetStylebox("grabber_area_highlight", "HSlider", new StyleBoxFlat { BgColor = Type.Hot, ContentMarginTop = 4, ContentMarginBottom = 4 });
        foreach (var k in new[] { "normal", "hover", "pressed", "hover_pressed", "disabled" }) t.SetStylebox(k, "CheckButton", new StyleBoxEmpty { ContentMarginTop = 5, ContentMarginBottom = 5 }); t.SetIcon("unchecked", "CheckButton", Switch(false)); t.SetIcon("checked", "CheckButton", Switch(true)); t.SetStylebox("focus", "CheckButton", new StyleBoxFlat { DrawCenter = false, BorderColor = Type.Hot, BorderWidthLeft = 4, ExpandMarginLeft = 12 }); t.SetColor("font_color", "CheckButton", Type.Bone); t.SetColor("font_hover_color", "CheckButton", Type.Bone); t.SetColor("font_pressed_color", "CheckButton", Type.Bone); t.SetColor("font_hover_pressed_color", "CheckButton", Type.Bone); t.SetColor("font_focus_color", "CheckButton", Type.Bone); return t;
    }

    public override void _Ready() { SetAnchorsAndOffsetsPreset(LayoutPreset.FullRect); Theme = look; MouseFilter = MouseFilterEnum.Stop; Resized += () => { if (Page != "") Show_(Page); }; }
    public override void _Process(double dt) { age += dt; if (Page is "loading" or "map") QueueRedraw(); }

    // ------------------------------------------------------------ the parts of a page
    Label Text(string s, int size = 22, Color? c = null, Font? f = null) { var l = new Label { Text = s, AutowrapMode = TextServer.AutowrapMode.WordSmart, CustomMinimumSize = new(430 * U, 0) }; l.AddThemeFontSizeOverride("font_size", (int)(size * U)); if (c != null) l.AddThemeColorOverride("font_color", c.Value); if (f != null) l.AddThemeFontOverride("font", f); list!.AddChild(l); return l; }
    Button Do(string s, Action go, bool main = false, Container? on = null) { var b = new Button { Text = s, Alignment = HorizontalAlignment.Left, CustomMinimumSize = new((on == null ? 430 : 0) * U, 0), SizeFlagsHorizontal = SizeFlags.ExpandFill }; b.AddThemeFontSizeOverride("font_size", (int)(25 * U)); if (main) { b.AddThemeStyleboxOverride("normal", new StyleBoxFlat { BgColor = Type.Hot, ContentMarginLeft = 22, ContentMarginRight = 18, ContentMarginTop = 9, ContentMarginBottom = 9 }); b.AddThemeColorOverride("font_color", Type.Ink); b.AddThemeColorOverride("font_focus_color", Type.Ink); } b.Pressed += go; (on ?? list!).AddChild(b); if (main) b.CallDeferred(Control.MethodName.GrabFocus); return b; }
    LineEdit Line(string hint, string value, int most, Action<string> now, Action? enter = null) { var e = new LineEdit { PlaceholderText = hint, Text = value, MaxLength = most, CustomMinimumSize = new(430 * U, 0) }; e.AddThemeFontSizeOverride("font_size", (int)(25 * U)); e.TextChanged += s => now(s); if (enter != null) e.TextSubmitted += _ => enter(); list!.AddChild(e); return e; }
    void Slide(string s, double lo, double hi, double value, Action<double> now, Func<double, string> read) { var l = Text($"{s}: {read(value)}", 21); var r = new HSlider { MinValue = lo, MaxValue = hi, Step = (hi - lo) / 50, Value = value, CustomMinimumSize = new(430 * U, 26 * U) }; r.ValueChanged += v => { now(v); l.Text = $"{s}: {read(v)}"; }; r.DragEnded += _ => Prefs.Save(); list!.AddChild(r); }
    /** A switch that also shows where it could go when it is off. */
    static ImageTexture Switch(bool on)
    {
        const int w = 44, h = 24; var im = Image.CreateEmpty(w, h, false, Image.Format.Rgba8); for (var x = 0; x < w; x++) for (var y = 0; y < h; y++) { double px = x + 0.5, py = y + 0.5, far = Math.Sqrt(Math.Pow(px - Math.Clamp(px, 12, w - 12), 2) + Math.Pow(py - 12, 2)), knob = Math.Sqrt(Math.Pow(px - (on ? w - 12 : 12), 2) + Math.Pow(py - 12, 2)); var c = (on ? Type.Hot : new Color(0.32f, 0.36f, 0.42f)).Lerp(Type.Bone, (float)Math.Clamp(8.5 - knob, 0, 1)); im.SetPixel(x, y, c with { A = (float)Math.Clamp(11.5 - far, 0, 1) }); } return ImageTexture.CreateFromImage(im);
    }
    void Tick(string s, bool value, Action<bool> now) { var c = new CheckButton { Text = s, ButtonPressed = value }; c.AddThemeFontSizeOverride("font_size", (int)(22 * U)); c.Toggled += v => { now(v); Prefs.Save(); }; list!.AddChild(c); }
    static string Percent(double v) => $"{Math.Round(v * 100)}%";

    public void Say(string s, string then) { word = s; back = then; Show_("word"); }
    public void Show_(string page)
    {
        foreach (var c in GetChildren()) { RemoveChild(c); c.QueueFree(); } Page = page; Visible = page != ""; if (Hud != null) Hud.Visible = page == ""; QueueRedraw(); if (page == "") return; var W = GetViewportRect().Size; var scroll = new ScrollContainer { Position = new(64 * U, 0), Size = new(480 * U, W.Y), HorizontalScrollMode = ScrollContainer.ScrollMode.Disabled }; AddChild(scroll); var fill = new MarginContainer { SizeFlagsVertical = SizeFlags.ExpandFill }; fill.AddThemeConstantOverride("margin_top", (int)(40 * U)); fill.AddThemeConstantOverride("margin_bottom", (int)(40 * U)); scroll.AddChild(fill); list = new VBoxContainer { Alignment = BoxContainer.AlignmentMode.Center }; fill.AddChild(list);
        void Head(string s, int size = 76) => Text(s, size, null, Type.Big); void Gap(float h = 10) => list.AddChild(new Control { CustomMinimumSize = new(0, h * U) }); var Me = Play!; string who = Prefs.Name == "" ? "No name yet" : Prefs.Name;
        switch (page)
        {
            case "loading": break;
            case "title":
                Head("HOBNAIL", 150); Text("A small dwarf, a heavy truck, and machines as tall as mountains.", 23, Type.Dim); Gap();
                if (Game.Play.HasSave) { Do("Go on", () => Go(true), true); Do("Host a game", () => Show_("host")); Do("Join a game", () => Show_("join")); Do("New world", () => Show_("sure")); } else { Do("Play alone", () => Go(false), true); Do("Host a game", () => Show_("host")); Do("Join a game", () => Show_("join")); }
                Do($"Your dwarf: {who}", () => Show_("you")); Do("Settings", () => { back = "title"; Show_("settings"); }); Do("Quit", () => GetTree().Quit()); break;
            case "sure": Head("New world?"); Text("The world you have now is replaced: the truck goes back to the start.", 22, Type.Dim); Gap(); Do("Start a new world", () => Go(false), true); Do("Back", () => Show_("title")); break;
            case "host":
                Head("Host a game"); Text($"Up to {Game.Net.Most} of you share one world, one truck and one clock. The world is kept on your computer, and it closes when you do. For one that is always open there is a server: see server.sh.", 22, Type.Dim); Gap(); if (Prefs.Name == "") Line("Your name", "", 18, s => Prefs.Name = Prefs.Clean(s)); Line("Password, if you want one", Prefs.Pass, 60, s => Prefs.Pass = s); Tick("Friends come over the internet", Prefs.Internet, v => { Prefs.Internet = v; Show_("host"); });
                Text(Prefs.Internet ? $"I ask your router to open port {Game.Net.Port} (UDP) while you host. Not every router does it. If yours does not, open the port yourself, or use a network such as Tailscale." : "For friends in the same house or on the same network.", 20, Type.Dim); Gap(); Do(Game.Play.HasSave ? "Host my world" : "Host a new world", () => HostNow(Game.Play.HasSave), true); Do("Back", () => { Prefs.Save(); Show_("title"); }); break;
            case "join": Head("Join a game"); Text("The address of the server, or of the one who hosts: they see it on their pause page (Esc).", 22, Type.Dim); Gap(); if (Prefs.Name == "") Line("Your name", "", 18, s => Prefs.Name = Prefs.Clean(s)); Line("Address, like 192.168.1.20", Prefs.Address, 80, s => Prefs.Address = s.Trim(), JoinNow); Line("Password, if it has one", Prefs.Pass, 60, s => Prefs.Pass = s, JoinNow); Do("Join", JoinNow, true); Do("Back", () => { Prefs.Save(); Show_("title"); }); break;
            case "wait": Head("Joining"); Text($"Looking for {Prefs.Address}", 22, Type.Dim); Gap(); Do("Stop", () => { Net!.Close(); Show_("join"); }); break;
            case "you": Head("Your dwarf"); Text("Name", 21, Type.Dim); Line("What the others call you", Prefs.Name, 18, s => Prefs.Name = Prefs.Clean(s)); Text("Suit", 21, Type.Dim); for (var i = 0; i < Figure.Suits.Length; i++) { var id = Figure.Suits[i]; Do(Figure.Names[i], () => { Prefs.Suit = id; Prefs.Save(); Show_("you"); }, id == Prefs.Suit); } Gap(); Do("Back", () => { Prefs.Save(); Show_("title"); }); break;
            case "settings":
                Head("Settings"); Slide("Sound", 0, 1, Prefs.Loud, v => { Prefs.Loud = v; Sound.Loud(v); }, Percent); Slide("Mouse", 0.2, 3, Prefs.Mouse, v => Prefs.Mouse = v, Percent); Slide("Sharpness", 0.4, 1, Prefs.Sharp, v => { Prefs.Sharp = v; Main.Apply(this, Stage); }, Percent);
                Tick("Shadows", Prefs.Shadows, v => { Prefs.Shadows = v; Main.Apply(this, Stage); }); Tick("Ink lines", Prefs.Lines, v => { Prefs.Lines = v; Main.Apply(this, Stage); }); Tick("The ground shakes", Prefs.Shake, v => Prefs.Shake = v); Tick("Full screen", Prefs.Full, v => { Prefs.Full = v; Main.Apply(this, Stage); }); Gap(); Do("Back", () => { Prefs.Save(); Show_(back); }, true); break;
            case "pause":
                Head(Net!.State == Game.Net.Is.Alone ? "Paused" : "Hobnail"); if (Net.State == Game.Net.Is.Hosts) Text(Addresses(), 21, Type.Dim); if (Net.State != Game.Net.Is.Alone) Text($"The world goes on while this is open. Here now: {string.Join(", ", Net.Crew.Select(c => c.Name))}", 21, Type.Dim); Gap();
                Do("Go on", Shut, true); Do("Map", () => Show_("map")); Do("Go to the truck", () => { Shut(); Me.GoTruck(); }); foreach (var o in Me.Others.Values.ToArray()) Do($"Go to {o.Who.Name}", () => { Shut(); Me.GoFriend(o.Who.Id); }); Do("Settings", () => { back = "pause"; Show_("settings"); }); Do(Net.State == Game.Net.Is.Hosts ? "Stop hosting" : "Main menu", () => { Me.Stop(); Main.Door.Shut(); Show_("title"); }); break;
            case "map": scroll.Size = new(300 * U, W.Y); Head("Map", 64); foreach (var l in list.GetChildren().OfType<Label>()) l.CustomMinimumSize = new(230 * U, 0); { var l = Text("Click a town, a giant, a friend or the truck to go there.", 21, Type.Dim); l.CustomMinimumSize = new(230 * U, 0); } Gap(); { var b = Do("Back", Shut, true); b.CustomMinimumSize = new(230 * U, 0); } break;
            case "word": Head("Hobnail"); Text(word, 25); Gap(); Do("All right", () => Show_(back), true); break;
        }
    }
    string Addresses() { var mine = IP.GetLocalAddresses().Where(a => a.Contains('.') && !a.StartsWith("127.") && !a.StartsWith("169.254.") && !a.StartsWith("172.17.")).Take(3).ToArray(); var s = mine.Length > 0 ? $"Friends in the same network join {string.Join(" or ", mine)}" : "This computer has no network"; if (Prefs.Internet) s += $"\n{Main.Door.Says}"; return s; }
    void Go(bool saved) { Show_(""); Play!.Start(saved); }
    void HostNow(bool saved) { Prefs.Save(); var e = Net!.Host(password: Prefs.Pass); if (e != "") { Say(e, "host"); return; } if (Prefs.Internet) Main.Door.Open(Game.Net.Port); Go(saved); }
    void JoinNow() { Prefs.Save(); var e = Net!.Join(Prefs.Address); if (e != "") { Say(e, "join"); return; } Show_("wait"); }
    /** Back into the game. */
    public void Shut() { Show_(""); Play!.Paused = false; Play.Grip(true); }
    public void Open(string page) { if (Play!.Mode == Play.Do.Title) return; Play.Paused = true; Play.Grip(false); Show_(page); }

    public override void _Input(InputEvent e)
    {
        if (Page == "" || e is not InputEventKey { Pressed: true, Echo: false } k) return; if (k.PhysicalKeycode == Key.Escape) { GetViewport().SetInputAsHandled(); if (Page is "pause" or "map") Shut(); else if (Page is "host" or "join" or "you" or "sure") Show_("title"); else if (Page == "settings" || Page == "word") Show_(back); } else if (Page == "map" && k.PhysicalKeycode is Key.M or Key.Tab) { GetViewport().SetInputAsHandled(); Shut(); }
    }

    // ------------------------------------------------------------ what is painted behind them
    Rect2 Sheet() { var W = Size; var s = Math.Min(W.Y - 40 * U, W.X - 340 * U); return new(new Vector2(310 * U + (W.X - 330 * U - s) / 2, (W.Y - s) / 2), new(s, s)); }
    record struct Mark(Vector2 At, string Name, Color C, float R, Action Go, bool Below = false); readonly List<Mark> marks = new();
    void MapMarks()
    {
        marks.Clear(); var r = Sheet(); var p = Play!; Vector2 P(double x, double z) => r.Position + Chart.Spot(x, z) * r.Size; foreach (var t in Land.Towns) marks.Add(new(P(t.X, t.Z), t.Name, Type.Bone, 6, () => p.GoTown(t))); foreach (var g in Stage!.World.Giants) marks.Add(new(P(g.X, g.Z), g.W.Name, new("#f0c050"), 6, () => p.GoGiant(g))); var c = Stage.World.TruckBody; marks.Add(new(P(c.X, c.Z), "The truck", Type.Hot, 7, p.GoTruck, true)); foreach (var o in p.Others.Values) if (o.Seen) marks.Add(new(P(o.P.X, o.P.Z), o.Who.Name, Type.Air, 7, () => p.GoFriend(o.Who.Id)));
    }
    int Under(Vector2 at) { int b = -1; var d = 20 * U; for (var i = 0; i < marks.Count; i++) { var q = marks[i].At.DistanceTo(at); if (q < d) { d = q; b = i; } } return b; }
    public override void _GuiInput(InputEvent e) { if (Page == "map" && e is InputEventMouseButton { Pressed: true, ButtonIndex: MouseButton.Left } m) { var i = Under(m.Position); if (i >= 0) { var go = marks[i].Go; Shut(); go(); } } }
    public override void _Draw()
    {
        var W = Size; if (Page == "") return; if (Page == "loading") { DrawRect(new(Vector2.Zero, W), Type.Ink); DrawString(Type.Big, new(64 * U, W.Y - 150 * U), "HOBNAIL", fontSize: (int)(170 * U), modulate: Type.Bone); DrawString(Type.Bold, new(68 * U, W.Y - 104 * U), Doing, fontSize: (int)(26 * U), modulate: Type.Dim); DrawRect(new(68 * U, W.Y - 78 * U, W.X - 136 * U, 6 * U), Type.Steel); DrawRect(new(68 * U, W.Y - 78 * U, (W.X - 136 * U) * (float)Done, 6 * U), Type.Hot); return; }
        if (Page == "map")
        {
            DrawRect(new(Vector2.Zero, W), Type.Ink); var r = Sheet(); DrawTextureRect(Chart.Of(), r, false); MapMarks(); var over = Under(GetLocalMousePosition()); var names = Land.World.GetProperty("names"); var spots = Land.World.GetProperty("labels"); for (var i = 0; i < names.GetArrayLength(); i++) { var s = names[i].GetString()!.ToUpperInvariant(); var size = (int)(24 * U); var at = r.Position + Chart.Spot(spots[i][0].GetDouble(), spots[i][1].GetDouble()) * r.Size - new Vector2(Type.Bold.GetStringSize(s, fontSize: size).X / 2, 0); DrawString(Type.Bold, at, s, fontSize: size, modulate: new(0.08f, 0.09f, 0.11f, 0.62f)); }
            for (var i = 0; i < marks.Count; i++) { var m = marks[i]; var big = i == over ? 1.5f : 1; DrawCircle(m.At, (m.R + 2.5f) * U * big, Type.Ink); DrawCircle(m.At, m.R * U * big, m.C); var size = (int)((i == over ? 24 : 19) * U); var w = Type.Bold.GetStringSize(m.Name, fontSize: size).X; var at = m.At + new Vector2(-w / 2, (m.Below ? 30 : -14) * U); at.X = Math.Clamp(at.X, r.Position.X + 4, r.End.X - w - 4); DrawStringOutline(Type.Bold, at, m.Name, fontSize: size, size: (int)(6 * U), modulate: Type.Ink with { A = 0.85f }); DrawString(Type.Bold, at, m.Name, fontSize: size, modulate: m.C.Lerp(Type.Bone, 0.35f)); }
            { var p = Play!; var e = p.Mode == Play.Do.Fly ? p.Eye : p.Me.P; var at = r.Position + Chart.Spot(e.X, e.Z) * r.Size; var f = new Vector2((float)Math.Sin(p.Yaw), (float)Math.Cos(p.Yaw)); var s = f.Orthogonal(); DrawColoredPolygon([at + f * 19 * U, at - f * 11 * U + s * 11 * U, at - f * 11 * U - s * 11 * U], Type.Ink); DrawColoredPolygon([at + f * 14 * U, at - f * 7 * U + s * 7.5f * U, at - f * 7 * U - s * 7.5f * U], Colors.White); } return;
        }
        // darker where the words are, and the giants go on walking beside them
        DrawPolygon([new(0, 0), new(W.X * 0.36f, 0), new(W.X * 0.36f, W.Y), new(0, W.Y)], [Type.Ink with { A = 0.93f }, Type.Ink with { A = 0.86f }, Type.Ink with { A = 0.86f }, Type.Ink with { A = 0.93f }]); DrawPolygon([new(W.X * 0.36f, 0), new(W.X * 0.62f, 0), new(W.X * 0.62f, W.Y), new(W.X * 0.36f, W.Y)], [Type.Ink with { A = 0.86f }, Type.Ink with { A = 0 }, Type.Ink with { A = 0 }, Type.Ink with { A = 0.86f }]);
    }
}
