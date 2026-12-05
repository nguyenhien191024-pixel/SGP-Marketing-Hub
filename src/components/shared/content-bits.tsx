import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { APPROVAL_STATUSES, PRIORITIES, type ApprovalStatusKey } from "@/lib/constants";
import { Badge, ColorDot, HexBadge } from "@/components/ui/badge";
import { contentCode } from "@/lib/utils";

export function StatusBadge({ status, statuses }: { status: string; statuses: { key: string; label: string; color: string }[] }) {
  const def = statuses.find((s) => s.key === status);
  return <HexBadge color={def?.color ?? "#64748b"}>{def?.label ?? status}</HexBadge>;
}

export function ApprovalBadge({ value }: { value: string }) {
  const def = APPROVAL_STATUSES[value as ApprovalStatusKey] ?? APPROVAL_STATUSES.none;
  if (value === "none") return null;
  return <Badge tone={def.tone}>{def.label}</Badge>;
}

export function PriorityMark({ value, withLabel }: { value: string; withLabel?: boolean }) {
  const def = PRIORITIES.find((p) => p.key === value) ?? PRIORITIES[2];
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] text-muted-foreground" title={`Ưu tiên: ${def.label}`}>
      <ColorDot color={def.color} />
      {withLabel ? def.label : null}
    </span>
  );
}

export function PillarTag({ pillar }: { pillar?: { code: string; name: string; color: string } | null }) {
  if (!pillar) return <span className="text-[11px] text-muted-foreground">Chưa gắn pillar</span>;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground" title={pillar.name}>
      <ColorDot color={pillar.color} />
      {pillar.code}
    </span>
  );
}

export function ContentLink({ id, seq, title }: { id: string; seq: number; title: string }) {
  return (
    <Link href={`/studio/${id}`} className="group block min-w-0">
      <span className="mr-1.5 font-mono text-[10px] text-muted-foreground">{contentCode(seq)}</span>
      <span className="group-hover:text-primary group-hover:underline">{title}</span>
    </Link>
  );
}

export function VerifyFlag({ note }: { note?: string | null }) {
  if (!note) return null;
  return (
    <span title={`Cần xác minh: ${note}`} className="inline-flex items-center text-warning">
      <AlertTriangle className="size-3.5" aria-label="Cần xác minh" />
    </span>
  );
}
