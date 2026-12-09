# Rotate Brass Lasers themes in Ghostty on macOS

Ghostty switches through the [festival lineup](../../README.md#the-lineup-a-day-at-the-festival) at the published set times, using your Mac’s time zone by default. The LaunchAgent checks once a minute while your Mac is awake. When the theme changes, the script reloads open Ghostty windows.

## Install

Use Ghostty 1.2 or later. From the root of this repository, copy the palettes, script, and LaunchAgent:

```sh
ghostty_dir="${XDG_CONFIG_HOME:-$HOME/.config}/ghostty"
agent="$HOME/Library/LaunchAgents/dev.heyoub.brass-lasers.ghostty-rotation.plist"
mkdir -p "$ghostty_dir/themes" "$HOME/.local/bin" "$HOME/Library/LaunchAgents"
cp ports/ghostty/brass-lasers-* "$ghostty_dir/themes/"
cp examples/ghostty-rotation/rotate.sh "$HOME/.local/bin/brass-lasers-ghostty-rotate"
cp examples/ghostty-rotation/dev.heyoub.brass-lasers.ghostty-rotation.plist "$agent"
```

Add this line to your [active Ghostty config](https://ghostty.org/docs/config#file-location):

```ini
config-file = ?brass-lasers-rotation.conf
```

If that config file is outside `$ghostty_dir`, use the absolute path to `brass-lasers-rotation.conf` in that directory after the `?`. Keep your existing `theme` setting as a fallback. Ghostty applies the rotation include after the settings in your main config. Explicit color overrides, such as `foreground`, still take precedence over colors from the active palette.

Load the job from your macOS desktop session:

```sh
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/dev.heyoub.brass-lasers.ghostty-rotation.plist"
```

## Customize

Add an `EnvironmentVariables` dictionary inside the top-level dictionary in your installed plist. The example below cycles through four sets. Between two selected set times, the current set stays active. The order in the list does not change the published set times.

```xml
<key>EnvironmentVariables</key>
<dict>
    <key>BRASS_LASERS_THEMES</key>
    <string>4am atrium soundcheck liquid-metal</string>
    <key>BRASS_LASERS_THEME_OFFSET</key>
    <string>1</string>
    <key>BRASS_LASERS_DELAY_MINUTES</key>
    <string>5</string>
    <key>TZ</key>
    <string>America/New_York</string>
</dict>
```

- `BRASS_LASERS_THEMES` accepts space-separated variant names from the [port guide](../../ports/README.md). Leave it unset to use all nine.
- `BRASS_LASERS_THEME_OFFSET` selects that many entries ahead in your chosen lineup and wraps at the end. It accepts 0–9 and defaults to 0.
- `BRASS_LASERS_DELAY_MINUTES` shifts set times later by 0–59 minutes and defaults to 0. The schedule follows wall-clock time, including daylight saving changes.
- `TZ` lets different Macs follow the same time zone. Set `XDG_CONFIG_HOME` here too if you installed the palettes in a custom config directory.

For three Macs sharing the four-set list above, give the first Mac offset 2 and delay 0, the second offset 1 and delay 5, and the third offset 0 and delay 10. Each switches into the unused theme at its scheduled time. A sleeping Mac picks up its scheduled theme after it wakes.

After changing the plist, unload and load it again:

```sh
agent="$HOME/Library/LaunchAgents/dev.heyoub.brass-lasers.ghostty-rotation.plist"
launchctl bootout "gui/$(id -u)" "$agent"
launchctl bootstrap "gui/$(id -u)" "$agent"
```

## Uninstall

```sh
agent="$HOME/Library/LaunchAgents/dev.heyoub.brass-lasers.ghostty-rotation.plist"
launchctl bootout "gui/$(id -u)" "$agent"
rm -f "$agent" "$HOME/.local/bin/brass-lasers-ghostty-rotate" \
  "${XDG_CONFIG_HOME:-$HOME/.config}/ghostty/brass-lasers-rotation.conf"
```

Remove the `config-file` line you added and reload Ghostty with `Cmd+Shift+,`. Your original theme setting takes effect again.
