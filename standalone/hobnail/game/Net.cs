// How the copies of the game talk to each other. One hosts, a player or a server without one (game/Serve.cs), and the others join; eight in all. Who decides what is at the top of rules/Post.cs.
//
//   net.Host() / net.Join(address)      opens the line; net.Close() shuts it. Each gives words when something is wrong, and "" when not
//   net.Id, net.Driver, net.Crew        who I am, who is at the wheel (0: nobody), and everybody who plays, me included
//   net.Use(id), net.Grab(), net.Give() ask the host for something in the truck, for the wheel, and give the wheel back
//   net.Here(dwarf), net.Rolls(t, s)    where I am, and where the truck is while I drive it: 20 times a second, and it does not matter if one is lost
//
// What comes in is checked before it is used: it may come from an older copy, or from somebody who means no good. Nothing that comes in
// can name a file, a scene or a piece of code; it is numbers and short words only.
using System;
using System.Collections.Generic;
using System.Linq;
using Godot;
using Hobnail.Rules;

namespace Hobnail.Game;

public sealed record Friend(int Id, string Name, string Suit);

public partial class Net : Node
{
    public const int Port = 24555, Most = 8; public const string Version = "hobnail 0.2";
    public enum Is { Alone, Hosts, Joined }
    public Is State { get; private set; } = Is.Alone; public int Driver; public readonly List<Friend> Crew = new(); public int Id => State == Is.Alone ? 1 : id; int id = 1; public bool Decides => State != Is.Joined;
    /** What the game does with the news. The names say what has come in. */
    public Action<int, Dwarf> Moved = (_, _) => { }; public Action<int, double, double[]> Rolled = (_, _, _) => { }; public Action<double[], string[]> Room = (_, _) => { }; public Action<double, double[], double[]> Welcome = (_, _, _) => { }; public Action<double[]> Wheel = _ => { }; public Action CrewIs = () => { }; public Action<string> Lost = _ => { }, Word = _ => { }; public Action<double, double> Told = (_, _) => { };
    /** What the host needs from the game to answer. */
    public Func<double> Now = () => 0; public Func<double[]> Truck = () => [], RoomNow = () => []; public Func<string, (string Said, string[] Heard)> Used = _ => ("", []); public Action<double[]> Left = _ => { };
    ulong asked; int asks; double hello; ENetMultiplayerPeer? line; readonly Dictionary<int, double> going = new(); /** Godot's own, because .NET's needs OpenSSL on the computer. */ readonly Crypto crypto = new(); string pass = ""; bool served; readonly Dictionary<int, byte[]> salts = new(); readonly Dictionary<string, (int Times, double Until)> wrong = new(); bool Heard => State != Is.Alone && (State == Is.Joined || Crew.Count > (served ? 0 : 1));

    public override void _Ready()
    {
        Name = "Net"; Multiplayer.PeerDisconnected += Gone; Multiplayer.ConnectedToServer += () => id = Multiplayer.GetUniqueId();
        // whoever has gone without a word is given up after fifteen seconds at most. Guests hear of each other too, but only the host is on their line
        Multiplayer.PeerConnected += who => { if (line != null && (State == Is.Hosts || who == 1)) line.GetPeer((int)who)?.SetTimeout(32, 5000, Main.Args.ContainsKey("patient") ? 120000 : 15000); if (State == Is.Hosts) Meet((int)who); };
        Multiplayer.ConnectionFailed += () => Drop("Nobody answers at that address. Is the world open, and is the port let through?"); Multiplayer.ServerDisconnected += () => Drop("The world has been closed");
    }

    /** plays: false for a server, where nobody sits at the computer. */
    public string Host(int port = Port, string password = "", bool plays = true, string bind = "*")
    {
        Close(); line = new ENetMultiplayerPeer(); line.SetBindIP(bind); pass = password; served = !plays; var e = line.CreateServer(port, plays ? Most - 1 : Most, 3); if (e != Error.Ok) { line = null; return e == Error.CantCreate ? $"Port {port} is taken. Is another game being hosted on this computer?" : $"Could not host: {e}"; }
        Multiplayer.MultiplayerPeer = line; State = Is.Hosts; id = 1; Driver = 0; Crew.Clear(); if (plays) Crew.Add(new(1, Prefs.Name, Prefs.Suit)); CrewIs(); return "";
    }
    public string Join(string address)
    {
        Close(); address = address.Trim(); var port = Port; if (address == "") return "Type the address of the one who hosts"; var i = address.LastIndexOf(':'); if (address.StartsWith('[')) { var j = address.IndexOf(']'); if (j < 0) return "That is not an address"; if (j + 1 < address.Length && (address[j + 1] != ':' || !Sound(address[(j + 2)..], out port))) return "That is not a port"; address = address[1..j]; } else if (i > 0 && address.IndexOf(':') == i) { if (!Sound(address[(i + 1)..], out port)) return "That is not a port"; address = address[..i]; }
        static bool Sound(string s, out int p) => int.TryParse(s, out p) && p is > 0 and < 65536;
        line = new ENetMultiplayerPeer(); var e = line.CreateClient(address, port, 3); if (e != Error.Ok) { line = null; return e == Error.CantCreate ? "That address cannot be found" : $"Could not join: {e}"; } Multiplayer.MultiplayerPeer = line; State = Is.Joined; hello = 12; asks = 0; Driver = 0; Crew.Clear(); return "";
    }
    public void Close() { if (line != null) { line.Close(); line = null; Multiplayer.MultiplayerPeer = new OfflineMultiplayerPeer(); } State = Is.Alone; id = 1; Driver = 0; going.Clear(); salts.Clear(); Crew.Clear(); }
    void Drop(string why) { if (State != Is.Joined) return; CallDeferred(MethodName.Shut, why); } // not in the middle of what the line itself is doing
    void Shut(string why) { if (State != Is.Joined) return; Close(); Lost(why); }

    public override void _Process(double dt)
    {
        if (State == Is.Joined)
        {
            if (hello > 0 && (hello -= dt) <= 0) { Drop("Nobody answered"); return; }
            // the time is asked for often at first, and then every few seconds
            if (hello <= 0 && Time.GetTicksMsec() > asked) { asked = Time.GetTicksMsec() + (asks++ < 8 ? 150u : 3000u); RpcId(1, MethodName.Ask, Ticks()); }
        }
        foreach (var k in going.Keys.ToArray()) if ((going[k] -= dt) <= 0) { going.Remove(k); if (Multiplayer.GetPeers().Contains(k)) line?.DisconnectPeer(k); }
    }
    /** This computer's own clock, in seconds. */
    public static double Ticks() => Time.GetTicksUsec() / 1e6;
    bool FromHost => Multiplayer.GetRemoteSenderId() == 1; int From => Multiplayer.GetRemoteSenderId(); bool Known(int who) => Crew.Exists(c => c.Id == who);
    static bool Good(double[] s, int n) => s.Length == n && s.All(v => double.IsFinite(v) && Math.Abs(v) < 1e7);

    // ------------------------------------------------------------ coming and going
    /** Somebody is on the line. He gets a few seconds to say who he is, and a number to mix with the password, which itself never goes over the line. */
    void Meet(int who) { var salt = crypto.GenerateRandomBytes(16); salts[who] = salt; going[who] = 10; RpcId(who, MethodName.Question, Version, salt, pass != ""); }
    [Rpc] void Question(string version, byte[] salt, bool locked)
    {
        if (!FromHost || State != Is.Joined || salt.Length != 16) return; if (version != Version) { Drop($"That world runs {(version.Length > 30 ? "another version" : version)}, and this is {Version}. Both have to be the same"); return; } if (locked && Prefs.Pass == "") { Drop("That world has a password"); return; } RpcId(1, MethodName.Hello, Version, Prefs.Name, Prefs.Suit, Proof(Prefs.Pass, salt));
    }
    byte[] Proof(string password, byte[] salt) => password == "" ? [] : crypto.HmacDigest(HashingContext.HashType.Sha256, System.Text.Encoding.UTF8.GetBytes(password), salt);
    /** After five wrong passwords an address has to wait a minute. */
    string Right(int who, byte[] proof)
    {
        if (pass == "") return ""; var from = line?.GetPeer(who)?.GetRemoteAddress() ?? "?"; var (times, until) = wrong.GetValueOrDefault(from); if (Ticks() < until) return "Too many wrong passwords. Try again in a minute"; if (salts.TryGetValue(who, out var s) && crypto.ConstantTimeCompare(Proof(pass, s), proof)) { wrong.Remove(from); return ""; }
        if (wrong.Count > 1000) wrong.Clear(); wrong[from] = times >= 4 ? (0, Ticks() + 60) : (times + 1, 0); return "That is not the password";
    }
    [Rpc(MultiplayerApi.RpcMode.AnyPeer)] void Hello(string version, string name, string suit, byte[] proof)
    {
        if (State != Is.Hosts) return; var who = From; if (Known(who) || !salts.ContainsKey(who)) return; var why = version != Version ? $"That world runs {Version}" : Right(who, proof); if (why == "" && Crew.Count >= Most) why = "The world is full"; salts.Remove(who); if (why != "") { RpcId(who, MethodName.Sorry, why); going[who] = 1; return; } going.Remove(who);
        name = Prefs.Clean(name); if (name == "") name = $"Dwarf {Crew.Count + 1}"; if (Array.IndexOf(Figure.Suits, suit) < 0) suit = Figure.Suits[0]; Crew.Add(new(who, name, suit)); RpcId(who, MethodName.Come, Now(), Truck(), RoomNow(), Driver); TellCrew(); Word($"{name} has joined");
    }
    [Rpc] void Come(double time, double[] truck, double[] room, int driver) { if (!FromHost || !Good(truck, World.Parts) || !Good(room, RoomNow().Length) || !double.IsFinite(time)) return; hello = 0; asked = 0; Driver = driver; Welcome(time, truck, room); }
    [Rpc] void Sorry(string why) { if (FromHost) Drop(why.Length > 200 ? why[..200] : why); }
    void TellCrew() { Rpc(MethodName.CrewList, Crew.Select(c => c.Id).ToArray(), Crew.Select(c => c.Name).ToArray(), Crew.Select(c => c.Suit).ToArray()); CrewIs(); }
    [Rpc] void CrewList(int[] ids, string[] names, string[] suits) { if (!FromHost || ids.Length > Most || names.Length != ids.Length || suits.Length != ids.Length) return; var old = Crew.ToArray(); Crew.Clear(); for (var i = 0; i < ids.Length; i++) Crew.Add(new(ids[i], Prefs.Clean(names[i]), Array.IndexOf(Figure.Suits, suits[i]) < 0 ? Figure.Suits[0] : suits[i])); foreach (var c in old) if (!Known(c.Id)) Word($"{c.Name} has left"); if (old.Length > 0) foreach (var c in Crew) if (!old.Any(o => o.Id == c.Id)) Word($"{c.Name} has joined"); CrewIs(); }
    void Gone(long who) { if (State != Is.Hosts) return; going.Remove((int)who); salts.Remove((int)who); var c = Crew.Find(q => q.Id == who); if (c == null) return; Crew.Remove(c); Word($"{c.Name} has left"); if (Driver == who) { Left([]); Pass(0); } TellCrew(); }
    [Rpc(MultiplayerApi.RpcMode.AnyPeer)] void Ask(double sent) { if (State == Is.Hosts && Known(From)) RpcId(From, MethodName.Answer, sent, Now()); }
    [Rpc] void Answer(double sent, double theirs) { if (FromHost && double.IsFinite(sent) && double.IsFinite(theirs)) Told(sent, theirs); }

    // ------------------------------------------------------------ the truck: one drives, all see it
    public void Grab() { if (State == Is.Joined) RpcId(1, MethodName.WantsWheel); else if (Driver == 0) Pass(1); else Word($"{NameOf(Driver)} is at the wheel"); }
    public void Give(double[] truck) { if (State == Is.Joined) RpcId(1, MethodName.LeavesWheel, truck); else { Driver = 0; Pass(0); } }
    public string NameOf(int who) => Crew.Find(c => c.Id == who)?.Name ?? "Somebody";
    [Rpc(MultiplayerApi.RpcMode.AnyPeer)] void WantsWheel() { if (State != Is.Hosts || !Known(From)) return; if (Driver == 0) Pass(From); else if (Driver != From) RpcId(From, MethodName.Says, $"{NameOf(Driver)} is at the wheel"); }
    [Rpc(MultiplayerApi.RpcMode.AnyPeer)] void LeavesWheel(double[] truck) { if (State != Is.Hosts || Driver != From) return; Left(Good(truck, World.Parts) ? truck : []); Pass(0); }
    void Pass(int who) { Driver = who; var s = Truck(); if (State == Is.Hosts) Rpc(MethodName.WheelTo, who, s); Wheel(s); }
    [Rpc] void WheelTo(int who, double[] truck) { if (!FromHost || !Good(truck, World.Parts)) return; Driver = who; Wheel(truck); }
    [Rpc] void Says(string s) { if (FromHost) Word(s.Length > 200 ? s[..200] : s); }
    public void Rolls(double t, double[] s) { if (Heard) Rpc(MethodName.RollsTo, t, s.Select(v => (float)v).ToArray()); }
    [Rpc(MultiplayerApi.RpcMode.AnyPeer, TransferMode = MultiplayerPeer.TransferModeEnum.UnreliableOrdered, TransferChannel = 2)] void RollsTo(double t, float[] s) { if (From != Driver || !double.IsFinite(t)) return; var d = s.Select(v => (double)v).ToArray(); if (Good(d, World.Parts)) Rolled(From, t, d); }

    // ------------------------------------------------------------ the dwarves, and the room
    public void Here(Dwarf d) { if (Heard) Rpc(MethodName.HereIs, d.Pack()); }
    [Rpc(MultiplayerApi.RpcMode.AnyPeer, TransferMode = MultiplayerPeer.TransferModeEnum.UnreliableOrdered, TransferChannel = 1)] void HereIs(byte[] s) { if (Known(From) && s.Length < 200 && Dwarf.Open(s) is { } d) Moved(From, d); }
    public void Use(string what) { if (State == Is.Joined) { RpcId(1, MethodName.Uses, what); return; } var (said, heard) = Used(what); if (State == Is.Hosts) Rpc(MethodName.RoomIs, RoomNow(), heard); Room([], heard); if (said != "") Word(said); }
    [Rpc(MultiplayerApi.RpcMode.AnyPeer)] void Uses(string what) { if (State != Is.Hosts || !Known(From) || !Hobnail.Rules.Room.Spots.Any(s => s.Id == what)) return; var (said, heard) = Used(what); Rpc(MethodName.RoomIs, RoomNow(), heard); Room([], heard); if (said != "") RpcId(From, MethodName.Says, said); }
    /** Every few seconds, so that small differences do not grow. */
    public void TellRoom() { if (State == Is.Hosts && Heard) Rpc(MethodName.RoomIs, RoomNow(), Array.Empty<string>()); }
    [Rpc] void RoomIs(double[] room, string[] heard) { if (FromHost && Good(room, RoomNow().Length) && heard.Length < 9) Room(room, heard); }
}
