import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, HelpCircle, LifeBuoy, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCare } from "@/lib/careloop/store";
import type {
  SupportCategory,
  SupportTicket,
  SupportTicketStatus,
} from "@/lib/careloop/clinical-records";
import { PageHeading } from "./shared";

const SUPPORT_FAQS = [
  {
    q: "How do I update my doctor profile, qualifications, or registration number?",
    a: "Open Digital Prescriptions (Prescribe) or the Doctor Overview header and edit your qualifications and registration number. Changes save across page reloads and appear on printed prescriptions.",
  },
  {
    q: "Why does the AI Doctor Brief say information is missing?",
    a: "CareLoop never invents clinical facts. If a patient has not submitted pre-visit intake, vitals, or lab reports, the brief flags those sections explicitly so the clinician can confirm them directly.",
  },
  {
    q: "Does requesting Ayurvedic treatment replace my current prescription?",
    a: "No. Your existing modern prescription remains active and unchanged. A request notifies your assigned doctor, who reviews safety and may create a referral to a qualified Ayurvedic Practitioner.",
  },
  {
    q: "How do I download or print a finalized prescription?",
    a: "Open any finalized prescription preview and click Print prescription (uses browser print) or Download copy (saves a formatted HTML copy with CareLoop branding and clinician details).",
  },
  {
    q: "How do notifications work across roles?",
    a: "Click the bell icon in the header to view role-specific notifications, mark individual items or all items as read, and jump directly to related prescriptions, referrals, or support tickets.",
  },
  {
    q: "What should I do in a medical emergency?",
    a: "Do not wait for a support ticket or chat response. Call 112 immediately or go to the nearest 24-hour emergency department.",
  },
];

const STATUS_BADGE: Record<SupportTicketStatus, string> = {
  open: "bg-warning/15 text-warning",
  in_progress: "bg-primary/15 text-primary",
  resolved: "bg-success/15 text-success",
  closed: "bg-muted text-muted-foreground",
};

export function SupportView() {
  const { state, activeUser, supportTickets, createSupportTicket, updateSupportTicketStatus } =
    useCare();
  const isAdmin = state.role === "admin";
  const [faqQuery, setFaqQuery] = useState("");
  const [category, setCategory] = useState<SupportCategory>("technical");
  const [email, setEmail] = useState(activeUser.email?.includes("@") ? activeUser.email : "");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [submittedTicket, setSubmittedTicket] = useState<SupportTicket | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (activeUser.email?.includes("@")) {
      setEmail((prev) => prev || activeUser.email || "");
    }
  }, [activeUser.email]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return SUPPORT_FAQS;
    return SUPPORT_FAQS.filter(
      (f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q),
    );
  }, [faqQuery]);

  const visibleTickets = useMemo(() => {
    if (isAdmin) return supportTickets;
    return supportTickets.filter(
      (tItem) => tItem.userId === activeUser.id || tItem.userRole === state.role,
    );
  }, [activeUser.id, isAdmin, state.role, supportTickets]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createSupportTicket({
      userName: activeUser.name,
      contactEmail: email,
      category,
      subject,
      description,
    });
    if (!res.ok || !res.ticket) {
      const nextErrors = res.errors ?? ["Could not submit support ticket."];
      setErrors(nextErrors);
      toast.error(nextErrors[0] ?? "Please check the required support ticket fields.");
      if (nextErrors.some((msg) => /email/i.test(msg))) {
        document.getElementById("sup-email")?.focus();
      } else if (nextErrors.some((msg) => /subject/i.test(msg))) {
        document.getElementById("sup-subject")?.focus();
      } else if (nextErrors.some((msg) => /description/i.test(msg))) {
        document.getElementById("sup-desc")?.focus();
      }
      return;
    }
    setErrors([]);
    setSubmittedTicket(res.ticket);
    setSubject("");
    setDescription("");
    toast.success(`Support ticket ${res.ticket.id} saved and sent to Reception/Admin.`);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Get Support"
        subtitle="Search help articles, submit a support request, and track ticket updates."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <LifeBuoy className="h-4 w-4 text-primary" />
              Submit a support request
            </CardTitle>
            <CardDescription>
              Logged in as <strong>{activeUser.name}</strong> ({state.role ?? "user"}). Tickets are
              stored with a unique ID and routed to Reception/Admin.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {submittedTicket && (
              <div className="mb-4 rounded-xl border border-success/30 bg-success/10 p-3.5 text-sm">
                <p className="flex items-center gap-2 font-semibold text-success">
                  <CheckCircle2 className="h-4 w-4" />
                  Ticket submitted successfully
                </p>
                <p className="mt-1 text-xs text-foreground">
                  Ticket ID: <strong>{submittedTicket.id}</strong> · Status:{" "}
                  <span className="capitalize">{submittedTicket.status.replace("_", " ")}</span>
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Name</Label>
                  <Input value={activeUser.name} readOnly className="bg-muted/50" />
                </div>
                <div className="space-y-1.5">
                  <Label>Role</Label>
                  <Input value={state.role ?? ""} readOnly className="bg-muted/50 capitalize" />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="sup-email">Contact email *</Label>
                  <Input
                    id="sup-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.length > 0) setErrors([]);
                    }}
                    placeholder="you@example.com"
                  />
                  {!activeUser.email?.includes("@") && (
                    <p className="text-[11px] text-muted-foreground">
                      Enter a reply email address for status updates.
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sup-cat">Issue category</Label>
                  <Select value={category} onValueChange={(v) => setCategory(v as SupportCategory)}>
                    <SelectTrigger id="sup-cat">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="technical">Technical issue</SelectItem>
                      <SelectItem value="account">Account & login</SelectItem>
                      <SelectItem value="appointment">Appointments</SelectItem>
                      <SelectItem value="prescription">Prescriptions</SelectItem>
                      <SelectItem value="general">General enquiry</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sup-subject">Subject *</Label>
                <Input
                  id="sup-subject"
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    if (submittedTicket) setSubmittedTicket(null);
                    if (errors.length > 0) setErrors([]);
                  }}
                  placeholder="Brief summary of the issue"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sup-desc">Description *</Label>
                <Textarea
                  id="sup-desc"
                  rows={4}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (submittedTicket) setSubmittedTicket(null);
                    if (errors.length > 0) setErrors([]);
                  }}
                  placeholder="Describe what happened and any steps to reproduce (minimum 10 characters)."
                />
              </div>

              {errors.length > 0 && (
                <ul
                  role="alert"
                  className="space-y-1 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger"
                >
                  {errors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              )}

              <Button type="submit" className="w-full sm:w-auto">
                <Send className="h-4 w-4" />
                Submit support ticket
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <HelpCircle className="h-4 w-4 text-primary" />
              Frequently asked questions
            </CardTitle>
            <CardDescription>Quick answers for patients, doctors, and care staff.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
                placeholder="Search help topics..."
                className="pl-9"
              />
            </div>
            <div className="space-y-3">
              {filteredFaqs.length === 0 ? (
                <p className="text-sm text-muted-foreground">No FAQ entries match your search.</p>
              ) : (
                filteredFaqs.map((faq) => (
                  <div key={faq.q} className="rounded-xl border border-border p-3.5 text-sm">
                    <p className="font-medium">{faq.q}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{faq.a}</p>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {isAdmin ? "All support tickets (Reception/Admin queue)" : "Your support tickets"}
          </CardTitle>
          <CardDescription>
            {isAdmin
              ? "Update ticket status and send responses back to the requester."
              : "Track progress and staff updates for submitted requests."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {visibleTickets.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No support tickets submitted yet.
            </p>
          ) : (
            <div className="space-y-3">
              {visibleTickets.map((ticket) => (
                <div key={ticket.id} className="rounded-xl border border-border p-4 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {ticket.id} — {ticket.subject}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {ticket.userName} ({ticket.userRole}) · {ticket.contactEmail} ·{" "}
                        {ticket.category} · {new Date(ticket.createdAt).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_BADGE[ticket.status]}`}
                    >
                      {ticket.status.replace("_", " ")}
                    </span>
                  </div>
                  <p className="mt-2 text-muted-foreground">{ticket.description}</p>
                  {ticket.staffResponse && (
                    <div className="mt-2 rounded-lg bg-muted/50 p-2.5 text-xs">
                      <span className="font-semibold">Staff response: </span>
                      {ticket.staffResponse}
                    </div>
                  )}
                  {isAdmin && (
                    <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center">
                      <Input
                        placeholder="Optional response to requester..."
                        value={replyDrafts[ticket.id] ?? ticket.staffResponse ?? ""}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                        }
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const reply = (
                            replyDrafts[ticket.id] ??
                            ticket.staffResponse ??
                            ""
                          ).trim();
                          if (!reply) {
                            toast.error("Enter a response message before saving.");
                            return;
                          }
                          updateSupportTicketStatus({
                            ticketId: ticket.id,
                            status: ticket.status === "open" ? "in_progress" : ticket.status,
                            staffResponse: reply,
                          });
                          toast.success(`Response saved for ticket ${ticket.id}.`);
                        }}
                      >
                        Save reply
                      </Button>
                      <Select
                        value={ticket.status}
                        onValueChange={(nextStatus) => {
                          updateSupportTicketStatus({
                            ticketId: ticket.id,
                            status: nextStatus as SupportTicketStatus,
                            staffResponse: replyDrafts[ticket.id] ?? ticket.staffResponse ?? "",
                          });
                          toast.success(
                            `Ticket ${ticket.id} marked ${nextStatus.replace("_", " ")}.`,
                          );
                        }}
                      >
                        <SelectTrigger className="w-full sm:w-40">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="open">Open</SelectItem>
                          <SelectItem value="in_progress">In Progress</SelectItem>
                          <SelectItem value="resolved">Resolved</SelectItem>
                          <SelectItem value="closed">Closed</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
