import { useMemo, useState } from 'react';
import { ArrowRight, RotateCcw, Sparkles } from 'lucide-react';
import { FIX_MODULES, SAMPLE_HOTONE_LOG } from '../data/usbFixData';
import { parseDiagnosticText } from '../utils/diagnostics';

interface DiagnosticsViewProps {
  rawInput: string;
  onChangeInput: (val: string) => void;
  onApplyRecommended: (ids: string[], detectedVidPid: string | null, detectedUac: string | null) => void;
}

const FINDING_COLOR = {
  critical: 'text-rose-400',
  warning: 'text-amber-400',
  info: 'text-sky-300',
};

const FINDING_LABEL = {
  critical: '致命',
  warning: '警告',
  info: '資訊',
};

export function DiagnosticsView({
  rawInput,
  onChangeInput,
  onApplyRecommended,
}: DiagnosticsViewProps) {
  const [appliedNote, setAppliedNote] = useState(false);

  const parsed = useMemo(() => parseDiagnosticText(rawInput), [rawInput]);

  const handleApply = () => {
    if (parsed.recommendedFixIds.length === 0) return;
    onApplyRecommended(parsed.recommendedFixIds, parsed.detectedVidPid, parsed.detectedUac);
    setAppliedNote(true);
    window.setTimeout(() => setAppliedNote(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-50">
            本機診斷解析器
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            貼上 <span className="font-mono text-slate-300">adb logcat -s T3KUSB TONE3000</span>、
            <span className="font-mono text-slate-300">dumpsys usb</span>、
            <span className="font-mono text-slate-300">lsusb -v</span>，或
            <span className="font-mono text-slate-300">NAMper_1.2.7.zip</span> 內的 lib 檔名清單。所有解析皆在瀏覽器本機完成，不會上傳任何資料。
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onChangeInput(SAMPLE_HOTONE_LOG)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            載入模擬範例
          </button>
          {rawInput && (
            <button
              type="button"
              onClick={() => onChangeInput('')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-400 hover:text-slate-100 border border-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              清除
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 space-y-3">
          <label htmlFor="diag-input" className="block text-xs font-medium text-slate-300">
            貼上除錯記錄、描述符或 zip 檔案清單
          </label>
          <textarea
            id="diag-input"
            value={rawInput}
            onChange={(e) => onChangeInput(e.target.value)}
            placeholder={`貼上範例：\nI TONE3000: USB Direct: descriptors=268\nE T3KUSB  : err: SUBMITURB ep=0x01 errno=-22\n或：\nunzip -l NAMper_1.2.7.zip "lib/arm64-v8a/*.so" 的輸出文字`}
            className="w-full h-[380px] p-4 rounded-lg border border-slate-800 bg-[#0F1522] text-xs font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/70 resize-y leading-relaxed"
          />
          <p className="text-xs text-slate-500">
            提示：把 <span className="font-mono">NAMper_1.2.7.apk</span> 改成 <span className="font-mono">.zip</span> 後，不需要解壓或上傳二進位檔，只需貼上 <span className="font-mono">lib/arm64-v8a/</span> 的檔名清單即可。
          </p>
        </div>

        <div className="xl:col-span-6 space-y-4">
          {!parsed.hasInput ? (
            <div className="border border-slate-800 rounded-lg bg-[#0F1522] p-8 text-center space-y-3 min-h-[380px] flex flex-col items-center justify-center">
              <div className="text-sm font-medium text-slate-200">尚未貼上診斷資料</div>
              <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                在左側貼入你從平板或電腦取得的 USB 記錄後，這裡會自動識別 UAC 版本、取樣率、VID:PID、錯誤碼與建議修復模組。
              </p>
              <button
                type="button"
                onClick={() => onChangeInput(SAMPLE_HOTONE_LOG)}
                className="mt-2 px-4 py-2 text-xs font-medium text-[#0B0F17] bg-amber-500 hover:bg-amber-400 rounded-md transition-colors cursor-pointer"
              >
                用模擬範例試跑解析
              </button>
            </div>
          ) : (
            <div className="border border-slate-800 rounded-lg bg-[#0F1522] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 bg-[#131A26] flex items-center justify-between gap-3">
                <div className="text-sm font-medium text-slate-100">
                  解析結果
                  {parsed.isSampleNote && (
                    <span className="ml-2 text-xs text-amber-400 font-normal">
                      （模擬範例資料，非實機結果）
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleApply}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B0F17] bg-amber-500 hover:bg-amber-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {appliedNote ? '已套用至工作台' : '套用建議修復'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Extracted summary strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-800 divide-y sm:divide-y-0 sm:divide-x divide-slate-800 text-xs">
                <div className="p-3.5">
                  <div className="text-slate-500">UAC 協定</div>
                  <div className="font-mono text-slate-100 mt-1">{parsed.detectedUac ?? '未指定'}</div>
                </div>
                <div className="p-3.5">
                  <div className="text-slate-500">取樣率</div>
                  <div className="font-mono text-slate-100 mt-1 tabular-nums">
                    {parsed.detectedRates.length > 0 ? parsed.detectedRates.join(' / ') : '未指定'}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-slate-500">VID:PID</div>
                  <div className="font-mono text-slate-100 mt-1 tabular-nums">
                    {parsed.detectedVidPid ?? '未識別'}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-slate-500">建議修復數</div>
                  <div className="font-mono text-amber-400 mt-1 tabular-nums">
                    {parsed.recommendedFixIds.length} / {FIX_MODULES.length}
                  </div>
                </div>
              </div>

              {/* Findings */}
              <div className="divide-y divide-slate-800">
                {parsed.findings.map((finding) => (
                  <div key={finding.id} className="p-4 space-y-1.5">
                    <div className="flex items-baseline gap-2">
                      <span className={`text-xs font-medium ${FINDING_COLOR[finding.severity]}`}>
                        {FINDING_LABEL[finding.severity]}
                      </span>
                      <span className="text-sm font-medium text-slate-100">{finding.title}</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{finding.detail}</p>
                    <div className="text-xs text-slate-500 font-mono">
                      對應修復：
                      {finding.recommendedFixIds
                        .map((id) => FIX_MODULES.find((m) => m.id === id)?.index ?? id)
                        .join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
