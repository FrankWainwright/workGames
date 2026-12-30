// What one hears. sound.Play("door") for something that happens once, and Air(), Engine() and Home() every frame for what goes on all the
// time. A giant's step comes as late as sound takes to get here (340 m a second): the foot is down, and then you hear it.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Godot;
using static Hobnail.Rules.Maths;

namespace Hobnail.Game;

public partial class Sound : Node
{
    static readonly Dictionary<string, (double Loud, bool Room, Func<Tape> Make)> Once = Recipes(); static readonly Dictionary<string, (double Loud, bool Room, Func<Tape> Make)> Always = new()
    {
        ["wind"] = (0.5, false, () => Tape.Loop(9, Tape.Kind.Band, 420, 0.7, 1, 0.35)), ["low"] = (0.5, false, () => Tape.Loop(6, Tape.Kind.Low, 90, 0.5, 1)), ["jet"] = (0.5, false, () => Tape.Loop(2, Tape.Kind.Band, 1300, 0.8, 1)), ["hum"] = (0.4, false, Hum),
        ["idle"] = (0.6, true, () => Tape.Diesel(false)), ["pull"] = (0.6, true, () => Tape.Diesel(true)), ["fire"] = (0.4, true, Crackle), ["boil"] = (0.35, true, () => Tape.Loop(3, Tape.Kind.Band, 420, 1.6, 1)), ["tap"] = (0.35, true, () => Tape.Loop(3, Tape.Kind.Band, 1900, 0.7, 1)), ["wade"] = (0.4, false, () => Tape.Loop(5, Tape.Kind.Band, 700, 0.5, 1, 0.5)),
    };
    static Tape Hum() { var t = new Tape(4); foreach (var f in new[] { 36.0, 36.75, 72.25 }) t.Tone(0, f, f, 400, 0.4, 2, 1e-4); Tape.Filter(t.S, Tape.Kind.Low, _ => 160, 0.7); return t; }
    static Tape Crackle() { var t = Tape.Loop(7, Tape.Kind.Low, 170, 0.6, 0.5); var r = new Random(2); for (var i = 0; i < 60; i++) t.Burst(r.NextDouble() * 6.8, 1800 + r.NextDouble() * 3800, 2 + r.NextDouble() * 5, 0.015 + r.NextDouble() * 0.03, 0.03 + Math.Pow(r.NextDouble(), 4) * 0.5); return t; }
    static Dictionary<string, (double, bool, Func<Tape>)> Recipes()
    {
        var L = new Dictionary<string, (double, bool, Func<Tape>)>(); void W(string n, double loud, double s, Func<Tape, Tape> f) => L[n] = (loud, false, () => f(new Tape(s))); void R(string n, double loud, double s, Func<Tape, Tape> f) => L[n] = (loud, true, () => f(new Tape(s))); Tape Many(Tape t, int n, Action<int> f) { for (var i = 0; i < n; i++) f(i); return t; } var dice = new Random(9); double D() => dice.NextDouble();
        W("step", 0.95, 4, t => t.Tone(0, 46, 19, 2.6, 1, up: 0.02).Burst(0, 130, 0.5, 2.8, 1.2, Tape.Kind.Low).Burst(0.05, 700, 0.5, 1.2, 0.3)); W("tread", 0.7, 1.6, t => t.Tone(0, 64, 26, 0.9, 0.8, up: 0.015).Burst(0, 170, 0.5, 1.2, 1, Tape.Kind.Low).Burst(0.02, 900, 0.6, 0.5, 0.3));
        W("snow", 0.3, 0.2, t => t.Burst(0, 900, 0.7, 0.13, 1)); W("ice", 0.24, 0.12, t => t.Burst(0, 2600, 2, 0.07, 1)); W("earth", 0.3, 0.2, t => t.Burst(0, 420, 0.8, 0.12, 1)); W("stone", 0.3, 0.12, t => t.Burst(0, 760, 1.6, 0.07, 1).Burst(0, 2300, 3, 0.04, 0.3)); W("iron", 0.34, 0.26, t => t.Burst(0, 1900, 5, 0.09, 0.7).Burst(0, 520, 7, 0.16, 1)); W("water", 0.34, 0.45, t => t.Burst(0, 700, 0.6, 0.34, 1).Burst(0.06, 1700, 1.2, 0.2, 0.4)); R("wood", 0.36, 0.2, t => t.Tone(0, 130, 70, 0.09, 0.6).Burst(0, 520, 1.4, 0.06, 0.5));
        W("line", 0.5, 0.7, t => t.Burst(0, 3000, 1, 0.16, 0.9).Tone(0, 210, 70, 0.18, 0.9).Burst(0.1, 5200, 4, 0.5, 0.14)); W("hit", 0.7, 0.35, t => t.Tone(0, 160, 48, 0.22, 1).Burst(0, 1500, 3, 0.14, 0.5)); R("gear", 0.36, 0.4, t => t.Tone(0, 120, 52, 0.12, 0.9).Burst(0, 900, 3, 0.06, 0.4).Burst(0.05, 2600, 0.8, 0.22, 0.2)); R("brakes", 0.34, 0.7, t => t.Burst(0, 3800, 0.6, 0.55, 0.9, Tape.Kind.High).Tone(0, 90, 45, 0.16, 0.7)); R("beep", 0.1, 0.3, t => t.Tone(0, 587, 587, 0.26, 1, 1, 0.02)); W("chime", 0.3, 1.9, t => t.Tone(0, 392, 392, 1.3, 0.9, 1, 0.02).Tone(0.22, 587, 587, 1.3, 0.9, 1, 0.02));
        R("door", 0.5, 1.3, t => t.Creak(0, 34, 0.55, 0.5).Tone(0.95, 130, 55, 0.18, 0.9).Burst(0.95, 900, 2, 0.09, 0.5)); R("drawer", 0.35, 0.4, t => t.Swish(0, 500, 900, 0.22, 0.6).Tone(0.2, 180, 80, 0.09, 0.8)); R("latch", 0.3, 0.4, t => t.Burst(0, 2400, 5, 0.04, 0.8).Creak(0.05, 60, 0.25, 0.3)); R("stove", 0.36, 0.7, t => t.Creak(0, 90, 0.3, 0.3).Burst(0.3, 1500, 7, 0.22, 0.9).Tone(0.3, 420, 380, 0.3, 0.2)); R("log", 0.45, 1.1, t => { t.Tone(0, 150, 62, 0.14, 1).Burst(0, 700, 1.5, 0.12, 0.8); return Many(t, 9, _ => t.Burst(0.1 + D() * 0.8, 2600 + D() * 2600, 3, 0.03, 0.15 + D() * 0.3)); });
        R("curtain", 0.3, 0.6, t => { t.Swish(0, 1500, 3200, 0.5, 0.9); return Many(t, 6, i => t.Burst(i * 0.07, 5200, 9, 0.05, 0.2)); }); R("switch", 0.24, 0.1, t => t.Burst(0, 3200, 6, 0.03, 0.9).Burst(0.035, 2100, 6, 0.03, 0.5)); R("kettle", 0.24, 0.5, t => t.Burst(0, 1700, 9, 0.35, 0.8).Tone(0, 520, 500, 0.3, 0.3)); R("boil!", 0.12, 2, t => t.Tone(0, 900, 1650, 1.8, 1, up: 0.5)); R("pour", 0.3, 1.5, t => t.Swish(0, 700, 1900, 1.4, 1)); R("sip", 0.22, 1.4, t => t.Swish(0, 1300, 2300, 0.28, 0.9).Tone(0.45, 300, 170, 0.12, 0.5).Burst(1.1, 2600, 9, 0.12, 0.4)); R("seat", 0.3, 0.4, t => t.Swish(0, 340, 180, 0.3, 1).Creak(0.08, 48, 0.2, 0.2)); R("crank", 0.3, 3, t => Many(t, 16, i => t.Burst(i * 0.18, 1700 + i % 2 * 500, 7, 0.04, 0.8)));
        return L;
    }

    readonly Dictionary<string, AudioStreamWav> tapes = new(); readonly Dictionary<string, AudioStreamPlayer> loops = new(); readonly List<AudioStreamPlayer> free = new(); readonly List<(double At, string Name, double Loud, double Pitch)> due = new(); Task<Dictionary<string, (byte[], bool, int)>>? work; AudioEffectLowPassFilter wall = null!; double t; readonly Random dice = new();
    public bool Made => work == null;

    public override void _Ready()
    {
        Name = "Sound"; AudioServer.AddBus(1); AudioServer.SetBusName(1, "World"); wall = new AudioEffectLowPassFilter { CutoffHz = 20500, Resonance = 0.4f }; AudioServer.AddBusEffect(1, wall); AudioServer.AddBusEffect(1, new AudioEffectReverb { RoomSize = 0.9f, Damping = 0.6f, Wet = 0.16f, Dry = 1, PredelayMsec = 90, Hipass = 0.1f }); AudioServer.AddBusEffect(0, new AudioEffectHardLimiter { CeilingDb = -0.5f });
        work = Task.Run(() => Once.Select(q => (q, false)).Concat(Always.Select(q => (q, true))).AsParallel().Select(p => { var (q, on) = p; var t = q.Value.Make(); return (q.Key, V: (t.Bytes(0.9), on, t.S.Length)); }).ToDictionary(p => p.Key, p => p.V)); Loud(Prefs.Loud);
    }
    public static void Loud(double v) => AudioServer.SetBusVolumeDb(0, v <= 0.01 ? -80 : (float)(20 * Math.Log10(v)));
    void Fill()
    {
        foreach (var (k, (b, on, n)) in work!.Result) { tapes[k] = new AudioStreamWav { Data = b, Format = AudioStreamWav.FormatEnum.Format16Bits, MixRate = Tape.Rate, LoopMode = on ? AudioStreamWav.LoopModeEnum.Forward : AudioStreamWav.LoopModeEnum.Disabled, LoopEnd = n }; if (!on) continue; var p = new AudioStreamPlayer { Stream = tapes[k], Bus = Always[k].Room ? "Master" : "World", VolumeDb = -80 }; AddChild(p); loops[k] = p; }
        for (var i = 0; i < 20; i++) { var p = new AudioStreamPlayer(); AddChild(p); free.Add(p); } work = null;
    }
    public override void _Process(double dt)
    {
        if (work != null) { if (work.IsCompleted) Fill(); return; } t += dt; for (var i = due.Count - 1; i >= 0; i--) if (due[i].At <= t) { var q = due[i]; due.RemoveAt(i); Now(q.Name, q.Loud, q.Pitch); }
    }
    void Now(string name, double loud, double pitch) { if (loud < 0.004 || !tapes.TryGetValue(name, out var s)) return; var p = free.Find(q => !q.Playing); if (p == null) return; p.Stream = s; p.Bus = Once[name].Room ? "Master" : "World"; p.VolumeDb = Db(loud * Once[name].Loud); p.PitchScale = (float)pitch; p.Play(); }
    static float Db(double v) => v < 1e-4 ? -80 : (float)Math.Max(-80, 20 * Math.Log10(v));
    /** metres: how far away. */
    public void Play(string name, double loud = 1, double metres = 0, double pitch = 0) { if (work != null) return; if (pitch == 0) pitch = 0.94 + dice.NextDouble() * 0.12; if (metres > 1) loud /= 1 + metres / 12; if (metres > 20) due.Add((t + metres / 340, name, loud, pitch)); else Now(name, loud, pitch); }
    /** A giant's foot. big: how many metres of it touch the ground. */
    public void Foot(double metres, double big) { var near = 1 / (1 + metres / (60 + big * 6)); var l = Math.Min(1, big / 40); var loud = Math.Min(1, near * (0.35 + l)); if (loud < 0.01) return; due.Add((t + metres / 340, l > 0.3 ? "step" : "tread", loud, 1.25 - 0.45 * l)); }

    void Set(string k, double loud, double pitch, double dt) { if (!loops.TryGetValue(k, out var p)) return; if (loud < 0.002 && p.VolumeDb < -55) { if (p.Playing) p.Stop(); p.VolumeDb = -80; return; } if (!p.Playing) p.Play((float)(dice.NextDouble() * 1.5)); var now = p.VolumeDb <= -79 ? 0 : Math.Pow(10, p.VolumeDb / 20); now += (loud * Always[k].Loud - now) * Follow(dt, 9); p.VolumeDb = Db(now); p.PitchScale = (float)Within(pitch, 0.1, 4); }
    /** wind, wet: 0 to 1; height: how high up, 0 to 1; hum: a giant's engines near by; shut: how much walls keep out, 0 to 1. */
    public void Air(double dt, double wind, double height, double hum, double jet, double wade, double shut) { if (work != null) return; Set("wind", 0.12 + 0.6 * wind + 0.35 * height, 0.75 + 0.5 * wind + 0.3 * height, dt); Set("low", 0.25 + 0.3 * hum, 1, dt); Set("hum", hum * 0.6, 1, dt); Set("jet", jet, 1, dt); Set("wade", wade, 1, dt); var to = 20500 * Math.Pow(0.045, shut); wall.CutoffHz += (float)((to - wall.CutoffHz) * Follow(dt, 6)); }
    /** The truck: loud 0 when it is off or far away. */
    public void Engine(double dt, double rpm, double load, double loud) { if (work != null) return; var k = Within((rpm - 500) / 1600, 0, 1); Set("idle", loud * (0.5 + 0.2 * k) * (1 - 0.6 * load), rpm / 600, dt); Set("pull", loud * (0.12 + 0.75 * load) * (0.6 + 0.4 * k), rpm / 600, dt); }
    /** near: how much of the room he hears, 0 to 1. */
    public void Home(double dt, double near, double fire, double kettle, bool water) { if (work != null) return; Set("fire", near * fire, 1, dt); Set("boil", near * (kettle > 0.35 ? (kettle - 0.35) * 1.4 : 0), 1, dt); Set("tap", water ? near : 0, 1, dt); }
    public void Hush() { foreach (var p in loops.Values) { p.Stop(); p.VolumeDb = -80; } }
}
