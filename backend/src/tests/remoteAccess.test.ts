import fs from 'fs';
import os from 'os';
import path from 'path';
import Device from '../models/Device';
import { publishTunnelUrl, startHeartbeat } from '../services/deviceService';
import { OWN_SERVER_TAG, readOwnServerPage } from '../utils/ownServerPage';

afterEach(() => jest.restoreAllMocks());

describe('Public address of this server', () => {
  it('saves the address, and clears it when remote access is off', async () => {
    const update = jest.spyOn(Device, 'updateOne').mockResolvedValue({} as any);
    await publishTunnelUrl('pc-1', () => 'https://a.loca.lt');
    await publishTunnelUrl('pc-1', () => '');
    expect(update.mock.calls.map(c => [c[0], (c[1] as any).$set.tunnelUrl])).toEqual([
      [{ deviceId: 'pc-1' }, 'https://a.loca.lt'],
      [{ deviceId: 'pc-1' }, ''],
    ]);
  });

  it('never lets a slow earlier write bring back an old address', async () => {
    const saved: string[] = [];
    jest.spyOn(Device, 'updateOne').mockImplementation(((_q: any, u: any) =>
      new Promise(resolve => setTimeout(() => { saved.push(u.$set.tunnelUrl); resolve({}); }, saved.length ? 0 : 20))) as any);
    let url = 'https://a.loca.lt';
    const first = publishTunnelUrl('pc-1', () => url);
    await Promise.resolve();
    url = '';
    await Promise.all([first, publishTunnelUrl('pc-1', () => url)]);
    expect(saved[saved.length - 1]).toBe('');
  });

  it('survives a database that is down, and does nothing without a device', async () => {
    const update = jest.spyOn(Device, 'updateOne').mockRejectedValue(new Error('down'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(publishTunnelUrl('pc-1', () => '')).resolves.toBeUndefined();
    update.mockClear();
    await publishTunnelUrl(undefined, () => 'x');
    await publishTunnelUrl('ANY', () => 'x');
    expect(update).not.toHaveBeenCalled();
  });

  it('accepts a device without an address', () => {
    expect(new Device({ deviceId: 'pc-1', tunnelUrl: '' }).validateSync()).toBeUndefined();
    expect(new Device({ deviceId: 'pc-1' }).tunnelUrl).toBe('');
  });

  it('the heartbeat repeats the current address', () => {
    jest.useFakeTimers();
    const update = jest.spyOn(Device, 'updateOne').mockResolvedValue({} as any);
    const timer = startHeartbeat('pc-1', () => '', 1000);
    jest.advanceTimersByTime(1000);
    clearInterval(timer!);
    jest.useRealTimers();
    expect((update.mock.calls[0][1] as any).$set).toMatchObject({ tunnelUrl: '' });
  });
});

describe('Pages served by this server', () => {
  it('are marked, so the web app talks to this server directly', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cineora-')), 'index.html');
    fs.writeFileSync(file, '<!doctype html><html><head><title>Cineora</title></head><body></body></html>');
    expect(readOwnServerPage(file)).toContain(`<head>${OWN_SERVER_TAG}<title>`);
  });
});
