import { ObjectId } from "mongodb";
import { getCollection } from "./mongodb";

/**
 * Contact form submissions.
 *
 * The public form writes to `removal_requests`. This module gives the admin
 * panel a read view and a small status toggle without changing the public
 * submission path.
 */

export type MessageType = "removal" | "correction" | "bug" | "other";
export type MessageStatus = "open" | "resolved";

export interface AdminMessage {
  _id: string;
  type: MessageType;
  name: string | null;
  email: string;
  record_url: string | null;
  message: string;
  status: MessageStatus;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

export interface MessageStats {
  open: number;
  resolved: number;
  last7Days: number;
  total: number;
}

export interface MessageListResult {
  messages: AdminMessage[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats: MessageStats;
}

const MESSAGE_TYPES: MessageType[] = ["removal", "correction", "bug", "other"];

export function isMessageType(value: unknown): value is MessageType {
  return typeof value === "string" && (MESSAGE_TYPES as string[]).includes(value);
}

export function isMessageStatus(value: unknown): value is MessageStatus {
  return value === "open" || value === "resolved";
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toMessage(doc: Record<string, any>): AdminMessage {
  return {
    _id: doc._id.toString(),
    type: isMessageType(doc.type) ? doc.type : "other",
    name: doc.name ? String(doc.name) : null,
    email: String(doc.email || ""),
    record_url: doc.record_url ? String(doc.record_url) : null,
    message: String(doc.message || ""),
    status: doc.status === "resolved" ? "resolved" : "open",
    created_at: String(doc.created_at || ""),
    resolved_at: doc.resolved_at ? String(doc.resolved_at) : null,
    resolved_by: doc.resolved_by ? String(doc.resolved_by) : null,
  };
}

export async function getAdminMessages(params: {
  q?: string;
  type?: string;
  status?: string;
  page?: number;
  limit?: number;
}): Promise<MessageListResult> {
  const page = Math.max(1, Math.floor(params.page || 1));
  const limit = Math.min(100, Math.max(10, Math.floor(params.limit || 25)));
  const q = (params.q || "").trim();

  const filter: Record<string, unknown> = {};

  if (params.status === "resolved") {
    filter.status = "resolved";
  } else if (params.status === "open") {
    filter.status = { $ne: "resolved" };
  }

  if (isMessageType(params.type)) {
    filter.type = params.type;
  }

  if (q) {
    const pattern = new RegExp(escapeRegex(q), "i");
    filter.$or = [
      { name: pattern },
      { email: pattern },
      { message: pattern },
      { record_url: pattern },
    ];
  }

  const col = await getCollection("removal_requests");
  const weekSince = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [messages, total, open, resolved, last7Days, totalMessages] = await Promise.all([
    col
      .find(filter)
      .sort({ created_at: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    col.countDocuments(filter),
    col.countDocuments({ status: { $ne: "resolved" } }),
    col.countDocuments({ status: "resolved" }),
    col.countDocuments({ created_at: { $gte: weekSince } }),
    col.countDocuments({}),
  ]);

  return {
    messages: messages.map((doc) => toMessage(doc as Record<string, any>)),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    stats: { open, resolved, last7Days, total: totalMessages },
  };
}

export async function updateAdminMessageStatus(input: {
  id: string;
  status: MessageStatus;
  actor: { email?: string | null; name?: string | null };
}): Promise<AdminMessage | null> {
  if (!ObjectId.isValid(input.id)) {
    return null;
  }

  const col = await getCollection("removal_requests");
  const now = new Date().toISOString();

  const update =
    input.status === "resolved"
      ? {
          $set: {
            status: "resolved",
            resolved_at: now,
            resolved_by: input.actor.email || null,
          },
        }
      : {
          $set: { status: "open" },
          $unset: { resolved_at: "", resolved_by: "" },
        };

  const doc = await col.findOneAndUpdate({ _id: new ObjectId(input.id) }, update, {
    returnDocument: "after",
  });

  return doc ? toMessage(doc as Record<string, any>) : null;
}
