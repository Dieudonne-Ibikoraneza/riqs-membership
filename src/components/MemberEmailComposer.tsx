"use client";

import { useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Maximize2, Minus, Paperclip, Send, X } from "lucide-react";
import { toast } from "sonner";
import { isAxiosError } from "axios";
import { RichTextEditor } from "@/components/RichTextEditor";
import { Button } from "@/components/ui/button";
import { sendAdminEmail } from "@/lib/api/admin";
import { sanitizeRichText } from "@/lib/rich-text";

type Attachment = { id: number; file: File };

export function MemberEmailComposer({
  open,
  minimized,
  memberIds,
  memberName,
  onMinimizedChange,
  onClose,
  onSent,
}: {
  open: boolean;
  minimized: boolean;
  memberIds: string[];
  memberName?: string;
  onMinimizedChange: (minimized: boolean) => void;
  onClose: () => void;
  onSent?: () => void;
}) {
  const bodyId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const nextAttachmentId = useRef(0);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [sending, setSending] = useState(false);
  const recipientCount = memberIds.length;
  const recipientLabel = `${recipientCount} recipient${recipientCount === 1 ? "" : "s"}`;

  const message = useMemo(() => {
    if (!body) return "";
    const template = document.createElement("template");
    template.innerHTML = sanitizeRichText(body);
    if (!template.content.textContent?.trim()) return "";

    for (const link of template.content.querySelectorAll<HTMLAnchorElement>('a[href^="/"]')) {
      const href = link.getAttribute("href");
      if (href) link.setAttribute("href", new URL(href, window.location.origin).href);
    }
    return template.innerHTML;
  }, [body]);

  const addAttachments = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.currentTarget.files ?? []).map(file => ({ id: nextAttachmentId.current++, file }));
    setAttachments(current => [...current, ...picked]);
    event.currentTarget.value = "";
  };

  const canSend = recipientCount > 0 && Boolean(subject.trim() && message) && !sending;
  const send = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      const form = new FormData();
      form.append("recipientType", "selected");
      form.append("memberIds", JSON.stringify(memberIds));
      form.append("subject", subject);
      form.append("body", message);
      attachments.forEach(({ file }) => form.append("attachments", file));
      await sendAdminEmail(form);

      toast.success(`Email sent to ${memberName || recipientLabel}.`);
      setSubject("");
      setBody("");
      setAttachments([]);
      onClose();
      onSent?.();
    } catch (error) {
      const message = isAxiosError<{ error?: string }>(error) ? error.response?.data?.error : undefined;
      toast.error(message || "Failed to send email. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <AnimatePresence>
      {open && recipientCount > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0, height: minimized ? 48 : 520 }}
          exit={{ opacity: 0, y: 25 }}
          transition={{ type: "spring", damping: 28, stiffness: 225 }}
          className="fixed inset-x-2 bottom-0 z-[90] flex max-h-[80dvh] flex-col overflow-hidden border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:left-auto sm:right-6 sm:w-[480px]"
          aria-busy={sending}
        >
          <div className="flex h-12 shrink-0 items-center justify-between gap-2 bg-navy px-4 text-white">
            <button
              type="button"
              aria-expanded={!minimized}
              aria-controls={bodyId}
              onClick={() => onMinimizedChange(!minimized)}
              className="min-w-0 flex-1 truncate text-left text-sm font-semibold"
            >
              {memberName ? `New Message to ${memberName}` : `New Message (${recipientLabel})`}
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-white/70 hover:bg-white/20 hover:text-white"
              aria-label={minimized ? "Expand message" : "Minimize message"}
              onClick={() => onMinimizedChange(!minimized)}
            >
              {minimized ? <Maximize2 className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-white/70 hover:bg-white/20 hover:text-white"
              aria-label="Close message"
              disabled={sending}
              onClick={onClose}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div id={bodyId} className={minimized ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
            <input
              type="text"
              aria-label="Subject"
              placeholder="Subject"
              value={subject}
              onChange={event => setSubject(event.target.value)}
              disabled={sending}
              className="h-11 shrink-0 border-b border-zinc-200 bg-transparent px-4 text-sm outline-none focus-visible:border-gold dark:border-zinc-800"
            />
            <div className="min-h-0 flex-1 overflow-y-auto bg-zinc-50 p-3 dark:bg-zinc-950" inert={sending}>
              <RichTextEditor
                value={body}
                onChange={setBody}
                ariaLabel="Message"
                placeholder="Write your message here…"
                sanitizeContent={sanitizeRichText}
                fillHeight
              />
            </div>

            {attachments.length > 0 && (
              <ul aria-label="Attachments" className="max-h-24 shrink-0 space-y-1 overflow-y-auto border-t border-zinc-200 px-3 py-2 dark:border-zinc-800">
                {attachments.map(({ id, file }) => (
                  <li key={id} className="flex items-center gap-2 rounded border border-zinc-200 px-2 text-xs dark:border-zinc-800">
                    <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate" title={file.name}>{file.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      aria-label={`Remove ${file.name}`}
                      disabled={sending}
                      onClick={() => setAttachments(current => current.filter(attachment => attachment.id !== id))}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-zinc-200 px-3 py-3 dark:border-zinc-800">
              <input ref={fileInput} type="file" multiple hidden onChange={addAttachments} disabled={sending} />
              <Button type="button" variant="outline" disabled={sending} onClick={() => fileInput.current?.click()}>
                <Paperclip className="h-4 w-4" /> Attach files
              </Button>
              <Button type="button" disabled={!canSend} className="bg-navy px-6 text-white hover:bg-navy/90" onClick={send}>
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {sending ? "Sending…" : "Send"}
              </Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
