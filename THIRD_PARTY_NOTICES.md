# Third-party notices

Cineora's own source code is under the [MIT License](LICENSE). The Windows installer also
contains the open source components below, which keep their own licenses.

## FFmpeg (GPL-3.0)

Cineora runs these as separate programs to read and convert video files.

| Program | Version | Delivered by | Source code |
|---|---|---|---|
| `ffmpeg.exe` | 6.1.1 ([gyan.dev](https://www.gyan.dev/ffmpeg/builds/) essentials build) | [`ffmpeg-static`](https://github.com/eugeneware/ffmpeg-static) (GPL-3.0-or-later) | [ffmpeg-6.1.1.tar.xz](https://ffmpeg.org/releases/ffmpeg-6.1.1.tar.xz) |
| `ffprobe.exe` | 4.0.2 | [`ffprobe-static`](https://github.com/joshwnj/ffprobe-static) (MIT wrapper) | [ffmpeg-4.0.2.tar.xz](https://ffmpeg.org/releases/ffmpeg-4.0.2.tar.xz) |

Both builds are licensed under the GNU General Public License, version 3. Its full text is
installed next to the program, in
`resources/backend/node_modules/ffmpeg-static/ffmpeg.exe.LICENSE`, and is also at
<https://www.gnu.org/licenses/gpl-3.0.html>. FFmpeg is a trademark of Fabrice Bellard.

The GPL applies to these components and to a distribution that combines them. The MIT
License continues to cover Cineora's own code.

## Electron and Chromium

The desktop app is built on [Electron](https://www.electronjs.org/) (MIT). Its license and
Chromium's are installed as `LICENSE.electron.txt` and `LICENSES.chromium.html`.

## npm packages

The server's packages are installed in `resources/backend/node_modules`, each with its own
license file. They use MIT, ISC, BSD, Apache-2.0, BlueOak-1.0.0 and MIT-0 licenses, plus
`ffmpeg-static` above.
