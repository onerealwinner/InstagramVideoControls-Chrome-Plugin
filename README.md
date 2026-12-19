# Instagram Video Controls

A Chrome extension (Manifest V3) that adds a control bar to every Instagram video: feed, Reels, posts and stories.

| Button | Action |
|---|---|
| ◀◀ | Rewind: plays the video backwards. Click again to go faster (2x → 4x → 8x), once more to stop. Hold to pick 1x–16x or Off. Press play to resume normally |
| ↺ 10 | Back 10 seconds |
| ▶ / ⏸ | Play / pause |
| 10 ↻ | Forward 10 seconds |
| ▶▶ | Fast-forward: click for 2x → 4x → 8x → off. Hold to pick 2x–16x or Off. Pausing stops it |
| 1x | Playback speed: click steps 0.5x → 0.75x → … → 2x and wraps. Hold to pick anything from 0.25x to 3x |
| seek bar | Drag to any point; shows current time and duration |

The bar appears when you hover over a video and stays visible while the video is paused.

## Keyboard shortcuts
These act on the video nearest the centre of the screen. They're ignored while you're typing in a text box.

| Key | Action |
|---|---|
| `K` / `Space` | Play / pause |
| `J` / `←` | Back 10s |
| `L` / `→` | Forward 10s |
| `<` / `,` | Rewind (press again for faster / stop) |
| `.` | Fast-forward (press again for faster / stop) |
| `0` / `Home` | Restart |
| `>` | Cycle speed |

## Install
1. Download this repository: `git clone https://github.com/onerealwinner/InstagramVideoControls-Chrome-Plugin.git`, or use **Code → Download ZIP** on GitHub and unzip it.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the downloaded folder.
5. Reload any open Instagram tabs.

After you edit the code, click the reload icon on the extension's card, then refresh Instagram.

## License
[MIT](LICENSE)

This project is not affiliated with or endorsed by Instagram or Meta.
