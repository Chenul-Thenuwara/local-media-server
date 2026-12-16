import axios from 'axios';
import path from 'path';

const TMDB_API_KEY = process.env.TMDB_API_KEY;
const BASE_URL = 'https://api.themoviedb.org/3';

// A number that could be a release year: "2049" in "Blade Runner 2049" can't be one yet
const couldBeReleaseYear = (year: number) => year <= new Date().getFullYear() + 1;

// The title to search for, and the release year when the name has one.
// `yearIsGuess`: the year was a bare number, so it may belong to the title ("Wonder Woman 1984")
export function parseFilename(filename: string): { title: string; year?: number; yearIsGuess?: boolean } {
  const name = path.parse(filename).name;
  let cleaned = name
    .replace(/[.\\-_]/g, ' ')
    .replace(/\b(S\d{1,2}E\d{1,2}|Season\s*\d+|Episode\s*\d+|\d+x\d+)\b.*/gi, '') // Remove episode info
    .replace(/(REPACK|PROPER|EXTENDED|BluRay|WEB|HDTV|4K|2160p|1080p|720p|HDR|DDP|DTS|AAC|x264|x265|HEVC|REMUX|UHD).*/gi, '') // Remove quality tags
    .replace(/(\[.*?\]|\{.*?\}|\(.*?\))/g, '') // Remove brackets
    .replace(/Pahe\.in|YTS|YIFY|RARBG|GalaxyRG/gi, '') // Remove common release groups
    .trim();

  // A year in brackets is the release year, so any other number is part of the title
  const bracketed = Number(name.match(/[([{]((?:19|20)\d{2})[)\]}]/)?.[1]);
  if (bracketed && couldBeReleaseYear(bracketed)) return { title: cleaned, year: bracketed };

  // Otherwise the first year after some title text ("Inception 2010"), never one that starts the
  // name ("1917", "2012"). Of two in a row, the second is the release year: "Wonder Woman 1984 2020"
  const years = [...cleaned.matchAll(/(?<=\s)(?:19|20)\d{2}(?=\s|$)/g)].filter(m => couldBeReleaseYear(Number(m[0])));
  const [first, second] = years;
  const found = second && /^\s+$/.test(cleaned.slice(first.index + 4, second.index)) ? second : first;
  const title = found ? cleaned.slice(0, found.index).trim() : cleaned;
  if (!found || title.length < 2) return { title: cleaned };
  return { title, year: Number(found[0]), yearIsGuess: found === first };
}

export const cleanFilename = (filename: string): string => parseFilename(filename).title;

const resultTitle = (r: any): string => r.title || r.name || '';
const resultYear = (r: any): number => Number((r.release_date || r.first_air_date || '').slice(0, 4));
const sameTitle = (a: string, b: string) => {
  const plain = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}]/gu, '');
  return plain(a) === plain(b);
};

// The result from the release year in the file name, to tell remakes apart. One year off is
// allowed (festival and cinema dates differ), and a matching title counts for more than the year.
const matchYear = (results: any[], title: string, year?: number) => {
  if (!year) return undefined;
  const off = (r: any) => Math.abs(resultYear(r) - year);
  const named = results.filter(r => sameTitle(resultTitle(r), title));
  return named.find(r => off(r) === 0) || named.find(r => off(r) === 1)
    || results.find(r => off(r) === 0) || results.find(r => off(r) === 1);
};

export interface TMDBMetadata {
  title: string;
  overview?: string;
  posterPath?: string;
  backdropPath?: string;
  releaseDate?: string;
  tmdbId: number;
  detectedType?: 'movie' | 'tv'; // TMDB-determined type
  genreIds?: number[]; // TMDB genre ids, for the Search page's genre filter
}

// Smart search using /search/multi — TMDB decides if it's movie or TV
export const fetchMetadata = async (filename: string, hint: 'movie' | 'tv' = 'movie', language = 'en-US'): Promise<TMDBMetadata | null> => {
  if (!TMDB_API_KEY) {
    console.warn('TMDB_API_KEY is missing');
    return null;
  }

  const { title: cleanName, year, yearIsGuess } = parseFilename(filename);
  if (!cleanName || cleanName.length < 2) return null;

  try {
    // First try multi-search so TMDB determines the type
    const searchMulti = async (query: string): Promise<any[]> => {
      const res = await axios.get(`${BASE_URL}/search/multi`, {
        params: { api_key: TMDB_API_KEY, query, language }
      });
      return (res.data.results || []).filter((r: any) => r.media_type === 'movie' || r.media_type === 'tv');
    };

    const results = await searchMulti(cleanName);
    let match = matchYear(results, cleanName, year);
    // Nothing from that year: the number may be part of the title ("Wonder Woman 1984")
    if (!match && yearIsGuess) match = (await searchMulti(`${cleanName} ${year}`))[0];
    match = match || results[0];

    if (match) {
      const isTV = match.media_type === 'tv';
      return {
        title: isTV ? match.name : match.title,
        overview: match.overview,
        posterPath: match.poster_path,
        backdropPath: match.backdrop_path,
        releaseDate: isTV ? match.first_air_date : match.release_date,
        tmdbId: match.id,
        detectedType: match.media_type as 'movie' | 'tv',
        genreIds: match.genre_ids || [],
      };
    }

    // Fallback: try the hinted type endpoint directly
    const fallbackRes = await axios.get(`${BASE_URL}/search/${hint}`, {
      params: { api_key: TMDB_API_KEY, query: cleanName, language }
    });

    if (fallbackRes.data.results?.length > 0) {
      const match = matchYear(fallbackRes.data.results, cleanName, year) || fallbackRes.data.results[0];
      return {
        title: hint === 'movie' ? match.title : match.name,
        overview: match.overview,
        posterPath: match.poster_path,
        backdropPath: match.backdrop_path,
        releaseDate: hint === 'movie' ? match.release_date : match.first_air_date,
        tmdbId: match.id,
        detectedType: hint,
        genreIds: match.genre_ids || [],
      };
    }

    return null;
  } catch (error) {
    // Only the message: the whole error includes the request, with the API key in it
    console.error(`TMDB Fetch Error for ${filename}:`, (error as Error).message);
    return null;
  }
};

// Genre ids for an already-matched title (older records were saved without them)
export const fetchGenreIds = async (tmdbId: number, type: 'movie' | 'tv'): Promise<number[] | null> => {
  if (!TMDB_API_KEY) return null;
  try {
    const res = await axios.get(`${BASE_URL}/${type}/${tmdbId}`, { params: { api_key: TMDB_API_KEY } });
    return (res.data.genres || []).map((g: { id: number }) => g.id);
  } catch {
    return null;
  }
};
