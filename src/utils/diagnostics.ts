import { FIX_MODULES } from '../data/usbFixData';

export interface DiagnosticFinding {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  recommendedFixIds: string[];
}

export interface ParsedDiagnostics {
  hasInput: boolean;
  detectedUac: string | null;
  detectedRates: string[];
  detectedVidPid: string | null;
  detectedErrors: string[];
  detectedLibs: string[];
  asymmetricHint: boolean;
  findings: DiagnosticFinding[];
  recommendedFixIds: string[];
  isSampleNote: boolean;
}

export function parseDiagnosticText(raw: string): ParsedDiagnostics {
  const text = raw.trim();
  if (!text) {
    return {
      hasInput: false,
      detectedUac: null,
      detectedRates: [],
      detectedVidPid: null,
      detectedErrors: [],
      detectedLibs: [],
      asymmetricHint: false,
      findings: [],
      recommendedFixIds: [],
      isSampleNote: false,
    };
  }

  const lower = text.toLowerCase();
  const findings: DiagnosticFinding[] = [];
  const recommended = new Set<string>();

  const addFinding = (f: DiagnosticFinding) => {
    findings.push(f);
    f.recommendedFixIds.forEach((id) => recommended.add(id));
  };

  // Detect UAC version
  let detectedUac: string | null = null;
  if (/bcdadc\s*1\./i.test(text) || /uac1|protocol\s*0x00|ip_version_01_00/i.test(text)) {
    detectedUac = 'UAC1';
  } else if (/bcdadc\s*2\./i.test(text) || /uac2|protocol\s*0x20|ip_version_02_00/i.test(text)) {
    detectedUac = 'UAC2';
  }

  // Detect sample rates
  const rateSet = new Set<string>();
  if (/44100|44\.1\s*k/i.test(text)) rateSet.add('44.1 kHz');
  if (/48000|48\s*k/i.test(text)) rateSet.add('48 kHz');
  if (/96000|96\s*k/i.test(text)) rateSet.add('96 kHz');
  const detectedRates = Array.from(rateSet);

  // Detect VID:PID
  let detectedVidPid: string | null = null;
  const vidPidMatch = text.match(/([0-9a-f]{4}:[0-9a-f]{4})/i);
  const vidMatch = text.match(/vendorId[=:\s]+(?:0x)?([0-9a-f]{1,4}|\d+)/i);
  const pidMatch = text.match(/productId[=:\s]+(?:0x)?([0-9a-f]{1,4}|\d+)/i);
  if (vidPidMatch) {
    detectedVidPid = vidPidMatch[1].toUpperCase();
  } else if (vidMatch && pidMatch) {
    detectedVidPid = `${vidMatch[1]}:${pidMatch[1]}`;
  }

  // Detect error codes
  const detectedErrors: string[] = [];
  if (/asymmetric input\/output|playchannels\s*!=\s*capchannels|ch=1.*ch=2|1\s*in.*2\s*out/i.test(text)) {
    detectedErrors.push('asymmetric channels');
    addFinding({
      id: 'f-asym',
      severity: 'critical',
      title: '偵測到非對稱聲道拒絕開啟',
      detail: '輸出與輸入聲道數不一致（例如 Hotone Jogg 1 IN / 2 OUT），會被原版 buildConfig() 直接阻擋。',
      recommendedFixIds: ['asymmetric-channels'],
    });
  }

  if (/errno[=:\s]*-?22|\beinval\b/i.test(text)) {
    detectedErrors.push('errno=-22 (EINVAL)');
    addFinding({
      id: 'f-einval',
      severity: 'critical',
      title: 'SUBMITURB / ioctl 回報 EINVAL (-22)',
      detail: '常見原因為缺少 USBDEVFS_URB_ISO_ASAP 旗標、或將 Full-Speed 介面誤判為 High-Speed 造成封包長度不合法。',
      recommendedFixIds: ['iso-asap-flag', 'speed-and-samplerate'],
    });
  }

  if (/set_cur.*fail|epipe|errno[=:\s]*-?32/i.test(text)) {
    detectedErrors.push('SET_CUR / EPIPE (-32)');
    addFinding({
      id: 'f-epipe',
      severity: 'warning',
      title: '取樣率控制請求 STALL (EPIPE)',
      detail: '裝置拒絕 SET_CUR 或為固定取樣率，原版會直接中止開啟；應改為記錄 log 後繼續 SET_INTERFACE。',
      recommendedFixIds: ['pcm-and-control-fallback'],
    });
  }

  if (/errno[=:\s]*-?19|\benodev\b|errno[=:\s]*-?108|\beshutdown\b/i.test(text)) {
    detectedErrors.push('device gone (-19/-108)');
    addFinding({
      id: 'f-power',
      severity: 'warning',
      title: 'USB 裝置中途離線或重置',
      detail: '常見於小新 Pad Pro 2022 反向供電不足、OTG 線材接觸不良，或 Hub 切換電源狀態；建議替 Hotone Jogg 外接 9V 供電。',
      recommendedFixIds: ['android14-bridge-manifest'],
    });
  }

  const xrunMatch = text.match(/xruns[=:\s]*(\d+)/i);
  const cbMaxMatch = text.match(/cbMax[=:\s]*([\d.]+)\s*ms\s*\(budget\s*([\d.]+)\s*ms\)/i);
  if (
    (xrunMatch && Number(xrunMatch[1]) > 0) ||
    (cbMaxMatch && Number(cbMaxMatch[1]) > Number(cbMaxMatch[2])) ||
    /ringUnder[=:\s]*[1-9]\d*/i.test(text)
  ) {
    const budgetText = cbMaxMatch
      ? `（回呼耗時 ${cbMaxMatch[1]} ms 超過預算 ${cbMaxMatch[2]} ms）`
      : '';
    detectedErrors.push(`xruns/underrun${budgetText}`);
    addFinding({
      id: 'f-xrun',
      severity: 'warning',
      title: '緩衝或 DSP 週期超時導致斷音 / xrun',
      detail: `目前 1 ms (48 frames) 預算對 Android 14 太緊${budgetText}；建議參考 NAMper 改用 192–384 frames 與較深 USB Queue。`,
      recommendedFixIds: ['buffer-queue-headroom', 'iso-asap-flag'],
    });
  }

  if (/bsubslotsize\s*[=:]\s*2|s16_le|16-?bit/i.test(text)) {
    detectedErrors.push('16-bit PCM (subslot 2)');
    addFinding({
      id: 'f-subslot2',
      severity: 'warning',
      title: '偵測到 16-bit PCM 封裝格式',
      detail: '原版 PcmConvert 僅處理 3 與 4 bytes slot，會誤讀 16-bit 資料造成白噪或嚴重破音。',
      recommendedFixIds: ['pcm-and-control-fallback'],
    });
  }

  if (detectedUac === 'UAC1' || (detectedRates.includes('44.1 kHz') && !detectedRates.includes('96 kHz'))) {
    addFinding({
      id: 'f-uac-rate',
      severity: 'warning',
      title: '偵測到 UAC1 或 44.1 kHz 裝置特徵',
      detail: '需啟用 Full/High-Speed 自動判斷並開放 44.1 kHz，避免強制 High-Speed 或找不到 altsetting。',
      recommendedFixIds: ['speed-and-samplerate'],
    });
  }

  if (/permission denied|no usb|anr|freeze|blocked|getdriver/i.test(lower)) {
    addFinding({
      id: 'f-android-perm',
      severity: 'warning',
      title: '偵測到 Android 權限或啟動阻塞關鍵字',
      detail: '建議套用 Android 14 USB Host 宣告、優先選取 AudioStreaming 裝置與動態 AC 介面偵測修復。',
      recommendedFixIds: ['android14-bridge-manifest'],
    });
  }

  // Detect .so libraries from NAMper_1.2.7.zip listing
  const soMatches = text.match(/[a-zA-Z0-9_.-]+\.so/g);
  const detectedLibs = soMatches ? Array.from(new Set(soMatches)) : [];
  if (detectedLibs.length > 0) {
    const mentionsUsb = detectedLibs.some((s) => /usb|oboe|aaudio|audio|nam|juce/i.test(s));
    addFinding({
      id: 'f-libs',
      severity: 'info',
      title: `已識別 ${detectedLibs.length} 個原生函式庫 (.so)`,
      detail: mentionsUsb
        ? '已找到音訊 / USB 相關原生庫名稱；對照我們查得的 NAMper Direct USB 參數，建議同步套用寬鬆緩衝 (192–384 frames) 與佇列深度修復。'
        : '已列出原生函式庫；你可以補充 unzip -l NAMper_1.2.7.zip 的 lib/arm64-v8a/ 區段以便辨識音訊後端。',
      recommendedFixIds: ['buffer-queue-headroom'],
    });
  }

  if (findings.length === 0) {
    addFinding({
      id: 'f-generic',
      severity: 'info',
      title: '未發現明確錯誤碼，建議先套用 Hotone Jogg 基礎相容組合',
      detail: '你可以貼入完整的 adb logcat -s T3KUSB TONE3000 輸出，或直接套用所有預設勾選的 6 項修復。',
      recommendedFixIds: FIX_MODULES.map((m) => m.id),
    });
  }

  return {
    hasInput: true,
    detectedUac,
    detectedRates,
    detectedVidPid,
    detectedErrors,
    detectedLibs,
    asymmetricHint: /asymmetric|1\s*in.*2\s*out|ch=1.*ch=2/i.test(text),
    findings,
    recommendedFixIds: Array.from(recommended),
    isSampleNote: text.includes('[範例模擬]'),
  };
}
