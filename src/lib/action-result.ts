import { ZodError } from "zod";

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function ok<T>(data: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}

export function fail(error: string, fieldErrors?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

/** Wraps a server action body: converts thrown permission/validation errors into results. */
export async function safeAction<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of err.issues) fieldErrors[issue.path.join(".")] = issue.message;
      return fail("Dữ liệu chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.", fieldErrors);
    }
    if (err instanceof Error && err.name === "PermissionError") return fail(err.message);
    // Re-throw Next.js control-flow errors (redirect/notFound)
    if (err && typeof err === "object" && "digest" in err) throw err;
    console.error("[action]", err);
    return fail("Đã xảy ra lỗi hệ thống. Vui lòng thử lại.");
  }
}
