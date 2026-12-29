<div align="center">
    <br/>
    <p>
        <img src="web/static/favicon.png" title="cobalt" alt="cobalt logo" width="100" />
    </p>
    <p>
        best way to save what you love
        <br/>
        <a href="https://cobalt.tools">
            cobalt.tools
        </a>
    </p>
    <p>
        <a href="https://discord.gg/pQPt8HBUPu">
            💬 community discord server
        </a>
        <br/>
        <a href="https://x.com/justusecobalt">
            🐦 twitter
        </a>
        <a href="https://bsky.app/profile/cobalt.tools">
            🦋 bluesky
        </a>
    </p>
    <br/>
</div>

cobalt is a media downloader that doesn't piss you off. it's friendly, efficient, and doesn't have ads, trackers, paywalls or other nonsense.

paste the link, get the file, move on. that simple, just how it should be.

## cobalt desktop

a native desktop app for macOS, Windows and Linux that bundles cobalt's api and web frontend with electron, so it runs completely on your device. no hosted instance, no browser tab, no setup.

### download

| platform | chip / type | download |
| --- | --- | --- |
| macOS | apple silicon (m1, m2, m3, m4) | [dmg installer](https://github.com/saberenika/cobalt.app/releases/download/v11.7.6/cobalt-11.7.6-macos-apple-silicon.dmg) · [zip](https://github.com/saberenika/cobalt.app/releases/download/v11.7.6/cobalt-11.7.6-macos-apple-silicon.zip) |
| macOS | intel (x86_64) | [dmg installer](https://github.com/saberenika/cobalt.app/releases/download/v11.7.6/cobalt-11.7.6-macos-intel.dmg) · [zip](https://github.com/saberenika/cobalt.app/releases/download/v11.7.6/cobalt-11.7.6-macos-intel.zip) |
| Windows | x64 | [setup installer](https://github.com/saberenika/cobalt.app/releases/download/v11.7.6/cobalt-11.7.6-windows-x64-setup.exe) · [portable exe](https://github.com/saberenika/cobalt.app/releases/download/v11.7.6/cobalt-11.7.6-windows-x64-portable.exe) |
| Linux | x64 | [AppImage](https://github.com/saberenika/cobalt.app/releases/download/v11.7.6/cobalt-11.7.6-linux-x64.AppImage) |

these direct links point at the [cobalt desktop v11.7.6](https://github.com/saberenika/cobalt.app/releases/tag/v11.7.6) release. every version and asset is also listed on the [releases page](https://github.com/saberenika/cobalt.app/releases).

### what's included

- **works out of the box** - starts its own local cobalt api and serves the frontend inside an electron window, so nothing leaves your machine except the download requests themselves.
- **more services** - youtube, spotify (track links are matched to the same audio on youtube), soundcloud and bandlab (track, post, revision and embed links), plus every other cobalt service such as tiktok, instagram, x/twitter, reddit, facebook, vimeo, twitch clips, bluesky and more.
- **automatic downloads** - finished downloads save straight to the folder you choose in settings (or use the native save dialog), and the processing queue shows a clickable **saved to** path that opens the file in finder / explorer.
- **supported services tab** - a clear list of every service, what it downloads, format notes, and credits inside the app.
- **updates** - about → desktop app shows the installed version, checks github for a newer release, and installs it in place with a progress bar before restarting. no browser trip needed.
- **local processing** - remuxing and audio extraction happen on your device. the convert tab accepts local video and audio files: remux them, or extract the audio track from a video as mp3, m4a or wav (the home page links straight to audio extraction).

### install notes

- macOS and Windows builds are **unsigned**:
  - macOS: right-click the app → open the first time, or run `xattr -cr /Applications/cobalt.app`.
  - Windows: on smart screen choose more info → run anyway.
- the macOS `.zip` is the same app bundle as the dmg, without the installer.

### build from source

- [desktop tree & readme](/desktop/) - architecture, local dev commands and packaging details.
- releases are built automatically by github actions when a `v*` tag is pushed.

this desktop build is packaged by [samuel aberenika](https://github.com/saberenika). cobalt itself is made by the [cobalt team (imput)](https://github.com/imputnet/cobalt) - thank you for making it and keeping it open. this is an unofficial wrapper and is not affiliated with or endorsed by imput.

### cobalt monorepo
this monorepo includes source code for api, frontend, and related packages:
- [api tree & readme](/api/)
- [web tree & readme](/web/)
- [packages tree](/packages/)

it also includes documentation in the [docs tree](/docs/):
- [how to run a cobalt instance](/docs/run-an-instance.md)
- [how to protect a cobalt instance](/docs/protect-an-instance.md)
- [cobalt api instance environment variables](/docs/api-env-variables.md)
- [cobalt api documentation](/docs/api.md)

### ethics
cobalt is a tool that makes downloading public content easier. it takes **zero liability**.
the end user is responsible for what they download, how they use and distribute that content.
cobalt never caches any content, it [works like a fancy proxy](/api/src/stream/).

cobalt is in no way a piracy tool and cannot be used as such.
it can only download free & publicly accessible content.
same content can be downloaded via dev tools of any modern web browser.

### contributing
if you're considering contributing to cobalt, first of all, thank you! check the [contribution guidelines here](/CONTRIBUTING.md) before getting started, they'll help you do your best right away.

### thank you
cobalt is sponsored by [royalehosting.net](https://royalehosting.net/?partner=cobalt). a part of our infrastructure is hosted on their network. we really appreciate their kindness and support!

### licenses
for relevant licensing information, see the [api](api/README.md) and [web](web/README.md) READMEs.
unless specified otherwise, the remainder of this repository is licensed under [AGPL-3.0](LICENSE).
