export const TIMEZONE = "Asia/Ho_Chi_Minh";

export const FUNNEL_STAGES = [
  { key: "awareness", label: "Awareness" },
  { key: "consideration", label: "Consideration" },
  { key: "conversion", label: "Conversion" },
  { key: "retention", label: "Retention" },
] as const;

export const PRIORITIES = [
  { key: "urgent", label: "Khẩn", color: "#dc2626" },
  { key: "high", label: "Cao", color: "#ea580c" },
  { key: "medium", label: "Trung bình", color: "#2563eb" },
  { key: "low", label: "Thấp", color: "#64748b" },
] as const;

export const CONTENT_FORMATS = [
  "Post",
  "Album",
  "Carousel",
  "Reel",
  "Motion",
  "Video",
  "Poster",
  "Infographic",
  "Story",
  "Article",
  "Ads",
] as const;

export const CONTENT_TYPES = [
  { key: "facebook_caption", label: "Facebook Caption" },
  { key: "social_post", label: "Social Post" },
  { key: "tiktok_script", label: "TikTok Script" },
  { key: "reels_script", label: "Reels Script" },
  { key: "poster_brief", label: "Poster Brief" },
  { key: "carousel", label: "Carousel" },
  { key: "website_article", label: "Website Article" },
  { key: "ad_copy", label: "Advertising Copy" },
] as const;

export const APPROVAL_STATUSES = {
  none: { label: "Chưa gửi duyệt", tone: "muted" },
  pending: { label: "Chờ duyệt", tone: "warning" },
  approved: { label: "Đã duyệt", tone: "success" },
  changes_requested: { label: "Cần sửa", tone: "danger" },
  rejected: { label: "Từ chối", tone: "danger" },
} as const;
export type ApprovalStatusKey = keyof typeof APPROVAL_STATUSES;

export const VERIFICATION = {
  verified: { label: "Đã xác nhận", tone: "success" },
  pending: { label: "Chờ xác nhận", tone: "warning" },
  outdated: { label: "Hết hiệu lực", tone: "danger" },
} as const;
export type VerificationKey = keyof typeof VERIFICATION;

export const IDEA_STATUSES = {
  new: "Mới",
  shortlisted: "Đã chọn",
  converted: "Đã chuyển thành nội dung",
  archived: "Lưu trữ",
} as const;

export const BRAND_SECTIONS = [
  { key: "overview", label: "Brand Overview" },
  { key: "positioning", label: "Brand Positioning" },
  { key: "usp", label: "USP" },
  { key: "mission", label: "Mission, Vision, Core Values" },
  { key: "personality", label: "Brand Personality & Tone of Voice" },
  { key: "guidelines", label: "Brand Guidelines & Claim Rules" },
  { key: "visual", label: "Logo, Color Palette, Typography" },
  { key: "key_message", label: "Key Message" },
  { key: "policy", label: "Chính sách vận chuyển" },
  { key: "faq", label: "FAQ" },
  { key: "cta", label: "CTA" },
  { key: "contact", label: "Thông tin liên hệ" },
] as const;
export type BrandSectionKey = (typeof BRAND_SECTIONS)[number]["key"];
