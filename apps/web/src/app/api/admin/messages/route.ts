import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { recordActivity } from "@/lib/audit";
import { serverError } from "@/lib/api-error";
import {
  getAdminMessages,
  isMessageStatus,
  isMessageType,
  updateAdminMessageStatus,
} from "@/lib/messages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const params = req.nextUrl.searchParams;
  const statusParam = params.get("status") || "";
  const typeParam = params.get("type") || "";

  try {
    const result = await getAdminMessages({
      q: params.get("q") || "",
      status:
        statusParam === "open" || statusParam === "resolved" ? statusParam : "",
      type: isMessageType(typeParam) ? typeParam : "",
      page: Number(params.get("page") || 1),
      limit: Number(params.get("limit") || 25),
    });
    return NextResponse.json(result);
  } catch (error) {
    return serverError("api/admin/messages", error, "Failed to load messages");
  }
}

export async function PATCH(req: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as {
    id?: unknown;
    status?: unknown;
  } | null;

  const id = typeof body?.id === "string" ? body.id : "";
  const status = body?.status;
  if (!id || !isMessageStatus(status)) {
    return NextResponse.json(
      { error: "A message id and valid status are required" },
      { status: 400 }
    );
  }

  try {
    const message = await updateAdminMessageStatus({
      id,
      status,
      actor: { email: session.user.email, name: session.user.name },
    });

    if (!message) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    await recordActivity({
      action: "update",
      actor: { email: session.user.email, name: session.user.name },
      target: {
        id: message._id,
        candidate: message.name || message.email,
      },
      detail: `Marked ${message.type} message ${message.status}`,
    });

    return NextResponse.json({ message });
  } catch (error) {
    return serverError("api/admin/messages", error, "Failed to update message");
  }
}
