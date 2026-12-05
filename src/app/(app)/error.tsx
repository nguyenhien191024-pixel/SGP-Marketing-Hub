"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/feedback";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Card>
      <ErrorState
        title="Không tải được trang"
        description={`Đã xảy ra lỗi khi tải dữ liệu.${error.digest ? ` Mã lỗi: ${error.digest}` : ""}`}
        action={<Button size="sm" onClick={reset}>Thử lại</Button>}
      />
    </Card>
  );
}
