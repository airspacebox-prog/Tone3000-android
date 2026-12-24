import { useState } from 'react';
import { Check, Copy, Download, RotateCcw } from 'lucide-react';
import { TABLET_CHECKLIST } from '../data/usbFixData';
import { buildGithubActionsWorkflow, downloadTextFile } from '../utils/patchBuilder';

interface TabletGuideViewProps {
  checkedIds: string[];
  onToggleCheck: (id: string) => void;
  onResetChecks: () => void;
}

const GROUPS = [
  { id: 'tablet', label: '01. 小新 Pad Pro 2022（Android 14 / ZUI 16）設定' },
  { id: 'usb', label: '02. Hotone Jogg 連接與啟動順序' },
  { id: 'verify', label: '03. 實機抓取除錯資訊與驗證指令' },
] as const;

export function TabletGuideView({
  checkedIds,
  onToggleCheck,
  onResetChecks,
}: TabletGuideViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  const completionPct = Math.round((checkedIds.length / TABLET_CHECKLIST.length) * 100);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-50">
            小新 Pad Pro 2022 實機設定與驗證指南
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            逐項排查 Android 14 / ZUI 16 供電、路由與啟動阻塞問題，並保留實機抓取指令。
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs shrink-0">
          <span className="font-mono text-amber-400 tabular-nums">
            完成進度 {checkedIds.length} / {TABLET_CHECKLIST.length} ({completionPct}%)
          </span>
          {checkedIds.length > 0 && (
            <button
              type="button"
              onClick={onResetChecks}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重設
            </button>
          )}
        </div>
      </div>

      <div className="space-y-6">
        {GROUPS.map((group) => {
          const items = TABLET_CHECKLIST.filter((i) => i.group === group.id);
          return (
            <section key={group.id} className="space-y-3">
              <h2 className="text-base font-semibold text-slate-100">{group.label}</h2>
              <div className="border border-slate-800 rounded-lg bg-[#0F1522] divide-y divide-slate-800">
                {items.map((item) => {
                  const done = checkedIds.includes(item.id);
                  return (
                    <div key={item.id} className="p-4 flex items-start gap-3">
                      <input
                        id={`chk-${item.id}`}
                        type="checkbox"
                        checked={done}
                        onChange={() => onToggleCheck(item.id)}
                        className="mt-1 w-4 h-4 accent-amber-500 cursor-pointer shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-2">
                        <label
                          htmlFor={`chk-${item.id}`}
                          className={`block text-sm font-medium cursor-pointer ${
                            done ? 'text-slate-500 line-through' : 'text-slate-100'
                          }`}
                        >
                          {item.title}
                        </label>
                        <p className="text-xs text-slate-400 leading-relaxed">{item.detail}</p>
                        {item.command && (
                          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#131A26] border border-slate-800 font-mono text-xs text-amber-300 overflow-x-auto">
                            <code className="whitespace-nowrap">{item.command}</code>
                            <button
                              type="button"
                              onClick={() => handleCopy(item.id, item.command!)}
                              className="inline-flex items-center gap-1 text-slate-300 hover:text-white shrink-0 cursor-pointer whitespace-nowrap pl-2"
                            >
                              {copiedId === item.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  已複製
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  複製
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Build & Flash APK Summary */}
      <section className="border border-slate-800 rounded-lg bg-[#111827] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              如何套用補丁並編譯修復後的 APK
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              即使本機沒有安裝 Android Studio，也能在自己的 GitHub Fork 用免費 Actions 編譯 APK。
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadTextFile('build-android.yml', buildGithubActionsWorkflow())}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0B0F17] bg-amber-500 hover:bg-amber-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            下載 build-android.yml
          </button>
        </div>
        <ol className="list-decimal list-inside space-y-2 text-xs text-slate-300 leading-relaxed">
          <li>
            Fork <span className="font-mono text-slate-100">takiviko/tone3000-plugin</span>，並切換到
            <span className="font-mono text-amber-300"> android-port</span> 分支。
          </li>
          <li>
            在本工作台下載 <span className="font-mono text-slate-100">tone3000-hotone-jogg-usb-direct.patch</span>，於倉庫根目錄執行
            <span className="font-mono text-amber-300"> git apply tone3000-hotone-jogg-usb-direct.patch</span>（已通過 <span className="font-mono">git apply --check</span> 與 C++17 核心測試）。
          </li>
          <li>
            將下載的 <span className="font-mono text-slate-100">build-android.yml</span> 放入
            <span className="font-mono text-amber-300"> .github/workflows/build-android.yml</span> 並推送至 GitHub。
          </li>
          <li>
            前往倉庫的 Actions 頁面手動觸發建置，完成後下載 Artifact 中的 <span className="font-mono text-slate-100">app-debug.apk</span> 安裝至小新 Pad Pro 2022（註：debug 版預設已開啟 DSP <span className="font-mono">-O3</span> 最佳化）。
          </li>
        </ol>
      </section>
    </div>
  );
}
