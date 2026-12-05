import { notFound } from "next/navigation";
import { CheckCircle2, Clock } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/feedback";

/** Phase 2 roadmap pages. Describes scope and prerequisites; no fake data. */
const MODULES: Record<string, { title: string; goal: string; scope: string[]; prerequisites: string[]; guardrails?: string[] }> = {
  "market-research": {
    title: "Market Research",
    goal: "Lưu trữ nghiên cứu thị trường theo từng tuyến (Mỹ, Úc, Đức/EU, Singapore, Philippines, Hàn, Nhật, Đài Loan): nhu cầu, mùa vụ, quy định hàng hoá.",
    scope: ["Hồ sơ thị trường + mùa cao điểm gửi hàng", "Quy định hàng cấm/hạn chế theo nước (liên kết Brand Knowledge)", "Nguồn & ngày cập nhật cho mọi số liệu", "Gắn insight/angle sang Content Strategy"],
    prerequisites: ["Danh sách nguồn dữ liệu được phép dùng", "Người chịu trách nhiệm cập nhật theo tuyến"],
  },
  competitors: {
    title: "Competitor Analysis",
    goal: "Theo dõi đối thủ theo kênh: định vị, nhóm nội dung, tần suất, mức giá công bố — để tìm khoảng trống nội dung, không sao chép ý tưởng.",
    scope: ["Hồ sơ đối thủ + kênh", "Ghi nhận bài nổi bật (link, format, angle)", "Bảng so sánh định vị/USP", "Gợi ý content gap"],
    prerequisites: ["Danh sách đối thủ được duyệt", "Quy trình ghi nguồn & ngày quan sát"],
  },
  "customer-insight": {
    title: "Customer Insight",
    goal: "Chuẩn hoá insight từ inbox, comment, Sales: pain point, rào cản, trigger mua theo segment (B2C cá nhân, B2B, du học sinh, người thân ở nước ngoài…).",
    scope: ["Nhập câu hỏi thường gặp từ inbox (ẩn danh hoá)", "Gắn tag segment/tuyến/dịch vụ", "Chuyển giả thuyết → đã kiểm chứng khi đủ bằng chứng", "Đẩy insight sang Idea Library"],
    prerequisites: ["Chính sách xử lý dữ liệu khách hàng", "Không lưu SĐT/địa chỉ khách trong insight"],
    guardrails: ["Dữ liệu cá nhân khách hàng phải được ẩn danh trước khi lưu."],
  },
  "media-library": {
    title: "Media Library",
    goal: "Kho ảnh/video/footage/thiết kế gắn với nội dung, có quyền truy cập theo vai trò.",
    scope: ["Upload qua Supabase Storage (bucket private)", "Tag theo pillar/tuyến/dịch vụ", "Trạng thái bản quyền & người cung cấp", "Gắn vào Content Studio"],
    prerequisites: ["Supabase Storage + chính sách dung lượng", "Quy định bản quyền hình ảnh khách hàng"],
  },
  publishing: {
    title: "Social Publishing",
    goal: "Lên lịch đăng Facebook/TikTok cho nội dung đã duyệt.",
    scope: ["Kết nối Facebook Page qua Graph API", "Đăng TikTok qua Content Posting API", "Hàng đợi lịch đăng + nhật ký"],
    prerequisites: ["App Review của Meta/TikTok", "Token lưu ở biến môi trường/secret store"],
    guardrails: ["Chỉ nội dung trạng thái Approved mới vào hàng đợi.", "Mặc định cần một người bấm xác nhận cuối — không tự động đăng.", "Không phát sinh chi phí quảng cáo."],
  },
  analytics: {
    title: "Social Analytics",
    goal: "Tổng hợp Reach, Views, Engagement, CTR, inbox, lead theo kênh/pillar/format/funnel stage.",
    scope: ["Kéo số liệu tự động từ API (chỉ đọc)", "So sánh với KPI target", "Phân tích nội dung mạnh/yếu (giả thuyết, không kết luận nhân quả)", "Báo cáo tuần/tháng"],
    prerequisites: ["Quyền đọc Insights của Page/TikTok Business", "Định nghĩa thống nhất cho từng metric"],
    guardrails: ["Mọi số liệu phải có nguồn và thời điểm lấy."],
  },
  campaigns: {
    title: "Campaigns",
    goal: "Quản lý campaign: big idea, key message, timeline, ngân sách (chỉ ghi chú), KPI và nội dung liên quan.",
    scope: ["Brief campaign + funnel plan", "Timeline & milestone", "Báo cáo campaign"],
    prerequisites: ["Mẫu brief campaign được duyệt"],
    guardrails: ["Không tự thay đổi ngân sách quảng cáo."],
  },
  leads: {
    title: "Leads",
    goal: "Ghi nhận lead/yêu cầu báo giá từ inbox, form website, hotline và gắn nguồn nội dung.",
    scope: ["Form nhập lead thủ công + UTM", "Gắn lead ↔ nội dung/campaign", "CPL, tỷ lệ chuyển đổi theo kênh"],
    prerequisites: ["Chính sách bảo vệ dữ liệu cá nhân", "Phân quyền Sales chỉ xem lead của mình"],
    guardrails: ["Mã hoá/giới hạn truy cập thông tin liên hệ khách hàng."],
  },
  "ai-assistant": {
    title: "AI Assistant",
    goal: "Gợi ý hook, caption, script dựa trên Brand Knowledge đã xác nhận.",
    scope: ["Viết nháp theo công thức AIDA/PAS/BAB…", "Kiểm tra claim theo Claim Rules", "Tóm tắt feedback"],
    prerequisites: ["Phê duyệt dùng API AI trả phí và nhà cung cấp", "Thoả thuận xử lý dữ liệu"],
    guardrails: ["Chưa kích hoạt API AI trả phí trong MVP.", "AI chỉ dùng thông tin dịch vụ, giá, chính sách đã xác nhận.", "Không gửi dữ liệu nội bộ ra bên thứ ba khi chưa được phép."],
  },
};

export async function generateMetadata({ params }: PageProps<"/modules/[slug]">) {
  const { slug } = await params;
  return { title: `${MODULES[slug]?.title ?? "Module"} · SGP Marketing Hub` };
}

export default async function ModulePage({ params }: PageProps<"/modules/[slug]">) {
  await requireUser();
  const { slug } = await params;
  const m = MODULES[slug];
  if (!m) notFound();
  return (
    <div className="max-w-4xl">
      <PageHeader title={m.title} description={m.goal} actions={<Badge tone="muted"><Clock className="size-3" /> Phase 2</Badge>} />
      <Notice tone="info" className="mb-4">Module nằm trong lộ trình Phase 2 — chưa hoạt động. Trang này mô tả phạm vi và điều kiện cần trước khi xây dựng.</Notice>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title="Phạm vi dự kiến" />
          <CardBody>
            <ul className="space-y-2 text-sm">{m.scope.map((s) => <li key={s} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{s}</li>)}</ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Điều kiện cần" />
          <CardBody>
            <ul className="list-disc space-y-2 pl-4 text-sm">{m.prerequisites.map((s) => <li key={s}>{s}</li>)}</ul>
          </CardBody>
        </Card>
        {m.guardrails ? (
          <Card className="md:col-span-2">
            <CardHeader title="Nguyên tắc bắt buộc" />
            <CardBody>
              <ul className="list-disc space-y-2 pl-4 text-sm">{m.guardrails.map((s) => <li key={s}>{s}</li>)}</ul>
            </CardBody>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
