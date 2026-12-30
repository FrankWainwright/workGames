#!/bin/bash
# Works with the project from the command line, with what tools/setup.sh got, or with `godot` and `dotnet` of your own if they are there.
#
#   tools/godot.sh build            compiles it and says what is wrong
#   tools/godot.sh test [part …]    the rules, without the engine
#   tools/godot.sh head [-- …]      starts it without a window; what comes after -- goes to the game
#   tools/godot.sh see [-- …]       starts it on a screen that nobody sees, drawn by the processor
#   tools/godot.sh export           the finished game for Linux, in out/linux
#   tools/godot.sh pack             that, as one file to hand out: out/hobnail-linux.tar.xz
#   tools/godot.sh run [-- …]       starts that finished game the way a player's PC would, on the unseen screen
cd "$(dirname "$0")/.." || exit 1
NIX=/nix/store GODOT=$(command -v godot-mono || command -v godot || echo $NIX/aggfgci1l9sjgagg8ag24icrk5hd7gpk-godot-mono-wrapper-4.8-stable/bin/godot-mono)
SDK=$NIX/b2z5dsgfjgiad03zk8lnkbwq9fmmn8xz-dotnet-sdk-wrapped-10.0.405
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
if ! command -v dotnet > /dev/null; then export DOTNET_ROOT=$SDK/share/dotnet PATH=$SDK/bin:$PATH HOBNAIL_RUNTIME=10.0.15; fi
unseen() { VK_ICD_FILENAMES=$1 xvfb-run -a -s "-screen 0 1920x1200x24" "${@:2}" --audio-driver Dummy "${rest[@]}" 2>&1; }
what=$1; shift; rest=("$@")
say() { grep -E "error|warn" | sort -u | sed "s#$PWD/##g" | cut -c1-260 | head -40; }
case $what in
  build) dotnet build Hobnail.csproj -c Debug -v q 2>&1 | say ;;
  test) (cd tests && dotnet build -c Release -v q 2>&1 | say; dotnet bin/Release/net10.0/Tests.dll "$@") ;;
  head) "$GODOT" --headless --path . "$@" 2>&1 ;;
  see) unseen $NIX/gz1k3d8y0y80ig71bqbg0ck0j0rdgnzp-mesa-26.3.3/share/vulkan/icd.d/lvp_icd.x86_64.json "$GODOT" --path . ;;
  export)
    rm -rf out/linux; mkdir -p out/linux; "$GODOT" --headless --path . --export-release Linux out/linux/hobnail.x86_64 > out/export.txt 2>&1
    grep -n "ERROR\|error CS" out/export.txt | head
    # what was made for Nix cannot start anywhere else
    if grep -rlq "$NIX" out/linux --include="*.so" --include="*.x86_64"; then echo "This build only works on Nix:"; grep -rl "$NIX" out/linux | head -5; exit 1; fi
    cp tools/server.sh out/linux/server.sh; chmod +x out/linux/server.sh; du -sh out/linux | cut -f1 ;;
  pack) rm -f out/hobnail-linux.tar.*; tar -C out --transform "s#^linux#hobnail#" -I "xz -T0 -6" -cf out/hobnail-linux.tar.xz linux; ls -la out/hobnail-linux.tar.xz | cut -d" " -f5- ;;
  run) (unset DOTNET_ROOT; PATH=/usr/bin:/bin unseen /usr/share/vulkan/icd.d/lvp_icd.json out/linux/hobnail.x86_64) ;;
  *) sed -n 2,12p tools/godot.sh ;;
esac
