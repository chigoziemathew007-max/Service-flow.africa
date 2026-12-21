import React, { useEffect, useState } from 'react';
import { ArrowLeft, Search, ChevronDown, ChevronUp, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { collection, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  HELP_ARTICLES,
  matchHelpArticles,
  QUICK_TROUBLESHOOT_TOPICS,
  runAutomatedTroubleshooter,
  type AutoSupportReply,
} from '../data/helpContent';
import { formatDate, friendlyFirestoreMessage } from '../lib/format';
import { trackConversionEvent, useDocumentSeo } from '../lib/seo';
import { useApp } from '../contexts/AppContext';
import type { SupportTicket } from '../types/models';
import { btnPrimary, FieldLabel, inputClass, StatusText } from '../components/UiPrimitives';

export function HelpCentrePage() {
  useDocumentSeo(
    'Help Centre & Support – ServiceFlow Africa',
    'Search tutorials, troubleshoot Paystack billing, learn how to export PDFs, or open a tracked support ticket.'
  );

  const { user, business, navigate, notify } = useApp();
  const [search, setSearch] = useState('');
  const [openArticle, setOpenArticle] = useState<string | null>(HELP_ARTICLES[0].id);
  const [botInput, setBotInput] = useState('');
  const [botReply, setBotReply] = useState<AutoSupportReply | null>(null);

  // Support ticket form
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Payments & Billing');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ticketSent, setTicketSent] = useState(false);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const matches = matchHelpArticles(search);

  useEffect(() => {
    trackConversionEvent('page_view', '/help');
  }, []);

  useEffect(() => {
    if (!user) return;
    getDocs(query(collection(db, 'supportTickets'), where('ownerId', '==', user.uid), limit(25)))
      .then((snap) =>
        setTickets(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as SupportTicket) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        )
      )
      .catch(() => {});
  }, [user, ticketSent]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth');
      return;
    }
    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      const id = `tkt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const payload: SupportTicket = {
        ownerId: user.uid,
        ...(business?.id ? { businessId: business.id } : {}),
        userEmail: user.email || '',
        subject: subject.trim(),
        category,
        message: message.trim(),
        status: 'open',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'supportTickets', id), payload);
      setTicketSent(true);
      setSubject('');
      setMessage('');
      notify('Support ticket submitted. Track its status below.', 'success');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f9f8] text-[#111c18]">
      <header className="sticky top-0 z-40 bg-white border-b border-[#dfe5e2]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate(user ? '/dashboard' : '/')}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#52605b] hover:text-[#0f1f1b] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {user ? 'Back to Dashboard' : 'Back to Home'}
          </button>
          <span className="font-display font-extrabold text-base text-[#0f1f1b]">ServiceFlow Africa</span>
          <button
            type="button"
            onClick={() => navigate('/pricing')}
            className="text-sm font-semibold text-[#047857] hover:underline cursor-pointer"
          >
            Pricing
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        {/* Search Hero */}
        <section className="text-center max-w-2xl mx-auto">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#0f1f1b] tracking-tight">
            Self-Service Help Centre
          </h1>
          <p className="text-sm sm:text-base text-[#52605b] mt-2">
            Instant answers from verified documentation — no waiting on email replies.
          </p>
          <div className="relative mt-6">
            <Search className="w-4 h-4 text-[#7c8a85] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (e.target.value.length >= 4) {
                  trackConversionEvent('help_search', '/help', e.target.value);
                }
              }}
              placeholder="Search payment activation, PDFs, cancel plan, booking link, export..."
              className={`${inputClass} pl-11 py-3.5 text-sm`}
            />
          </div>
        </section>

        {/* Deterministic Instant Troubleshooter (No Paid AI API) */}
        <section className="bg-white border border-[#dfe5e2] rounded-xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0f1f1b]">Instant Automated Troubleshooter</h2>
            <p className="text-xs text-[#52605b] mt-0.5">
              Built-in deterministic support logic — instant answers for common questions without external AI fees.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_TROUBLESHOOT_TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => {
                  setBotInput(topic);
                  setBotReply(runAutomatedTroubleshooter(topic));
                }}
                className="px-3 py-1.5 text-xs font-semibold bg-[#f7f9f8] hover:bg-[#edf2ef] border border-[#dfe5e2] rounded-lg cursor-pointer"
              >
                {topic}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setBotReply(runAutomatedTroubleshooter(botInput));
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={botInput}
              onChange={(e) => setBotInput(e.target.value)}
              placeholder="Ask about payment activation, refunds, PDFs, deposits, or referral links..."
              className={inputClass}
            />
            <button type="submit" className={`${btnPrimary} whitespace-nowrap`}>Get Instant Answer</button>
          </form>
          {botReply && (
            <div className={`rounded-lg p-4 text-sm border ${botReply.matched ? 'bg-[#ecfdf5] border-emerald-200 text-emerald-950' : 'bg-amber-50 border-amber-200 text-amber-950'}`}>
              <p className="text-xs font-bold uppercase tracking-wide mb-1">{botReply.topic}</p>
              <p className="leading-relaxed">{botReply.answer}</p>
              {botReply.actionLabel && botReply.actionPath && (
                <button
                  type="button"
                  onClick={() => navigate(botReply.actionPath!)}
                  className="mt-3 text-xs font-bold underline cursor-pointer"
                >
                  {botReply.actionLabel} →
                </button>
              )}
            </div>
          )}
        </section>

        {/* Searchable Knowledge Base */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0f1f1b]">
              {search.trim() ? `Matching guides (${matches.length})` : 'Step-by-step guides & troubleshooting'}
            </h2>
            {search.trim() && (
              <button type="button" onClick={() => setSearch('')} className="text-xs font-semibold text-[#047857] hover:underline cursor-pointer">
                Clear search
              </button>
            )}
          </div>

          {matches.length === 0 ? (
            <div className="bg-white border border-[#dfe5e2] rounded-xl p-6 text-center">
              <AlertCircle className="w-6 h-6 text-[#b45309] mx-auto mb-2" />
              <p className="text-sm font-bold text-[#0f1f1b]">No automated guide matched your question</p>
              <p className="text-xs text-[#52605b] mt-1">
                This issue requires human review. Please open a support ticket below so the platform team can investigate.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {matches.map((art) => {
                const open = openArticle === art.id;
                return (
                  <div key={art.id} className="bg-white border border-[#dfe5e2] rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenArticle(open ? null : art.id)}
                      className="w-full px-5 py-4 flex items-start justify-between gap-4 text-left cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-semibold text-[#047857]">{art.category}</p>
                        <h3 className="text-sm sm:text-base font-bold text-[#0f1f1b] mt-0.5">{art.title}</h3>
                        <p className="text-xs text-[#52605b] mt-1">{art.summary}</p>
                      </div>
                      {open ? <ChevronUp className="w-4 h-4 text-[#52605b] shrink-0 mt-1" /> : <ChevronDown className="w-4 h-4 text-[#52605b] shrink-0 mt-1" />}
                    </button>
                    {open && (
                      <div className="px-5 pb-5 pt-1 border-t border-[#edf2ef]">
                        <ol className="list-decimal list-inside space-y-2 text-sm text-[#35443f] mt-3 leading-relaxed">
                          {art.steps.map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Tracked Support Ticket Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
          <div className="lg:col-span-7 bg-white border border-[#dfe5e2] rounded-xl p-6">
            <h2 className="font-display text-lg font-bold text-[#0f1f1b]">Still unresolved? Open a support ticket</h2>
            <p className="text-xs text-[#52605b] mt-1 mb-5">
              Unresolved billing, technical, or account issues are flagged explicitly for human review — we never pretend an automated script resolved them.
            </p>

            {ticketSent && (
              <div className="mb-4 px-3.5 py-2.5 text-xs bg-[#ecfdf5] border border-emerald-200 text-emerald-900 rounded-lg flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Your ticket has been logged in the platform queue with status <strong>open</strong>.</span>
              </div>
            )}

            {!user ? (
              <div className="bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg p-5 text-sm text-[#52605b]">
                <p>Sign in to submit and track support tickets inside your account.</p>
                <button type="button" onClick={() => navigate('/auth')} className={`${btnPrimary} mt-4`}>
                  Sign In to Contact Support
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitTicket} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel label="Issue category" required />
                    <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                      <option>Payments &amp; Billing</option>
                      <option>Account &amp; Login</option>
                      <option>Quotations &amp; Invoices</option>
                      <option>Booking Page</option>
                      <option>Technical Bug</option>
                    </select>
                  </div>
                  <div>
                    <FieldLabel label="Short subject" required />
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="e.g. Paystack reference pending"
                      className={inputClass}
                      required
                      maxLength={140}
                    />
                  </div>
                </div>
                <div>
                  <FieldLabel label="Describe what happened (include transaction ref if billing)" required />
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className={inputClass}
                    required
                    maxLength={1500}
                  />
                </div>
                <button type="submit" disabled={submitting} className={btnPrimary}>
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Submit Support Ticket
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-5 bg-white border border-[#dfe5e2] rounded-xl p-6">
            <h2 className="font-display text-lg font-bold text-[#0f1f1b] mb-3">Your Support Tickets</h2>
            {!user ? (
              <p className="text-xs text-[#52605b]">Sign in to view ticket history and replies.</p>
            ) : tickets.length === 0 ? (
              <p className="text-xs text-[#52605b]">No open or past tickets.</p>
            ) : (
              <div className="divide-y divide-[#edf2ef] space-y-3 text-xs">
                {tickets.map((t) => (
                  <div key={t.id} className="pt-3 first:pt-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-[#0f1f1b]">{t.subject}</p>
                      <StatusText
                        label={t.status.replace('_', ' ')}
                        tone={t.status === 'resolved' ? 'good' : t.status === 'open' ? 'warn' : 'neutral'}
                      />
                    </div>
                    <p className="text-[#52605b] mt-0.5">{t.category} · {formatDate(t.createdAt)}</p>
                    {t.adminReply && (
                      <div className="mt-2 p-2.5 bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg text-[#111c18]">
                        <strong className="text-[#047857]">Support Reply:</strong> {t.adminReply}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
