import axios from 'axios';

jest.mock('axios');
process.env.TMDB_API_KEY = 'test-key'; // read when the service loads, so set before requiring it
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { cleanFilename, fetchMetadata } = require('../services/tmdbService') as typeof import('../services/tmdbService');

const get = axios.get as jest.Mock;
const movie = (id: number, title: string, year: number) => ({ id, title, media_type: 'movie', release_date: `${year}-06-01`, genre_ids: [] });
const show = (id: number, name: string, year: number) => ({ id, name, media_type: 'tv', first_air_date: `${year}-06-01`, genre_ids: [] });
// What TMDB would answer for each search, most popular first
const answer = (byQuery: Record<string, unknown[]>) =>
  get.mockImplementation(async (_url: string, config: { params: { query: string } }) => ({ data: { results: byQuery[config.params.query] || [] } }));

beforeEach(() => get.mockReset());

describe('Titles that contain a year', () => {
  it.each([
    ['Blade Runner 2049 (2017).mkv', 'Blade Runner 2049'],
    ['Blade.Runner.2049.2017.1080p.BluRay.mkv', 'Blade Runner 2049'],
    ['Blade Runner 2049.mkv', 'Blade Runner 2049'], // a film can't be from 2049 yet
    ['Wonder.Woman.1984.2020.2160p.mkv', 'Wonder Woman 1984'],
    ['2001 A Space Odyssey (1968).mkv', '2001 A Space Odyssey'],
    ['1917 (2019).mkv', '1917'],
  ])('%s -> %s', (file, title) => expect(cleanFilename(file)).toBe(title));

  it('still removes an ordinary release year', () => {
    expect(cleanFilename('Inception 2010.mkv')).toBe('Inception');
    expect(cleanFilename('Inception (2010).mkv')).toBe('Inception');
    expect(cleanFilename('Interstellar 2014 Remaster 2020.mkv')).toBe('Interstellar');
  });
});

describe('Choosing between TMDB results', () => {
  it('files Blade Runner 2049 as the film, not the show Blade Runner 2099', async () => {
    answer({
      'Blade Runner': [show(1, 'Blade Runner 2099', 2026), movie(2, 'Blade Runner', 1982)],
      'Blade Runner 2049': [movie(335984, 'Blade Runner 2049', 2017)],
    });
    expect(await fetchMetadata('Blade Runner 2049 (2017).mkv')).toMatchObject({ tmdbId: 335984, detectedType: 'movie' });
  });

  it('uses the year in the file name to tell remakes apart', async () => {
    answer({ Dune: [movie(1, 'Dune', 2021), movie(2, 'Dune', 1984)] });
    expect((await fetchMetadata('Dune (1984).mkv'))?.tmdbId).toBe(2);
    expect((await fetchMetadata('Dune.2021.1080p.mkv'))?.tmdbId).toBe(1);
    expect((await fetchMetadata('Dune.mkv'))?.tmdbId).toBe(1);
  });

  it('accepts a year that is one off, over another title from the exact year', async () => {
    answer({ 'The Hurt Locker': [movie(1, 'The Hurt Locker', 2008), movie(2, 'Making The Hurt Locker', 2009)] });
    expect((await fetchMetadata('The Hurt Locker (2009).mkv'))?.tmdbId).toBe(1);
  });

  it('keeps the first result when no year fits', async () => {
    answer({ Inception: [movie(1, 'Inception', 2010), movie(2, 'Inception: The Cobol Job', 2010)] });
    expect((await fetchMetadata('Inception (1999).mkv'))?.tmdbId).toBe(1);
    expect((await fetchMetadata('Inception 1999.mkv'))?.tmdbId).toBe(1);
  });

  it('tries the number as part of the title when no result is from that year', async () => {
    answer({
      'Wonder Woman': [movie(1, 'Wonder Woman', 2017)],
      'Wonder Woman 1984': [movie(464052, 'Wonder Woman 1984', 2020)],
    });
    expect((await fetchMetadata('Wonder Woman 1984.mkv'))?.tmdbId).toBe(464052);
  });
});
