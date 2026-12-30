#!/bin/bash
# Gets Godot 4.8 (.NET edition), its export templates and the .NET SDK for a machine without them, from the package server of NixOS, and
# software drivers so that pictures can be taken without a graphics card. Made for the cloud container; on a PC of your own install Godot
# and .NET the normal way (see README.md). Needs `nix`, and root for the drivers.
set -e
STORE=/nix/store
GODOT=$STORE/aggfgci1l9sjgagg8ag24icrk5hd7gpk-godot-mono-wrapper-4.8-stable
DOTNET=$STORE/b2z5dsgfjgiad03zk8lnkbwq9fmmn8xz-dotnet-sdk-wrapped-10.0.405
TEMPLATES=$STORE/iyifmdgxflqgfgxcradsq38pg0qy628j-godot-export-templates-mono-bin-4.8-stable
MESA=$STORE/gz1k3d8y0y80ig71bqbg0ck0j0rdgnzp-mesa-26.3.3
for p in "$GODOT" "$DOTNET" "$TEMPLATES" "$MESA"; do [ -e "$p" ] || nix --extra-experimental-features nix-command copy --from https://cache.nixos.org "$p"; done
mkdir -p ~/.local/share/godot/export_templates
ln -sfn "$TEMPLATES/share/godot/export_templates/4.8.stable.mono" ~/.local/share/godot/export_templates/4.8.stable.mono
[ -e /usr/share/vulkan/icd.d/lvp_icd.json ] || { apt-get update && apt-get install -y mesa-vulkan-drivers xvfb; }
