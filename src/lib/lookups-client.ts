/** Serializable reference data passed from server pages to client components. */
export type LookupsClient = {
  users: { id: string; name: string; role: string; active: boolean }[];
  pillars: { id: string; code: string; name: string; color: string; targetShare: number; funnelStage: string | null; status: string }[];
  angles: { id: string; pillarId: string; code: string | null; name: string; cta: string | null; touchpoint: string | null }[];
  campaigns: { id: string; name: string; color: string; status: string }[];
  platforms: { key: string; name: string; active: boolean; color: string }[];
  markets: { key: string; name: string }[];
  statuses: { key: string; label: string; color: string; sortOrder: number; requiresApproval: boolean; isDone: boolean; isSystem: boolean }[];
  services: { id: string; name: string }[];
};

export type ContentRowClient = {
  id: string;
  seq: number;
  title: string;
  status: string;
  approvalStatus: string;
  priority: string;
  format: string | null;
  platforms: string[];
  markets: string[];
  pillarId: string | null;
  angleId: string | null;
  campaignId: string | null;
  assigneeId: string | null;
  designerId: string | null;
  editorId: string | null;
  startDate: string | null;
  deadline: string | null;
  publishDate: string | null;
  publishTime: string | null;
  hook: string | null;
  funnelStage: string | null;
  publishedUrl: string | null;
  verificationNote: string | null;
  sortOrder: number;
};
