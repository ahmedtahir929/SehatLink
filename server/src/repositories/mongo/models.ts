/**
 * SehatLink (F26SE056) — Secondary MongoDB Collections (Mongoose ODM)
 * Source of Truth: FYP Phase II SDS v1.0 Section 5.2.8 (Tables 53–61)
 * Total: 9 Collections with TTL indexes where specified.
 *
 * RULE: Only PostgreSQL UUID identifiers cross databases.
 * Never store authoritative identity, payment, booking, or prescription data here.
 */
import mongoose, { Schema } from 'mongoose';

export interface RateLimitDoc {
  _id: string;
  count: number;
  blockUntil?: Date;
  expiresAt: Date;
}

// Table 53: chat_sessions (TTL: 30 days after lastMessageAt)
export const chatSessionSchema = new Schema(
  {
    patientId: { type: String, required: true },
    title: { type: String, required: true, maxlength: 120 },
    language: { type: String, enum: ['en', 'ur', 'roman-ur'], default: 'en' },
    lastMessageAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'chat_sessions' },
);
chatSessionSchema.index({ patientId: 1, lastMessageAt: -1 });
chatSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Table 54: chat_messages (TTL: 30 days)
export const chatMessageSchema = new Schema(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: 'ChatSession', required: true },
    sender: { type: String, enum: ['patient', 'assistant'], required: true },
    text: { type: String, required: true, maxlength: 4000 },
    intent: { type: String, enum: ['symptom', 'medicine', 'doctor_search', 'lab_search'] },
    criteria: {
      specialty: { type: String },
      maxFeePkr: { type: Number },
      location: { type: Schema.Types.Mixed },
      timeFrom: { type: Date },
      timeTo: { type: Date },
    },
    advice: { type: [Schema.Types.Mixed], default: [] },
    redFlag: { type: Boolean, default: false },
    doctorIds: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'chat_messages' },
);
chatMessageSchema.index({ sessionId: 1, createdAt: 1 });
chatMessageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Table 55: queue_snapshots (TTL: 2 days)
export const queueSnapshotSchema = new Schema(
  {
    doctorId: { type: String, required: true },
    queueDate: { type: Date, required: true },
    currentToken: { type: Number, default: 0 },
    avgMinutes: { type: Number, default: 10 },
    entries: {
      type: [
        {
          appointmentId: { type: String, required: true },
          tokenNo: { type: Number, required: true },
          position: { type: Number, required: true },
          estimatedWait: { type: Number, required: true },
        },
      ],
      default: [],
    },
    version: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'queue_snapshots' },
);
queueSnapshotSchema.index({ doctorId: 1, queueDate: 1 }, { unique: true });
queueSnapshotSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Table 56: notifications (TTL: 90 days)
export const notificationSchema = new Schema(
  {
    userId: { type: String, required: true },
    eventId: { type: Number, required: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    data: { type: Schema.Types.Mixed, default: {} },
    channels: {
      type: [
        {
          channel: { type: String, enum: ['sms', 'email', 'in_app'], required: true },
          status: { type: String, enum: ['sent', 'failed'], required: true },
          attempts: { type: Number, default: 1 },
        },
      ],
      default: [],
    },
    readAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'notifications' },
);
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ eventId: 1, userId: 1 }, { unique: true });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Table 57: doctor_updates (no TTL)
export const doctorUpdateSchema = new Schema(
  {
    doctorId: { type: String, required: true },
    title: { type: String, required: true, maxlength: 80 },
    description: { type: String, required: true, maxlength: 300 },
    imageKey: { type: String },
    videoUrl: { type: String },
    isHidden: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: 'doctor_updates' },
);
doctorUpdateSchema.index({ doctorId: 1, createdAt: -1 });

// Table 58: application_snapshots (no TTL)
export const applicationSnapshotSchema = new Schema(
  {
    applicationId: { type: String, required: true, unique: true },
    versionNo: { type: Number, required: true },
    formData: { type: Schema.Types.Mixed, required: true },
    changedFields: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: 'application_snapshots' },
);

// Table 59: activity_events (TTL: 180 days)
export const activityEventSchema = new Schema(
  {
    userId: { type: String, required: true },
    name: { type: String, required: true },
    properties: { type: Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'activity_events' },
);
activityEventSchema.index({ name: 1, createdAt: 1 });
activityEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Table 60: rate_limits (TTL: end of window)
export const rateLimitSchema = new Schema(
  {
    _id: { type: String, required: true },
    count: { type: Number, required: true, default: 1 },
    blockUntil: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'rate_limits' },
);
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Table 61: lab_tests (stretch goal US-42, no TTL)
export const labTestSchema = new Schema(
  {
    labName: { type: String, required: true },
    address: { type: String, required: true },
    testName: { type: String, required: true },
    aliases: { type: [String], default: [] },
    pricePkr: { type: Number, required: true },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
      },
      coordinates: {
        type: [Number],
        required: true,
      },
    },
    slots: { type: [Date], default: [] },
  },
  { collection: 'lab_tests' },
);
labTestSchema.index({ location: '2dsphere' });
labTestSchema.index({ testName: 1, pricePkr: 1 });

const SCHEMA_REGISTRY: ReadonlyArray<readonly [string, Schema]> = [
  ['ChatSession', chatSessionSchema],
  ['ChatMessage', chatMessageSchema],
  ['QueueSnapshot', queueSnapshotSchema],
  ['Notification', notificationSchema],
  ['DoctorUpdate', doctorUpdateSchema],
  ['ApplicationSnapshot', applicationSnapshotSchema],
  ['ActivityEvent', activityEventSchema],
  ['RateLimit', rateLimitSchema],
  ['LabTest', labTestSchema],
];

export function registerMongoModels(): void {
  for (const [name, schema] of SCHEMA_REGISTRY) {
    if (!mongoose.models[name]) {
      mongoose.model(name, schema);
    }
  }
}

export async function connectMongo(uri: string): Promise<boolean> {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5_000 });
    registerMongoModels();
    return true;
  } catch {
    return false;
  }
}

export async function disconnectMongo(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
