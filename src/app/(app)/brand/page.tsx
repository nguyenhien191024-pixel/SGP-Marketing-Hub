import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { BookOpen, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { getDb, schema } from "@/lib/db";
import { can } from "@/lib/rbac";
import { BRAND_SECTIONS, VERIFICATION } from "@/lib/constants";
import { formatDate, formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";
import { BrandEntryActions, NewBrandEntryButton, NewPriceButton, PriceActions } from "./brand-client";

export const metadata = { title: "Brand Knowledge · SGP Marketing Hub" };

const EXTRA = [
  { key: "prices", label: "Bảng giá cước" },
  { key: "services", label: "Dịch vụ & thị trường" },
] as const;

export default async function BrandPage({ searchParams }: PageProps<"/brand">) {
  const user = await requireUser();
  const sp = await searchParams;
  const section = typeof sp.section === "string" ? sp.section : "overview";
  const db = await getDb();
  const [counts, entries, prices, services, markets] = await Promise.all([
    db.select({ section: schema.brandEntries.section, n: sql<number>`count(*)::int`, pending: sql<number>`count(*) filter (where ${schema.brandEntries.verification} <> 'verified')::int` }).from(schema.brandEntries).groupBy(schema.brandEntries.section),
    db.select().from(schema.brandEntries).where(eq(schema.brandEntries.section, section)).orderBy(asc(schema.brandEntries.sortOrder), asc(schema.brandEntries.createdAt)),
    section === "prices" ? db.select().from(schema.priceEntries).orderBy(asc(schema.priceEntries.marketKey), asc(schema.priceEntries.route)) : Promise.resolve([]),
    db.select().from(schema.services).orderBy(asc(schema.services.sortOrder)),
    db.select().from(schema.markets).orderBy(asc(schema.markets.sortOrder)),
  ]);
  const editable = can(user.role, "brand.edit");
  const canVerify = can(user.role, "brand.verify");
  const label = [...BRAND_SECTIONS, ...EXTRA].find((s) => s.key === section)?.label ?? "Brand";
  const svcOptions = services.map((s) => ({ value: s.id, label: s.name }));
  const mktOptions = markets.map((m) => ({ value: m.key, label: m.name }));

  return (
    <div>
      <PageHeader
        title="Brand Knowledge"
        description="Nguồn sự thật duy nhất về thương hiệu, dịch vụ, chính sách và giá cước. Content chỉ được dùng thông tin “Đã xác nhận”. Mọi chỉnh sửa đều lưu phiên bản."
      />
      <div className="grid gap-4 lg:grid-cols-[15rem_1fr]">
        <nav aria-label="Mục Brand Knowledge" className="flex gap-1 overflow-x-auto lg:flex-col">
          {[...BRAND_SECTIONS, ...EXTRA].map((s) => {
            const c = counts.find((x) => x.section === s.key);
            return (
              <Link
                key={s.key}
                href={`/brand?section=${s.key}`}
                aria-current={section === s.key ? "page" : undefined}
                className={cn("flex shrink-0 items-center gap-2 rounded-md px-2.5 py-1.5 text-xs", section === s.key ? "bg-primary/10 font-medium text-primary dark:text-foreground" : "text-muted-foreground hover:bg-surface-2 hover:text-foreground")}
              >
                <span className="flex-1 truncate">{s.label}</span>
                {c ? <span className={cn("tabular-nums", c.pending ? "text-warning" : "")}>{c.n}</span> : null}
              </Link>
            );
          })}
        </nav>

        <div className="min-w-0">
          {section === "prices" ? (
            <Card>
              <CardHeader
                title="Bảng giá cước"
                description="Giá không được hard-code trong hệ thống. Chỉ giá “Đã xác nhận” và còn hiệu lực mới được đưa vào nội dung."
                action={editable ? <NewPriceButton services={svcOptions} markets={mktOptions} canVerify={canVerify} /> : null}
              />
              {prices.length === 0 ? (
                <EmptyState title="Chưa có giá" description="Thêm giá theo tuyến, nấc cân và nguồn xác nhận." />
              ) : (
                <div className="scroll-thin overflow-x-auto">
                  <table className="w-full min-w-[60rem] text-xs">
                    <thead className="bg-surface-2/60 text-left text-muted-foreground">
                      <tr>
                        {["Tuyến", "Dịch vụ", "Nấc cân", "Giá", "Thời gian", "Bao gồm / Điều kiện", "Hiệu lực", "Xác minh", ""].map((h) => (
                          <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {prices.map((p) => {
                        const v = VERIFICATION[p.verification as keyof typeof VERIFICATION] ?? VERIFICATION.pending;
                        return (
                          <tr key={p.id} className="align-top">
                            <td className="px-3 py-2 font-medium">{p.route}<div className="font-normal text-muted-foreground">{markets.find((m) => m.key === p.marketKey)?.name ?? ""}</div></td>
                            <td className="px-3 py-2">{services.find((s) => s.id === p.serviceId)?.name ?? "—"}</td>
                            <td className="px-3 py-2">{p.weightBand ?? "—"}</td>
                            <td className="whitespace-nowrap px-3 py-2 font-medium tabular-nums">{p.price} <span className="font-normal text-muted-foreground">{p.unit}</span></td>
                            <td className="px-3 py-2">{p.transitTime ?? "—"}</td>
                            <td className="max-w-xs px-3 py-2 text-muted-foreground">{[p.includes, p.conditions].filter(Boolean).join(" · ") || "—"}</td>
                            <td className="whitespace-nowrap px-3 py-2">{p.effectiveFrom ? `${formatDate(p.effectiveFrom)}${p.effectiveTo ? ` → ${formatDate(p.effectiveTo)}` : ""}` : "—"}</td>
                            <td className="px-3 py-2"><Badge tone={v.tone}>{v.label}</Badge>{p.source ? <div className="mt-1 max-w-40 text-[10px] text-muted-foreground">Nguồn: {p.source}</div> : null}</td>
                            <td className="px-2 py-1">{editable ? <PriceActions price={JSON.parse(JSON.stringify(p))} services={svcOptions} markets={mktOptions} canVerify={canVerify} /> : null}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : section === "services" ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader title="Dịch vụ" description="Danh mục dịch vụ dùng để gắn giá cước" />
                <ul className="divide-y text-sm">{services.map((s) => <li key={s.id} className="flex items-center justify-between px-4 py-2">{s.name}{!s.active ? <Badge tone="muted">Tắt</Badge> : null}</li>)}</ul>
              </Card>
              <Card>
                <CardHeader title="Thị trường" description="Quản lý trong Settings" />
                <ul className="divide-y text-sm">{markets.map((m) => <li key={m.key} className="flex items-center justify-between px-4 py-2"><span>{m.name} <span className="font-mono text-xs text-muted-foreground">{m.key}</span></span>{!m.active ? <Badge tone="muted">Tắt</Badge> : null}</li>)}</ul>
              </Card>
            </div>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">{label}</h2>
                {editable ? <NewBrandEntryButton section={section} canVerify={canVerify} /> : null}
              </div>
              {!canVerify && editable ? <Notice tone="info" className="mb-3">Bạn có thể soạn/sửa. Việc đánh dấu “Đã xác nhận” cần Marketing Manager hoặc Admin.</Notice> : null}
              {entries.length === 0 ? (
                <Card><EmptyState icon={BookOpen} title="Chưa có nội dung cho mục này" description="Thêm mục mới và ghi rõ nguồn xác nhận." /></Card>
              ) : (
                <div className="space-y-3">
                  {entries.map((e) => {
                    const v = VERIFICATION[e.verification as keyof typeof VERIFICATION] ?? VERIFICATION.pending;
                    return (
                      <Card key={e.id} id={e.id} className="scroll-mt-20">
                        <div className="flex flex-wrap items-start gap-2 border-b px-4 py-2.5">
                          <h3 className="min-w-0 flex-1 text-sm font-semibold">{e.title}</h3>
                          <Badge tone={v.tone}>{e.verification === "verified" ? <ShieldCheck className="size-3" /> : null}{v.label}</Badge>
                          <Badge tone="muted">v{e.version}</Badge>
                          {editable ? <BrandEntryActions entry={JSON.parse(JSON.stringify(e))} canVerify={canVerify} /> : null}
                        </div>
                        <div className="whitespace-pre-line px-4 py-3 text-sm leading-relaxed">{e.body || <span className="text-muted-foreground">Chưa có nội dung.</span>}</div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t px-4 py-2 text-[11px] text-muted-foreground">
                          <span>Nguồn: {e.source ?? <span className="text-warning">chưa ghi nguồn</span>}</span>
                          {e.verifiedBy ? <span>Xác nhận: {e.verifiedBy} · {formatDateTime(e.verifiedAt)}</span> : null}
                          {e.effectiveFrom ? <span>Hiệu lực: {formatDate(e.effectiveFrom)}{e.effectiveTo ? ` → ${formatDate(e.effectiveTo)}` : ""}</span> : null}
                          <span>Cập nhật: {formatDateTime(e.updatedAt)}</span>
                          {e.tags.length ? <span>{e.tags.map((t) => `#${t}`).join(" ")}</span> : null}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
