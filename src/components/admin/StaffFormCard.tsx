"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { WeeklyScheduleEditor } from "./WeeklyScheduleEditor";
import { normalizeSchedule, validateWeeklySchedule } from "@/core/schedule";
import type { Branch, EmployeeProfile } from "@/core/types";

interface Props {
  mode: "add" | "edit";
  initial: EmployeeProfile;
  branches: Branch[];
  isAr: boolean;
  onClose: () => void;
  /** Returns error message, or null on success. Card stays open on error. */
  onSave: (employee: EmployeeProfile) => Promise<string | null>;
}

const fieldCls = "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 min-h-[40px]";
const labelCls = "block font-semibold text-slate-600 mb-1";

function NumField(props: {
  label: string; value: number; onChange: (n: number) => void;
  placeholder?: string; step?: string;
}) {
  return (
    <div>
      <label className={labelCls}>{props.label}</label>
      <input
        type="text" inputMode="decimal" placeholder={props.placeholder ?? "0"}
        value={props.value === 0 ? "" : String(props.value)}
        onChange={(e) => {
          const clean = e.target.value.replace(/[^0-9.]/g, "");
          props.onChange(clean === "" ? 0 : Number(clean));
        }}
        className={`${fieldCls} tabular-nums`} dir="ltr"
      />
    </div>
  );
}

/** One card for Add + Edit staff: every detail upfront, checked save. */
export function StaffFormCard({ mode, initial, branches, isAr, onClose, onSave }: Props) {
  const [draft, setDraft] = useState<EmployeeProfile>(() => ({
    ...initial,
    pinCode: "",
    weeklySchedule: normalizeSchedule(initial.weeklySchedule),
  }));
  const [salaryEntered, setSalaryEntered] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<EmployeeProfile>) => setDraft((d) => ({ ...d, ...patch }));

  const handleSave = async () => {
    const nameEn = draft.fullNameEn.trim();
    const nameAr = draft.fullNameAr.trim() || nameEn;
    if (!nameEn && !nameAr) {
      setError(isAr ? "اسم الموظف مطلوب" : "Staff name is required");
      return;
    }
    if (!draft.branchId) {
      setError(isAr ? "اختر الفرع" : "Select a branch");
      return;
    }
    if (mode === "add" && !/^\d{4}$/.test(draft.pinCode)) {
      setError(isAr ? "يجب أن يتكون رمز PIN من 4 أرقام" : "PIN must be 4 digits");
      return;
    }
    if (draft.pinCode && !/^\d{4}$/.test(draft.pinCode)) {
      setError(isAr ? "يجب أن يتكون رمز PIN من 4 أرقام" : "PIN must be 4 digits");
      return;
    }
    if (!salaryEntered) {
      setError(isAr ? "أدخل الراتب الأساسي (أو 0 صراحة)" : "Enter base salary (or explicit 0)");
      return;
    }
    const schedule = normalizeSchedule(draft.weeklySchedule);
    const scheduleErrors = validateWeeklySchedule(schedule);
    if (scheduleErrors.length) {
      setError(scheduleErrors[0].message);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const err = await onSave({
        ...draft,
        fullNameEn: nameEn || nameAr,
        fullNameAr: nameAr,
        email: draft.email.trim(),
        weeklySchedule: schedule,
      });
      if (err) setError(err);
    } catch {
      setError(isAr ? "فشل الحفظ — تحقق من الاتصال" : "Failed to save — check connection");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden rounded-3xl bg-white shadow-xl border border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 shrink-0">
          <h3 className="text-sm font-bold text-slate-900">
            {mode === "add"
              ? isAr ? "إضافة موظف — كل التفاصيل" : "Add Staff — all details"
              : isAr ? "تعديل بيانات الموظف والدوام" : "Edit Staff Profile & Schedule"}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5 text-xs">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700" role="alert">
              {error}
            </div>
          )}

          {/* Person */}
          <section className="space-y-3">
            <h4 className="font-bold text-slate-800">{isAr ? "الموظف" : "Person"}</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>{isAr ? "الاسم (إنجليزي)" : "Full Name (English)"}</label>
                <input type="text" value={draft.fullNameEn} onChange={(e) => set({ fullNameEn: e.target.value })} className={fieldCls} dir="ltr" />
              </div>
              <div>
                <label className={labelCls}>{isAr ? "الاسم (عربي)" : "Full Name (Arabic)"}</label>
                <input type="text" value={draft.fullNameAr} onChange={(e) => set({ fullNameAr: e.target.value })} className={fieldCls} />
              </div>

              <div>
                <label className={labelCls}>{isAr ? "طبيعة العمل / الموقع" : "Staff Work Type"}</label>
                <select
                  value={draft.workMode ?? "indoor"}
                  onChange={(e) => {
                    const modeVal = e.target.value as "indoor" | "outdoor" | "other";
                    set({
                      workMode: modeVal,
                      geofenceExempt: modeVal === "outdoor" ? true : modeVal === "indoor" ? false : Boolean(draft.geofenceExempt),
                      positionTitle: modeVal === "other" ? (draft.positionTitle ?? "") : undefined,
                    });
                  }}
                  className={fieldCls}
                >
                  <option value="indoor">
                    {isAr ? "موظف داخلي (نطاق الفرع الجغرافي)" : "Indoor Staff (Branch Geofenced)"}
                  </option>
                  <option value="outdoor">
                    {isAr ? "موظف ميداني / خارجي (تتبع GPS بدون قيد الفرع)" : "Outdoor Staff (Field GPS Logged, Geofence Exempt)"}
                  </option>
                  <option value="other">
                    {isAr ? "أخرى (كتابة المسمى الوظيفي)" : "Other (Custom Position)"}
                  </option>
                </select>
              </div>

              <div>
                <label className={labelCls}>{isAr ? "الفرع" : "Branch"}</label>
                <select value={draft.branchId} onChange={(e) => set({ branchId: e.target.value })} className={fieldCls}>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{isAr ? b.nameAr : b.nameEn}</option>
                  ))}
                </select>
              </div>

              {(draft.workMode ?? "indoor") === "outdoor" && (
                <div className="sm:col-span-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-[11px] text-sky-900">
                  {isAr
                    ? "وضع الموظف الميداني: يتم تسجيل إحداثيات GPS الدقيقة عند الحضور والانصراف مع قفل الجهاز 1:1، دون حظر البصمة خارج نطاق الفرع."
                    : "Outdoor Field Mode: Exact GPS coordinates & distance are logged on every clock-in/out with 1-to-1 device lock, without blocking punches outside the branch radius."}
                </div>
              )}

              {draft.workMode === "other" && (
                <div className="sm:col-span-2 grid gap-3 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div>
                    <label className={labelCls}>{isAr ? "المسمى الوظيفي" : "Position Title"}</label>
                    <input
                      type="text"
                      value={draft.positionTitle ?? ""}
                      onChange={(e) => set({ positionTitle: e.target.value })}
                      placeholder={isAr ? "مثال: مندوب مبيعات خارجي" : "e.g. Outdoor Salesman"}
                      className={fieldCls}
                    />
                  </div>
                  <div className="flex items-end pb-1.5">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.geofenceExempt)}
                        onChange={(e) => set({ geofenceExempt: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                      />
                      <span>
                        {isAr ? "إعفاء من نطاق الفرع (عمل خارجي)" : "Exempt from branch geofence (starts/ends outside)"}
                      </span>
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label className={labelCls}>
                  {mode === "add"
                    ? isAr ? "رمز PIN (4 أرقام)" : "PIN (4 digits)"
                    : isAr ? "رمز PIN جديد (اتركه فارغاً للإبقاء)" : "New PIN (blank = keep current)"}
                </label>
                <input
                  type="password" inputMode="numeric" autoComplete="off" placeholder="••••" maxLength={4}
                  value={draft.pinCode}
                  onChange={(e) => set({ pinCode: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                  className={`${fieldCls} tabular-nums`} dir="ltr"
                />
              </div>
              <div>
                <label className={labelCls}>{isAr ? "البريد الإلكتروني (اختياري)" : "Email (optional)"}</label>
                <input type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} className={fieldCls} dir="ltr" />
              </div>
            </div>
          </section>

          {/* Pay */}
          <section className="space-y-3 border-t border-slate-200 pt-4">
            <h4 className="font-bold text-slate-800">{isAr ? "الراتب والإجازات" : "Pay & leave"}</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>{isAr ? "الراتب الأساسي (د.ب)" : "Base Salary (BD)"}</label>
                <input
                  type="text" inputMode="decimal" placeholder={isAr ? "مثال: 350" : "e.g. 350"}
                  value={salaryEntered ? String(draft.baseSalary) : ""}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9.]/g, "");
                    setSalaryEntered(clean !== "");
                    set({ baseSalary: clean === "" ? 0 : Number(clean) });
                  }}
                  className={`${fieldCls} tabular-nums`} dir="ltr"
                />
              </div>
              <NumField label={isAr ? "معامل الإضافي" : "Overtime multiplier"} value={draft.overtimeMultiplier} onChange={(n) => set({ overtimeMultiplier: n })} placeholder="1.5" />
              <NumField label={isAr ? "خصم التأخير / دقيقة" : "Late deduction / min"} value={draft.lateDeductionPerMinute} onChange={(n) => set({ lateDeductionPerMinute: n })} placeholder="0.1" />
              <NumField label={isAr ? "رقم ZKTeco (اختياري)" : "ZKTeco PIN (optional)"} value={Number(draft.zktecoPin) || 0} onChange={(n) => set({ zktecoPin: n ? String(n) : "" })} />
              <NumField label={isAr ? "رصيد الإجازة السنوية (يوم)" : "Annual leave balance (days)"} value={draft.annualLeaveBalance} onChange={(n) => set({ annualLeaveBalance: n })} placeholder="21" />
              <NumField label={isAr ? "رصيد الإجازة المرضية (يوم)" : "Sick leave balance (days)"} value={draft.sickLeaveBalance} onChange={(n) => set({ sickLeaveBalance: n })} placeholder="14" />
            </div>
          </section>

          {/* Schedule */}
          <section className="space-y-3 border-t border-slate-200 pt-4">
            <h4 className="font-bold text-slate-800">{isAr ? "جدول المناوبات الأسبوعي" : "Weekly Shift Schedule"}</h4>
            <WeeklyScheduleEditor
              schedule={draft.weeklySchedule}
              isAr={isAr}
              onChange={(weeklySchedule) => set({ weeklySchedule })}
            />
          </section>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4 shrink-0 bg-white">
          <button type="button" onClick={onClose} disabled={saving} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 min-h-[40px]">
            {isAr ? "إلغاء" : "Cancel"}
          </button>
          <button type="button" onClick={handleSave} disabled={saving} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 min-h-[40px]">
            {saving
              ? isAr ? "جارٍ الحفظ..." : "Saving..."
              : mode === "add" ? isAr ? "إضافة الموظف" : "Add Staff" : isAr ? "حفظ التغييرات" : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
