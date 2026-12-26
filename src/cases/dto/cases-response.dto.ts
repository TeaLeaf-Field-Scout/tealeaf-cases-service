export interface PendingReferralDto {
  referralId: string;
  observationId: string;
  estateId: string;
  divisionId: string;
  suspectedDiseaseId: string | null;
  linkStatus: string;
  linkedCaseId: string | null;
  createdAt: string;
}

export interface CaseSummaryDto {
  caseId: string;
  referralId: string;
  observationId: string;
  estateId: string;
  divisionId: string;
  status: string;
  version: number;
  suspectedDiseaseId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CaseDiagnosisDto {
  diagnosisId: string;
  diseaseId: string;
  diseaseName: string;
  catalogVersionPinned: number;
  severity: string;
  confirmedSymptomIds: string[];
  clinicalFindings: string;
  reasoning: string | null;
  recommendedAction: string | null;
  recordedBy: string;
  diagnosedAt: string;
}

export interface TimelineEventDto {
  eventType: string;
  actorId: string;
  summary: string;
  occurredAt: string;
}

export interface CaseDetailDto extends CaseSummaryDto {
  closedAt: string | null;
  diagnosis: CaseDiagnosisDto | null;
  followUpPlan: {
    priority: string;
    dueDate: string | null;
    monitoringWindow: string;
    inspectionFocus: string;
    notes: string | null;
  } | null;
  timeline: TimelineEventDto[];
}

export interface CasesWorkspaceDto {
  cases: CaseSummaryDto[];
  pendingReferrals: PendingReferralDto[];
  kpi: {
    totalCases: number;
    pendingLinkCount: number;
    awaitingDiagnosisCount: number;
    diagnosedCount: number;
    closedCount: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}