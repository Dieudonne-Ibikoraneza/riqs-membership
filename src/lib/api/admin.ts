import { axiosClient } from "../axiosClient";

export interface QueueApplication {
  id: string;
  member_id?: string;
  status: string;
  submitted_at: string;
  full_name: string;
  email: string;
  category_name: string;
  location: string;
  reviewer: string;
  photoId?: string;
  profilePhotoUrl?: string;
}

export interface AdminQueueResponse {
  queue: QueueApplication[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

export async function getNextReview(after: string, listReturn: string) {
  const list = new URLSearchParams(listReturn.split("?")[1]);
  const params = new URLSearchParams({ view: "nextReview", after });
  for (const [key, apiKey] of Object.entries({
    q: "q", loc: "location", cat: "category", sortKey: "sortKey", sortDir: "sortDir",
  })) {
    const value = list.get(key);
    if (value) params.set(apiKey, value);
  }
  const { data } = await axiosClient.get<{ nextId: string | null }>(`/admin/queue?${params}`);
  if (data.nextId !== null && typeof data.nextId !== "string") throw new Error("Invalid review queue response");
  return data.nextId;
}

export async function getApplicationsQueue(
  page: number = 1,
  limit: number = 10,
  status?: string,
  view: string = 'queue',
  q?: string,
  location?: string,
  category?: string,
  sortKey?: string,
  sortDir?: string
): Promise<AdminQueueResponse> {
  const params = new URLSearchParams();
  params.append("page", page.toString());
  params.append("limit", limit.toString());
  params.append("view", view);
  if (status && status !== "all") {
    params.append("status", status);
  }
  if (q) params.append("q", q);
  if (location && location !== "all") params.append("location", location);
  if (category && category !== "all") params.append("category", category);
  if (sortKey) params.append("sortKey", sortKey);
  if (sortDir) params.append("sortDir", sortDir);

  const { data } = await axiosClient.get<AdminQueueResponse>(`/admin/queue?${params.toString()}`);
  return data;
}

interface ApplicationStatusReportRow {
  id: string;
  status: string;
  submittedAt: string | null;
  approvedAt: string | null;
  firmName: string | null;
  practiceLocation: string;
  member: { fullName: string };
  category: { categoryName: string };
}

export async function getApplicationStatusReport(
  status: string,
  dates: { submittedFrom?: string; submittedTo?: string } = {}
): Promise<ApplicationStatusReportRow[]> {
  const { data } = await axiosClient.get<{ applications: ApplicationStatusReportRow[] }>(
    '/admin/reports/application-status',
    { params: { status, ...dates } }
  );
  return data.applications;
}

export async function getApplicationDetail(id: string): Promise<any> {
  const { data } = await axiosClient.get(`/admin/applications/${id}`);
  return data;
}

export interface AssignmentMentor {
  id: string;
  membershipId: string;
  fullName: string;
  email: string;
  phoneNumber?: string | null;
  membershipClass?: string | null;
  assignedCount: number;
  capacity: number;
}

export async function getMentorsForAssignment(): Promise<{ mentors: AssignmentMentor[] }> {
  const { data } = await axiosClient.get('/admin/mentors');
  return data;
}

export async function assignMentorToApplication(applicationId: string, mentorMembershipId: string): Promise<any> {
  const { data } = await axiosClient.post('/admin/mentorship/assign', { applicationId, mentorMembershipId });
  return data;
}

export async function autoAssignGraduateMentors(): Promise<{
  message: string;
  assigned: any[];
  unassigned: any[];
  summary: { considered: number; assigned: number; unassigned: number };
}> {
  const { data } = await axiosClient.post('/admin/mentorship/auto-assign');
  return data;
}

export async function submitReviewDecision(
  applicationId: string,
  action: "Approve" | "Flag" | "Reject",
  notes?: string
): Promise<any> {
  const { data } = await axiosClient.post(`/admin/decision`, {
    applicationId,
    action,
    notes,
  });
  return data;
}

export async function submitReviewerAction(
  applicationId: string,
  action: "ReturnForCorrection" | "ForwardToApprover" | "SubmitReviewNote" | "ForwardToReviewers",
  notes?: string,
  complianceStatus?: "Compliant" | "Non-compliant"
): Promise<any> {
  const { data } = await axiosClient.post(`/admin/reviewer-action`, {
    applicationId,
    action,
    notes,
    complianceStatus,
  });
  return data;
}

export async function submitApproverDecision(
  applicationId: string,
  action: "Approve" | "Reject" | "ReturnForCorrection",
  notes?: string
): Promise<any> {
  const { data } = await axiosClient.post(`/admin/approver-decision`, {
    applicationId,
    action,
    notes,
  });
  return data;
}

export interface AdminMemberRegistryResponse {
  members: any[];
  unassignedGraduateCount?: number;
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

export async function getMembersRegistry(
  page: number = 1,
  limit: number = 10,
  q?: string,
  status?: string,
  category?: string,
  location?: string,
  sortKey?: string,
  sortDir?: string
): Promise<AdminMemberRegistryResponse> {
  const params = new URLSearchParams();
  params.append("page", page.toString());
  params.append("limit", limit.toString());
  
  if (q) params.append("q", q);
  if (status && status !== "all") params.append("status", status);
  if (category && category !== "all") params.append("category", category);
  if (location && location !== "all") params.append("location", location);
  if (sortKey) params.append("sortKey", sortKey);
  if (sortDir) params.append("sortDir", sortDir);

  const { data } = await axiosClient.get<AdminMemberRegistryResponse>(`/admin/members?${params.toString()}`);
  return data;
}

export async function sendAdminEmail(payload: FormData | any): Promise<any> {
  const { data } = await axiosClient.post('/admin/email/send', payload, {
    headers: payload instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : undefined
  });
  return data;
}

export interface AuditLogItem {
  id: string;
  memberId: string | null;
  actionByEmail: string;
  actionType: string;
  details: string | null;
  createdAt: string;
  member: {
    id: string;
    fullName: string;
    email: string;
    systemRole: string | null;
  } | null;
  performedByMember: {
    id: string;
    fullName: string;
    email: string;
    systemRole: string | null;
  } | null;
}

export interface AdminAuditLogsResponse {
  logs: AuditLogItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

export async function getAuditLogs(
  page: number = 1,
  limit: number = 20
): Promise<AdminAuditLogsResponse> {
  const { data } = await axiosClient.get<AdminAuditLogsResponse>(
    `/admin/audit-logs?page=${page}&limit=${limit}`
  );
  return data;
}

export interface AdminPaymentTransaction {
  categoryActivationAssessmentId?: string | null;
  renewalYear?: number | null;
  renewalDueAt?: string | null;
  renewalBaseAmount?: number | string | null;
  lateFeeMonths?: number;
  lateFeeAmount?: number | string;
  invoiceItems?: { description: string; quantity: number; unitAmount: number; amount: number }[] | null;
  id: string;
  amount: number;
  currency: string;
  txType: string;
  // Null on a system-generated Unpaid invoice that nobody has attempted to pay yet.
  paymentMethod: string | null;
  transactionReference: string;
  providerTransactionId?: string | null;
  requiresPaymentReview?: boolean;
  gatewayAttempts?: { providerReference: string; amount: number | string; currency: string; status: string; confirmedAt?: string | null; createdAt: string }[];
  status: string;
  createdAt: string;
  /** Latest payment activity; invoice creation date remains available separately. */
  activityAt?: string | null;
  // Set once the payment itself is confirmed — via the gateway (see applyGatewayFeeResult)
  // or a manual verifyPayment action. An Annual_Renewal row can have this set while status is
  // still Pending_Verification: the money cleared through the gateway, but the CPD/Annual
  // Report still needs an Admin/Admin Assistant's review before the renewal is complete.
  clearedAt?: string | null;
  cpdDocumentUrl?: string | null;
  receiptUrl?: string;
  receiptFileName?: string;
  full_name?: string;
  email?: string;
}

export interface AdminPaymentsResponse {
  transactions: AdminPaymentTransaction[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export async function getPendingPayments(
  page: number = 1,
  limit: number = 20,
  status: string = "Pending_Verification",
  method: string = "All",
  search: string = "",
  txType: string = "All"
): Promise<AdminPaymentsResponse> {
  const { data } = await axiosClient.get<AdminPaymentsResponse>(
    "/payments/queue",
    { params: { page, limit, status, method, search, txType } }
  );
  return data;
}

export async function verifyPayment(
  transactionId: string,
  action: "Paid" | "Failed" | "Refunded",
  rejectionReason?: string
): Promise<any> {
  const { data } = await axiosClient.post(`/payments/verify`, {
    transactionId,
    action,
    rejectionReason,
  });
  return data;
}

// --- APC Endpoints ---

export async function getApcForApplication(applicationId: string): Promise<any> {
  const { data } = await axiosClient.get(`/admin/apc/${applicationId}`);
  return data;
}

export async function scheduleApc(payload: {
  applicationId: string;
  assessmentPeriodStart: string;
  assessmentPeriodEnd?: string;
}): Promise<any> {
  const { data } = await axiosClient.post(`/progression/apc/register`, payload);
  return data;
}

export async function bulkScheduleApc(payload: {
  applicationIds: string[];
  assessmentPeriodStart: string;
  assessmentPeriodEnd?: string;
}): Promise<any> {
  const { data } = await axiosClient.post(`/progression/apc/bulk-schedule`, payload);
  return data;
}

export async function gradeApc(payload: {
  assessmentId: string;
  status: "Attended" | "Passed" | "Failed" | "No Show";
  scorePercentage?: number;
  assessmentNotes?: string;
  stampFeePaid?: boolean;
  licenseIssued?: boolean;
}): Promise<any> {
  const { data } = await axiosClient.post(`/progression/apc/grade`, payload);
  return data;
}

export async function approveApcGrade(payload: {
  assessmentId: string;
  decision: "Approve" | "Reject";
  rejectionReason?: string;
}): Promise<any> {
  const { data } = await axiosClient.post(`/progression/apc/grade/approve`, payload);
  return data;
}

export interface StaffMember {
  id: string;
  fullName: string;
  email: string;
  systemRole: string;
  isLocked: boolean;
  lockedUntil: string | null;
  createdAt: string;
}

export interface StaffRegistryResponse {
  staff: StaffMember[];
  headReviewer: { id: string; fullName: string; email: string } | null;
  pagination: { total: number; page: number; limit: number };
}

export async function getStaffRegistry(params?: {
  page?: number;
  limit?: number;
  q?: string;
  role?: string;
}): Promise<StaffRegistryResponse> {
  const search = new URLSearchParams();
  if (params?.page) search.append("page", String(params.page));
  if (params?.limit) search.append("limit", String(params.limit));
  if (params?.q) search.append("q", params.q);
  if (params?.role && params.role !== "all") search.append("role", params.role);

  const { data } = await axiosClient.get(`/admin/staff?${search.toString()}`);
  return data;
}

export async function createStaffAccount(payload: { fullName: string; email: string; systemRole: string }) {
  const { data } = await axiosClient.post("/admin/staff", payload);
  return data;
}

export async function lockStaffAccount(id: string, durationDays: number) {
  const { data } = await axiosClient.patch(`/admin/staff/${id}/lock`, { durationDays });
  return data;
}

export async function unlockStaffAccount(id: string) {
  const { data } = await axiosClient.patch(`/admin/staff/${id}/unlock`);
  return data;
}

export async function promoteToHeadReviewer(id: string) {
  const { data } = await axiosClient.patch(`/admin/staff/${id}/promote-head-reviewer`);
  return data;
}

export async function deleteStaffAccount(id: string) {
  const { data } = await axiosClient.delete(`/admin/staff/${id}`);
  return data;
}

export async function getAllApc(status?: string, page: number = 1, limit: number = 20): Promise<any> {
  const params = new URLSearchParams();
  params.append("page", page.toString());
  params.append("limit", limit.toString());
  if (status && status !== "all") params.append("status", status);
  const { data } = await axiosClient.get(`/admin/apc?${params.toString()}`);
  return data;
}

// --- Mentorship Bundle Review ---

export interface MentorshipQueueResponse {
  queue: {
    id: string;
    member_id: string;
    full_name: string;
    email: string;
    category_name: string;
    location: string;
    submitted_at: string;
    status: string;
    mentor_name: string;
    apc_readiness: string;
    duration_months: number;
    photoId?: string;
  }[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

export async function getMentorshipQueue(
  page: number = 1,
  limit: number = 10,
  q?: string,
  status?: string,
  apcReadiness?: string,
  location?: string,
  sort: "recent" | "oldest" = "recent",
  category?: string
): Promise<MentorshipQueueResponse> {
  const params = new URLSearchParams();
  params.append("page", page.toString());
  params.append("limit", limit.toString());
  if (q) params.append("q", q);
  if (status) params.append("status", status);
  if (apcReadiness) params.append("apcReadiness", apcReadiness);
  if (location) params.append("location", location);
  if (category) params.append("category", category);
  params.append("sortKey", "submitted");
  params.append("sortDir", sort === "oldest" ? "asc" : "desc");
  const { data } = await axiosClient.get<MentorshipQueueResponse>(`/admin/mentorship/queue?${params.toString()}`);
  return data;
}

export async function approveMentorshipUpgrade(applicationId: string, notes?: string): Promise<{
  message: string;
  apcAssessmentId: string;
  applicationId: string;
}> {
  const { data } = await axiosClient.post("/admin/mentorship/approve", { applicationId, notes });
  return data;
}

export async function flagMentorshipForCorrection(applicationId: string, notes: string): Promise<any> {
  const { data } = await axiosClient.post("/admin/mentorship/flag", { applicationId, notes });
  return data;
}

export async function submitMentorshipReview(payload: {
  applicationId: string;
  notes?: string;
  // Associate route only (apcReadiness "Not_Ready")
  complianceStatus?: "Compliant" | "Non-compliant";
  // Professional/Technologist APC route only (apcReadiness "Ready")
  reviewPeriodStart?: string;
  reviewPeriodEnd?: string;
  proposedAssessmentDate?: string;
  recommendation?: string;
}): Promise<any> {
  const { data } = await axiosClient.post('/admin/mentorship/review', payload);
  return data;
}

export async function forwardMentorshipToApprover(
  applicationId: string,
  notes: string,
  agreedReviewPeriodStart?: string,
  agreedReviewPeriodEnd?: string,
  // Required for the Associate route (apcReadiness "Not_Ready") — the Head Reviewer's
  // own final conclusion for the Admin/Approver. Not applicable to the APC route.
  complianceStatus?: "Compliant" | "Non-compliant"
): Promise<any> {
  const { data } = await axiosClient.post('/admin/mentorship/forward', { applicationId, notes, agreedReviewPeriodStart, agreedReviewPeriodEnd, complianceStatus });
  return data;
}

export async function awardAssociate(applicationId: string): Promise<any> {
  const { data } = await axiosClient.post(`/progression/associate/award`, { applicationId });
  return data;
}

export async function awardFellowStatus(memberId: string): Promise<any> {
  const { data } = await axiosClient.post(`/admin/members/${memberId}/award-fellow`);
  return data;
}

export async function revokeFellowStatus(memberId: string): Promise<any> {
  const { data } = await axiosClient.post(`/admin/members/${memberId}/revoke-fellow`);
  return data;
}

export async function awardHonoraryStatus(memberId: string): Promise<any> {
  const { data } = await axiosClient.post(`/admin/members/${memberId}/award-honorary`);
  return data;
}

export async function revokeHonoraryStatus(memberId: string): Promise<any> {
  const { data } = await axiosClient.post(`/admin/members/${memberId}/revoke-honorary`);
  return data;
}

export async function lockMember(memberId: string, durationDays: number): Promise<any> {
  const { data } = await axiosClient.patch(`/admin/members/${memberId}/lock`, { durationDays });
  return data;
}

export async function unlockMember(memberId: string): Promise<any> {
  const { data } = await axiosClient.patch(`/admin/members/${memberId}/unlock`);
  return data;
}

export async function deleteMember(memberId: string): Promise<any> {
  const { data } = await axiosClient.delete(`/admin/members/${memberId}`);
  return data;
}

export async function createHonorableMentionMember(payload: {
  fullName: string;
  email: string;
  phoneNumber: string;
  categoryCode: 'LQS' | 'HQS' | 'VQS';
  nationalIdOrPassport?: string;
  dateOfBirth?: string;
  gender?: string;
  countryOfOrigin?: string;
}): Promise<{ message: string; membershipId: string; temporaryPassword?: string }> {
  const { data } = await axiosClient.post('/admin/members/honorable-mention', payload);
  return data;
}

export interface BulkImportRowResult {
  rowIndex: number;
  rawSourceRow?: number;
  fullName: string;
  email: string;
  status: "created" | "skipped" | "failed";
  membershipId?: string;
  reason?: string;
}

export async function bulkImportMembers(rows: Array<{
  rawSourceRow?: number;
  sourceSheet: "PROF_TECH" | "GRADUATE";
  fullName: string;
  email: string;
  phoneNumber?: string;
  categoryCode: string;
  membershipIdOverride?: string;
  registrationYear: number;
  membershipExpiresAt: string;
}>): Promise<{ summary: { total: number; created: number; skipped: number; failed: number }; results: BulkImportRowResult[] }> {
  const { data } = await axiosClient.post('/admin/members/bulk-import', { rows });
  return data;
}

export async function getMemberById(id: string): Promise<any> {
  const { data } = await axiosClient.get(`/admin/members/${id}`);
  return data;
}

export type MemberIdentityPatch = {
  phoneNumber?: string | null;
  nationalIdOrPassport?: string | null;
  dateOfBirth?: string | null;
  gender?: 'Male' | 'Female' | null;
};
export async function updateMemberIdentity(id: string, patch: MemberIdentityPatch): Promise<{ message: string }> {
  const { data } = await axiosClient.patch(`/admin/members/${id}/profile`, patch);
  return data;
}

export async function changeMembershipCategory(id: string, newCategoryId: string): Promise<{ message: string; member: any }> {
  const { data } = await axiosClient.post(`/admin/members/${id}/change-category`, { newCategoryId });
  return data;
}


export async function updateMemberHonors(id: string, honors: string[]): Promise<{ message: string; member: any }> {
  const { data } = await axiosClient.post(`/admin/members/${id}/honors`, { honors });
  return data;
}

// Directly grants/revokes the Mentor role from a member's profile — bypasses the
// mentor-application flow entirely. Admin/Approver only.
export async function promoteToMentor(memberId: string): Promise<{ message: string }> {
  const { data } = await axiosClient.post(`/admin/members/${memberId}/promote-to-mentor`);
  return data;
}

export async function revokeMentorStatus(memberId: string): Promise<{ message: string; activeMenteeCount: number }> {
  const { data } = await axiosClient.post(`/admin/members/${memberId}/revoke-mentor`);
  return data;
}

export async function getProfileEditRequests(status?: string, page = 1, limit = 20): Promise<{ requests: any[]; total: number }> {
  const { data } = await axiosClient.get('/admin/profile-edit-requests', { params: { status, page, limit } });
  return data;
}

export async function reviewProfileEditRequest(id: string, decision: "Approve" | "Reject", reviewNotes?: string): Promise<{ message: string }> {
  const { data } = await axiosClient.post(`/admin/profile-edit-requests/${id}/decision`, { decision, reviewNotes });
  return data;
}

export async function getMentorApplicationsQueue(status?: string, page = 1, limit = 20): Promise<{ applications: any[]; pagination: { total: number; page: number; limit: number } }> {
  const { data } = await axiosClient.get('/admin/mentor-applications', { params: { status, page, limit } });
  return data;
}

export async function reviewMentorApplication(id: string, decision: "Approve" | "Reject", reviewNotes?: string): Promise<{ message: string }> {
  const { data } = await axiosClient.post(`/admin/mentor-applications/${id}/decision`, { decision, reviewNotes });
  return data;
}
