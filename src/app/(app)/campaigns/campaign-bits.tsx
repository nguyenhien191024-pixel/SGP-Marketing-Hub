import { CAMPAIGN_STATUSES, type CampaignStatus } from "@/lib/metrics";
import { Badge } from "@/components/ui/badge";

const STATUS_TONE: Record<CampaignStatus, "info" | "success" | "warning" | "muted" | "neutral"> = {
  planned: "info",
  active: "success",
  paused: "warning",
  done: "muted",
  cancelled: "neutral",
};

export function CampaignStatusBadge({ status }: { status: string }) {
  const key = (status in CAMPAIGN_STATUSES ? status : "planned") as CampaignStatus;
  return <Badge tone={STATUS_TONE[key]}>{CAMPAIGN_STATUSES[key]}</Badge>;
}
