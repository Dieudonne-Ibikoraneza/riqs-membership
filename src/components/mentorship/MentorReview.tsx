"use client";

import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { ArrowUpCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { logbookServices } from "@/services/logbook.services";
import { queryKeys } from "@/services/queryKeys";

interface MentorReviewProps {
  mentee: {
    applicationId: string;
    name: string;
    assignmentStatus?: string;
    upgradeRequested?: boolean;
    mentorRecommended?: boolean;
    mentorRecommendationUrl?: string;
    entriesCount: number;
    yearOneReportUrl?: string;
    yearTwoReportUrl?: string;
  };
}

export function MentorReview({ mentee }: MentorReviewProps) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const notesId = useId();
  const queryClient = useQueryClient();
  const hasDocuments = mentee.entriesCount >= 2 && Boolean(mentee.yearOneReportUrl && mentee.yearTwoReportUrl);

  const review = useMutation({
    mutationFn: (recommend: boolean) => logbookServices.submitMentorRecommendation({
      applicationId: mentee.applicationId,
      recommend,
      mentorNotes: notes.trim() || undefined,
    }),
    onSuccess: (result, recommend) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.mentorship.mentees() });
      if (recommend) {
        toast.success("Applicant recommended for reviewer assessment.");
      } else if (result.notificationSent === false) {
        toast.warning("Corrections requested. The graduate can see your notes in the portal, but the email could not be sent.");
      } else if (result.notificationSent) {
        toast.success("Corrections requested and email sent to the graduate.");
      } else {
        toast.success("Corrections requested. The graduate can now replace files and resubmit.");
      }
      setOpen(false);
      setNotes("");
    },
    onError: (error) => {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.mentorship.mentees() });
      }
      toast.error(axios.isAxiosError(error) ? error.response?.data?.error || "Could not save your decision." : "Could not save your decision.");
    },
  });

  if (mentee.assignmentStatus === "Correction_Required") {
    return <Badge variant="outline" className="border-amber-300 text-amber-700 dark:text-amber-300">Awaiting graduate corrections</Badge>;
  }
  if (!mentee.upgradeRequested || mentee.assignmentStatus !== "Pending_Mentor") {
    return mentee.mentorRecommended || mentee.mentorRecommendationUrl
      ? <Badge variant="outline">Recommended for Review</Badge>
      : null;
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (review.isPending) return;
      setOpen(next);
      if (!next) setNotes("");
    }}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700">
          <ArrowUpCircle className="h-4 w-4" /> Review Upgrade
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Review {mentee.name}&apos;s upgrade request</DialogTitle>
          <DialogDescription>Recommend the request to the reviewer board or return it to the graduate for corrections.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={notesId}>Notes (required for corrections)</Label>
          <Textarea
            id={notesId}
            value={notes}
            maxLength={2000}
            disabled={review.isPending}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Which logbook or CPD file should the graduate replace, and why?"
          />
          {!hasDocuments && <p className="text-sm text-muted-foreground">Both logbooks and both years of CPD activities are required for a recommendation.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={review.isPending || !notes.trim()} onClick={() => review.mutate(false)}>
            Request Corrections
          </Button>
          <Button disabled={review.isPending || !hasDocuments} onClick={() => review.mutate(true)}>
            Recommend Applicant
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
