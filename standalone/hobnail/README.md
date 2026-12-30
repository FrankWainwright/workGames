# Hobnail, the game of its own

The dwarf, the camper and the giants of `games/hobnail`, as a program for 64-bit Linux, for one to eight players in one world. Made with Godot 4.8 and C#.
The browser version in WorkGames stays as it is.

**In it**: the whole map, walking, jets, the line gun, flying, riding the giants, the camper with its gears, grip, two pivots and help when reversing, its room
with everything in it, sound, menus, saving, playing together, and a server without a player.
**Not in it yet**: walkers, trains, the Long Mile, flying boats, storms, weather, cargo and the seven jobs, the logbook, a controller, the Graphics page.

## Play

Unpack `hobnail-linux.tar.xz` and start `hobnail.x86_64`. Nothing has to be installed. It needs a graphics card with Vulkan.

- **Alone**: Start (later: Go on). The world is saved every half a minute and when you leave.
- **Host a game**: your own world is open for as long as you play. Up to seven join.
- **Join a game**: type the address of the server or of the one who hosts, and the password if there is one. Everybody needs the same version.

One truck for all: whoever sits down at the wheel drives, the others can sit beside the driver, cook, sleep or look out of the roof on the way.

## A server that is always open

For a Linux computer that stays on. No screen, no graphics card, no root. It takes about 180 MB of memory and, with two players, about 3% of one core. While
nobody is in, the world stands still.

```bash
./server.sh install
```

This asks for a password, starts the server and starts it again at every boot, as a service of your own user (systemd). `./server.sh status` shows how it is
doing, `password` changes the password, `remove` takes the service away and leaves the world. `./server.sh` alone runs it until Ctrl+C.

- The port is **24555, UDP**. At home, players type the address of that computer.
- **With Tailscale**, players type its Tailscale address (100.…), and no port has to be opened on the router. Friends with a Tailscale network of their own can be
  given just this one machine ([sharing](https://tailscale.com/docs/features/sharing)). Limit what they reach on it to this port: a rule in the access controls
  with `autogroup:shared` as the source and `udp:24555` as the port. What is shared without such a rule depends on the rules you have.
- The world is one file, `~/.local/share/hobnail/world.json`. Copy it now and then. A player's own world is the same kind of file under
  `~/.local/share/godot/app_userdata/Hobnail/world.json`, so a world can move from one to the other while neither is running.
- The password is asked for before anybody gets in, and is never sent as it is. Everything after that is not encrypted, which Tailscale does by itself. Without
  something like it, do not put the port on the open internet.
- A new version: stop it (`remove`), replace the folder, `install` again. The world stays.

## Work on it

Install the **.NET edition** of Godot 4.8 and the .NET SDK 10, and open `project.godot`. In a container without them, `tools/setup.sh` gets both, and software
drivers so that pictures can be taken without a graphics card.

| | |
|---|---|
| `tools/godot.sh build` | compiles it and says what is wrong |
| `tools/godot.sh test` | the rules against the browser version: the same numbers have to come out |
| `node tests/together.cjs world`, `gone`, `serve` | three copies in one world; computers that die; the server with its password, a restart and a power cut |
| `tools/godot.sh see -- --play=<file>` | plays a script and takes pictures (`game/Script.cs` lists what a script can say) |
| `tools/godot.sh export`, then `run` | the finished game, and starting it as a player's PC would. Do this before handing it out: the export leaves files out that the project finds |
| `tools/godot.sh pack` | that, as one file |

- `rules/` is the game without the engine: land, giants, truck, room, walking, what is sent (`Post.cs`) and what is saved (`Kept.cs`). It is worked out in double
  numbers in the same order as in the browser version. `tests/golden.json` holds what that one gives.
- `game/` is the picture, the sound, the keys, the menus, the net and the server. `shaders/` has the ink look.
- `assets/` is made from the browser version by `tools/convert.cjs` and `tools/atlas.cjs`; do not change it by hand.
- **Who decides**: the host (or the server) keeps the clock, the room and the wheel. Each player says where their own dwarf is, and whoever drives says where the
  truck is. Giants are never sent: they go by the clock, so everybody has them in the same place. This trusts the players. It is meant for friends.
- After a change to what is sent or saved, change `Version` in `game/Net.cs`.
