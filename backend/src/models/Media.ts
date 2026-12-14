import mongoose, { Schema, Document } from 'mongoose';

export interface IMedia extends Document {
  filename: string;
  path: string;
  libraryId: mongoose.Types.ObjectId;
  type: 'movie' | 'tv' | 'music' | 'photo';
  size: number;
  // Metadata
  title?: string;
  overview?: string;
  posterPath?: string;
  backdropPath?: string;
  releaseDate?: string;
  tmdbId?: number;
  genreIds?: number[]; // TMDB genre ids (Search genre filter)
  seasonNumber?: number;
  episodeNumber?: number;
  // Music Metadata
  artist?: string;
  album?: string;
  spotifyTrackId?: string;
  spotifyAlbumArt?: string;
  durationMs?: number;
  genres?: string[];
  // Media Info
  mediaInfo?: {
    resolution?: '4K' | '1080p' | '720p' | 'SD';
    videoCodec?: string;
    audioCodec?: string;
    isHdr?: boolean;
    audioChannels?: number;
  };
  createdAt: Date;
}

const MediaSchema: Schema = new Schema({
  filename: { type: String, required: true },
  path: { type: String, required: true },
  libraryId: { type: Schema.Types.ObjectId, ref: 'Library', required: true },
  type: { type: String, enum: ['movie', 'tv', 'music', 'photo'], required: true },
  size: { type: Number, required: true },
  // Metadata fields
  title: { type: String },
  overview: { type: String },
  posterPath: { type: String },
  backdropPath: { type: String },
  releaseDate: { type: String },
  tmdbId: { type: Number },
  genreIds: [{ type: Number }],
  seasonNumber: { type: Number },
  episodeNumber: { type: Number },
  // Music fields
  artist: { type: String },
  album: { type: String },
  spotifyTrackId: { type: String },
  spotifyAlbumArt: { type: String },
  durationMs: { type: Number },
  genres: [{ type: String }],
  mediaInfo: {
    resolution: { type: String, enum: ['4K', '1080p', '720p', 'SD'] },
    videoCodec: { type: String },
    audioCodec: { type: String },
    isHdr: { type: Boolean },
    audioChannels: { type: Number },
  }
}, { timestamps: true });

MediaSchema.index({ libraryId: 1, type: 1 });
MediaSchema.index({ path: 1, libraryId: 1 });
MediaSchema.index({ libraryId: 1, tmdbId: 1 });

export default mongoose.model<IMedia>('Media', MediaSchema);
