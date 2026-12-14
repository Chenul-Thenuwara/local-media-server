import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import ffmpegStatic from 'ffmpeg-static';
import { probe, transcodeReason, startTranscode, buildTranscodeArgs } from '../services/transcodeService';

// Real conversion with the bundled ffmpeg: a file browsers can't play (MPEG-4 Part 2 video,
// AC3 audio, in MKV) must come out as H.264 + AAC MP4.
jest.setTimeout(60_000);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cineora-transcode-'));
const source = path.join(dir, 'sample.mkv');

const transcodeToFile = async (start: number, target: string) => {
  const proc = startTranscode(source, { start });
  const out = fs.createWriteStream(target);
  proc.stdout!.pipe(out);
  proc.stderr!.resume();
  const [code] = await Promise.all([
    new Promise<number | null>(resolve => proc.on('exit', resolve)),
    new Promise<void>(resolve => out.on('finish', () => resolve())),
  ]);
  return code;
};

beforeAll(() => {
  execFileSync(ffmpegStatic as unknown as string, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', 'testsrc=duration=8:size=320x240:rate=24',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=8',
    '-c:v', 'mpeg4', '-c:a', 'ac3', source,
  ]);
});

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('transcoding', () => {
  it('flags codecs and containers browsers cannot play', async () => {
    const info = await probe(source);
    expect(info.videoCodec).toBe('MPEG4');
    expect(info.audioCodec).toBe('AC3');
    expect(info.duration).toBeGreaterThan(7);
    expect(transcodeReason(source, info)).toBe('video');
    expect(transcodeReason('movie.mp4', { videoCodec: 'H264', audioCodec: 'AC3' })).toBe('audio');
    expect(transcodeReason('movie.avi', { videoCodec: 'H264', audioCodec: 'AAC' })).toBe('container');
    expect(transcodeReason('movie.mp4', { videoCodec: 'H264', audioCodec: 'AAC' })).toBeNull();
  });

  it('converts to H.264 + AAC MP4 that browsers can play', async () => {
    const target = path.join(dir, 'out.mp4');
    expect(await transcodeToFile(0, target)).toBe(0);
    const out = await probe(target);
    expect(out.videoCodec).toBe('H264');
    expect(out.audioCodec).toBe('AAC');
    expect(transcodeReason(target, out)).toBeNull();
    expect(out.duration).toBeGreaterThan(7);
  });

  it('starts from the requested position when seeking', async () => {
    const target = path.join(dir, 'out-from-5s.mp4');
    expect(await transcodeToFile(5, target)).toBe(0);
    const out = await probe(target);
    expect(out.duration).toBeGreaterThan(2);
    expect(out.duration).toBeLessThan(4);
  });

  it('copies H.264 video and asks for hardware decoding only when enabled', () => {
    const copy = buildTranscodeArgs('in.mkv', { copyVideo: true, hardwareAcceleration: true, start: 12.5 });
    expect(copy.join(' ')).toContain('-c:v copy');
    expect(copy.join(' ')).toContain('-hwaccel auto');
    expect(copy.join(' ')).toContain('-ss 12.5');
    const plain = buildTranscodeArgs('in.mkv', {});
    expect(plain.join(' ')).toContain('-c:v libx264');
    expect(plain).not.toContain('-hwaccel');
    expect(plain).not.toContain('-ss');
  });
});
