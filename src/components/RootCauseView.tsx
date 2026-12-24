import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  COMPARISON_ROWS,
  FIX_MODULES,
  type Severity,
  type TargetRigProfile,
} from '../data/usbFixData';

interface RootCauseViewProps {
  rigProfile: TargetRigProfile;
  selectedFixIds: string[];
  onInspectFix: (fixId: string) => void;
  onGoToPatch: () => void;
}

const SEVERITY_TEXT: Record<Severity, string> = {
  critical: 'text-rose-400',
  warning: 'text-amber-400',
  stability: 'text-emerald-400',
};

const COMP_STATUS_TEXT = {
  mismatch: 'text-rose-400',
  tight: 'text-amber-400',
  partial: 'text-sky-300',
  ok: 'text-emerald-400',
};

export function RootCauseView({
  rigProfile,
  selectedFixIds,
  onInspectFix,
  onGoToPatch,
}: RootCauseViewProps) {
  const [severityFilter, setSeverityFilter] = useState<'all' | Severity>('all');

  const filteredModules = useMemo(() => {
    if (severityFilter === 'all') return FIX_MODULES;
    return FIX_MODULES.filter((m) => m.severity === severityFilter);
  }, [severityFilter]);

  const criticalCount = FIX_MODULES.filter((m) => m.severity === 'critical').length;
  const warningCount = FIX_MODULES.filter((m) => m.severity === 'warning').length;

  return (
    <div className="space-y-10">
      {/* Hero overview */}
      <section className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs text-amber-400 font-medium tracking-wide">
              takiviko/tone3000-plugin · android-port 原始碼診斷
            </p>
            <h1 className="text-3xl lg:text-4xl font-semibold tracking-tight text-slate-50 leading-tight [text-wrap:balance]">
              定位 Hotone Jogg 在 Android 14 上的 USB Audio 失敗根因
            </h1>
            <p className="text-sm lg:text-base text-slate-400 leading-relaxed max-w-2xl">
              直接比對 TONE3000 實驗性 USB Direct 驅動原始碼與 Hotone Jogg（1 進 2 出）規格，並參考 NAMper 1.2.7 Direct USB 的緩衝與佇列策略，產出可自行透過 GitHub Actions 編譯 APK 的修復補丁。
            </p>
          </div>
          <div className="shrink-0">
            <button
              type="button"
              onClick={onGoToPatch}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#0B0F17] bg-amber-500 hover:bg-amber-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              前往 Patch 工作台
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Full-width 4-column target rig summary strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-800 rounded-lg bg-[#111827] divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
          <div className="p-5 space-y-1">
            <div className="text-xs text-slate-400">目標音效卡</div>
            <div className="text-base font-semibold text-slate-100">{rigProfile.interfaceName}</div>
            <div className="text-xs text-slate-400 tabular-nums">
              {rigProfile.captureChannels} IN / {rigProfile.playbackChannels} OUT · {rigProfile.bitDepth}-bit · {rigProfile.sampleRates}
            </div>
          </div>
          <div className="p-5 space-y-1">
            <div className="text-xs text-slate-400">目標平板環境</div>
            <div className="text-base font-semibold text-slate-100">{rigProfile.tabletModel}</div>
            <div className="text-xs text-slate-400">{rigProfile.androidVersion}</div>
          </div>
          <div className="p-5 space-y-1">
            <div className="text-xs text-slate-400">已驗證原始碼缺陷</div>
            <div className="text-base font-semibold text-slate-100 tabular-nums">
              {FIX_MODULES.length} 項（{criticalCount} 項致命 · {warningCount} 項警告）
            </div>
            <div className="text-xs text-slate-400">首要阻礙：拒絕 1 進 2 出非對稱聲道</div>
          </div>
          <div className="p-5 space-y-1">
            <div className="text-xs text-slate-400">目前納入 Patch</div>
            <div className="text-base font-semibold text-amber-400 tabular-nums">
              {selectedFixIds.length} / {FIX_MODULES.length} 項修復
            </div>
            <div className="text-xs text-slate-400">純前端產生 · 可直接 git apply</div>
          </div>
        </div>
      </section>

      {/* Root cause list */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-slate-100">已定位的 6 項 USB Audio 缺陷</h2>
            <p className="text-sm text-slate-400 mt-1">
              點擊任一項目可直接跳轉至 Patch 工作台檢視對應的 C++ / Java 原始碼差異。
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#131A26] border border-slate-800 rounded-md self-start">
            {(
              [
                ['all', '全部'],
                ['critical', '致命'],
                ['warning', '警告'],
                ['stability', '穩定性'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSeverityFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  severityFilter === key
                    ? 'bg-amber-500 text-[#0B0F17]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="border border-slate-800 rounded-lg divide-y divide-slate-800 bg-[#0F1522]">
          {filteredModules.map((mod) => {
            const enabled = selectedFixIds.includes(mod.id);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onInspectFix(mod.id)}
                className="w-full text-left p-5 hover:bg-[#141D2E] transition-colors flex flex-col lg:flex-row lg:items-start gap-4 cursor-pointer"
              >
                <div className="flex items-baseline gap-3 lg:w-44 shrink-0">
                  <span className="font-mono text-sm text-slate-500 tabular-nums">{mod.index}</span>
                  <span className={`text-xs font-medium ${SEVERITY_TEXT[mod.severity]}`}>
                    {mod.severityLabel}
                  </span>
                  <span className="text-xs text-slate-500">·</span>
                  <span className="text-xs text-slate-400">{mod.categoryLabel}</span>
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <h3 className="text-base font-medium text-slate-100">{mod.title}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed">{mod.hotoneImpact}</p>
                  <div className="text-xs text-slate-500 font-mono truncate">{mod.component}</div>
                </div>
                <div className="lg:w-36 shrink-0 flex lg:flex-col items-center lg:items-end justify-between gap-2 text-xs">
                  <span className={enabled ? 'text-amber-400 font-medium' : 'text-slate-500'}>
                    {enabled ? '已納入補丁' : '未啟用'}
                  </span>
                  <span className="text-slate-400 inline-flex items-center gap-1 whitespace-nowrap">
                    檢視 Diff
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* TONE3000 vs NAMper comparison matrix */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">
            TONE3000 USB Direct 與 NAMper Direct USB 差異對照
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            基於公開文件與 `android-port` 原始碼的技術架構比較，用來指導本次修復參數預設值。
          </p>
        </div>

        <div className="overflow-x-auto border border-slate-800 rounded-lg bg-[#0F1522]">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-800 bg-[#131A26] text-xs font-medium text-slate-400">
                <th className="py-3 px-4 w-36">比較面向</th>
                <th className="py-3 px-4">TONE3000（目前 v0.0.12-usb-driver）</th>
                <th className="py-3 px-4">NAMper 1.2.7（Direct USB Beta）</th>
                <th className="py-3 px-4">Hotone Jogg / 平板需求</th>
                <th className="py-3 px-4 w-24 text-right">評估</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-sm">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.dimension} className="hover:bg-[#141D2E] transition-colors">
                  <td className="py-3.5 px-4 font-medium text-slate-200 align-top">
                    {row.dimension}
                  </td>
                  <td className="py-3.5 px-4 text-slate-400 align-top leading-relaxed">
                    {row.tone3000}
                  </td>
                  <td className="py-3.5 px-4 text-slate-300 align-top leading-relaxed">
                    {row.namper}
                  </td>
                  <td className="py-3.5 px-4 text-slate-300 align-top leading-relaxed">
                    {row.hotoneNeed}
                  </td>
                  <td className={`py-3.5 px-4 align-top text-right text-xs font-medium whitespace-nowrap ${COMP_STATUS_TEXT[row.status]}`}>
                    {row.statusLabel}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
