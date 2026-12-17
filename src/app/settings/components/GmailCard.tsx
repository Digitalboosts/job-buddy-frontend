'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Inbox,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import {
  ApiError,
  connectGmail,
  disconnectGmail,
  getGmailMessages,
  getGmailStatus,
  type GmailMessage,
  type GmailStatus,
} from '@/lib/api';

type BannerTone = 'success' | 'info' | 'warning' | 'danger';
type Banner = { tone: BannerTone; text: string };

// The ?gmail=<result> value the OAuth callback redirects back with (see the Gmail connect flow).
const GMAIL_RESULTS: Record<string, Banner> = {
  connected: { tone: 'success', text: 'Gmail connected.' },
  denied: {
    tone: 'info',
    text: 'Gmail was not connected. Read access is needed to track job emails.',
  },
  invalid_state: { tone: 'warning', text: 'The connection link expired. Please try again.' },
  error: { tone: 'danger', text: 'Something went wrong connecting Gmail. Please try again.' },
};

export default function GmailCard() {
  const [status, setStatus] = useState<GmailStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState('');

  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState('');
  // A reconnect/connect prompt shown in the not-connected view (e.g. after 403 access revoked).
  const [connectNote, setConnectNote] = useState('');

  const [messages, setMessages] = useState<GmailMessage[] | null>(null);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState<{ text: string; retry: boolean } | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const [banner, setBanner] = useState<Banner | null>(null);

  const loadMessages = async () => {
    setMessagesLoading(true);
    setMessagesError(null);
    try {
      const result = await getGmailMessages();
      setMessages(result.messages);
      setStatus((prev) =>
        prev
          ? { ...prev, connected: true, email: result.email }
          : { connected: true, email: result.email, connected_at: null }
      );
    } catch (e) {
      // 403/404 mean the connection is gone — the backend already cleared it; show connect state.
      if (e instanceof ApiError && (e.status === 403 || e.status === 404)) {
        setStatus({ connected: false, email: null, connected_at: null });
        setMessages(null);
        setConnectNote(e.message);
        return;
      }
      if (e instanceof ApiError && e.status === 502) {
        setMessagesError({ text: e.message, retry: true });
        return;
      }
      if (e instanceof ApiError && e.status === 503) {
        setMessagesError({ text: e.message, retry: false });
        return;
      }
      setMessagesError({
        text: e instanceof Error ? e.message : 'Could not read your emails.',
        retry: true,
      });
    } finally {
      setMessagesLoading(false);
    }
  };

  const loadStatus = async () => {
    setStatusLoading(true);
    setStatusError('');
    try {
      const result = await getGmailStatus();
      setStatus(result);
      if (result.connected) void loadMessages();
    } catch (e) {
      // 401 is handled globally by the API client (session expired → login).
      setStatusError(e instanceof Error ? e.message : 'Could not check your Gmail connection.');
    } finally {
      setStatusLoading(false);
    }
  };

  // On load: show any ?gmail= callback result, strip it from the URL, then check the status.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('gmail');
    if (result) {
      setBanner(GMAIL_RESULTS[result] ?? { tone: 'info', text: 'Gmail connection updated.' });
      const url = new URL(window.location.href);
      url.searchParams.delete('gmail');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
    void loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConnect = async () => {
    setConnecting(true);
    setConnectError('');
    setConnectNote('');
    try {
      const { authorization_url } = await connectGmail();
      // Full-page redirect to Google's consent screen; the page navigates away here.
      window.location.href = authorization_url;
    } catch (e) {
      setConnecting(false);
      setConnectError(
        e instanceof ApiError && e.status === 503
          ? 'Gmail connection is unavailable right now.'
          : e instanceof Error
            ? e.message
            : 'Could not start the Gmail connection.'
      );
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      const result = await disconnectGmail();
      setStatus({ connected: false, email: null, connected_at: null });
      setMessages(null);
      setMessagesError(null);
      setConnectNote('');
      setBanner({ tone: 'success', text: result.message || 'Gmail disconnected.' });
    } catch (e) {
      setBanner({
        tone: 'danger',
        text: e instanceof Error ? e.message : 'Could not disconnect Gmail.',
      });
    } finally {
      setDisconnecting(false);
      setConfirmOpen(false);
    }
  };

  const connected = status?.connected === true;

  return (
    <section className="card max-w-2xl overflow-hidden fade-in" aria-label="Gmail tracking">
      <div className="flex items-start gap-3 border-b border-border bg-gradient-to-br from-primary/5 via-card to-card p-5 sm:p-6">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
          <Mail size={18} />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">Gmail</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Track application, interview, offer and rejection emails automatically.
          </p>
        </div>
        {connected && (
          <span className="ml-auto inline-flex items-center gap-1.5 self-start rounded-full border border-success/25 bg-success/10 px-3 py-1 text-xs font-medium text-success">
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            Connected
          </span>
        )}
      </div>

      <div className="p-5 sm:p-6">
        {banner && <BannerAlert banner={banner} onClose={() => setBanner(null)} />}

        {statusLoading && !status ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 size={15} className="animate-spin" />
            Checking your Gmail connection…
          </div>
        ) : connected ? (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  Connected as{' '}
                  <span className="font-semibold">{status?.email || 'your Gmail account'}</span>
                </p>
                {status?.connected_at && (
                  <p className="mt-0.5 text-2xs text-muted-foreground">
                    Connected on{' '}
                    {new Date(status.connected_at).toLocaleDateString(undefined, {
                      dateStyle: 'medium',
                    })}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={disconnecting}
                className="btn-ghost text-xs text-danger disabled:opacity-50"
              >
                Disconnect
              </button>
            </div>

            <div className="mt-5 border-t border-border pt-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">Recent job emails</h3>
                <button
                  type="button"
                  onClick={() => void loadMessages()}
                  disabled={messagesLoading}
                  className="btn-ghost px-2 py-1 text-2xs disabled:opacity-50"
                  title="Refresh"
                  aria-label="Refresh emails"
                >
                  <RefreshCw size={13} className={messagesLoading ? 'animate-spin' : ''} />
                </button>
              </div>

              {messagesLoading ? (
                <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                  <Loader2 size={15} className="animate-spin" />
                  Reading your inbox… this can take a few seconds.
                </div>
              ) : messagesError ? (
                <div className="space-y-3">
                  <Alert tone="danger">{messagesError.text}</Alert>
                  {messagesError.retry && (
                    <button onClick={() => void loadMessages()} className="btn-ghost text-xs">
                      <RefreshCw size={13} /> Retry
                    </button>
                  )}
                </div>
              ) : messages && messages.length > 0 ? (
                <ul className="space-y-2">
                  {messages.map((message) => (
                    <EmailRow key={message.id} message={message} />
                  ))}
                </ul>
              ) : (
                <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                  <Inbox size={16} className="flex-shrink-0" />
                  No job-related emails in the last 30 days.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div>
            {statusError && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <div className="flex-1">
                  <Alert tone="warning">
                    Couldn&apos;t check your Gmail connection: {statusError}
                  </Alert>
                </div>
                <button onClick={() => void loadStatus()} className="btn-ghost text-xs">
                  <RefreshCw size={13} /> Check again
                </button>
              </div>
            )}
            <p className="text-sm text-muted-foreground">
              Connect your Gmail to automatically track application, interview, offer and rejection
              emails. Read-only access — JobBuddy never reads email bodies, stores your messages or
              asks for your password.
            </p>
            {connectNote && (
              <div className="mt-3">
                <Alert tone="warning">{connectNote}</Alert>
              </div>
            )}
            {connectError && (
              <div className="mt-3">
                <Alert tone="danger">{connectError}</Alert>
              </div>
            )}
            <button
              type="button"
              onClick={() => void handleConnect()}
              disabled={connecting}
              className="btn-primary glow-primary mt-4 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {connecting ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
              Connect Gmail
            </button>
            <p className="mt-3 flex items-center gap-1.5 text-2xs text-muted-foreground">
              <ShieldCheck size={12} className="flex-shrink-0" />
              Read-only Gmail access, granted through Google. You can disconnect any time.
            </p>
          </div>
        )}
      </div>

      <ConfirmDisconnectDialog
        open={confirmOpen}
        busy={disconnecting}
        email={status?.email}
        onClose={() => !disconnecting && setConfirmOpen(false)}
        onConfirm={() => void handleDisconnect()}
      />
    </section>
  );
}

function EmailRow({ message }: { message: GmailMessage }) {
  const sender = parseSender(message.sender);
  return (
    <li className="rounded-xl border border-border bg-card p-3 transition-shadow hover:shadow-sm sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
          {message.subject || '(No subject)'}
        </p>
        <span className="flex flex-shrink-0 items-center gap-1 text-2xs text-muted-foreground">
          <Clock size={11} />
          {formatEmailDate(message)}
        </span>
      </div>
      <p className="mt-0.5 truncate text-xs text-muted-foreground" title={message.sender}>
        {sender.name ? (
          <>
            <span className="text-foreground">{sender.name}</span>
            {sender.email && <span> · {sender.email}</span>}
          </>
        ) : (
          sender.email
        )}
      </p>
      {message.snippet && (
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {message.snippet}
        </p>
      )}
    </li>
  );
}

function ConfirmDisconnectDialog({
  open,
  busy,
  email,
  onClose,
  onConfirm,
}: {
  open: boolean;
  busy: boolean;
  email?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} className="fixed inset-0 z-50">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl">
          <button
            onClick={onClose}
            disabled={busy}
            className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground disabled:opacity-50"
            aria-label="Close"
          >
            <X size={16} />
          </button>
          <AlertCircle size={26} className="mb-4 text-warning" />
          <DialogTitle className="text-lg font-semibold text-foreground">
            Disconnect Gmail?
          </DialogTitle>
          <p className="mt-2 text-sm text-muted-foreground">
            JobBuddy will stop tracking your job emails and remove its read-only access
            {email ? ` to ${email}` : ''}. You can reconnect any time.
          </p>
          <div className="mt-5 flex gap-2">
            <button
              onClick={onClose}
              disabled={busy}
              className="btn-ghost flex-1 justify-center py-2.5"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={busy}
              className="btn-danger flex-1 justify-center py-2.5 disabled:opacity-50"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : null}
              Disconnect
            </button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

function BannerAlert({ banner, onClose }: { banner: Banner; onClose: () => void }) {
  return (
    <div
      className={`mb-4 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${toneClass(banner.tone)}`}
      role="status"
    >
      {banner.tone === 'success' ? (
        <CheckCircle2 size={14} className="mt-px flex-shrink-0" />
      ) : (
        <AlertCircle size={14} className="mt-px flex-shrink-0" />
      )}
      <span className="flex-1">{banner.text}</span>
      <button
        onClick={onClose}
        className="flex-shrink-0 opacity-60 hover:opacity-100"
        aria-label="Dismiss"
      >
        <X size={13} />
      </button>
    </div>
  );
}

function Alert({ tone, children }: { tone: BannerTone; children: React.ReactNode }) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${toneClass(tone)}`}
    >
      {tone === 'success' ? (
        <CheckCircle2 size={14} className="mt-px flex-shrink-0" />
      ) : (
        <AlertCircle size={14} className="mt-px flex-shrink-0" />
      )}
      <span>{children}</span>
    </div>
  );
}

function toneClass(tone: BannerTone): string {
  switch (tone) {
    case 'success':
      return 'border-success/25 bg-success/10 text-success';
    case 'warning':
      return 'border-warning/25 bg-warning/10 text-warning';
    case 'danger':
      return 'border-danger/25 bg-danger/10 text-danger';
    default:
      return 'border-info/25 bg-info/10 text-info';
  }
}

/** "Name <email@x.com>" → { name, email }; falls back to the raw string as the email. */
function parseSender(raw: string): { name: string; email: string } {
  const match = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (match) return { name: match[1].trim(), email: match[2].trim() };
  return { name: '', email: raw.trim() };
}

function formatEmailDate(message: GmailMessage): string {
  if (message.received_at) {
    const time = Date.parse(message.received_at);
    if (!Number.isNaN(time)) {
      return new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    }
  }
  return message.date || '';
}
