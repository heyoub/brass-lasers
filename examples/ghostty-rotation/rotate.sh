#!/bin/sh
set -efu

fail() {
    printf 'Brass Lasers rotation: %s\n' "$1" >&2
    exit 1
}

lineup='0:midnight 2:strobe 4:4am 5:atrium 6:daybreak 12:soundcheck 17:golden-hour 20:afterglow 22:liquid-metal'
offset=${BRASS_LASERS_THEME_OFFSET:-0}
delay=${BRASS_LASERS_DELAY_MINUTES:-0}
case "$offset" in
    [0-9]) ;;
    *) fail 'theme offset must be a digit from 0 to 9' ;;
esac
case "$delay" in
    [0-9]|[1-5][0-9]) ;;
    *) fail 'delay must be a whole number from 0 to 59' ;;
esac

set -- ${BRASS_LASERS_THEMES-}
requested=$*
for slug in "$@"; do
    case " $lineup " in
        *":$slug "*) ;;
        *) fail "unknown theme: $slug" ;;
    esac
done

clock=$(date '+%H %M')
set -- $clock
hour=${1#0}
minute=${2#0}
effective_minute=$(( (hour * 60 + minute - delay + 1440) % 1440 ))

config_dir="${XDG_CONFIG_HOME:-$HOME/.config}/ghostty"
set --
slot=-1
for entry in $lineup; do
    slug=${entry#*:}
    case " $requested " in
        '  '|*" $slug "*) ;;
        *) continue ;;
    esac

    start_hour=${entry%:*}
    if [ "$effective_minute" -ge "$((start_hour * 60))" ]; then
        slot=$#
    fi
    set -- "$@" "brass-lasers-$slug"
done

# Before the first selected set, use the last set from the previous day.
shift "$(( (slot + offset + $#) % $# ))"
theme=$1
[ -r "$config_dir/themes/$theme" ] || fail "missing palette: $config_dir/themes/$theme"

output="$config_dir/brass-lasers-rotation.conf"
[ ! -d "$output" ] || fail "expected a file at $output"
if printf 'theme = %s\n' "$theme" | cmp -s - "$output"; then
    exit 0
fi

temp=$(mktemp "$output.XXXXXX")
trap 'rm -f "$temp"' 0
printf 'theme = %s\n' "$theme" > "$temp"
mv -f "$temp" "$output"

# Ghostty reloads on SIGUSR2. Match this user's macOS app bundle process.
uid=$(id -u)
for pid in $(ps -axo uid=,pid=,comm= | awk -v uid="$uid" '
    $1 == uid && /\/Ghostty\.app\/Contents\/MacOS\/ghostty$/ { print $2 }
'); do
    kill -USR2 "$pid" 2>/dev/null || :
done
