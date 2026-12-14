import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';

// On-the-fly conversion for files a browser can't play (Server Settings > Transcoding).
// Output is fragmented MP4 (H.264 + AAC stereo), which every browser plays while it is
// still being written. Seeking restarts ffmpeg at the new position (?start=seconds).

// In the packaged desktop app binaries live outside app.asar (see scripts/stage-backend.js)
const unpacked = (p: string) => p.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
const FFMPEG_PATH = unpacked((ffmpegStatic as unknown as string) || 'ffmpeg');
ffmpeg.setFfprobePath(unpacked(ffprobeStatic.path));

// What browsers play natively. Anything else is converted.
const BROWSER_VIDEO = ['H264', 'VP8', 'VP9', 'AV1'];
const BROWSER_AUDIO = ['AAC', 'MP3', 'OPUS', 'VORBIS', 'FLAC'];
const BROWSER_CONTAINERS = ['.mp4', '.m4v', '.mov', '.webm', '.mkv'];

export interface ProbeResult {
  duration: number;
  videoCodec?: string;
  audioCodec?: string;
}

export const probe = (filePath: string): Promise<ProbeResult> =>
  new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, data) => {
      if (err) return reject(err);
      const video = data.streams.find(s => s.codec_type === 'video');
      const audio = data.streams.find(s => s.codec_type === 'audio');
      resolve({
        duration: Number(data.format?.duration) || 0,
        videoCodec: video?.codec_name?.toUpperCase(),
        audioCodec: audio?.codec_name?.toUpperCase(),
      });
    });
  });

// Why a file needs converting, or null if the browser should play it directly.
// Audio matters most: browsers play a video with DTS/AC3 audio silently, without any error.
export const transcodeReason = (filePath: string, info: { videoCodec?: string; audioCodec?: string }): string | null => {
  if (!BROWSER_CONTAINERS.includes(path.extname(filePath).toLowerCase())) return 'container';
  if (info.videoCodec && !BROWSER_VIDEO.includes(info.videoCodec.toUpperCase())) return 'video';
  if (info.audioCodec && !BROWSER_AUDIO.includes(info.audioCodec.toUpperCase())) return 'audio';
  return null;
};

export const buildTranscodeArgs = (
  filePath: string,
  opts: { start?: number; hardwareAcceleration?: boolean; copyVideo?: boolean }
): string[] => {
  const start = Math.max(0, Number(opts.start) || 0);
  return [
    '-hide_banner', '-loglevel', 'error', '-nostdin',
    // Hardware decoding when the admin enabled it (falls back to software if unavailable)
    ...(opts.hardwareAcceleration ? ['-hwaccel', 'auto'] : []),
    ...(start > 0 ? ['-ss', String(start)] : []),
    '-i', filePath,
    '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn',
    ...(opts.copyVideo
      ? ['-c:v', 'copy']
      : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-profile:v', 'high']),
    '-c:a', 'aac', '-ac', '2', '-b:a', '192k',
    '-movflags', 'frag_keyframe+empty_moov+default_base_moof',
    '-f', 'mp4', 'pipe:1',
  ];
};

export const startTranscode = (
  filePath: string,
  opts: { start?: number; hardwareAcceleration?: boolean; copyVideo?: boolean }
): ChildProcess => spawn(FFMPEG_PATH, buildTranscodeArgs(filePath, opts), { stdio: ['ignore', 'pipe', 'pipe'] });
