import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/dal";
import { LoginForm } from "./login-form";

export const metadata = { title: "Đăng nhập · SGP Marketing Hub" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const user = await getCurrentUser();
  if (user) redirect("/");
  const { next } = await searchParams;
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-md bg-white/10 text-sm font-bold">SGP</span>
          <div>
            <p className="text-sm font-semibold">SGP Marketing Hub</p>
            <p className="text-xs text-white/60">SGP Logistics — Saigon Pacific</p>
          </div>
        </div>
        <div className="max-w-md">
          <p className="text-2xl font-semibold leading-snug">
            Một nơi cho toàn bộ quy trình Social Media: từ Pillar, ý tưởng, lịch đăng đến phê duyệt.
          </p>
          <ul className="mt-6 space-y-2 text-sm text-white/70">
            <li>Research → Strategy → Planning → Production</li>
            <li>Approval → Publishing → Measurement → Optimization</li>
          </ul>
        </div>
        <p className="text-xs text-white/40">Dữ liệu nội bộ. Không chia sẻ ra ngoài khi chưa được phép.</p>
        <div aria-hidden className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full border-[48px] border-white/[0.04]" />
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h1 className="text-xl font-semibold">Đăng nhập</h1>
          <p className="mt-1 text-sm text-muted-foreground">Dùng tài khoản được quản trị viên cấp.</p>
          <LoginForm next={typeof next === "string" ? next : undefined} />
        </div>
      </section>
    </main>
  );
}
