// Asks the router to let friends in from outside (UPnP), only when the player has ticked it, and takes that back when the game ends.
using System.Threading.Tasks;
using Godot;

namespace Hobnail.Game;

public sealed class Door
{
    Upnp? router; int port; public string Says { get; private set; } = ""; int turn;
    public void Open(int port)
    {
        Shut(); var mine = ++turn; this.port = port; Says = "Asking the router to open the port";
        Task.Run(() =>
        {
            var u = new Upnp(); if (u.Discover(2000, 2, "InternetGatewayDevice") != (int)Upnp.UpnpResult.Success || u.GetGateway() is not { } g || !g.IsValidGateway()) { if (mine == turn) Says = $"The router does not open ports by itself. Open port {port} (UDP) to this computer by hand"; return; }
            var e = (Upnp.UpnpResult)u.AddPortMapping(port, port, "Hobnail", "UDP", 14400); if (e != Upnp.UpnpResult.Success) { if (mine == turn) Says = $"The router would not open the port ({e}). Open port {port} (UDP) to this computer by hand"; return; } var a = u.QueryExternalAddress(); if (mine != turn) { u.DeletePortMapping(port); return; } router = u; Says = $"Friends on the internet join {a}";
        });
    }
    public void Shut() { turn++; Says = ""; var u = router; router = null; if (u != null) Task.Run(() => u.DeletePortMapping(port)); }
}
