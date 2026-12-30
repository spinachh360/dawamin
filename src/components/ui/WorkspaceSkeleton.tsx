"use client";

import React from "react";

export function WorkspaceSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] animate-page-enter">
      <div className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-slate-200 animate-pulse" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-28 rounded-md bg-slate-200 animate-pulse" />
              <div className="h-2.5 w-20 rounded-md bg-slate-100 animate-pulse" />
            </div>
          </div>
          <div className="h-8 w-24 rounded-xl bg-slate-200 animate-pulse" />
        </div>
      </div>

      <div className="mx-auto max-w-6xl p-4 sm:p-6 space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
              <div className="h-3 w-20 rounded bg-slate-100 animate-pulse" />
              <div className="h-7 w-12 rounded bg-slate-200 animate-pulse" />
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="h-4 w-36 rounded bg-slate-200 animate-pulse" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 w-full rounded-xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}
