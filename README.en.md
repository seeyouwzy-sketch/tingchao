# Tingchao · 听潮

[简体中文](README.md) · [16-second demo](https://tingchao.space.mcode.cn/) · [Report an issue](https://github.com/seeyouwzy-sketch/tingchao/issues)

When you send a task to Codex, there's often a stretch of time too short to start something else and too long to keep staring at the last line of output. Tingchao is a free Mac menu bar app for that stretch of time.

Press **Control + Option + Return** to bring up a night sea. Replies from your current local Codex conversation appear one sentence at a time. When the task finishes, the sun rises across your displays. Move the mouse to go back.

![A sample Codex reply about an SQL query, over the moonlit coast](docs/images/reading.png)

The app interface and website are in Chinese. Click **观看演示** on the website for a scripted walkthrough. The demo uses a sample programming task and has no access to your conversation.

## Get started

You need macOS 14 or later and the **Codex desktop app** with a local conversation. Remote conversations and the Codex website are not supported.

**Version 1.0.0** · [Apple silicon DMG](https://tingchao.space.mcode.cn/downloads/Tide-1.0.0-arm64.dmg) · [Intel DMG](https://tingchao.space.mcode.cn/downloads/Tide-1.0.0-x86_64.dmg) · [SHA-256 checksums](https://tingchao.space.mcode.cn/downloads/SHA256SUMS.txt)

The disk images are Developer ID signed but not notarized. macOS may block the first launch. You can also [build from source](#build-from-source).

1. Drag 听潮 to Applications and launch it. Look for the waveform in the menu bar.
2. Start a local task in Codex. Press **Control + Option + Return** to open the coast. Press the shortcut again or **Esc** to leave early.
3. Use **← / →** to switch between reading and a quiet single line. Scroll up to revisit earlier replies and scroll to the bottom to follow new ones.
4. Right-click the menu bar icon for the moonlit and Milky Way themes or optional automatic entry. With that option enabled, a new task must be running in the foreground in Codex for 30 seconds without input or progress text. Recognized questions and permission prompts cancel automatic entry for that task.

On multiple displays, only the screen with Codex shows text. The others show the landscape. Sunrise signals completion, which is distinct from whether your tests passed. Return to Codex for results, questions and approvals.

![The coast at the end of a task](docs/images/morning.png)

## Local data and sound

Tingchao reads the selected route and local session records under `~/.codex/` in read-only mode. It does not upload conversations, take screenshots or require an API key. Replies on the reading display are visible to anyone viewing a screen share. The local files are implementation details of Codex and may change between releases.

If a supported music player is playing, Tingchao leaves your music alone. To let the line of light on the horizon move to it, you can grant system audio recording access on macOS 14.2 or later. Analysis happens in memory during the scene. No microphone access is needed. You can decline and still use the app.

## Build from source

Install Xcode Command Line Tools and a macOS SDK that includes the macOS 14.2 Core Audio APIs.

```sh
git clone https://github.com/seeyouwzy-sketch/tingchao.git
cd tingchao
./build.zsh
open "build/听潮.app"
```

Run `./test.zsh` on a Mac with Swift, Node.js and a graphical session with WebKit and WebGL 2. See the [development notes](docs/development.md) and [website tests](Site/README.md) for details. When reporting a bug, please redact conversation text, account identifiers and local paths.

## Credits

Original code is [MIT licensed](LICENSE). Third-party software and assets retain their [respective licenses](Notices/), including Barbeat, VibeAudio and Lucide. The Milky Way uses [The Milky Way panorama](https://www.eso.org/public/images/eso0932a/) by ESO/S. Brunier under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with projection, color adjustments, changes to the stars and reflections. See [image credits](Notices/Galaxy.txt).

This independent project is unaffiliated with OpenAI.
