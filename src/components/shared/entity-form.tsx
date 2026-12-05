"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { ToggleChips } from "./toggle-chips";
import { cn } from "@/lib/utils";

export type FieldDef = {
  name: string;
  label: string;
  type?: "text" | "textarea" | "select" | "date" | "number" | "color" | "chips" | "tags" | "url" | "email" | "password";
  options?: { value: string; label: string }[];
  required?: boolean;
  wide?: boolean;
  hint?: string;
  placeholder?: string;
  rows?: number;
  /** Only shown when this returns true for the current values */
  when?: (values: Record<string, unknown>) => boolean;
};

type Values = Record<string, unknown>;

/** Generic, validated CRUD form inside a dialog. Server-side zod validation is the source of truth. */
export function EntityFormDialog({
  title,
  description,
  fields,
  initial,
  submit,
  trigger,
  submitLabel = "Lưu",
  size = "lg",
  onSaved,
}: {
  title: string;
  description?: string;
  fields: FieldDef[];
  initial?: Values;
  submit: (values: Values) => Promise<ActionResult<unknown>>;
  trigger: React.ReactNode;
  submitLabel?: string;
  size?: "sm" | "md" | "lg" | "xl";
  onSaved?: (data: unknown) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={title} description={description} size={size}>
        {open ? (
          <EntityForm
            fields={fields}
            initial={initial}
            submit={submit}
            submitLabel={submitLabel}
            onDone={(data) => {
              setOpen(false);
              onSaved?.(data);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function EntityForm({
  fields,
  initial,
  submit,
  submitLabel = "Lưu",
  onDone,
}: {
  fields: FieldDef[];
  initial?: Values;
  submit: (values: Values) => Promise<ActionResult<unknown>>;
  submitLabel?: string;
  onDone?: (data: unknown) => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(() => {
    const v: Values = {};
    for (const f of fields) {
      const init = initial?.[f.name];
      if (f.type === "chips" || f.type === "tags") v[f.name] = Array.isArray(init) ? init : [];
      else v[f.name] = init ?? (f.type === "select" && f.required ? f.options?.[0]?.value ?? "" : "");
    }
    return v;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const set = (k: string, v: unknown) => setValues((prev) => ({ ...prev, [k]: v }));

  return (
    <form
      className="grid gap-4 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const payload: Values = {};
          for (const f of fields) {
            const v = values[f.name];
            payload[f.name] = f.type === "number" ? (v === "" || v === null ? 0 : Number(v)) : v === null || v === undefined ? "" : v;
          }
          const res = await submit(payload);
          if (!res.ok) {
            setErrors(res.fieldErrors ?? {});
            toast.error(res.error);
            return;
          }
          setErrors({});
          toast.success(res.message ?? "Đã lưu");
          router.refresh();
          onDone?.(res.data);
        });
      }}
    >
      {fields
        .filter((f) => !f.when || f.when(values))
        .map((f) => {
          const id = `f-${f.name}`;
          const v = values[f.name];
          const common = { id, name: f.name, "aria-invalid": Boolean(errors[f.name]) || undefined };
          let control: React.ReactNode;
          switch (f.type) {
            case "textarea":
              control = <Textarea {...common} rows={f.rows ?? 4} placeholder={f.placeholder} value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />;
              break;
            case "select":
              control = (
                <Select {...common} value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} required={f.required}>
                  {!f.required ? <option value="">—</option> : null}
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              );
              break;
            case "chips":
              control = <ToggleChips options={f.options ?? []} value={(v as string[]) ?? []} onChange={(next) => set(f.name, next)} />;
              break;
            case "tags":
              control = (
                <Input
                  {...common}
                  placeholder={f.placeholder ?? "Phân tách bằng dấu phẩy"}
                  defaultValue={((v as string[]) ?? []).join(", ")}
                  onChange={(e) => set(f.name, e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
                />
              );
              break;
            case "color":
              control = (
                <div className="flex items-center gap-2">
                  <input type="color" aria-label={f.label} className="h-9 w-11 cursor-pointer rounded border border-input bg-surface p-1" value={String(v || "#000000")} onChange={(e) => set(f.name, e.target.value)} />
                  <Input {...common} className="font-mono" value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />
                </div>
              );
              break;
            default:
              control = (
                <Input
                  {...common}
                  type={f.type === "url" ? "url" : f.type ?? "text"}
                  required={f.required}
                  placeholder={f.placeholder}
                  autoComplete={f.type === "password" ? "new-password" : undefined}
                  value={String(v ?? "")}
                  onChange={(e) => set(f.name, e.target.value)}
                />
              );
          }
          return (
            <Field key={f.name} label={f.label + (f.required ? " *" : "")} htmlFor={id} hint={f.hint} error={errors[f.name]} className={cn((f.wide || f.type === "textarea" || f.type === "chips") && "md:col-span-2")}>
              {control}
            </Field>
          );
        })}
      <DialogFooter className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
