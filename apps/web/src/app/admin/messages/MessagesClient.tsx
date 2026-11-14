"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type {
  AdminMessage,
  MessageListResult,
  MessageStatus,
  MessageType,
} from "@/lib/messages";
import {
  Activity,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  Inbox,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  Users,
  X,
} from "lucide-react";

const PAGE_SIZES = [25, 50, 100];

const TYPE_LABELS: Record<MessageType, string> = {
  removal: "Removal",
  correction: "Correction",
  bug: "Bug",
  other: "Other",
};

const STATUS_LABELS: Record<MessageStatus, string> = {
  open: "Open",
  resolved: "Resolved",
};

function typeTone(type: MessageType): "fail" | "warn" | "muted" {
  if (type === "removal") return "fail";
  if (type === "correction" || type === "bug") return "warn";
  return "muted";
}

function statusTone(status: MessageStatus): "warn" | "pass" {
  return status === "open" ? "warn" : "pass";
}

function formatDate(value?: string | null, withTime = false): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return date.toLocaleString(
    "en-IN",
    withTime
      ? {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }
      : { day: "numeric", month: "short", year: "numeric" }
  );
}

function MessageDetail({
  message,
  busy,
  onStatusChange,
}: {
  message: AdminMessage;
  busy: boolean;
  onStatusChange: (message: AdminMessage, status: MessageStatus) => void;
}) {
  const nextStatus: MessageStatus = message.status === "open" ? "resolved" : "open";

  return (
    <div className="admin-message-detail">
      <div className="admin-message-meta">
        <span>{TYPE_LABELS[message.type]} request</span>
        <span>Received {formatDate(message.created_at, true)}</span>
        {message.resolved_at && (
          <span>Resolved {formatDate(message.resolved_at, true)}</span>
        )}
        {message.resolved_by && <span>by {message.resolved_by}</span>}
      </div>

      <p className="admin-message-body">{message.message}</p>

      <div className="admin-message-links">
        <a href={`mailto:${message.email}`} className="admin-message-link">
          <Mail className="h-3.5 w-3.5" />
          {message.email}
        </a>
        {message.record_url && (
          <a
            href={message.record_url}
            target="_blank"
            rel="noreferrer"
            className="admin-message-link"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open record
          </a>
        )}
      </div>

      <div className="admin-message-actions">
        <button
          type="button"
          onClick={() => onStatusChange(message, nextStatus)}
          disabled={busy}
          className="ui-action-secondary"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : message.status === "open" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <RotateCcw className="h-4 w-4" />
          )}
          {busy
            ? "Updating…"
            : message.status === "open"
              ? "Mark resolved"
              : "Reopen message"}
        </button>
      </div>
    </div>
  );
}

export default function MessagesClient() {
  const [data, setData] = useState<MessageListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [status, setStatus] = useState<"" | MessageStatus>("open");
  const [type, setType] = useState<"" | MessageType>("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [reload, setReload] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    setPage(1);
    setExpanded(null);
  }, [debouncedQ, status, type, limit]);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedQ) params.set("q", debouncedQ);
    if (status) params.set("status", status);
    if (type) params.set("type", type);
    params.set("page", String(page));
    params.set("limit", String(limit));
    return params.toString();
  }, [debouncedQ, status, type, page, limit]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    fetch(`/api/admin/messages?${query}`, { signal: controller.signal })
      .then(async (res) => {
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || "Failed to load messages");
        return payload as MessageListResult;
      })
      .then((payload) => {
        setData(payload);
        if (payload.page > payload.totalPages) setPage(payload.totalPages);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [query, reload]);

  const changeStatus = async (message: AdminMessage, nextStatus: MessageStatus) => {
    setBusyId(message._id);
    setError("");

    try {
      const res = await fetch("/api/admin/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: message._id, status: nextStatus }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || "Could not update message");
      setReload((value) => value + 1);
      setExpanded(null);
    } catch (err: any) {
      setError(err.message || "Could not update message");
    } finally {
      setBusyId(null);
    }
  };

  const messages = data?.messages || [];
  const stats = data?.stats;
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  const emptyTitle = debouncedQ
    ? "No messages match this search."
    : status === "open"
      ? "No open messages."
      : status === "resolved"
        ? "No resolved messages yet."
        : "No messages yet.";

  const emptyCopy = debouncedQ
    ? "Try a different name, email, or phrase."
    : "Contact form submissions will appear here.";

  return (
    <div className="admin-page space-y-6">
      <header className="page-heading">
        <div className="page-heading-copy">
          <Link href="/admin" className="back-link inline-flex items-center gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to experience manager
          </Link>
          <div className="page-kicker mt-3">Administration</div>
          <h1 className="page-title">Messages</h1>
          <p className="page-description">
            Removal, correction, bug, and feedback messages submitted through the
            contact form.
          </p>
        </div>
        <div className="admin-page-actions">
          <nav className="admin-page-nav" aria-label="Admin tools">
            <Link href="/admin/users" className="admin-nav-link">
              <Users className="h-4 w-4" />
              People
            </Link>
            <Link href="/admin/activity" className="admin-nav-link">
              <Activity className="h-4 w-4" />
              Activity
            </Link>
            <Link href="/admin/duplicates" className="admin-nav-link">
              <Copy className="h-4 w-4" />
              Duplicates
            </Link>
          </nav>
          <button
            type="button"
            onClick={() => setReload((value) => value + 1)}
            className="ui-action-secondary"
            aria-label="Refresh messages"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </header>

      <section className="admin-stats" aria-label="Message summary">
        <div className="admin-stat">
          <span className="admin-stat-icon">
            <Inbox className="h-4 w-4" />
          </span>
          <span className="admin-stat-label">Open</span>
          <strong className="admin-stat-value">
            {stats ? stats.open.toLocaleString() : "—"}
          </strong>
          <span className="admin-stat-note">Waiting for a reply</span>
        </div>
        <div className="admin-stat">
          <span className="admin-stat-icon">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <span className="admin-stat-label">Resolved</span>
          <strong className="admin-stat-value">
            {stats ? stats.resolved.toLocaleString() : "—"}
          </strong>
          <span className="admin-stat-note">Handled requests</span>
        </div>
        <div className="admin-stat">
          <span className="admin-stat-icon">
            <CalendarClock className="h-4 w-4" />
          </span>
          <span className="admin-stat-label">Last 7 days</span>
          <strong className="admin-stat-value">
            {stats ? stats.last7Days.toLocaleString() : "—"}
          </strong>
          <span className="admin-stat-note">Received this week</span>
        </div>
        <div className="admin-stat">
          <span className="admin-stat-icon">
            <Mail className="h-4 w-4" />
          </span>
          <span className="admin-stat-label">Total</span>
          <strong className="admin-stat-value">
            {stats ? stats.total.toLocaleString() : "—"}
          </strong>
          <span className="admin-stat-note">All contact messages</span>
        </div>
      </section>

      {error && (
        <div className="feedback-error" role="alert">
          {error}
        </div>
      )}

      <section className="ui-panel admin-table-panel">
        <div className="admin-toolbar">
          <div className="admin-search">
            <Search className="h-4 w-4" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search name, email, or message"
              aria-label="Search messages"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                aria-label="Clear search"
                className="admin-search-clear"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="admin-filters">
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as "" | MessageStatus)
              }
              aria-label="Filter by status"
            >
              <option value="open">Open</option>
              <option value="resolved">Resolved</option>
              <option value="">All messages</option>
            </select>

            <select
              value={type}
              onChange={(event) => setType(event.target.value as "" | MessageType)}
              aria-label="Filter by type"
            >
              <option value="">All types</option>
              <option value="removal">Removal</option>
              <option value="correction">Correction</option>
              <option value="bug">Bug</option>
              <option value="other">Other</option>
            </select>

            <select
              value={limit}
              onChange={(event) => setLimit(Number(event.target.value))}
              aria-label="Rows per page"
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size} per page
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table w-full border-collapse admin-messages-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>From</th>
                <th>Message</th>
                <th>Received</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Details</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {messages.map((message) => {
                const isOpen = expanded === message._id;
                return (
                  <Fragment key={message._id}>
                    <tr>
                      <td>
                        <span
                          className={`admin-badge admin-badge--${typeTone(message.type)}`}
                        >
                          {TYPE_LABELS[message.type]}
                        </span>
                      </td>
                      <td>
                        <div className="admin-primary-cell">
                          {message.name || "No name"}
                        </div>
                        <a
                          href={`mailto:${message.email}`}
                          className="admin-secondary-cell admin-message-email"
                        >
                          {message.email}
                        </a>
                      </td>
                      <td>
                        <p className="admin-message-preview">{message.message}</p>
                      </td>
                      <td className="whitespace-nowrap">
                        {formatDate(message.created_at)}
                      </td>
                      <td>
                        <span
                          className={`admin-badge admin-badge--${statusTone(message.status)}`}
                        >
                          {STATUS_LABELS[message.status]}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() =>
                            setExpanded((current) =>
                              current === message._id ? null : message._id
                            )
                          }
                          className="admin-icon-action"
                          aria-expanded={isOpen}
                          aria-label={`${isOpen ? "Hide" : "Show"} message from ${message.email}`}
                          title={isOpen ? "Hide message" : "Show message"}
                        >
                          {isOpen ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="admin-message-detail-row">
                        <td colSpan={6}>
                          <MessageDetail
                            message={message}
                            busy={busyId === message._id}
                            onStatusChange={changeStatus}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>

          {!loading && messages.length === 0 && (
            <div className="admin-empty">
              <p className="admin-empty-title">{emptyTitle}</p>
              <p className="admin-empty-copy">{emptyCopy}</p>
            </div>
          )}
        </div>

        <footer className="admin-table-footer">
          <span>
            Showing {start.toLocaleString()}–{end.toLocaleString()} of{" "}
            {total.toLocaleString()}
          </span>
          <div className="admin-pagination">
            <button
              type="button"
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              disabled={page <= 1 || loading}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
              disabled={page >= totalPages || loading}
              aria-label="Next page"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
