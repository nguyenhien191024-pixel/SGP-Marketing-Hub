"use client";

import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import type { ScriptScene } from "@/lib/db/schema";
import { formatDuration, parseDuration } from "@/lib/formulas";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { inputClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const COLUMNS: { key: keyof ScriptScene; label: string; width: string; rows?: number }[] = [
  { key: "scene", label: "Scene", width: "w-28" },
  { key: "duration", label: "Duration", width: "w-20" },
  { key: "voiceOver", label: "Voice-over", width: "w-64", rows: 3 },
  { key: "onScreenText", label: "On-screen Text", width: "w-48", rows: 3 },
  { key: "visual", label: "Visual", width: "w-56", rows: 3 },
  { key: "footage", label: "Footage", width: "w-44", rows: 2 },
  { key: "motionGraphic", label: "Motion Graphic", width: "w-44", rows: 2 },
  { key: "editingEffect", label: "Editing Effect", width: "w-40", rows: 2 },
  { key: "soundEffect", label: "Sound Effect", width: "w-40", rows: 2 },
  { key: "reference", label: "Reference", width: "w-40", rows: 2 },
  { key: "notes", label: "Notes", width: "w-44", rows: 2 },
];

function newScene(n: number): ScriptScene {
  return {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + n),
    scene: n === 1 ? "Hook" : `Cảnh ${n}`,
    duration: "",
    voiceOver: "",
    onScreenText: "",
    visual: "",
    footage: "",
    motionGraphic: "",
    editingEffect: "",
    soundEffect: "",
    reference: "",
    notes: "",
  };
}

export function ScriptEditor({ scenes, onChange, editable }: { scenes: ScriptScene[]; onChange: (s: ScriptScene[]) => void; editable: boolean }) {
  const total = scenes.reduce((sum, s) => sum + parseDuration(s.duration), 0);
  const update = (i: number, key: keyof ScriptScene, value: string) => onChange(scenes.map((s, j) => (j === i ? { ...s, [key]: value } : s)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= scenes.length) return;
    const next = [...scenes];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  if (scenes.length === 0) {
    return (
      <div className="rounded-lg border bg-surface">
        <EmptyState
          title="Chưa có phân cảnh"
          description="Dùng cho TikTok Script, Reels Script, Motion: Hook → diễn biến → CTA. Mỗi cảnh có voice-over, text on screen, visual, footage, hiệu ứng."
          action={editable ? <Button size="sm" onClick={() => onChange([newScene(1), newScene(2), { ...newScene(3), scene: "CTA" }])}><Plus /> Tạo khung 3 cảnh</Button> : null}
        />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{scenes.length} phân cảnh · Tổng thời lượng ≈ <b className="text-foreground">{formatDuration(total)}</b> (nhập Duration dạng 5s hoặc 0:05)</span>
        {editable ? <Button size="sm" variant="outline" onClick={() => onChange([...scenes, newScene(scenes.length + 1)])}><Plus /> Thêm cảnh</Button> : null}
      </div>
      <div className="scroll-thin overflow-x-auto rounded-lg border bg-surface">
        <table className="text-xs">
          <thead className="bg-surface-2/60">
            <tr>
              <th className="sticky left-0 z-10 w-10 bg-surface-2 px-2 py-2 text-left font-medium text-muted-foreground">#</th>
              {COLUMNS.map((c) => (
                <th key={c.key} className={cn("px-2 py-2 text-left font-medium text-muted-foreground", c.width)}>{c.label}</th>
              ))}
              {editable ? <th className="w-28" /> : null}
            </tr>
          </thead>
          <tbody className="divide-y align-top">
            {scenes.map((s, i) => (
              <tr key={s.id}>
                <td className="sticky left-0 z-10 bg-surface px-2 py-2 font-medium tabular-nums text-muted-foreground">{i + 1}</td>
                {COLUMNS.map((c) => (
                  <td key={c.key} className={cn("p-1", c.width)}>
                    {c.rows ? (
                      <textarea
                        aria-label={`${c.label} cảnh ${i + 1}`}
                        rows={c.rows}
                        value={s[c.key]}
                        readOnly={!editable}
                        onChange={(e) => update(i, c.key, e.target.value)}
                        className={cn(inputClass, "min-h-0 resize-y px-2 py-1 text-xs", c.width)}
                      />
                    ) : (
                      <input
                        aria-label={`${c.label} cảnh ${i + 1}`}
                        value={s[c.key]}
                        readOnly={!editable}
                        onChange={(e) => update(i, c.key, e.target.value)}
                        className={cn(inputClass, "h-8 px-2 text-xs", c.width)}
                      />
                    )}
                  </td>
                ))}
                {editable ? (
                  <td className="p-1">
                    <div className="flex gap-0.5">
                      <Button variant="ghost" size="icon-sm" aria-label="Lên" onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp /></Button>
                      <Button variant="ghost" size="icon-sm" aria-label="Xuống" onClick={() => move(i, 1)} disabled={i === scenes.length - 1}><ArrowDown /></Button>
                      <Button variant="ghost" size="icon-sm" aria-label="Nhân bản cảnh" onClick={() => onChange([...scenes.slice(0, i + 1), { ...s, id: newScene(0).id }, ...scenes.slice(i + 1)])}><Copy /></Button>
                      <Button variant="ghost" size="icon-sm" aria-label="Xoá cảnh" className="text-danger" onClick={() => confirm(`Xoá cảnh ${i + 1}?`) && onChange(scenes.filter((_, j) => j !== i))}><Trash2 /></Button>
                    </div>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
