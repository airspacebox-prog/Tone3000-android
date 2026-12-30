/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  DEFAULT_PATCH_PARAMS,
  DEFAULT_RIG_PROFILE,
  FIX_MODULES,
  type PatchParams,
  type TargetRigProfile,
} from './data/usbFixData';
import { buildUnifiedPatch, downloadTextFile } from './utils/patchBuilder';
import { RootCauseView } from './components/RootCauseView';
import { PatchStudioView } from './components/PatchStudioView';
import { DiagnosticsView } from './components/DiagnosticsView';
import { TabletGuideView } from './components/TabletGuideView';

type TabKey = 'overview' | 'patch' | 'diagnostics' | 'guide';

const STORAGE_KEY = 'tone3000-usb-fix-state-v1';

interface SavedState {
  selectedFixIds: string[];
  params: PatchParams;
  checkedIds: string[];
  rigProfile: TargetRigProfile;
}

function loadSavedState(): SavedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedState>;
      return {
        selectedFixIds: Array.isArray(parsed.selectedFixIds)
          ? parsed.selectedFixIds
          : FIX_MODULES.filter((m) => m.defaultEnabled).map((m) => m.id),
        params: parsed.params ?? DEFAULT_PATCH_PARAMS,
        checkedIds: Array.isArray(parsed.checkedIds) ? parsed.checkedIds : [],
        rigProfile: parsed.rigProfile ?? DEFAULT_RIG_PROFILE,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    selectedFixIds: FIX_MODULES.filter((m) => m.defaultEnabled).map((m) => m.id),
    params: DEFAULT_PATCH_PARAMS,
    checkedIds: [],
    rigProfile: DEFAULT_RIG_PROFILE,
  };
}

const NAV_ITEMS: Array<{ key: TabKey; label: string }> = [
  { key: 'overview', label: '根因分析' },
  { key: 'patch', label: 'Patch 工作台' },
  { key: 'diagnostics', label: '診斷解析' },
  { key: 'guide', label: '實機指南' },
];

export default function App() {
  const [initial] = useState<SavedState>(() => loadSavedState());
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [selectedFixIds, setSelectedFixIds] = useState<string[]>(initial.selectedFixIds);
  const [focusedFixId, setFocusedFixId] = useState<string>(FIX_MODULES[0].id);
  const [params, setParams] = useState<PatchParams>(initial.params);
  const [checkedIds, setCheckedIds] = useState<string[]>(initial.checkedIds);
  const [rigProfile, setRigProfile] = useState<TargetRigProfile>(initial.rigProfile);
  const [rawDiagInput, setRawDiagInput] = useState<string>('');

  useEffect(() => {
    try {
      const payload: SavedState = { selectedFixIds, params, checkedIds, rigProfile };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota issues
    }
  }, [selectedFixIds, params, checkedIds, rigProfile]);

  const handleToggleFix = (id: string) => {
    setSelectedFixIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleInspectFix = (fixId: string) => {
    setFocusedFixId(fixId);
    setActiveTab('patch');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleCheck = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleApplyRecommended = (
    ids: string[],
    detectedVidPid: string | null,
    detectedUac: string | null
  ) => {
    setSelectedFixIds((prev) => Array.from(new Set([...prev, ...ids])));
    if (detectedVidPid || detectedUac) {
      setRigProfile((prev) => ({
        ...prev,
        vidPid: detectedVidPid ?? prev.vidPid,
        uacVersion: detectedUac ?? prev.uacVersion,
      }));
    }
    if (ids.length > 0) setFocusedFixId(ids[0]);
    setActiveTab('patch');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownloadPatch = () => {
    const isExactVerifiedPreset =
      selectedFixIds.length === FIX_MODULES.length &&
      params.bufferFrames === 192 &&
      params.urbsInFlight === 4 &&
      params.allow44100;
    if (isExactVerifiedPreset) {
      const link = document.createElement('a');
      link.href = '/tone3000-hotone-jogg-usb-direct.patch';
      link.download = 'tone3000-hotone-jogg-usb-direct.patch';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }
    const content = buildUnifiedPatch(selectedFixIds, params);
    downloadTextFile('tone3000-hotone-jogg-usb-direct.patch', content);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F17] text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-20 bg-[#0B0F17]/95 backdrop-blur border-b border-slate-800">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('overview');
            }}
            className="text-base font-semibold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
          >
            TONE3000 USB Fix
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'text-slate-50 border-amber-500'
                      : 'text-slate-400 hover:text-slate-100 border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleDownloadPatch}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0B0F17] bg-amber-500 hover:bg-amber-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            下載 Patch
          </button>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-slate-800 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-amber-500 text-[#0B0F17]' : 'text-slate-300 bg-[#131A26]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main id="top" className="flex-1 w-full max-w-[1360px] mx-auto px-6 py-8 lg:py-10">
        {activeTab === 'overview' && (
          <RootCauseView
            rigProfile={rigProfile}
            selectedFixIds={selectedFixIds}
            onInspectFix={handleInspectFix}
            onGoToPatch={() => setActiveTab('patch')}
          />
        )}
        {activeTab === 'patch' && (
          <PatchStudioView
            selectedFixIds={selectedFixIds}
            focusedFixId={focusedFixId}
            params={params}
            onToggleFix={handleToggleFix}
            onSelectAll={() => setSelectedFixIds(FIX_MODULES.map((m) => m.id))}
            onClearAll={() => setSelectedFixIds([])}
            onFocusFix={setFocusedFixId}
            onUpdateParams={setParams}
          />
        )}
        {activeTab === 'diagnostics' && (
          <DiagnosticsView
            rawInput={rawDiagInput}
            onChangeInput={setRawDiagInput}
            onApplyRecommended={handleApplyRecommended}
          />
        )}
        {activeTab === 'guide' && (
          <TabletGuideView
            checkedIds={checkedIds}
            onToggleCheck={handleToggleCheck}
            onResetChecks={() => setCheckedIds([])}
          />
        )}
      </main>

      <footer className="border-t border-slate-800 py-5 px-6">
        <div className="max-w-[1360px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>參考倉庫：takiviko/tone3000-plugin（android-port）</span>
          <span>所有解析與補丁皆於瀏覽器本機完成，不複製任何閉源 APK 程式碼</span>
        </div>
      </footer>
    </div>
  );
}
