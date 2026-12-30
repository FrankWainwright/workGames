// What the player has chosen, kept between games in user://settings.cfg.
using System;
using Godot;

namespace Hobnail.Game;

public static class Prefs
{
    public static string Name = "", Suit = "visor", Address = "", Pass = ""; public static double Loud = 0.8, Mouse = 1, Sharp = 1; public static bool Shake = true, Shadows = true, Lines = true, Full = false, Internet = false; public static int Cam = 3;
    const string File = "user://settings.cfg";
    public static void Load()
    {
        var c = new ConfigFile(); c.Load(File); T G<[MustBeVariant] T>(string k, T or) { var v = c.GetValue("player", k, Variant.From(or)); try { return v.As<T>(); } catch (Exception) { return or; } }
        Name = Clean(G("name", "")); Suit = G("suit", Suit); if (Array.IndexOf(Figure.Suits, Suit) < 0) Suit = Figure.Suits[0]; Address = G("address", ""); Pass = G("pass", ""); Loud = Math.Clamp(G("loud", Loud), 0, 1); Mouse = Math.Clamp(G("mouse", Mouse), 0.2, 4); Sharp = Math.Clamp(G("sharp", Sharp), 0.4, 1); Shake = G("shake", Shake); Shadows = G("shadows", Shadows); Lines = G("lines", Lines); Full = G("full", Full); Cam = Math.Clamp(G("cam", Cam), 0, 3); Internet = G("internet", Internet);
    }
    public static void Save()
    {
        var c = new ConfigFile(); foreach (var (k, v) in new (string, Variant)[] { ("name", Name), ("suit", Suit), ("address", Address), ("pass", Pass), ("loud", Loud), ("mouse", Mouse), ("sharp", Sharp), ("shake", Shake), ("shadows", Shadows), ("lines", Lines), ("full", Full), ("cam", Cam), ("internet", Internet) }) c.SetValue("player", k, v); c.Save(File);
    }
    /** A name as others may see it: one line, not too long. It comes from outside, so it is cleaned on every side. */
    public static string Clean(string? s) { var o = new System.Text.StringBuilder(); foreach (var ch in s ?? "") if (!char.IsControl(ch) && !char.IsSurrogate(ch) && char.GetUnicodeCategory(ch) != System.Globalization.UnicodeCategory.Format && o.Length < 18) o.Append(ch); return o.ToString().Trim(); }
}
