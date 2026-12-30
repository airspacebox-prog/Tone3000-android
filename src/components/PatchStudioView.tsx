import { useMemo, useState } from 'react';
import { FIX_MODULES, type PatchParams } from '../data/usbFixData';
import { buildGithubActionsWorkflow, buildUnifiedPatch, getVerifiedFullPatch } from '../utils/patchBuilder';
import { DiffViewer } from './DiffViewer';

interface PatchStudioViewProps {
  selectedFixIds: string[];
  focusedFixId: string;
  params: PatchParams;
  onToggleFix: (id: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  onFocusFix: (id: string) => void;
  onUpdateParams: (next: PatchParams) => void;
}

const BUFFER_OPTIONS: Array<PatchParams['bufferFrames']> = [48, 96, 144, 192, 384];
const URB_OPTIONS: Array<PatchParams['urbsInFlight']> = [3, 4, 5, 6];
const QUEUE_OPTIONS: Array<PatchParams['usbQueueMs']> = [3, 4, 6, 8];

export function PatchStudioView({
  selectedFixIds,
  focusedFixId,
  params,
  onToggleFix,
  onSelectAll,
  onClearAll,
  onFocusFix,
  onUpdateParams,
}: PatchStudioViewProps) {
  const [previewMode, setPreviewMode] = useState<'single' | 'full' | 'workflow'>('full');

  const focusedFix = useMemo(
    () => FIX_MODULES.find((m) => m.id === focusedFixId) ?? FIX_MODULES[0],
    [focusedFixId]
  );

  const isExactVerifiedPreset =
    selectedFixIds.length === FIX_MODULES.length &&
    params.bufferFrames === 192 &&
    params.urbsInFlight === 4 &&
    params.allow44100;

  const fullPatch = useMemo(
    () => (isExactVerifiedPreset ? getVerifiedFullPatch() : buildUnifiedPatch(selectedFixIds, params)),
    [isExactVerifiedPreset, selectedFixIds, params]
  );

  const workflowYaml = useMemo(() => buildGithubActionsWorkflow(), []);

  const bufferMs = ((params.bufferFrames / 48000) * 1000).toFixed(1);
  const diffStats = useMemo(() => {
    const lines = fullPatch.split('\n');
    let added = 0;
    let removed = 0;
    for (const line of lines) {
      if (line.startsWith('+') && !line.startsWith('+++')) added++;
      if (line.startsWith('-') && !line.startsWith('---')) removed++;
    }
    return { added, removed };
  }, [fullPatch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-50">
            Patch 客製與自動編譯工作台
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            勾選修復模組並調整緩衝參數，即時產生套用於 <span className="font-mono text-slate-300">takiviko/tone3000-plugin (android-port)</span> 的統一格式補丁。
          </p>
        </div>
        <div className="text-xs text-slate-400 font-mono tabular-nums">
          已選 {selectedFixIds.length} 項 · <span className="text-emerald-400">+{diffStats.added}</span> / <span className="text-rose-400">-{diffStats.removed}</span> 行 · 預設緩衝 {bufferMs} ms
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left column: Module toggles + parameter controls */}
        <div className="xl:col-span-5 space-y-6">
          {/* Fix selector */}
          <div className="border border-slate-800 rounded-lg bg-[#0F1522] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#131A26]">
              <span className="text-sm font-medium text-slate-100">修復模組清單</span>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={onSelectAll}
                  className="text-amber-400 hover:text-amber-300 cursor-pointer whitespace-nowrap"
                >
                  全選
                </button>
                <span className="text-slate-600">·</span>
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-slate-400 hover:text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  清除
                </button>
              </div>
            </div>
            <div className="divide-y divide-slate-800">
              {FIX_MODULES.map((mod) => {
                const checked = selectedFixIds.includes(mod.id);
                const isFocused = focusedFix.id === mod.id && previewMode === 'single';
                return (
                  <div
                    key={mod.id}
                    className={`p-4 flex items-start gap-3 transition-colors ${
                      isFocused ? 'bg-[#172133]' : 'hover:bg-[#131B2A]'
                    }`}
                  >
                    <input
                      id={`fix-${mod.id}`}
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleFix(mod.id)}
                      className="mt-1 w-4 h-4 accent-amber-500 cursor-pointer shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onFocusFix(mod.id);
                        setPreviewMode('single');
                      }}
                      className="flex-1 min-w-0 text-left space-y-1 cursor-pointer"
                    >
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-xs text-slate-500 tabular-nums">{mod.index}</span>
                        <span className="text-sm font-medium text-slate-100">{mod.title}</span>
                      </div>
                      <div className="text-xs text-slate-400 leading-relaxed">{mod.summaryLines}</div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Parameter controls (modeled on NAMper Direct USB) */}
          <div className="border border-slate-800 rounded-lg bg-[#0F1522] p-5 space-y-5">
            <div>
              <h2 className="text-sm font-medium text-slate-100">緩衝與 USB 佇列參數</h2>
              <p className="text-xs text-slate-400 mt-1">
                參考 NAMper Direct USB 的穩定範圍（96 / 192 / 384 frames、3–8 ms queue）。小新 Pad Pro 2022 建議先用 192 frames / 4 URB。
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">預設緩衝大小 (frames @ 48 kHz)</span>
                <span className="font-mono text-amber-400 tabular-nums">
                  {params.bufferFrames} frames ({bufferMs} ms)
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1 p-1 bg-[#131A26] border border-slate-800 rounded-md">
                {BUFFER_OPTIONS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateParams({ ...params, bufferFrames: val })}
                    className={`py-1.5 text-xs font-mono rounded transition-colors tabular-nums cursor-pointer ${
                      params.bufferFrames === val
                        ? 'bg-amber-500 text-[#0B0F17] font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs text-slate-300">In-flight URB 數量</div>
                <div className="grid grid-cols-4 gap-1 p-1 bg-[#131A26] border border-slate-800 rounded-md">
                  {URB_OPTIONS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onUpdateParams({ ...params, urbsInFlight: val })}
                      className={`py-1.5 text-xs font-mono rounded transition-colors tabular-nums cursor-pointer ${
                        params.urbsInFlight === val
                          ? 'bg-amber-500 text-[#0B0F17] font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs text-slate-300">USB Queue 深度目標</div>
                <div className="grid grid-cols-4 gap-1 p-1 bg-[#131A26] border border-slate-800 rounded-md">
                  {QUEUE_OPTIONS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onUpdateParams({ ...params, usbQueueMs: val })}
                      className={`py-1.5 text-xs font-mono rounded transition-colors tabular-nums cursor-pointer ${
                        params.usbQueueMs === val
                          ? 'bg-amber-500 text-[#0B0F17] font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {val}ms
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-slate-200">暴露 44.1 kHz 取樣率選項</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  若你的 Hotone Jogg 鎖定在 44.1 kHz 時勾選（取代原版寫死的 96 kHz）
                </div>
              </div>
              <input
                type="checkbox"
                checked={params.allow44100}
                onChange={(e) => onUpdateParams({ ...params, allow44100: e.target.checked })}
                className="w-4 h-4 accent-amber-500 shrink-0 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Right column: Live Diff / Full Patch / CI workflow */}
        <div className="xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#131A26] border border-slate-800 rounded-md w-fit">
            {(
              [
                ['full', '已驗證完整 Patch'],
                ['single', '單項說明與 Diff'],
                ['workflow', 'GitHub Actions APK 編譯檔'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPreviewMode(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  previewMode === key
                    ? 'bg-amber-500 text-[#0B0F17]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {previewMode === 'single' && (
            <div className="space-y-4">
              <div className="border border-slate-800 rounded-lg bg-[#111827] p-4 space-y-2 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-medium text-slate-100">
                    {focusedFix.index}. {focusedFix.title}
                  </h3>
                  <span className="text-xs text-slate-400 font-mono shrink-0">
                    {focusedFix.categoryLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  <strong className="text-slate-200 font-medium">症狀：</strong>
                  {focusedFix.symptom}
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  <strong className="text-slate-200 font-medium">根因：</strong>
                  {focusedFix.rootCause}
                </p>
                <p className="text-xs text-amber-300/90 leading-relaxed">
                  <strong className="font-medium">對照 NAMper：</strong>
                  {focusedFix.namperNote}
                </p>
              </div>
              <DiffViewer
                title={`${focusedFix.index} · ${focusedFix.component}`}
                subtitle="對齊 takiviko/tone3000-plugin android-port 實際檔案結構"
                content={focusedFix.buildDiff(params)}
                filename={`${focusedFix.id}.patch`}
              />
            </div>
          )}

          {previewMode === 'full' && (
            <div className="space-y-4">
              <div className="border border-slate-800 rounded-lg bg-[#111827] p-4 text-xs text-slate-300 leading-relaxed space-y-1">
                <div className="font-medium text-emerald-400">
                  {isExactVerifiedPreset
                    ? '已通過真實原始碼測試（可直接 git apply）'
                    : '目前為自訂預覽模式'}
                </div>
                <p>
                  {isExactVerifiedPreset
                    ? 'Patch v5.3（內含 8 組自訂原廠預設）：完整保留 v5.2 所有音訊、BLE-MIDI 與 UI 修復，並以 GIT binary patch 內嵌 8 組 .t3kpreset（Diezel VH4、Fender reverb 1977、Gibson GA20、Matchless C30、Mesa sandman、MS bluebreak rock、MS JTM100、Soldano 100）至 resources/factory-presets/；同時更新 PresetManager.cpp，讓覆蓋安裝更新 APK 時會自動補齊新增或變更的預設，無需清除應用程式資料。下方預覽為程式碼 Diff（不含二進位區段），點擊下載按鈕可取得含 8 組預設的完整補丁。'
                    : '切換回預設參數（全選 6 項、192 frames、4 URB、允許 44.1 kHz）即可匯出經過 git apply 與 g++ 實測的完整補丁。'}
                </p>
              </div>
              <DiffViewer
                title="tone3000-hotone-jogg-usb-direct.patch"
                subtitle={
                  isExactVerifiedPreset
                    ? `包含 ${selectedFixIds.length} 項修復 + 8 組內嵌 .t3kpreset · 程式碼 +${diffStats.added} / -${diffStats.removed} 行`
                    : `包含 ${selectedFixIds.length} 項修復 · +${diffStats.added} / -${diffStats.removed} 行`
                }
                content={fullPatch}
                filename="tone3000-hotone-jogg-usb-direct.patch"
                downloadUrl={isExactVerifiedPreset ? '/tone3000-hotone-jogg-usb-direct.patch' : undefined}
                maxHeightClass="max-h-[620px]"
              />
            </div>
          )}

          {previewMode === 'workflow' && (
            <div className="space-y-4">
              <div className="border border-slate-800 rounded-lg bg-[#111827] p-4 text-xs text-slate-300 leading-relaxed space-y-1.5">
                <div className="font-medium text-slate-100">雲端免費編譯 APK（免裝本機 Android Studio）</div>
                <p>
                  已依專案 <span className="font-mono text-amber-300">docs/android.md</span> 的精準版本鎖定
                  <span className="font-mono"> NDK 27.2.12479018</span>、
                  <span className="font-mono">CMake 4.1.2</span>、
                  <span className="font-mono">SDK 36</span> 與
                  <span className="font-mono">JDK 21</span>。將此檔放進你 Fork 倉庫的
                  <span className="font-mono"> .github/workflows/build-android.yml</span>，即可在 Actions 頁面直接下載編譯好的 debug APK。
                </p>
              </div>
              <DiffViewer
                title=".github/workflows/build-android.yml"
                subtitle="對齊官方 Android 建置文件工具鏈版本"
                content={workflowYaml}
                filename="build-android.yml"
                maxHeightClass="max-h-[560px]"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
