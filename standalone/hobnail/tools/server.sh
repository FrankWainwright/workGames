#!/bin/bash
# A Hobnail world that is always open, for a Linux computer that stays on. It needs no screen, no graphics card and no root.
#
#   ./server.sh              runs it here, until Ctrl+C
#   ./server.sh install      asks for a password, starts it now and at every boot (a systemd service of your own user)
#   ./server.sh status       is it running, and what did it say last
#   ./server.sh password     sets another password
#   ./server.sh remove       stops it and takes the service away. The world stays
#
# The world is one file, ~/.local/share/hobnail/world.json. Copy it somewhere now and then. The port is 24555, UDP only.
set -eu
here=$(cd "$(dirname "$(readlink -f "$0")")" && pwd) data=${XDG_DATA_HOME:-$HOME/.local/share}/hobnail conf=${XDG_CONFIG_HOME:-$HOME/.config}
secret=$conf/hobnail/server.env unit=$conf/systemd/user/hobnail.service game=$here/hobnail.x86_64
[ "$(uname -m)" = x86_64 ] || { echo "This build is for 64-bit PCs (x86_64), and this computer is $(uname -m)."; exit 1; }
[ -x "$game" ] || { echo "hobnail.x86_64 has to be next to this script."; exit 1; }
mkdir -p "$data" "$conf/hobnail"
ask() {
  local p; read -rsp "Password that players have to type (letters, digits, spaces; at least 6): " p; echo
  [[ $p =~ ^[A-Za-z0-9\ _.,+-]{6,60}$ ]] || { echo "Six to sixty letters, digits, spaces or _.,+- please."; exit 1; }
  (umask 077; printf 'HOBNAIL_PASSWORD="%s"\n' "$p" > "$secret"); chmod 600 "$secret"
}
case ${1:-run} in
  run) [ -f "$secret" ] || ask; set -a; . "$secret"; set +a; exec "$game" --headless -- --server --world="$data/world.json" ;;
  install)
    command -v systemctl > /dev/null || { echo "There is no systemd here. Start ./server.sh the way this computer starts its other services."; exit 1; }
    [ "$(id -u)" != 0 ] || { echo "Please not as root: a game server does not need it. Run this as an ordinary user."; exit 1; }
    [ -f "$secret" ] || ask; mkdir -p "$(dirname "$unit")"
    cat > "$unit" <<UNIT
[Unit]
Description=Hobnail world

[Service]
ExecStart="$game" --headless -- --server "--world=$data/world.json"
EnvironmentFile=$secret
Restart=on-failure
RestartSec=10
TimeoutStopSec=20
MemoryMax=1G
Nice=5
NoNewPrivileges=yes

[Install]
WantedBy=default.target
UNIT
    systemctl --user daemon-reload; systemctl --user enable hobnail; systemctl --user restart hobnail
    loginctl enable-linger 2> /dev/null || echo "To keep it running when nobody is logged in: sudo loginctl enable-linger $(id -un)"
    sleep 4; "$0" status ;;
  status) systemctl --user --no-pager status hobnail | head -5 || true; journalctl --user -u hobnail -n 8 --no-pager -o cat ;;
  password) ask; if systemctl --user is-active -q hobnail 2> /dev/null; then systemctl --user restart hobnail; echo "Changed. Whoever was playing has to join again."; fi ;;
  remove) systemctl --user disable --now hobnail || true; rm -f "$unit"; systemctl --user daemon-reload; echo "Gone. The world is still in $data" ;;
  *) sed -n 2,11p "$0" ;;
esac
