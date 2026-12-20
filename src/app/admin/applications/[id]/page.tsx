"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { useListReturn } from "@/lib/list-navigation";
import { useRouter } from "next/navigation";
import { getNextReview, getApplicationDetail, submitReviewerAction, submitApproverDecision, verifyPayment, getMentorsForAssignment, assignMentorToApplication } from "@/lib/api/admin";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { applicantServices } from "@/services/applicant.services";
import { logbookServices, LogbookEntry } from "@/services/logbook.services";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import PDFViewer from "@/components/ui/pdf-viewer";
import ImageViewer from "@/components/ui/image-viewer";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ArrowLeft,
  Check,
  X,
  AlertTriangle,
  FileText,
  Download,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  Maximize2,
  Minimize2,
  Loader2,
  MoveHorizontal,
  ArrowRight,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { motion, AnimatePresence } from "framer-motion";
import { formatPracticeLocation } from "@/lib/utils";
import { FirmApplicationDetails, mapFirmApplicationDetails } from "@/components/FirmApplicationDetails";

function formatMonthYear(val?: string) {
  if (!val) return "";
  if (val.toLowerCase() === "present") return "Present";
  const [y, m] = val.split("-");
  if (!y || !m) return val;
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const mIdx = parseInt(m, 10) - 1;
  return months[mIdx] ? `${months[mIdx]} ${y}` : val;
}

interface PageProps {
  params: Promise<{ id: string }>;
}

function NextApplication({ id, reviewerId, listReturn }: { id: string; reviewerId: string; listReturn: string }) {
  const router = useRouter();
  const [navigating, startNavigation] = React.useTransition();
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["nextReview", reviewerId, id, listReturn],
    queryFn: () => getNextReview(id, listReturn),
    staleTime: 0,
    retry: 1,
  });

  async function openNext() {
    // Another reviewer or the head reviewer may have changed the queue.
    const result = await refetch();
    if (result.isError || !result.data) return;
    const query = listReturn.split("?")[1] || "page=1";
    const params = new URLSearchParams({ from: "applications", list: query });
    startNavigation(() => router.replace(`/admin/applications/${result.data}?${params}`));
  }

  const finished = !isError && !isFetching && data === null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {finished && <span role="status" className="text-sm text-muted-foreground">No more applications in this queue</span>}
      {isError && <span role="alert" className="text-sm text-red-600">Could not check the queue.</span>}
      <Button disabled={isFetching || navigating || finished} onClick={openNext}
        className="bg-navy text-white hover:bg-navy/90">
        {isError ? "Retry queue check" : "Next Application"}
        <ArrowRight className="ml-2 h-4 w-4" />
      </Button>
    </div>
  );
}

export default function Review({ params }: PageProps) {
  const { id } = React.use(params);
  const router = useRouter();
  const listReturn = useListReturn("/admin/applications");
  const { role } = useAuth();
  const queryClient = useQueryClient();
  const [app, setApp] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [userId, setUserId] = useState<string>("");

  useEffect(() => {
    try {
      const token = localStorage.getItem("riqs.auth.token");
      if (token) {
        const payload = JSON.parse(atob(token.split(".")[1]));
        if (payload.id) setUserId(payload.id);
      }
    } catch (e) {}
  }, []);

  // Fetch document types to resolve human-readable names
  const { data: docTypes = [] } = useQuery({
    queryKey: ["documentTypes"],
    queryFn: applicantServices.getDocumentTypes,
    staleTime: 5 * 60 * 1000,
  });

  const docTypeMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const dt of docTypes) {
      map[dt.code] = dt.name;
      map[dt.name.toLowerCase().replace(/[^a-z0-9]/g, "_")] = dt.name;
    }
    return map;
  }, [docTypes]);

  const formatLabel = (name: string): string => {
    if (!name) return "";
    return name
      .replace(/[-_]+/g, " ")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim();
  };

  // Helper to resolve documentType key -> display name
  const resolveDocName = (documentType: string): string => {
    // If the backend already provided a nice name with spaces, use it if it doesn't look like a raw key
    if (documentType.includes(' ') && documentType.charAt(0) === documentType.charAt(0).toUpperCase()) {
       return documentType;
    }

    // Strip suffix (e.g. certificate_2 -> certificate) for lookup
    const baseKey = documentType.replace(/_\d+$/, "");

    if (docTypeMap[documentType]) return docTypeMap[documentType];
    if (docTypeMap[baseKey]) return docTypeMap[baseKey];

    const sanitized = baseKey.toLowerCase().replace(/[^a-z0-9]/g, "_");
    if (docTypeMap[sanitized]) return docTypeMap[sanitized];
    
    return formatLabel(documentType);
  };

  const [activeDoc, setActiveDoc] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  const [dialog, setDialog] = useState<
    null | "approve" | "reject" | "correction" | "forward" | "submit_review_note" | "failPayment" | "forward_to_reviewers"
  >(null);
  const [note, setNote] = useState("");
  const [complianceStatus, setComplianceStatus] = useState<"Compliant" | "Non-compliant" | "">("");
  const [selectedCorrectionDocuments, setSelectedCorrectionDocuments] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const prevDoc = useRef(activeDoc);
  const documentsCardRef = useRef<HTMLDivElement>(null);
  const [direction, setDirection] = useState(0);
  const [selectedMentor, setSelectedMentor] = useState("");
  const [mentorSearch, setMentorSearch] = useState("");
  const [isMentorDialogOpen, setIsMentorDialogOpen] = useState(false);

  const canManageMentor = role === "Admin" || role === "Approver";
  const isGraduateApplication = app?.entityType === "Individual" && String(app?.category || "").toLowerCase().includes("graduate");
  const { data: mentorOptions } = useQuery({
    queryKey: ["admin", "assignmentMentors"],
    queryFn: getMentorsForAssignment,
    enabled: canManageMentor && isMentorDialogOpen,
  });
  const assignMentorMutation = useMutation({
    mutationFn: () => assignMentorToApplication(app.id, selectedMentor),
    onSuccess: (data) => {
      const assignment = data.assignment;
      setApp((prev: any) => ({
        ...prev,
        mentorship: {
          ...(prev.mentorship || {}),
          id: assignment.id,
          mentor: assignment.mentorName,
          contact: assignment.mentorContact || "",
          qualification: assignment.mentorQualification || "",
          mentorRegistrationNumber: assignment.mentorRegistrationNumber,
          requestedInstitutionalAssignment: false,
          isSelfAssigned: false,
          startedAt: assignment.createdAt ? new Date(assignment.createdAt).toISOString().split("T")[0] : new Date().toISOString().split("T")[0],
          progress: assignment.completedDurationMonths || 0,
        }
      }));
      setIsMentorDialogOpen(false);
      toast.success("Mentor assigned successfully.");
    },
    onError: (err: any) => toast.error(err.response?.data?.error || "Failed to assign mentor.")
  });

  const toggleFullscreen = (index: number) => {
    const el = document.getElementById(`viewer-container-${index}`);
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);


  useEffect(() => {
    async function loadData() {
      try {
        const [res, apcRes] = await Promise.all([
          getApplicationDetail(id),
          // Fetch APC records for the status banner
          import("@/lib/api/admin").then(m => m.getApcForApplication(id)).catch(() => ({ assessments: [] }))
        ]);

        const token = typeof window !== 'undefined' ? localStorage.getItem('riqs.auth.token') : '';
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

        // Real uploaded_documents rows first, then a synthetic tab for every education
        // record's own attached certificate (added post-approval via a Profile Edit
        // Request, stored separately from uploaded_documents) — this lets each certificate
        // preview inline in the same Documents Workbench instead of only downloading.
        const baseDocuments = (res.documents || []).map((d: any) => ({
          name: d.documentName || d.documentType,
          documentType: d.documentType,
          documentName: d.documentName,
          fileName: d.fileName,
          type: d.documentType.split('_').pop() || "DOC",
          url: `${baseUrl}/files/download/${d.id}?token=${token}`,
          originalFileUrl: d.fileUrl
        }));

        const certDocuments: any[] = [];
        const education = (res.education || []).map((e: any) => {
          const base = {
            degree: e.qualificationType,
            institution: e.institution,
            startMonthYear: new Date(e.startDate).toISOString().slice(0, 7),
            endMonthYear: e.endDate ? new Date(e.endDate).toISOString().slice(0, 7) : undefined
          };
          if (!e.certificateUrl) return base;
          const documentIndex = baseDocuments.length + certDocuments.length;
          const label = `${e.qualificationType || "Education"} Certificate`;
          certDocuments.push({
            name: label,
            documentType: 'education_certificate',
            documentName: label,
            fileName: e.certificateUrl.split('/').pop(),
            type: (e.certificateUrl.split('.').pop() || "DOC").toUpperCase(),
            url: `${baseUrl}/files/downloadByUrl?url=${encodeURIComponent(e.certificateUrl)}&token=${token}`,
            originalFileUrl: e.certificateUrl
          });
          return { ...base, documentIndex };
        });

        const documents = [...baseDocuments, ...certDocuments];

        const mappedApp = {
          id: res.application.id,
          applicantName: res.application.full_name,
          email: res.application.email,
          phone: res.application.phone_number || "Not provided",
          national_id_or_passport: res.application.national_id_or_passport || "Not provided",
          category: res.application.category_name,
          entityType: res.application.entityType || res.application.cat_entity_type || "Individual",
          firmDetails: mapFirmApplicationDetails(res.application),
          declarationsAccepted: res.application.agreedToDeclarations,
          practiceLocation: res.application.location,
          residencyAddress: res.application.residency_address,
          workAddress: res.application.work_address,
          gender: res.application.gender,
          nationality: res.application.nationality,
          dateOfBirth: res.application.date_of_birth ? new Date(res.application.date_of_birth).toISOString().split('T')[0] : null,
          yearsInProfession: res.application.years_in_profession,
          countryOfOrigin: res.application.country_of_origin,
          studentAssociation: res.studentAssociation,
          competenceSummary: res.application.competenceSummary,
          status: res.application.status.replace("_", " "),
          assignedReviewerId: res.application.assignedReviewerId,
          submittedAt: res.application.submittedAt ? new Date(res.application.submittedAt).toISOString().split('T')[0] : "Unknown",
          processingFeeRequired: res.application.processing_fee_required,
          processingFeeCleared: res.application.processing_fee_cleared,
          processingFeeTxId: res.application.processing_fee_tx_id,
          processingFeeStatus: res.application.processing_fee_status,
          education,
          employment: (res.employment || []).map((e: any) => ({
            role: e.jobTitle,
            company: e.companyName,
            from: new Date(e.startDate).toISOString().slice(0, 7),
            to: e.endDate ? new Date(e.endDate).toISOString().slice(0, 7) : undefined
          })),
          mentorship: (res.mentorship || (res.application && res.application.mentorshipAssignment)) ? (() => {
            const mAssignment = res.mentorship || res.application.mentorshipAssignment;
            return {
              id: mAssignment.id,
              mentor: mAssignment.mentorName || (mAssignment.requestedInstitutionalAssignment ? "Requested Institutional Assignment" : "Unassigned"),
              startedAt: new Date(mAssignment.createdAt).toISOString().split('T')[0],
              progress: mAssignment.completedDurationMonths || 0,
              contact: mAssignment.mentorContact || "",
              mentorRegistrationNumber: mAssignment.mentorRegistrationNumber || "",
              qualification: mAssignment.mentorQualification || "",
              preferredMentors: mAssignment.preferredMentors || [],
              isSelfAssigned: mAssignment.isSelfAssigned,
              mentorshipPlan: mAssignment.mentorshipPlan,
              preferredPracticeAreas: mAssignment.preferredPracticeAreas || [],
              upgradeRequested: mAssignment.upgradeRequested,
              apcReadiness: mAssignment.apcReadiness,
              status: mAssignment.status,
              yearOneReportUrl: mAssignment.yearOneReportUrl,
              yearTwoReportUrl: mAssignment.yearTwoReportUrl,
              mentorRecommendationUrl: mAssignment.mentorRecommendationUrl
            };
          })() : null,
          shareholders: res.shareholders ?? res.application.firmShareholders ?? [],
          documents,
          categoryDocuments: res.categoryDocuments || [],
          apcAssessments: apcRes.assessments || [],
          statusHistory: res.statusHistory || [],
          logbookEntries: res.logbookEntries || [],
          applicationReviews: res.applicationReviews || []
        };
        setApp(mappedApp);
      } catch (err) {
        toast.error("Failed to load application details.");
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, [id, refreshKey]);
  const verifyPaymentMutation = useMutation({
    mutationFn: ({ txId, action, rejectionReason }: { txId: string; action: "Paid" | "Failed" | "Refunded", rejectionReason?: string }) =>
      verifyPayment(txId, action, rejectionReason),
    onSuccess: () => {
      toast.success("Payment status updated successfully");
      setRefreshKey((key) => key + 1);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || "Failed to update payment status");
    },
  });


  const mentorshipUpgradeMutation = useMutation({
    mutationFn: ({ action, notes }: { action: "Approve" | "Reject", notes?: string }) => {
      if (action === "Approve") {
        return import("@/lib/api/admin").then(m => m.approveMentorshipUpgrade(app?.id, notes));
      } else {
        return import("@/lib/api/admin").then(m => m.flagMentorshipForCorrection(app?.id, notes || "Flagged for correction."));
      }
    },
    onSuccess: (data: any, variables) => {
      if (variables.action === "Approve") {
        // Update local state so buttons disappear immediately
        setApp((prev: any) => ({
          ...prev,
          mentorshipAssignment: prev.mentorshipAssignment ? { ...prev.mentorshipAssignment, status: "Approved" } : prev.mentorshipAssignment
        }));

        if (app?.mentorshipAssignment?.apcReadiness !== "Ready") {
          // Do nothing, awardAssociateMutation handles the success toast for Associate route
        } else {
          toast.success("Mentorship approved. APC invoice issued; payment is required before scheduling.");
          if (data?.apcAssessmentId) {
            router.push(`/admin/apc/${data.apcAssessmentId}`);
          } else {
            router.push(`/admin/apc`);
          }
        }
      } else {
        toast.success("Mentorship upgrade flagged for correction.");
        setApp((prev: any) => ({
          ...prev,
          mentorship: { ...prev.mentorship, status: "Correction_Required" }
        }));
      }
    },
    onError: (err: any) => toast.error(err.response?.data?.error || "Failed to review mentorship upgrade")
  });

  const awardAssociateMutation = useMutation({
    mutationFn: () => import("@/lib/api/admin").then(m => m.awardAssociate(app?.id)),
    onSuccess: (data) => {
      toast.success(data.message || "Associate class awarded successfully.");
      setApp((prev: any) => ({
        ...prev,
        status: "Approved",
        membership_class: data.memberClass,
        membership_id: data.membershipId,
        mentorshipAssignment: prev.mentorshipAssignment ? { ...prev.mentorshipAssignment, status: "Approved" } : prev.mentorshipAssignment
      }));
    },
    onError: (err: any) => toast.error(err.response?.data?.error || "Failed to award Associate class")
  });

  if (isLoading) {
    return (
      <div className="p-16 text-center animate-pulse">
        <div className="mx-auto flex h-12 w-12 animate-spin items-center justify-center rounded-full border-4 border-gold border-t-transparent" />
        <h3 className="mt-4 font-bold text-navy text-lg">Loading application...</h3>
      </div>
    );
  }

  if (!app) {
    return (
      <div className="p-6 text-center">
        <h2 className="text-lg font-semibold text-navy">
          Application not found
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          The requested ID does not exist in the candidate records.
        </p>
        <Link
          href={listReturn} replace
          className="text-navy dark:text-gold underline mt-4 inline-block font-semibold"
        >
          Back to queue
        </Link>
      </div>
    );
  }

  const processingFeeUncleared = app.processingFeeRequired && !app.processingFeeCleared;
  const approverReturnCount = (app.statusHistory || []).filter(
    (history: any) => history.oldStatus === "Pending_Approval" && history.newStatus === "Under_Review"
  ).length;
  const currentReviewRound = approverReturnCount + 1;
  const currentRoundReviews = (app.applicationReviews || []).filter(
    (review: any) => (review.reviewRound || 1) === currentReviewRound
  );
  const hasCurrentReviewerReview = currentRoundReviews.some(
    (review: any) => review.reviewerId === userId
  );

  const handle = async (action: "approve" | "reject" | "correction" | "forward" | "submit_review_note" | "failPayment" | "forward_to_reviewers") => {
    if (action === "submit_review_note" && !complianceStatus) {
      return toast.error("Select Compliant or Non-compliant before submitting the review.");
    }
    if (action === "submit_review_note" && complianceStatus === "Non-compliant" && !note.trim()) {
      return toast.error("Please provide review notes for a Non-compliant assessment.");
    }
    if (action !== "approve" && action !== "submit_review_note" && action !== "forward" && action !== "forward_to_reviewers" && !note.trim()) {
      return toast.error("Please add a note explaining the reason");
    }
    if (action === "correction" && selectedCorrectionDocuments.length === 0) {
      return toast.error("Select at least one document that requires correction.");
    }

    const actionNote = action === "correction"
      ? `Documents requiring attention:\n${selectedCorrectionDocuments.map((documentName) => `- ${documentName}`).join("\n")}\n\nReviewer notes:\n${note.trim()}`
      : note;

    if (action === "failPayment") {
      setIsSubmitting(true);
      verifyPaymentMutation.mutate(
        { txId: app.processingFeeTxId, action: "Failed", rejectionReason: note },
        {
          onSettled: () => {
            setIsSubmitting(false);
            setDialog(null);
            setNote("");
          }
        }
      );
      return;
    }

    setIsSubmitting(true);
    try {
      if (action === "approve" || action === "reject") {
        await submitApproverDecision(app.id, action === "approve" ? "Approve" : "Reject", note);
      } else if (action === "correction" && (role === "Approver" || role === "Admin") && app.status === "Pending Approval") {
        await submitApproverDecision(app.id, "ReturnForCorrection", actionNote);
      } else {
        const actionMap = {
          correction: "ReturnForCorrection",
          forward: "ForwardToApprover",
          forward_to_reviewers: "ForwardToReviewers",
          submit_review_note: "SubmitReviewNote"
        } as const;
        await submitReviewerAction(
          app.id,
          actionMap[action as keyof typeof actionMap],
          actionNote,
          action === "submit_review_note" ? complianceStatus || undefined : undefined
        );
      }

      const msg =
        action === "approve"
          ? "Application successfully approved"
          : action === "reject"
            ? "Application successfully rejected"
            : action === "forward"
              ? "Application forwarded to Approver"
              : action === "forward_to_reviewers"
                ? "Application forwarded to Review Team"
              : action === "submit_review_note"
                  ? "Review note submitted successfully"
                  : action === "correction" && app.status === "Pending Approval"
                    ? "Application returned to the Review Team"
                    : "Correction request successfully sent to applicant";

      toast.success(msg);
      
      if (action === "submit_review_note" || action === "forward_to_reviewers") {
        setDialog(null);
        setNote("");
        setComplianceStatus("");
        setIsSubmitting(false);
        // Re-fetch the application data without navigating away from this page.
        setRefreshKey((key) => key + 1);
        return;
      }
      
      if (action === "forward") {
        setApp((prev: any) => ({ ...prev, status: "Pending Approval" }));
        setDialog(null);
        setNote("");
        setIsSubmitting(false);
        return;
      }

      setDialog(null);
      setNote("");

      setTimeout(() => router.replace(listReturn), 650);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to process decision");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Back to queue (mobile only) */}
      <div className="sm:hidden">
        <Link href={listReturn} replace>
          <Button
            variant="ghost"
            size="sm"
            className="text-navy dark:text-gold hover:bg-navy/5"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Queue
          </Button>
        </Link>
      </div>
      {/* Header controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-3">
          <Link href={listReturn} replace className="hidden sm:inline-flex">
            <Button
              variant="ghost"
              size="sm"
              className="text-navy dark:text-gold hover:bg-navy/5"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Queue
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold text-navy">{app.entityType === "Firm" ? app.firmDetails.firmName || app.applicantName : app.applicantName}</h1>
            <div className="text-xs text-muted-foreground">
              {app.id} · Submitted {app.submittedAt}
            </div>
          </div>
          <Badge
            variant="outline"
            className="border-zinc-200 dark:border-zinc-700"
          >
            {app.status}
          </Badge>
        </div>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto sm:justify-end justify-center items-center">
          {(role === "Reviewer" || role?.toLowerCase() === "head_reviewer") && hasCurrentReviewerReview && (
            <NextApplication key={id} id={id} reviewerId={userId} listReturn={listReturn} />
          )}
          {app.mentorship && (app.mentorship.upgradeRequested || (app.logbookEntries && app.logbookEntries.length > 0)) && (
            <Link href={`/admin/mentorship/${app.id}`}>
              <Button size="default" variant="default" className="bg-purple-600 hover:bg-purple-700 text-white font-medium shadow-sm">
                Membership Upgrade Review
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          )}
          {app.status === "Pending" && (role === "Admin" || role === "Admin_Assistant") && (
            <>
              <Button
                variant="outline"
                className="border-orange-300 text-orange-700 hover:bg-orange-50 dark:border-orange-900/50 dark:text-orange-400 dark:hover:bg-orange-950/20"
                onClick={() => { setSelectedCorrectionDocuments([]); setDialog("correction"); }}
              >
                <AlertTriangle className="mr-2 h-4 w-4" />
                Flag correction
              </Button>
              <TooltipProvider delayDuration={0}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className={processingFeeUncleared ? "cursor-not-allowed inline-block" : ""}>
                      <Button
                        className="bg-navy hover:bg-navy/90 text-white border-none"
                        onClick={() => setDialog("forward_to_reviewers")}
                        disabled={isSubmitting || processingFeeUncleared}
                        style={processingFeeUncleared ? { pointerEvents: "none" } : undefined}
                      >
                        <Check className="mr-2 h-4 w-4" />
                        Forward to Reviewers
                      </Button>
                    </span>
                  </TooltipTrigger>
                  {processingFeeUncleared && (
                    <TooltipContent className="z-[70] flex items-center gap-2 bg-amber-500 text-white border-none shadow-md">
                      <Info className="h-4 w-4" />
                      <p className="font-medium">Please clear the processing fee payment before forwarding to reviewers.</p>
                    </TooltipContent>
                  )}
                </Tooltip>
              </TooltipProvider>
            </>
          )}

          {app.status === "Under Review" && (role === "Reviewer" || role?.toLowerCase() === "head_reviewer") && !hasCurrentReviewerReview && (
            <Button
              variant="outline"
              className="border-blue-300 text-blue-700 hover:bg-blue-50 dark:border-blue-900/50 dark:text-blue-400 dark:hover:bg-blue-950/20 shadow-sm"
              onClick={() => { setComplianceStatus(""); setNote(""); setDialog("submit_review_note"); }}
              disabled={isSubmitting || !userId}
            >
              <FileText className="mr-2 h-4 w-4" />
              {currentReviewRound > 1 ? "Add Follow-up Review" : "Add Review Note"}
            </Button>
          )}

          {app.status === "Under Review" && role?.toLowerCase() === "head_reviewer" && (
            <>
              <Button
                variant="outline"
                className="border-orange-300 text-orange-700 hover:bg-orange-50 dark:border-orange-900/50 dark:text-orange-400 dark:hover:bg-orange-950/20"
                onClick={() => { setSelectedCorrectionDocuments([]); setDialog("correction"); }}
              >
                <AlertTriangle className="mr-2 h-4 w-4" />
                Flag correction
              </Button>

              <TooltipProvider delayDuration={0}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className={processingFeeUncleared || currentRoundReviews.length < 3 ? "cursor-not-allowed inline-block" : ""}>
                      <Button
                        className="bg-navy hover:bg-navy/90 text-white border-none"
                        onClick={() => setDialog("forward")}
                        disabled={isSubmitting || processingFeeUncleared || currentRoundReviews.length < 3}
                        style={processingFeeUncleared || currentRoundReviews.length < 3 ? { pointerEvents: "none" } : undefined}
                      >
                        <Check className="mr-2 h-4 w-4" />
                        Forward to Approver
                      </Button>
                    </span>
                  </TooltipTrigger>
                  {(processingFeeUncleared || currentRoundReviews.length < 3) && (
                    <TooltipContent className="z-[70] flex items-center gap-2 bg-amber-500 text-white border-none shadow-md">
                      <Info className="h-4 w-4" />
                      <p className="font-medium">{processingFeeUncleared ? "The processing fee must be cleared before forwarding." : "At least 3 reviews are required."}</p>
                    </TooltipContent>
                  )}
                </Tooltip>
              </TooltipProvider>
            </>
          )}

          {app.status === "Pending Approval" && (role === "Approver" || role === "Admin") && (
            <>
              <Button
                variant="outline"
                className="border-orange-300 text-orange-700 hover:bg-orange-50 dark:border-orange-900/50 dark:text-orange-400 dark:hover:bg-orange-950/20"
                onClick={() => { setSelectedCorrectionDocuments([]); setDialog("correction"); }}
                disabled={processingFeeUncleared}
                title={processingFeeUncleared ? "The processing fee must be cleared before returning to reviewers." : undefined}
              >
                <AlertTriangle className="mr-2 h-4 w-4" />
                Return for Correction
              </Button>
              <Button
                variant="outline"
                className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/20"
                onClick={() => setDialog("reject")}
              >
                <X className="mr-2 h-4 w-4" />
                Reject
              </Button>
              <Button
                className="bg-emerald-600 hover:bg-emerald-700 text-white border-none shadow-emerald"
                onClick={() => setDialog("approve")}
                disabled={processingFeeUncleared}
                title={processingFeeUncleared ? "The processing fee must be cleared before approval." : undefined}
              >
                <Check className="mr-2 h-4 w-4" />
                Approve
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-5">
        {/* Left column: Form data */}
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {/* APC Assessments — link to dedicated module */}
          {app.apcAssessments && app.apcAssessments.length > 0 && (
            <motion.div
              initial={{ opacity: 0, x: -15 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 }}
            >
              <div className={`flex flex-col items-stretch gap-3 p-3.5 rounded-lg border ${
                app.apcAssessments.some((a: any) => a.status === "Requested")
                  ? "bg-amber-50 border-amber-200 dark:bg-amber-950/20 dark:border-amber-900/50"
                  : app.apcAssessments.some((a: any) => a.status === "Scheduled")
                    ? "bg-blue-50 border-blue-200 dark:bg-blue-950/20 dark:border-blue-900/50"
                    : "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900/50"
              }`}>
                <div className="min-w-0 text-sm">
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">APC Status: </span>
                  <span className="text-zinc-600 dark:text-zinc-400">
                    {app.apcAssessments[0]?.status?.replace("_", " ")}
                  </span>
                </div>
                <Link href="/admin/apc">
                  <Button size="sm" variant="outline" className="h-7 text-xs gap-1 border-zinc-300 hover:border-zinc-400 shrink-0">
                    Manage in APC Module
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </Link>
              </div>
            </motion.div>
          )}

          {/* Payment Clearance */}
          {(role === "Admin" || role === "Admin_Assistant") && app.processingFeeTxId && (
            <motion.div
              initial={{ opacity: 0, x: -15 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 }}
            >
              <div className={`flex flex-col items-stretch gap-3 p-3.5 rounded-lg border ${
                app.processingFeeCleared
                  ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900/50"
                  : app.processingFeeStatus === 'Failed'
                    ? "bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-900/50"
                    : "bg-amber-50 border-amber-200 dark:bg-amber-950/20 dark:border-amber-900/50"
              }`}>
                <div className="min-w-0 text-sm">
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">Processing Fee: </span>
                  <span className="text-zinc-600 dark:text-zinc-400 capitalize">
                    {app.processingFeeStatus?.replace(/_/g, " ")}
                  </span>
                </div>
                {/* Both actions only make sense while the transaction is still Pending_Verification
                    — verifyPayment refuses to touch anything else (Failed is terminal for this
                    row; the applicant must re-upload a fresh proof, which creates a brand new
                    transaction). Previously only the "Failed" button checked this, so a
                    already-Failed transaction still showed a "Mark as Paid" button that would
                    just error against the backend ("Transaction not found or already verified"). */}
                {!app.processingFeeCleared && app.processingFeeStatus !== 'Failed' && (
                  <div className="flex w-full flex-wrap items-center justify-end gap-2 border-t border-current/10 pt-3">
                    <Button
                      size="sm"
                      onClick={() => {
                        setNote("");
                        setDialog("failPayment");
                      }}
                      disabled={verifyPaymentMutation.isPending}
                      variant="outline"
                      className="h-8 min-w-0 flex-1 px-2.5 text-xs text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-red-900/50 dark:hover:bg-red-950/30 sm:flex-none"
                    >
                      <X className="mr-1 h-3 w-3" />
                      Failed
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => verifyPaymentMutation.mutate({ txId: app.processingFeeTxId, action: "Paid" })}
                      disabled={verifyPaymentMutation.isPending}
                      className="h-8 min-w-0 flex-1 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white border-transparent sm:flex-none"
                    >
                      {verifyPaymentMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                      Mark as Paid
                    </Button>
                  </div>
                )}
              </div>
            </motion.div>
          )}



          {/* Status History Notes — show all notes with contextual labels */}
          {(() => {
            const notesToShow = (app.statusHistory ?? []).filter((h: any) =>
              h.reviewerNotes && !["Approved by Approver.", "Rejected by Approver."].includes(h.reviewerNotes)
            );
            if (notesToShow.length === 0) return null;

            const getNoteStyle = (history: any) => {
              const { newStatus, oldStatus } = history;
              if (newStatus === "Under_Review") return {
                card: "border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20",
                header: "border-blue-200/50 dark:border-blue-900/50",
                title: "text-blue-900 dark:text-blue-400",
                dot: "bg-blue-500",
                body: "text-blue-800 dark:text-blue-400/90",
                label: oldStatus === "Pending_Approval" ? "Approver Correction Note" : "Admin Forwarding Note"
              };
              if (newStatus === "Pending_Approval") return {
                card: "border-violet-200 dark:border-violet-900/50 bg-violet-50/50 dark:bg-violet-950/20",
                header: "border-violet-200/50 dark:border-violet-900/50",
                title: "text-violet-900 dark:text-violet-400",
                dot: "bg-violet-500",
                body: "text-violet-800 dark:text-violet-400/90",
                label: "Head Reviewer Forwarding Note"
              };
              // Correction_Required and anything else
              return {
                card: "border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20",
                header: "border-amber-200/50 dark:border-amber-900/50",
                title: "text-amber-900 dark:text-amber-500",
                dot: "bg-amber-500",
                body: "text-amber-800 dark:text-amber-400/90",
                label: "Correction Required Note"
              };
            };

            return (
              <div className="flex flex-col gap-2">
                {notesToShow.map((h: any, idx: number) => {
                  const s = getNoteStyle(h);
                  return (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, x: -15 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.1 + idx * 0.05 }}
                    >
                      <Card className={s.card}>
                        <CardHeader className={`py-3 px-4 border-b ${s.header}`}>
                          <CardTitle className={`text-sm font-bold flex items-center gap-2 ${s.title}`}>
                            <span className={`w-2 h-2 rounded-full ${s.dot}`}></span>
                            {s.label}
                            {h.createdAt && (
                              <span className="ml-auto text-xs font-normal opacity-60">
                                {new Date(h.createdAt).toLocaleDateString()}
                              </span>
                            )}
                          </CardTitle>
                        </CardHeader>
                        <CardContent className={`p-4 text-sm whitespace-pre-wrap leading-relaxed ${s.body}`}>
                          {h.reviewerNotes}
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            );
          })()}

          <motion.div
            initial={{ opacity: 0, x: -15 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <Card className="border-zinc-100 dark:border-zinc-800">
              <CardHeader className="py-3 px-4 border-b border-zinc-100 dark:border-zinc-800">
                <CardTitle className="text-sm font-bold text-navy">
                  {app.entityType === "Firm" ? "Representative Details" : "Personal Details"}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-2.5 text-sm">
                <Row k={app.entityType === "Firm" ? "Representative Name" : "Full name"} v={app.applicantName} />
                <Row k={app.entityType === "Firm" ? "Representative Email" : "Email"} v={app.email} />
                <Row k={app.entityType === "Firm" ? "Representative Phone" : "Phone"} v={app.phone} />
                <Row k="Category" v={app.category} highlight />
                <Row k="Entity" v={app.entityType} />
                {app.entityType !== "Firm" && (
                  <>
                    <Row k="National ID/Passport" v={app.national_id_or_passport} />
                    {app.gender && <Row k="Gender" v={app.gender} />}
                    {app.nationality && <Row k="Nationality" v={app.nationality} />}
                    {app.dateOfBirth && <Row k="Date of Birth" v={app.dateOfBirth} />}
                    {app.yearsInProfession != null && <Row k="Years in Profession" v={`${app.yearsInProfession} years`} />}
                    {app.countryOfOrigin && <Row k="Country of Origin" v={app.countryOfOrigin} />}
                  </>
                )}
                {app.residencyAddress && [app.residencyAddress.district, app.residencyAddress.sector, app.residencyAddress.cell, app.residencyAddress.village].filter(Boolean).join(", ").length > 0 && <Row k="Residency Address" v={[app.residencyAddress.district, app.residencyAddress.sector, app.residencyAddress.cell, app.residencyAddress.village].filter(Boolean).join(", ")} />}
                {app.workAddress && [app.workAddress.district, app.workAddress.sector, app.workAddress.cell, app.workAddress.village].filter(Boolean).join(", ").length > 0 && <Row k="Work Address" v={[app.workAddress.district, app.workAddress.sector, app.workAddress.cell, app.workAddress.village].filter(Boolean).join(", ")} />}
                <Row k="Practice location" v={formatPracticeLocation(app.practiceLocation)} />
              </CardContent>
            </Card>
          </motion.div>

          {app.entityType === "Firm" && <FirmApplicationDetails details={app.firmDetails} shareholders={app.shareholders} declarationsAccepted={app.declarationsAccepted} />}

          {app.studentAssociation && (
            <motion.div
              initial={{ opacity: 0, x: -15 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05 }}
            >
              <Card className="border-zinc-100 dark:border-zinc-800 bg-blue-50/30 dark:bg-blue-950/10">
                <CardHeader className="py-3 px-4 border-b border-zinc-100 dark:border-zinc-800">
                  <CardTitle className="text-sm font-bold text-navy">
                    Student Association
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 space-y-2.5 text-sm">
                  <Row k="Association Name" v={app.studentAssociation.associationName} />
                  <Row k="Membership No" v={app.studentAssociation.membershipNumber} />
                  <Row k="Registration Date" v={app.studentAssociation.registrationDate ? new Date(app.studentAssociation.registrationDate).toISOString().split('T')[0] : ""} />
                  <Row k="Active Years" v={app.studentAssociation.activeYears?.toString()} />
                </CardContent>
              </Card>
            </motion.div>
          )}

          {app.competenceSummary && (app.competenceSummary.preContractDuties || app.competenceSummary.postContractDuties || app.competenceSummary.specialization) && (
            <motion.div
              initial={{ opacity: 0, x: -15 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05 }}
            >
              <Card className="border-zinc-100 dark:border-zinc-800 bg-amber-50/30 dark:bg-amber-950/10">
                <CardHeader className="py-3 px-4 border-b border-zinc-100 dark:border-zinc-800">
                  <CardTitle className="text-sm font-bold text-navy">
                    Professional Competence Summary
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 space-y-3 text-sm">
                  {app.competenceSummary.preContractDuties && (
                    <div>
                      <div className="font-semibold text-xs text-muted-foreground mb-1">Pre-Contract Duties</div>
                      <div className="text-zinc-850 dark:text-zinc-200">{app.competenceSummary.preContractDuties}</div>
                    </div>
                  )}
                  {app.competenceSummary.postContractDuties && (
                    <div>
                      <div className="font-semibold text-xs text-muted-foreground mb-1">Post-Contract Duties</div>
                      <div className="text-zinc-850 dark:text-zinc-200">{app.competenceSummary.postContractDuties}</div>
                    </div>
                  )}
                  {app.competenceSummary.specialization && (
                    <div>
                      <div className="font-semibold text-xs text-muted-foreground mb-1">Specialization & Technical Skills</div>
                      <div className="text-zinc-850 dark:text-zinc-200">{app.competenceSummary.specialization}</div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {app.entityType === "Individual" && (
            <motion.div
              initial={{ opacity: 0, x: -15 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05 }}
            >
              <Card className="border-zinc-100 dark:border-zinc-800">
                <CardHeader className="py-3 px-4 border-b border-zinc-100 dark:border-zinc-800">
                  <CardTitle className="text-sm font-bold text-navy">
                    Education Background
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 space-y-2 text-sm">
                  {app.education.length > 0 ? app.education.map((e: any, i: number) => (
                    <div
                      key={i}
                      className="rounded border border-zinc-100 dark:border-zinc-800 p-2.5 bg-zinc-50/55 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-semibold text-zinc-850 dark:text-zinc-200">
                          {e.degree}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {e.institution} ·{" "}
                          {e.startMonthYear ? formatMonthYear(e.startMonthYear) : e.year} — {e.endMonthYear ? formatMonthYear(e.endMonthYear) : "Present"}
                        </div>
                      </div>
                      {e.documentIndex !== undefined && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="shrink-0 gap-1.5 text-xs"
                          onClick={() => {
                            const idx = e.documentIndex;
                            const dir = idx === prevDoc.current ? 0 : idx > prevDoc.current ? 1 : -1;
                            setDirection(dir);
                            setActiveDoc(idx);
                            prevDoc.current = idx;
                            setZoom(1);
                            setRot(0);
                            documentsCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}
                        >
                          <FileText className="h-3.5 w-3.5 text-gold" /> View Certificate
                        </Button>
                      )}
                    </div>
                  )) : (
                    <div className="text-muted-foreground italic">No education records provided.</div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {app.entityType === "Individual" && (
            <motion.div
              initial={{ opacity: 0, x: -15 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 }}
            >
              <Card className="border-zinc-100 dark:border-zinc-800">
                <CardHeader className="py-3 px-4 border-b border-zinc-100 dark:border-zinc-800">
                  <CardTitle className="text-sm font-bold text-navy">
                    Employment History
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 space-y-2 text-sm">
                  {app.employment.length > 0 ? app.employment.map((e: any, i: number) => (
                    <div
                      key={i}
                      className="rounded border border-zinc-100 dark:border-zinc-800 p-2.5 bg-zinc-50/55"
                    >
                      <div className="font-semibold text-zinc-850 dark:text-zinc-200">
                        {e.role}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {e.company} · {formatMonthYear(e.from)} —{" "}
                        {formatMonthYear(e.to) || "Present"}
                      </div>
                    </div>
                  )) : (
                    <div className="text-muted-foreground italic">No employment records provided.</div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {isGraduateApplication && (
            <motion.div
              initial={{ opacity: 0, x: -15 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 }}
            >
              <Card className="border-zinc-100 dark:border-zinc-800">
                <CardHeader className="py-3 px-4 border-b border-zinc-100 dark:border-zinc-800">
                  <CardTitle className="text-sm font-bold text-navy">
                    Mentorship
                  </CardTitle>
                  {canManageMentor && app.mentorship?.upgradeRequested ? (
                    <span className="ml-auto text-xs font-medium text-muted-foreground">Mentor changes locked after upgrade request</span>
                  ) : canManageMentor && (
                    <Button size="sm" variant="outline" className="ml-auto" onClick={() => { setSelectedMentor(app.mentorship?.mentorRegistrationNumber || ""); setMentorSearch(""); setIsMentorDialogOpen(true); }}>
                      {app.mentorship?.mentor ? "Change Mentor" : "Assign Mentor"}
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="p-4 text-sm">
                  <div className="font-medium">
                    Assigned Mentor:{" "}
                    <strong className="text-zinc-800 dark:text-zinc-200">
                      {app.mentorship?.mentor || "Not assigned"}
                    </strong>
                  </div>
                  {app.mentorship?.contact && (
                    <div className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                      {app.mentorship.contact}
                    </div>
                  )}
                  {app.mentorship?.qualification && (
                    <div className="text-xs text-zinc-600 dark:text-zinc-400">
                      {app.mentorship.qualification}
                    </div>
                  )}
                  {app.mentorship?.preferredMentors?.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/60">
                      <div className="text-xs font-semibold text-navy mb-1.5">Preferred Mentors:</div>
                      <div className="space-y-1.5">
                        {app.mentorship.preferredMentors.map((pm: any, idx: number) => (
                          <div key={idx} className="text-xs flex flex-col">
                            <span className="font-medium text-zinc-800 dark:text-zinc-200">
                              {idx + 1}. {pm.name || pm.regNumber}
                            </span>
                            {pm.regNumber && <span className="text-muted-foreground ml-3">ID: {pm.regNumber}</span>}
                            {pm.contact && <span className="text-muted-foreground ml-3">Contact: {pm.contact}</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {app.mentorship?.preferredPracticeAreas?.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/60">
                      <div className="text-xs font-semibold text-navy mb-1.5">Preferred Practice Areas:</div>
                      <div className="text-xs text-zinc-800 dark:text-zinc-200">
                        {app.mentorship.preferredPracticeAreas.join(", ")}
                      </div>
                    </div>
                  )}
                  {app.mentorship?.mentorshipPlan && (
                    <div className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/60">
                      <div className="text-xs font-semibold text-navy mb-1.5">Mentorship Plan:</div>
                      <div className="text-xs text-zinc-800 dark:text-zinc-200">
                        {app.mentorship.mentorshipPlan}
                      </div>
                    </div>
                  )}
                  <div className="text-xs text-muted-foreground mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/60">
                    {app.mentorship?.startedAt ? <>Started {app.mentorship.startedAt} · {app.mentorship.progress} months completed</> : "No mentorship assignment yet."}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}

        </div>

        {/* Right column: Document viewer */}
        <div className="min-w-0 max-w-full lg:col-span-3 flex flex-col gap-4">
          {app.applicationReviews && app.applicationReviews.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
            >
              <Card className="border-zinc-100 dark:border-zinc-800">
                <CardHeader className="py-3 px-4 border-b border-zinc-100 dark:border-zinc-800 shrink-0">
                  <CardTitle className="text-sm font-bold text-navy flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Review Notes ({app.applicationReviews.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 flex flex-col gap-3 max-h-[30vh] overflow-y-auto">
                  {app.applicationReviews.map((r: any, i: number) => (
                    <div key={i} className="rounded-md bg-zinc-50 dark:bg-zinc-900/50 p-3 border border-zinc-100 dark:border-zinc-800 text-sm">
                      <div className="flex justify-between items-center mb-1.5 border-b border-zinc-100 dark:border-zinc-800/60 pb-1.5">
                        <span className="font-semibold text-zinc-800 dark:text-zinc-200">{r.reviewer?.fullName || "Reviewer"}</span>
                        <span className="text-xs text-muted-foreground">{r.updatedAt ? new Date(r.updatedAt).toLocaleDateString() : ""}</span>
                      </div>
                      {r.complianceStatus && (
                        <Badge
                          variant="outline"
                          className={r.complianceStatus === "Compliant"
                            ? "mb-2 border-emerald-300 bg-emerald-50 text-emerald-700"
                            : "mb-2 border-red-300 bg-red-50 text-red-700"}
                        >
                          {r.complianceStatus}
                        </Badge>
                      )}
                      {r.notes && <div className="text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap">{r.notes}</div>}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </motion.div>
          )}

          <Card ref={documentsCardRef} className="min-w-0 border-zinc-100 dark:border-zinc-800 flex flex-col h-[min(70vh,650px)] lg:h-[calc(100vh-5rem)]">
            <CardHeader className="flex flex-row items-center justify-between border-b border-zinc-100 dark:border-zinc-800 py-3 px-4 shrink-0">
              <CardTitle className="text-sm font-bold text-navy">
                Documents Workbench
              </CardTitle>
            </CardHeader>
          <CardContent className="min-h-0 min-w-0 p-4 flex-1 flex flex-col overflow-hidden">
            {app.documents.length > 0 ? <Tabs
              value={String(activeDoc)}
              onValueChange={(v) => {
                const idx = +v;
                const dir =
                  idx === prevDoc.current ? 0 : idx > prevDoc.current ? 1 : -1;
                setDirection(dir);
                setActiveDoc(idx);
                prevDoc.current = idx;
                setZoom(1);
                setRot(0);
              }}
              className="min-h-0 min-w-0 flex-1 flex flex-col"
            >
              <div className="flex flex-col mb-4">
                <div className="flex items-center gap-1.5 px-2 pb-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <MoveHorizontal className="w-3.5 h-3.5 opacity-70" />
                  <span>Scroll horizontally to view all submitted documents</span>
                </div>
                <TabsList className="flex min-w-0 w-full h-auto overflow-x-auto justify-start bg-zinc-100 dark:bg-zinc-800 p-1.5 rounded-lg gap-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                  {app.documents.map((d: any, i: number) => {
                    const documentLabel = formatLabel(d.documentName || resolveDocName(d.documentType));
                    return (
                      <TabsTrigger
                        key={i}
                        value={String(i)}
                        title={documentLabel}
                        className="shrink-0 min-w-[180px] sm:min-w-[220px] max-w-[260px] justify-start text-sm font-semibold px-5 py-2.5 whitespace-nowrap overflow-hidden"
                      >
                        <span className="block min-w-0 w-full truncate text-left" title={documentLabel}>
                          {documentLabel}
                        </span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </div>
              {/* Pre-render all documents so PDFs do not reload when switching tabs */}
              <div className="relative min-h-0 min-w-0 flex-1 mt-0 overflow-hidden">
                {app.documents.map((doc: any, i: number) => {
                  const isActive = activeDoc === i;
                  const xPos = isActive ? "0%" : i < activeDoc ? "-100%" : "100%";
                  
                  return (
                    <motion.div
                      key={i}
                      initial={false}
                      animate={{
                        x: xPos,
                        opacity: isActive ? 1 : 0,
                      }}
                      transition={{ duration: 0.32, ease: "easeInOut" }}
                      className="absolute inset-0 flex items-center justify-center"
                      style={{ pointerEvents: isActive ? "auto" : "none" }}
                    >
                      <div className="relative flex h-full w-full min-w-0 items-center justify-center overflow-auto rounded-md border border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-4">
                        <div className="flex items-center justify-center h-full w-full min-w-0">
                          {(() => {
                             const url = doc.url;
                             if (!url) {
                               return <div className="text-zinc-500">Document URL missing</div>;
                             }
                             // Use the actual filename (stored in doc.fileName or from the storage path) to detect type
                             const fileNameForCheck = doc.fileName || doc.originalFileUrl || "";
                             const isImage = fileNameForCheck.toLowerCase().match(/\.(jpeg|jpg|gif|png)$/i);
                             return isImage ? (
                                <ImageViewer src={url} alt={doc.name} fileName={doc.fileName || doc.name + '.jpg'} />
                             ) : (
                                <PDFViewer src={url} fileName={doc.fileName || doc.name + ".pdf"} />
                             );
                          })()}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </Tabs> : (
              <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 p-8 text-center dark:border-zinc-800 dark:bg-zinc-950/30">
                <div className="max-w-sm">
                  <FileText className="mx-auto h-10 w-10 text-zinc-400" />
                  <h3 className="mt-3 text-sm font-semibold text-zinc-800 dark:text-zinc-200">No documents attached</h3>
                  <p className="mt-1 text-xs text-muted-foreground">There are no documents attached to this application yet.</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
        </div>
      </div>



      {/* Dynamic Action Modals */}
      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-2xl max-h-[92vh] overflow-x-hidden overflow-y-auto p-3 sm:w-[calc(100%-2rem)] sm:p-6">
          <DialogHeader>
            <DialogTitle>
              {dialog === "approve" && "Confirm approval"}
              {dialog === "reject" && "Confirm rejection"}
              {dialog === "correction" && "Request corrections"}
              {dialog === "forward" && "Forward to Approver"}
              {dialog === "forward_to_reviewers" && "Forward to Review Team"}
              {dialog === "failPayment" && "Mark Payment as Failed"}
              {dialog === "submit_review_note" && "Submit Review Note"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm py-2">
            <DialogDescription className="min-w-0 break-words text-muted-foreground leading-relaxed">
              {dialog === "approve" &&
                "This will approve the application and create the first-year membership fee invoice. Membership credentials will be generated after the payment is submitted and verified."}
              {dialog === "reject" &&
                "An administrative reason is required and will be sent directly to the candidate."}
              {dialog === "correction" &&
                "Specify the files or descriptions requiring update. The registration process will be suspended until complete."}
              {dialog === "forward" &&
                "The application will be sent to the Approver queue for final decision. You may include an optional note."}
              {dialog === "forward_to_reviewers" &&
                "The application will be assigned to the Review Team for technical assessment. You may include an optional note."}
              {dialog === "failPayment" &&
                "A rejection reason is mandatory when failing or refunding a payment. This will be visible to the applicant."}
              {dialog === "submit_review_note" &&
                "Record your assessment of the application. Select Compliant or Non-compliant. Notes are required for a Non-compliant assessment and optional for a Compliant assessment."}
            </DialogDescription>
            {dialog === "submit_review_note" && (
              <div className="rounded-md border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900/50 dark:bg-blue-950/20">
                <Label className="text-sm font-semibold text-blue-900 dark:text-blue-200">
                  Compliance assessment <span className="text-red-500">*</span>
                </Label>
                <RadioGroup
                  value={complianceStatus}
                  onValueChange={(value) => setComplianceStatus(value as "Compliant" | "Non-compliant")}
                  className="mt-2 grid gap-2 sm:grid-cols-2"
                >
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-emerald-200 bg-white p-2.5 text-sm hover:bg-emerald-50 dark:bg-zinc-900 dark:hover:bg-emerald-950/20">
                    <RadioGroupItem value="Compliant" />
                    <span className="font-medium text-emerald-700 dark:text-emerald-300">Compliant</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-red-200 bg-white p-2.5 text-sm hover:bg-red-50 dark:bg-zinc-900 dark:hover:bg-red-950/20">
                    <RadioGroupItem value="Non-compliant" />
                    <span className="font-medium text-red-700 dark:text-red-300">Non-compliant</span>
                  </label>
                </RadioGroup>
              </div>
            )}
            {dialog === "correction" && (
              <div className="space-y-2 rounded-md border border-orange-200 bg-orange-50/60 p-3 dark:border-orange-900/50 dark:bg-orange-950/20">
                <Label className="text-sm font-semibold text-orange-900 dark:text-orange-200">
                  Select documents requiring correction <span className="text-red-500">*</span>
                </Label>
                <p className="text-xs text-orange-800/80 dark:text-orange-200/80">
                  {app?.status === "Pending Approval" && (role === "Approver" || role === "Admin")
                    ? "The selected document names will be included in the correction note sent to the Review Committee."
                    : "The selected document names will be included in the applicant&apos;s correction email."}
                </p>
                <div className="max-h-[32vh] space-y-2 overflow-y-auto rounded border border-orange-200/70 bg-white p-2 dark:border-orange-900/50 dark:bg-zinc-900 sm:max-h-48">
                  {(() => {
                    const documentNames = [
                      ...((app?.categoryDocuments || []) as any[]).map((document: any) => document.name || document.documentName || document.documentType),
                      ...((app?.documents || []) as any[]).map((document: any) => document.name || document.documentName || document.documentType),
                    ].filter(Boolean).filter((name: string, index: number, names: string[]) => names.indexOf(name) === index);

                    return documentNames.length > 0 ? documentNames.map((documentName: string, index: number) => {
                    const checked = selectedCorrectionDocuments.includes(documentName);
                    return (
                      <label key={`${documentName}-${index}`} className="flex min-w-0 cursor-pointer items-start gap-2 rounded px-2 py-1.5 text-sm hover:bg-orange-50 dark:hover:bg-orange-950/30">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(value) => setSelectedCorrectionDocuments((current) =>
                            value === true
                              ? [...current, documentName]
                              : current.filter((name) => name !== documentName)
                          )}
                        />
                        <span className="min-w-0 break-words" title={documentName}>{documentName}</span>
                      </label>
                    );
                    }) : (
                    <p className="px-2 py-1 text-xs text-muted-foreground">No category documents were found for this application.</p>
                    );
                  })()}
                </div>
              </div>
            )}
            <Textarea
              className="w-full min-w-0"
              rows={4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                (dialog === "approve" || dialog === "forward" || dialog === "forward_to_reviewers")
                  ? "Add an optional note..."
                  : dialog === "submit_review_note"
                    ? complianceStatus === "Non-compliant"
                      ? "Explain what is non-compliant and what must be addressed..."
                      : "Add optional review notes..."
                    : dialog === "correction" && app?.status === "Pending Approval" && (role === "Approver" || role === "Admin")
                      ? "Add an optional note for the Review Committee..."
                  : "Please provide a reason for the applicant..."
              }
            />
          </div>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              onClick={() => setDialog(null)}
              disabled={isSubmitting}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              onClick={() => handle(dialog!)}
              disabled={
                isSubmitting ||
                (dialog === "correction" && (!note.trim() || selectedCorrectionDocuments.length === 0)) ||
                (dialog === "failPayment" && !note.trim()) ||
                (dialog === "submit_review_note" && (!complianceStatus || (complianceStatus === "Non-compliant" && !note.trim())))
              }
              className={
                dialog === "approve"
                  ? "w-full bg-emerald-600 hover:bg-emerald-700 text-white sm:w-auto"
                  : dialog === "reject" || dialog === "correction" || dialog === "failPayment"
                    ? "w-full bg-red-600 hover:bg-red-700 text-white disabled:cursor-not-allowed disabled:pointer-events-auto disabled:opacity-50 sm:w-auto"
                    : "w-full bg-navy hover:bg-navy/90 text-white sm:w-auto"
              }
            >
              {isSubmitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Check className="mr-2 h-4 w-4" />
              )}
              {dialog === "approve" && "Approve Applicant"}
              {dialog === "reject" && "Reject Applicant"}
              {dialog === "correction" && "Request Corrections"}
              {dialog === "forward" && "Forward Application"}
              {dialog === "forward_to_reviewers" && "Forward to Reviewers"}
              {dialog === "submit_review_note" && "Submit Note"}
              {dialog === "failPayment" && "Mark as Failed"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isMentorDialogOpen} onOpenChange={setIsMentorDialogOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-lg">
          <DialogHeader>
            <DialogTitle>{app.mentorship?.mentor ? "Change assigned mentor" : "Assign a mentor"}</DialogTitle>
            <DialogDescription>
              Select an active RIQS mentor. Each mentor can supervise up to 5 graduates.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="mentor-assignment">Mentor</Label>
            <div className="relative">
              <Input
                id="mentor-assignment"
                placeholder="Search mentor by name or membership ID..."
                value={mentorSearch}
                onChange={(event) => {
                  setMentorSearch(event.target.value);
                  setSelectedMentor("");
                }}
                autoComplete="off"
              />
              {!selectedMentor && <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-md border border-zinc-200 bg-white shadow-lg dark:border-zinc-800 dark:bg-zinc-950">
                {(mentorOptions?.mentors || []).filter((mentor) => `${mentor.fullName} ${mentor.membershipId}`.toLowerCase().replace(/[^a-z0-9]/g, "").includes(mentorSearch.toLowerCase().replace(/[^a-z0-9]/g, ""))).length > 0 ? (
                  (mentorOptions?.mentors || []).filter((mentor) => `${mentor.fullName} ${mentor.membershipId}`.toLowerCase().replace(/[^a-z0-9]/g, "").includes(mentorSearch.toLowerCase().replace(/[^a-z0-9]/g, ""))).map((mentor) => {
                    const full = mentor.assignedCount >= mentor.capacity && mentor.membershipId !== app.mentorship?.mentorRegistrationNumber;
                    return <button key={mentor.membershipId} type="button" disabled={full} onMouseDown={(event) => { event.preventDefault(); if (!full) { setSelectedMentor(mentor.membershipId); setMentorSearch(`${mentor.fullName} - ${mentor.membershipId}`); } }} className={`flex w-full flex-col px-4 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 ${full ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>
                      <span className="text-sm font-medium">{mentor.fullName}</span>
                      <span className="text-xs text-muted-foreground">{mentor.membershipId} · {mentor.assignedCount}/{mentor.capacity} graduates{full ? " · Full" : ""}</span>
                    </button>;
                  })
                ) : <div className="px-4 py-3 text-center text-sm text-muted-foreground">No mentors found matching &quot;{mentorSearch}&quot;</div>}
              </div>}
            </div>
            {!mentorOptions?.mentors?.length && <p className="text-xs text-muted-foreground">No active mentors are available.</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsMentorDialogOpen(false)}>Cancel</Button>
            <Button
              className="bg-navy text-white hover:bg-navy/90"
              disabled={!selectedMentor || assignMentorMutation.isPending}
              onClick={() => assignMentorMutation.mutate()}
            >
              {assignMentorMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save assignment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}

function Row({
  k,
  v,
  highlight,
}: {
  k: string;
  v: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between rounded px-2.5 py-1.5 transition-all gap-6 ${highlight ? "bg-gold/15 text-[#1a1a1a] font-semibold" : ""}`}
    >
      <span className="text-xs text-muted-foreground">{k}</span>
      <span className="font-medium text-zinc-900 dark:text-zinc-100">{v}</span>
    </div>
  );
}
