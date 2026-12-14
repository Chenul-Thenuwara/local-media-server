import mongoose, { Schema, Document } from 'mongoose';

export interface ISettings extends Document {
  // The account these settings belong to (settings used to be one document shared by
  // every account in the database, so one admin's maintenance mode locked out everyone)
  ownerId?: mongoose.Types.ObjectId;
  serverName: string;
  transcodingEnabled: boolean;
  hardwareAcceleration: boolean;
  maintenanceMode: boolean;
  language: string;
  updatedAt: Date;
}

const SettingsSchema: Schema = new Schema({
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', index: { unique: true, sparse: true } },
  serverName: { type: String, default: 'My Media Server' },
  transcodingEnabled: { type: Boolean, default: true },
  hardwareAcceleration: { type: Boolean, default: false },
  maintenanceMode: { type: Boolean, default: false },
  language: { type: String, default: 'en-US' }
}, {
  timestamps: true
});

// Ensure we only ever have one document or easy access
// One settings document per account, created with defaults on first use
SettingsSchema.statics.getSettings = async function (ownerId: string) {
  let settings = await this.findOne({ ownerId });
  if (!settings) {
    settings = await this.create({ ownerId });
  }
  return settings;
};

export default mongoose.model<ISettings>('Settings', SettingsSchema);
