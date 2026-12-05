import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";

export default function NotFound() {
  return (
    <Card>
      <EmptyState title="Không tìm thấy trang hoặc nội dung" description="Nội dung có thể đã bị xoá hoặc bạn không có quyền xem." action={<Button asChild size="sm"><Link href="/">Về Dashboard</Link></Button>} />
    </Card>
  );
}
