// What the copies of the game tell each other. One of them hosts and decides; the others joined.
//
//   the clock     the host's. Giants, water and everything else that goes by itself follows from it, so nothing is ever sent about them
//   dwarves       each copy moves its own and tells the others 20 times a second: what he stands on and where on it, never where in the
//                 world. So nobody slides about on the back of a giant or in the truck, however late the news comes
//   the truck     whoever sits at the wheel drives it, on his own copy, and tells the others. With nobody at the wheel it stays where it is.
//                 The host hands out the wheel, so there is never more than one driver
//   the room      one state for all. Whoever uses something asks the host, and the host tells everybody how it is now
//
// Nothing here knows how the numbers travel: that is game/Net.cs. Later<T> keeps what came in and shows it a moment late, so that it can be
// shown between two pieces of news instead of jumping from one to the next.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using static Hobnail.Rules.Maths;

namespace Hobnail.Rules;

[Flags] public enum Does : byte { Nothing = 0, Burns = 1, Drives = 2, Hooked = 4, Sips = 8, Waves = 16, Flies = 32 }

/** One dwarf, as the others see him. Who: number in World.Bodies, or -1 for the ground. At: in the metres of the bone; in the room, in those of the truck. */
public record struct Dwarf(double T, Mode Mode, short Who, short Bone, V3 At, double Yaw, double Pace, double Gone, double Climbed, sbyte Perch, Does Does, double Look, double Nod, short HookWho, short HookBone, V3 HookAt)
{
    public static readonly string[] Perches = Room.Perches.Keys.ToArray();
    public static Dwarf Of(World w, Walker d, double yaw, double nod, bool drives, double t)
    {
        var P = d.P; short who = -1, bone = 0; V3 at = P; var turn = d.Yaw; if (drives) { who = 0; at = V3.Zero; turn = 0; } else if (d.Room != null) { who = 0; at = d.Perch != null ? w.TruckBody.Local(P) : d.Q; turn = Wrap(d.Yaw - w.TruckBody.Yaw); }
        else { var b = d.On?.Who ?? null; var i = d.On?.Bone ?? 0; if (d.Mode == Mode.Hang && d.Hook != null) { b = d.Hook.Who; i = d.Hook.Bone; } if (b != null) { var h = Walker.Keep(P, b, i); who = (short)w.Bodies.IndexOf(b); bone = (short)i; at = h.At; turn = Wrap(d.Yaw - h.Yaw); } }
        var hook = d.Mode is Mode.Line or Mode.Hang ? d.Hook : null; return new(t, d.Mode, who, bone, at, turn, d.Pace, d.Gone, d.Climbed, (sbyte)(d.Perch != null ? Array.IndexOf(Perches, d.Perch) : -1), (d.Burn && d.Mode == Mode.Fall ? Does.Burns : 0) | (drives ? Does.Drives : 0) | (hook != null ? Does.Hooked : 0), Wrap(yaw - d.Yaw), nod, (short)(hook?.Who != null ? w.Bodies.IndexOf(hook.Who) : -1), (short)(hook?.Bone ?? 0), hook?.At ?? V3.Zero);
    }
    /** Where that is in the world now, and which way he faces. */
    public readonly (V3 P, double Yaw) In(World w)
    {
        if (Who < 0 || Who >= w.Bodies.Count) return (At, Yaw); var b = w.Bodies[Who]; if (Mode == Mode.Room || (Does & Does.Drives) != 0) return (b.World(At), Wrap(b.Yaw + Yaw)); var i = Math.Min(Bone, b.Model.Bones.Length - 1); return (b.World(At, i), Wrap(Walker.Facing(b, i) + Yaw));
    }
    public readonly V3? Hook(World w) => (Does & Does.Hooked) == 0 ? null : HookWho < 0 || HookWho >= w.Bodies.Count ? HookAt : w.Bodies[HookWho].World(HookAt, Math.Min(HookBone, w.Bodies[HookWho].Model.Bones.Length - 1));

    public readonly byte[] Pack()
    {
        using var m = new MemoryStream(); using var b = new BinaryWriter(m); void V(V3 v) { b.Write((float)v.X); b.Write((float)v.Y); b.Write((float)v.Z); } b.Write(T); b.Write((byte)Mode); b.Write(Who); b.Write(Bone); V(At); b.Write((float)Yaw); b.Write((float)Pace); b.Write((float)Gone); b.Write((float)Climbed); b.Write(Perch); b.Write((byte)Does); b.Write((float)Look); b.Write((float)Nod); if ((Does & Does.Hooked) != 0) { b.Write(HookWho); b.Write(HookBone); V(HookAt); } b.Flush(); return m.ToArray();
    }
    /** Nothing when it is not one: it came from outside, so nothing in it is taken on trust. */
    public static Dwarf? Open(byte[] s)
    {
        try
        {
            using var b = new BinaryReader(new MemoryStream(s)); V3 V() => new(b.ReadSingle(), b.ReadSingle(), b.ReadSingle()); var d = new Dwarf { T = b.ReadDouble(), Mode = (Mode)b.ReadByte(), Who = b.ReadInt16(), Bone = b.ReadInt16(), At = V(), Yaw = b.ReadSingle(), Pace = b.ReadSingle(), Gone = b.ReadSingle(), Climbed = b.ReadSingle(), Perch = b.ReadSByte(), Does = (Does)b.ReadByte(), Look = b.ReadSingle(), Nod = b.ReadSingle() };
            if ((d.Does & Does.Hooked) != 0) { d.HookWho = b.ReadInt16(); d.HookBone = b.ReadInt16(); d.HookAt = V(); } double[] all = [d.T, d.Yaw, d.Pace, d.Gone, d.Climbed, d.Look, d.Nod];
            return !all.All(double.IsFinite) || !d.At.Sane || !d.HookAt.Sane || d.Mode > Mode.Room || d.Who < -1 || d.Bone < 0 || d.HookBone < 0 || d.HookWho < -1 || d.Perch >= Perches.Length || d.Perch < -1 ? null : d;
        }
        catch (EndOfStreamException) { return null; }
    }
}

/** News with a time on it, shown a little late. */
public sealed class Later<T>(double late = 0.12) where T : notnull
{
    readonly List<(double T, T V)> kept = new(); public double Late = late; public bool Any => kept.Count > 0; public double Last => kept.Count > 0 ? kept[^1].T : double.NegativeInfinity;
    /** News may come twice, or in the wrong order. */
    public void Add(double t, T v) { if (kept.Count > 0 && t <= kept[^1].T) return; kept.Add((t, v)); if (kept.Count > 40) kept.RemoveAt(0); }
    public void Clear() => kept.Clear();
    /** The two pieces of news round the time to show, and how far it is from one to the other. */
    public (T A, T B, double K)? At(double now) { if (kept.Count == 0) return null; var t = now - Late; while (kept.Count > 2 && kept[1].T <= t) kept.RemoveAt(0); if (kept.Count == 1) return (kept[0].V, kept[0].V, 1); var (a, b) = (kept[0], kept[1]); return (a.V, b.V, Within((t - a.T) / (b.T - a.T), 0, 1)); }
}

/** What time it is for the host, as well as one can know it: the answer that took the least time to come back counts most. */
public sealed class Clock
{
    readonly List<(double Trip, double Off)> asked = new(); double off; bool set; public double Trip { get; private set; }
    /** sent, back: by this copy's own clock. theirs: what the host said. */
    public void Hear(double sent, double back, double theirs) { asked.Add((back - sent, theirs + (back - sent) / 2 - back)); if (asked.Count > 8) asked.RemoveAt(0); var best = asked.MinBy(a => a.Trip); Trip = best.Trip; if (!set) { off = best.Off; set = true; } }
    public bool Set => set;
    /** Never jumps by a little: it is pulled along so slowly that nobody sees it. */
    public double Now(double mine, double dt) { if (asked.Count > 0) { var to = asked.MinBy(a => a.Trip).Off; off = Math.Abs(to - off) > 1 ? to : off + Within(to - off, -dt * 0.05, dt * 0.05); } return mine + off; }
}
