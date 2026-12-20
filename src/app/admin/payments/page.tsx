"use client";

import { useListPage, useListUrl } from "@/lib/list-navigation";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getPendingPayments, verifyPayment, AdminPaymentTransaction } from "@/lib/api/admin";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { PaginationBar, RowsPerPageSelect } from "@/components/ui/pagination-bar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertCircle, CheckCircle2, Search, XCircle, RefreshCw, FileText, ArrowLeft, Star } from "lucide-react";
import { format } from "date-fns";
import { axiosClient } from "@/lib/axiosClient";
import { cn } from "@/lib/utils";
import PDFViewer from "@/components/ui/pdf-viewer";
import ImageViewer from "@/components/ui/image-viewer";
import { motion, AnimatePresence } from "framer-motion";

export default function AdminPaymentsPage() {
  const { params, page, setPage, pageSize, setPageSize } = useListPage();
  const [status, setStatus] = useState(params.get("status") ?? "All");
  const [method, setMethod] = useState(params.get("method") ?? "All");
  const [searchInput, setSearchInput] = useState(params.get("search") ?? "");
  const [search, setSearch] = useState(params.get("search") ?? "");
  const [txType, setTxType] = useState(params.get("txType") ?? "All");
  useListUrl(page, pageSize, {
    status: status === "All" ? "" : status,
    method: method === "All" ? "" : method,
    search,
    txType: txType === "All" ? "" : txType
  });

  React.useEffect(() => {
    if (searchInput.trim() === search) return;
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, search]);
  const [selectedTx, setSelectedTx] = useState<AdminPaymentTransaction | null>(null);
  const [verifyAction, setVerifyAction] = useState<"Paid" | "Failed">("Paid");
  const [rejectionReason, setRejectionReason] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [viewingCpd, setViewingCpd] = useState(false);
  const [activeDocType, setActiveDocType] = useState<string | null>(null);
  const [cpdDocType, setCpdDocType] = useState<string | null>(null);

  const queryClient = useQueryClient();

  React.useEffect(() => {
    const transactionId = new URLSearchParams(window.location.search).get("transactionId");
    if (!transactionId) return;
    let cancelled = false;
    axiosClient.get("/payments/queue", { params: { transactionId, status: "All", page: 1, limit: 1 } })
      .then(({ data }) => {
        if (cancelled) return;
        const transaction = data.transactions?.find((tx: AdminPaymentTransaction) => tx.id === transactionId);
        if (transaction) setSelectedTx(transaction);
        else toast.error("Transaction not found.");
      })
      .catch(() => { if (!cancelled) toast.error("Unable to open transaction details."); });
    return () => { cancelled = true; };
  }, []);


  // Top level calculations to avoid Rules of Hooks violations
  const token = typeof window !== 'undefined' ? localStorage.getItem('riqs.auth.token') : '';
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
  
  const receiptDocId = selectedTx?.receiptUrl || null;
  const cpdDocId = (selectedTx as any)?.cpdDocumentUrl || null;

  const receiptUrl = receiptDocId ? `${baseUrl}/files/download/${receiptDocId}?token=${token}` : null;
  const cpdUrl = cpdDocId ? `${baseUrl}/files/download/${cpdDocId}?token=${token}` : null;

  React.useEffect(() => {
    if (receiptUrl) {
      setActiveDocType(null);
      fetch(receiptUrl, { method: "HEAD" })
        .then(res => setActiveDocType(res.headers.get("content-type")))
        .catch(err => console.error("Failed to fetch receipt type", err));
    }
  }, [receiptUrl]);

  React.useEffect(() => {
    if (cpdUrl) {
      setCpdDocType(null);
      fetch(cpdUrl, { method: "HEAD" })
        .then(res => setCpdDocType(res.headers.get("content-type")))
        .catch(err => console.error("Failed to fetch CPD type", err));
    }
  }, [cpdUrl]);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["adminPayments", page, pageSize, status, method, search, txType],
    queryFn: () => getPendingPayments(page, pageSize, status, method, search, txType),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

  const totalPages = data?.pagination.totalPages ?? 1;
  // A verification can remove the last transaction from the current filtered page.
  if (data && page > totalPages) setPage(totalPages);

  const { mutate: handleVerify, isPending: isVerifying } = useMutation({
    mutationFn: () => verifyPayment(selectedTx!.id, verifyAction, rejectionReason),
    onSuccess: (res) => {
      let msg = res.message;
      if (!msg) {
        msg = verifyAction === "Failed" 
          ? "Payment marked as failed and sent back to user for re-upload."
          : `Payment ${verifyAction.toLowerCase()} successfully.`;
      }
      toast.success(msg);
      setIsDialogOpen(false);
      setSelectedTx(null);
      setRejectionReason("");
      queryClient.invalidateQueries({ queryKey: ["adminPayments"] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || "Verification failed");
    },
  });

  const handleRowClick = (tx: AdminPaymentTransaction) => {
    setSelectedTx(tx);
    setViewingCpd(false);
  };

  const getStatusBadge = (s: string) => {
    switch (s) {
      case "Paid":
        return <Badge className="bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400">Paid</Badge>;
      case "Pending_Verification":
        return <Badge className="bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 dark:text-amber-400">Pending</Badge>;
      case "Failed":
        return <Badge className="bg-red-500/10 text-red-600 hover:bg-red-500/20 dark:text-red-400">{s}</Badge>;
      default:
        return <Badge variant="outline">{s}</Badge>;
    }
  };

  const formatTxType = (t: string) => t === "Stamp_Fee" ? "APC + Stamp Fee" : t.replace(/_/g, " ");
  const formatMethod = (m: string | null) => m ? m.replace(/_/g, " ") : "-";
  const formatAmount = (amt: number, curr: string) => {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: curr }).format(amt);
  };

  if (selectedTx) {
    // An Annual_Renewal row can be Pending_Verification with a providerTransactionId AND a
    // clearedAt set at the same time: the gateway already confirmed the payment, but RIQS
    // policy still requires an Admin/Admin Assistant to review the member's CPD/Annual Report
    // before the renewal is complete — see applyGatewayFeeResult on the backend. That's
    // distinct from a genuinely still-pending gateway row (no clearedAt yet), which stays
    // fully hands-off for staff.
    const awaitingCpdReview = selectedTx.txType === "Annual_Renewal" && Boolean(selectedTx.clearedAt);
    const isReceiptImage = activeDocType ? activeDocType.startsWith("image/") : (selectedTx.receiptFileName?.match(/\.(jpeg|jpg|gif|png)$/i) != null || selectedTx.receiptUrl?.match(/\.(jpeg|jpg|gif|png)$/i) != null);
    const isCpdImage = cpdDocType ? cpdDocType.startsWith("image/") : false;

    const currentDownloadUrl = viewingCpd ? cpdUrl : receiptUrl;

    const renderViewer = (url: string | null, isImg: boolean, fileName: string, emptyText: string) => {
      return (
        <div className="w-full h-full shrink-0 relative flex flex-col">
          {url ? (
            isImg ? (
              <div className="w-full h-full p-4 relative flex items-center justify-center">
                <ImageViewer src={url} alt={fileName} fileName={fileName} />
              </div>
            ) : (
              <PDFViewer src={url} fileName={fileName} />
            )
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-zinc-400 p-8 text-center bg-zinc-50 dark:bg-zinc-950/50">
              <FileText className="h-12 w-12 mb-4 opacity-50" />
              <p className="text-sm font-medium">No document uploaded</p>
              <p className="text-xs mt-1">{emptyText}</p>
            </div>
          )}
        </div>
      );
    };

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="ghost" className="text-navy hover:text-navy hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={() => { window.history.replaceState(null, "", window.location.pathname); setSelectedTx(null); setRejectionReason(""); setIsDialogOpen(false); }}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to queue
          </Button>
          <div className="flex items-center gap-2">
            {getStatusBadge(selectedTx.status)}
            {selectedTx.status === "Pending_Verification" && !selectedTx.providerTransactionId && !selectedTx.requiresPaymentReview && (
              <>
                <Button size="sm" variant="outline" className="border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/20" onClick={() => { setVerifyAction("Failed"); setIsDialogOpen(true); }}>
                  <XCircle className="mr-1.5 h-3.5 w-3.5" /> Fail
                </Button>
                <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald" onClick={() => { setVerifyAction("Paid"); setIsDialogOpen(true); }}>
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Mark Paid
                </Button>
              </>
            )}
            {selectedTx.status === "Pending_Verification" && selectedTx.providerTransactionId && awaitingCpdReview && !selectedTx.requiresPaymentReview && (
              <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald" onClick={() => { setVerifyAction("Paid"); setIsDialogOpen(true); }}>
                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Confirm CPD & Complete Renewal
              </Button>
            )}
            {selectedTx.status === "Pending_Verification" && selectedTx.providerTransactionId && !awaitingCpdReview && (
              <span className="text-xs text-muted-foreground italic">Verified automatically by the payment gateway</span>
            )}
          </div>
        </div>

        {selectedTx.requiresPaymentReview && (
          <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            A provider payment needs reconciliation. Compare the payment attempts and receipts before collecting again or resolving this invoice.
          </p>
        )}
        {selectedTx.requiresPaymentReview && selectedTx.gatewayAttempts?.map(attempt => (
          <div key={attempt.providerReference} className="flex flex-wrap justify-between gap-2 rounded-md border p-3 text-sm">
            <span>{attempt.providerReference}</span>
            <span>{formatAmount(Number(attempt.amount), attempt.currency)} · {attempt.status.replace(/_/g, " ")}</span>
          </div>
        ))}
        {awaitingCpdReview && !selectedTx.requiresPaymentReview && (
          <div className="flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>
              This member paid the annual renewal fee via Mobile Money — the gateway already confirmed the payment.
              Review their <strong>CPD / Annual Report</strong> below before completing the renewal. Membership expiry
              is only extended once you confirm.
            </span>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-5">
          {/* Left Column: Details & Actions */}
          <div className="space-y-4 lg:col-span-2">
            <motion.div initial={{ opacity: 0, x: -15 }} animate={{ opacity: 1, x: 0 }}>
              <Card className="border-zinc-100 dark:border-zinc-800">
                <CardHeader className="py-3 px-4 border-b border-zinc-100 dark:border-zinc-800">
                  <CardTitle className="text-sm font-bold text-navy">Transaction Details</CardTitle>
                </CardHeader>
                <CardContent className="p-4 space-y-2.5 text-sm">
                  <div className="flex justify-between border-b border-zinc-50 pb-2 dark:border-zinc-800/60">
                    <span className="text-muted-foreground">Reference</span>
                    <span className="font-semibold text-navy dark:text-gold">{selectedTx.transactionReference}</span>
                  </div>
                  <div className="flex justify-between border-b border-zinc-50 pb-2 dark:border-zinc-800/60">
                    <span className="text-muted-foreground">Member</span>
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">{selectedTx.full_name}</span>
                  </div>
                  <div className="flex justify-between border-b border-zinc-50 pb-2 dark:border-zinc-800/60">
                    <span className="text-muted-foreground">Email</span>
                    <span className="text-zinc-700 dark:text-zinc-300">{selectedTx.email || "N/A"}</span>
                  </div>
                  <div className="flex justify-between border-b border-zinc-50 pb-2 dark:border-zinc-800/60">
                    <span className="text-muted-foreground">Type</span>
                    <span className="text-zinc-900 dark:text-zinc-100">{selectedTx.categoryActivationAssessmentId ? "New Category Annual Fee" : formatTxType(selectedTx.txType)}</span>
                  </div>
                  <div className="flex justify-between border-b border-zinc-50 pb-2 dark:border-zinc-800/60">
                    <span className="text-muted-foreground">Method</span>
                    <span className="text-zinc-900 dark:text-zinc-100">{formatMethod(selectedTx.paymentMethod)}</span>
                  </div>
                  <div className="flex justify-between border-b border-zinc-50 pb-2 dark:border-zinc-800/60">
                    <span className="text-muted-foreground">Invoice created</span>
                    <span className="text-zinc-900 dark:text-zinc-100">{format(new Date(selectedTx.createdAt), "MMM d, yyyy")}</span>
                  </div>
                  <div className="flex justify-between gap-3 border-b border-zinc-50 pb-2 dark:border-zinc-800/60">
                    <span className="text-muted-foreground">Latest activity</span>
                    <span className="text-zinc-900 dark:text-zinc-100">{format(new Date(selectedTx.activityAt || selectedTx.createdAt), "MMM d, yyyy HH:mm:ss")}</span>
                  </div>
                  {Array.isArray(selectedTx.invoiceItems) && selectedTx.invoiceItems.map((item: { description: string; amount: number }, index: number) => (
                    <div key={index} className="flex justify-between gap-3 border-b pb-2 text-xs"><span>{item.description}</span><span>{formatAmount(item.amount, selectedTx.currency)}</span></div>
                  ))}
                  <div className="flex justify-between pt-1">
                    <span className="text-muted-foreground">Amount</span>
                    <span className="font-bold text-navy dark:text-gold text-base">{formatAmount(selectedTx.amount, selectedTx.currency)}</span>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {/* Right Column: Document Viewer */}
          <div className="lg:col-span-3">
            <Card className="border-zinc-100 dark:border-zinc-800 flex flex-col sticky top-2 h-[calc(100vh-5rem)]">
              <CardHeader className="flex flex-row items-center justify-between border-b border-zinc-100 dark:border-zinc-800 py-3 px-4 shrink-0">
                <div className="flex items-center gap-4 flex-1">
                  {!(selectedTx as any)?.cpdDocumentUrl && (
                    <CardTitle className="text-sm font-bold text-navy">
                      Receipt Document
                    </CardTitle>
                  )}
                  {(selectedTx as any)?.cpdDocumentUrl && (
                    <Tabs value={viewingCpd ? "cpd" : "receipt"} onValueChange={(v) => setViewingCpd(v === "cpd")} className="w-full">
                      <TabsList className="grid w-full grid-cols-2 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg">
                        <TabsTrigger 
                          value="receipt" 
                          className="data-[state=active]:text-navy dark:data-[state=active]:text-gold"
                        >
                          Receipt
                        </TabsTrigger>
                        <TabsTrigger 
                          value="cpd" 
                          className="data-[state=active]:text-navy dark:data-[state=active]:text-gold"
                        >
                          CPD Report
                        </TabsTrigger>
                      </TabsList>
                    </Tabs>
                  )}
                </div>
                {currentDownloadUrl && (
                  <Button variant="ghost" size="sm" onClick={() => window.open(currentDownloadUrl, '_blank')} className="h-8">
                    <FileText className="mr-2 h-4 w-4" />
                    Open Original
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-0 flex-1 overflow-hidden bg-zinc-50 dark:bg-zinc-950/50 relative">
                <div 
                  className="flex w-full h-full transition-transform duration-500 ease-in-out"
                  style={{ transform: viewingCpd ? "translateX(-100%)" : "translateX(0%)" }}
                >
                  {renderViewer(receiptUrl, isReceiptImage, selectedTx.receiptFileName || "receipt.pdf", "This transaction does not have an attached receipt.")}
                  {renderViewer(cpdUrl, isCpdImage, "cpd_report.pdf", "This transaction does not have an attached CPD report.")}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Verification Dialog */}
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Confirm Action</DialogTitle>
              <DialogDescription>
                You are about to mark this transaction as <strong>{verifyAction}</strong>.
                {verifyAction !== "Paid" && " Please provide a reason below."}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-4">
              {verifyAction !== "Paid" && (
                <div className="grid gap-2">
                  <Label htmlFor="dialog-reason">Reason (Required)</Label>
                  <Textarea
                    id="dialog-reason"
                    placeholder={`Enter the reason for ${verifyAction.toLowerCase()}...`}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    className="resize-none"
                    rows={4}
                  />
                </div>
              )}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setIsDialogOpen(false)} disabled={isVerifying}>
                Cancel
              </Button>
              <Button 
                onClick={() => handleVerify()} 
                disabled={isVerifying || (verifyAction !== "Paid" && !rejectionReason.trim())}
                variant={verifyAction === "Paid" ? "default" : "destructive"}
              >
                {isVerifying && <RefreshCw className="mr-2 h-4 w-4 animate-spin" />}
                Confirm
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

function Avatar({ name, url }: { name: string; url?: string }) {
  const [token, setToken] = React.useState("");
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      setToken(localStorage.getItem("riqs.auth.token") || "");
    }
  }, []);

  const fullUrl = url && token ? `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1'}/files/download/${url}?token=${token}` : null;

  if (fullUrl) {
    return (
      <img
        src={fullUrl}
        alt={name}
        className="flex h-10 w-10 shrink-0 object-cover rounded-full shadow-sm ring-1 ring-black/5 dark:ring-white/10"
      />
    );
  }

  const initials = name
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-navy to-[#14467f] text-xs font-bold text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10">
      {initials}
    </div>
  );
}

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Finance & Payments</h1>
          <p className="text-muted-foreground">Manage and clear member transaction references.</p>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 border-b pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>Transactions Queue</CardTitle>
              <CardDescription>Review and verify submitted payments. Newest payment activity appears first.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCw className={cn("mr-2 h-4 w-4", isFetching && "animate-spin")} />
              Refresh
            </Button>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <Input
                aria-label="Search transactions by member name, email, membership ID or reference"
                placeholder="Name, email, membership ID or reference…"
                value={searchInput}
                maxLength={200}
                onChange={(event) => setSearchInput(event.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={txType} onValueChange={(value) => { setTxType(value); setPage(1); }}>
              <SelectTrigger className="w-[200px]" aria-label="Transaction type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Types</SelectItem>
                <SelectItem value="Processing_Fee">Processing Fee</SelectItem>
                <SelectItem value="First_Year_Fee">First Year Fee</SelectItem>
                <SelectItem value="Annual_Renewal">Annual Renewal</SelectItem>
                <SelectItem value="Stamp_Fee">APC + Stamp Fee</SelectItem>
                <SelectItem value="APC_Fee">APC Fee</SelectItem>
              </SelectContent>
            </Select>
            <div className="w-[200px]">
              <Select value={status} onValueChange={(val) => { setStatus(val); setPage(1); }}>
                <SelectTrigger>
                  <SelectValue placeholder="Filter Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Transactions</SelectItem>
                  <SelectItem value="Pending_Verification">Pending Verification</SelectItem>
                  <SelectItem value="Paid">Paid</SelectItem>
                  <SelectItem value="Failed">Failed</SelectItem>
                  <SelectItem value="Unpaid">Unpaid</SelectItem>
                  <SelectItem value="Refunded">Refunded</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-[200px]">
              <Select value={method} onValueChange={(val) => { setMethod(val); setPage(1); }}>
                <SelectTrigger>
                  <SelectValue placeholder="Filter Method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Methods</SelectItem>
                  <SelectItem value="Online">Online Payment</SelectItem>
                  <SelectItem value="Offline">Offline Payment</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-navy text-white">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider w-[180px]">Reference</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider">Member</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider">Category</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider">Type</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider">Method</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wider">Amount</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider" aria-sort="descending">Latest activity</th>
                  <th className="px-5 py-3.5 text-right text-xs font-bold uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 h-32 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center">
                        <RefreshCw className="mb-2 h-6 w-6 animate-spin" />
                        Loading queue...
                      </div>
                    </td>
                  </tr>
                ) : isError ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 h-32 text-center text-red-500">
                      Failed to load transactions.
                    </td>
                  </tr>
                ) : data?.transactions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 h-32 text-center text-muted-foreground">
                      No transactions match your search and filters.
                    </td>
                  </tr>
                ) : (
                  data?.transactions.map((tx: any, i: number) => (
                    <tr
                      key={tx.id}
                      className={cn(
                        "border-b border-zinc-100 dark:border-zinc-800/80 transition-colors hover:bg-gold/5 cursor-pointer",
                        i % 2 === 1 && "bg-zinc-50/20 dark:bg-zinc-950/10"
                      )}
                      onClick={() => handleRowClick(tx)}
                    >
                      <td className="px-5 py-4 text-xs font-semibold text-navy dark:text-gold">{tx.transactionReference}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <Avatar name={tx.full_name || "Unknown"} />
                          <div className="flex flex-col">
                            <span className="font-medium text-sm text-zinc-900 dark:text-zinc-100">{tx.full_name || "Unknown"}</span>
                            <span className="text-xs text-muted-foreground">{tx.email || "No email"}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 max-w-[200px]">
                        <div className="flex flex-col items-start gap-1">
                          <span className="truncate text-sm text-zinc-700 dark:text-zinc-300 font-medium w-full" title={tx.category}>
                            {tx.category}
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {(() => {
                              const honorsSet = new Set<string>(tx.honors || []);
                              
                              return Array.from(honorsSet).map((honor: string) => (
                                <Badge 
                                  key={honor} 
                                  variant="outline" 
                                  className="text-[10px] px-2 py-0.5 shadow-sm bg-amber-100 text-amber-800 border-amber-300 shadow-amber-500/20 uppercase tracking-wider font-bold"
                                >
                                  <Star className="h-2.5 w-2.5 mr-1 fill-amber-600 text-amber-600" />
                                  {honor}
                                </Badge>
                              ));
                            })()}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm">
                        <div className="flex flex-col items-start gap-1">
                          <span>{tx.categoryActivationAssessmentId ? "New Category Annual Fee" : formatTxType(tx.txType)}</span>
                          {tx.requiresPaymentReview && <Badge variant="outline">Payment reconciliation required</Badge>}
                          {tx.txType === "Annual_Renewal" && Boolean(tx.clearedAt) && tx.status === "Pending_Verification" && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-400">
                              CPD review needed
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm text-zinc-700 dark:text-zinc-300">{formatMethod(tx.paymentMethod)}</td>
                      <td className="px-5 py-4 text-right font-medium text-zinc-900 dark:text-zinc-100">{formatAmount(tx.amount, tx.currency)}</td>
                      <td className="px-5 py-4 text-xs text-zinc-650 dark:text-zinc-400 font-medium">
                        <div className="whitespace-nowrap">{format(new Date(tx.activityAt || tx.createdAt), "MMM d, yyyy")}</div>
                        <div className="mt-0.5 text-muted-foreground">{format(new Date(tx.activityAt || tx.createdAt), "HH:mm:ss")}</div>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="flex justify-end">{getStatusBadge(tx.status)}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {data && !isError && (
            <div className="px-5 pb-5">
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  {data.pagination.total === 0 ? "0 transactions" : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, data.pagination.total)} of ${data.pagination.total} transactions`}
                </p>
                <RowsPerPageSelect value={pageSize} onChange={size => { setPageSize(size); setPage(1); }} />
              </div>
              <PaginationBar page={page} totalPages={totalPages} onChange={setPage} />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
