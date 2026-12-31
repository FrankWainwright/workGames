# Would a game engine make Hobnail faster?

Written in December 2026. Short answer on **speed**: **no, not while it has to open by double-clicking `index.html`.** (For a much bigger game the answer is another one: see "When to switch".) It would only help as a
separate PC game with an installer, and then only if the processor is what holds it back. The speed test in the game (Graphics,
then Speed test) tells which it is.

## What the first real PC says

Measured by the owner on 30 December 2026, in Firefox at 2493 x 1277, with a strong graphics card: High takes 6 to 11 ms a picture, and the
processor needs as long as the whole picture does. So the graphics chip waits for the processor in every place, and turning effects off saves next to
nothing there. Two things follow:

- **An engine would help more than this note said at first.** It named the gain doubtful because the drawing looked like the slow part. On that PC it is not.
  What an engine does better is exactly this part of the work. It still does not outweigh the first rule (it has to open by double-clicking), and at 86 to 146
  pictures a second (read off the screen there) there is nothing to repair on that PC.
- **There was cheaper help.** A third of the processor's work was posing the joints of about 300 machines twice a step, nearly all of them out of sight. A machine is
  now posed when somebody asks where one of its bones is: 4.0 ms became 1.3, and a picture at the truck went from 12.7 to 10.1 ms of processor time in the test
  container.

What is not known is how it runs on a weak office PC. The speed test in the game now counts the rules too and says how long the processor waits for the chip.

## What takes the time

One picture is made by two parts of the PC, and the slower one sets the pace.

| Part | What it does here | What an engine changes |
|---|---|---|
| Graphics chip | shadows, colours, ink lines, clouds, glow | Little. The same drawing on the same chip costs about the same. An engine's own look would replace it, not speed it up |
| Processor | moves 300 machines and 500 people, says what to draw: 8 to 10 ms a picture in the test container, half of it drawing | A native build would do this on several cores and several times faster. In a browser build most of that is lost again |

Without a graphics chip, 55% sharpness and no shadows each save about 30%. Both are drawing, not game logic.

## The engines

| | Opens from disk by double-click | In a browser | As a PC program | For this game |
|---|---|---|---|---|
| **three.js, as now** | yes | WebGL 2 | only in a shell such as Electron, which is the same browser and no faster | everything is there |
| **Godot 4** | not by itself; a community tool packs the export into one file | WebGL 2 as well, with its simplest renderer; no WebGPU yet; occlusion culling is left out of the usual web build; no C# | good: free, small, and its files are text | the best of the three if it ever leaves the browser |
| **Unity 6** | its manual says it may not work | WebGL 2, WebGPU marked as experimental | good | possible, with a licence and an editor full of binary files |
| **Unreal 5** | no web build at all since version 4.24 | only as a video from a rented server | the best tools for huge, detailed machines | far too heavy for the PC this has to run on |

## What would be lost or made again

- **Playing it at work.** A program has to be installed or at least allowed. That is the first rule of this project.
- **Its place in WorkGames**: the menu, saves, statistics, controller help.
- **The rules**: about 290 KB of JavaScript in 20 files (walking on giants, trains, cargo, towns) to be written again in another
  language, plus 320 KB of drawing, menus and sound.
- **The look.** Ink lines, marker colours, air and shadows are shaders of our own. Engines are built for other looks, so this would be
  written again too, not switched on.
- **The tests.** The rules run in Node in two minutes and the page in a headless browser.

What would carry over: the 86 models (they are built by Python scripts, which would need another way to save them), the land, the
timetable and all the numbers.

## What an engine would bring

Drawing and rules on several cores, loading in the background, culling of what is hidden behind something, an editor, physics, and with
Unreal's Nanite no simple versions made by hand. Hobnail now has the parts of this that matter most: simple versions by distance, nothing drawn
that cannot be seen or throw a shadow into view, near things first, and shadows that take turns.

## When to switch

Only if all three are true:

1. it is to be a game of its own that people install, no longer a page in WorkGames;
2. the speed test on the PC it is meant for says the **processor** is the slow part, or the game has to become much bigger;
3. somebody accepts that nothing new is added to it for as long as it takes to write it again.

Then: Godot 4 as a PC program, one machine and one town first, compared with this version on the same PC.

### The owner leans towards Godot (30 December 2026)

Speed is not the reason: the game runs at 86 to 146 pictures a second on the owner's PC. Size is. A camper built from parts, with several rooms,
trailers and modules, needs many more kinds of things on the screen, joints and wheels that are worked out rather than scripted, and an editor to put it
together in. That is what an engine is good at, and point 2 above ("the game has to become much bigger") would be true.

What follows for the order of work:

- **Decide before the camper of one's own is built.** It touches driving, the room, the models, the jobs, the menus and the saves. Made here first, all
  of that is written twice.
- **Worth making here first**: whatever settles how the game feels and is mostly numbers. Reversing with two pivots is about one page of arithmetic; it carries
  over line by line. So do the grip table, the gears and the jobs.
- **Not worth making here any more, once it is decided**: effects, shaders, menus, sound and anything else that is drawing code.
- **What is left of the present game after a move**: the models (after teaching `build_machines.py` to write glTF as well, with their joints), the land, the places,
  the timetables, the numbers and the tests as a list of what has to be true. About 340 KB of rules and 380 KB of page and drawing code are written again.
- **A trial first, with an end to it**: the camper with its room, Bellows, one giant that walks over it, one storm. Four questions: does it look like this game,
  does it run better than here on the same PC, how long did it take, and can it be built and checked without somebody sitting in the editor. If two of the four
  come out badly, stay.
- **What is given up**: opening it by double-clicking `index.html`, and with that playing it on the locked-down PC at work unless that PC allows unknown programs.

### Decided: a game of its own, in Godot, with multiplayer, for Linux (30 December 2026)

It is in a repository of its own, `Smylay/hobnail`, and the README there says how to work on it. What came out of the first day:

- **Godot can be installed here**, from the package server of NixOS, with .NET and the export templates. The finished Linux build starts on an ordinary Ubuntu.
- **C# and not GDScript.** The rules are arithmetic, thousands of times a picture. The same loop takes 0.25 µs in the browser, 0.21 to 0.27 in C# and 4.2 in
  GDScript. The price: whoever opens the project needs the .NET edition of Godot and the .NET SDK, and there is no web export. Players need neither.
- **The rules carried over line by line** and give the same numbers as the browser version; a test compares them. That is what makes multiplayer cheap: giants go
  by the clock, so they are never sent, and three copies agree on where everything is to within 2 cm.
- **The four questions of the trial**: it looks like this game; it can be built and checked without the editor; the first version took a day. Whether it runs
  better than in the browser is **open**, because there is no graphics chip here.

Cheaper steps before that: turn off what the speed test says costs most; put near machines together into fewer things to draw (drawing is the larger half now); let the rules run in a worker beside the picture (saves up to
about 2 ms of the processor's time); skip what is hidden behind hills and houses.
WebGPU is not one of them yet: people with many separate objects report that three.js is slower with it than with WebGL.

## Sources

Search results of December 2026; the manuals themselves could not be opened from the machine this was written on.
[Godot: exporting for the web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html),
[Godot: occluders on the web](https://docs.godotengine.org/en/4.3/classes/class_occluderinstance3d.html),
[Godot 4.7 and the web](https://app.cinevva.com/news/2026-06-19-godot-4-7-released),
[one file from a Godot export](https://github.com/ZalanTheCoder/GodotHTMLMerger),
[Unity: building for the web](https://docs.unity3d.com/2019.4/Documentation/Manual/webgl-building.html),
[Unity: limits of WebGPU](https://docs.unity3d.com/Manual/WebGPU-limitations.html),
[Unreal and HTML5](https://forums.unrealengine.com/t/html5-support/1362189),
[three.js, WebGPU against WebGL](https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904).
Everything about the game itself was measured or counted in the repository. "Several times faster" and "up to 3 ms" are estimates.
