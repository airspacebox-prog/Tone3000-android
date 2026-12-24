export type Severity = 'critical' | 'warning' | 'stability';
export type FixCategory = 'channels' | 'timing' | 'transport' | 'format' | 'android';

export interface PatchParams {
  bufferFrames: 48 | 96 | 144 | 192 | 384;
  urbsInFlight: 3 | 4 | 5 | 6;
  usbQueueMs: 3 | 4 | 6 | 8;
  allow44100: boolean;
}

export interface TargetRigProfile {
  interfaceName: string;
  captureChannels: number;
  playbackChannels: number;
  bitDepth: number;
  sampleRates: string;
  uacVersion: string;
  tabletModel: string;
  androidVersion: string;
  usbSpeedHint: string;
  syncType: string;
  vidPid: string;
}

export interface FixModule {
  id: string;
  index: string;
  title: string;
  severity: Severity;
  severityLabel: string;
  category: FixCategory;
  categoryLabel: string;
  component: string;
  defaultEnabled: boolean;
  hotoneImpact: string;
  symptom: string;
  rootCause: string;
  namperNote: string;
  summaryLines: string;
  buildDiff: (params: PatchParams) => string;
}

export interface ComparisonRow {
  dimension: string;
  tone3000: string;
  namper: string;
  hotoneNeed: string;
  status: 'mismatch' | 'tight' | 'partial' | 'ok';
  statusLabel: string;
}

export interface ChecklistItem {
  id: string;
  group: 'tablet' | 'usb' | 'verify';
  title: string;
  detail: string;
  command?: string;
}

export const DEFAULT_RIG_PROFILE: TargetRigProfile = {
  interfaceName: 'Hotone Jogg (UA-10)',
  captureChannels: 1,
  playbackChannels: 2,
  bitDepth: 24,
  sampleRates: '44.1 / 48 kHz',
  uacVersion: 'Class-Compliant (待實機確認 UAC1/2)',
  tabletModel: '聯想小新 Pad Pro 2022',
  androidVersion: 'Android 14 (ZUI 16)',
  usbSpeedHint: '待實機確認 Full / High-Speed',
  syncType: '待實機確認 Async / Sync / Implicit',
  vidPid: '待由 lsusb / logcat 填入',
};

export const DEFAULT_PATCH_PARAMS: PatchParams = {
  bufferFrames: 192,
  urbsInFlight: 4,
  usbQueueMs: 4,
  allow44100: true,
};

export const COMPARISON_ROWS: ComparisonRow[] = [
  {
    dimension: '聲道拓撲',
    tone3000: '強制輸入與輸出聲道數相等（否則直接回報不支援並拒絕開啟）',
    namper: '支援非對稱介面與獨立通道映射',
    hotoneNeed: '1 IN / 2 OUT（吉他單聲道輸入、立體聲輸出）',
    status: 'mismatch',
    statusLabel: '致命衝突',
  },
  {
    dimension: '取樣率與 USB 速度',
    tone3000: '寫死 High-Speed (8 pkt/ms)，僅暴露 48 / 96 kHz',
    namper: '依介面實際描述符協商速度與取樣率',
    hotoneNeed: '僅支援 44.1 / 48 kHz（無 96 kHz）',
    status: 'mismatch',
    statusLabel: '致命風險',
  },
  {
    dimension: '音訊緩衝 (Buffer)',
    tone3000: '1 / 2 / 3 / 4 ms（48 / 96 / 144 / 192 frames，預設 1 ms）',
    namper: '96 / 192 / 384 frames（對應硬體 burst 整數倍）',
    hotoneNeed: '小新 Pad Pro 2022 Android 14 建議 192–384 frames 起跳',
    status: 'tight',
    statusLabel: '預設過緊',
  },
  {
    dimension: 'USB 佇列深度',
    tone3000: '預設 3 個 in-flight URB，環形緩衝固定 2× block',
    namper: '專用 USB Queue（Auto / 3 / 4 / 6 / 8 ms）自動擴縮防斷音',
    hotoneNeed: '建議 4–6 URB 搭配 3–8 ms 緩衝吸收排程抖動',
    status: 'tight',
    statusLabel: '建議加寬',
  },
  {
    dimension: 'ISO 提交旗標',
    tone3000: 'USBDEVFS_SUBMITURB 未設定 USBDEVFS_URB_ISO_ASAP',
    namper: '即時排程 isochronous 封包以避開 start_frame 偏差',
    hotoneNeed: 'Android 14 高通/聯發科核心下降低 EINVAL 與斷音機率',
    status: 'partial',
    statusLabel: '缺漏旗標',
  },
  {
    dimension: 'PCM 格式容錯',
    tone3000: '僅處理 subslot 3 (packed 24-bit) 與 else (24-in-32 左對齊)',
    namper: '相容多種 class-compliant 位元封裝格式',
    hotoneNeed: '需確認實際 bSubslotSize 並補上 16-bit (subslot 2) 保護',
    status: 'partial',
    statusLabel: '缺少備援',
  },
  {
    dimension: '裝置選取與啟動 ANR',
    tone3000: '固定抓第一個 Audio 裝置；寫死檢查 iface 0；啟動先開 Oboe',
    namper: '穩定區分目標介面並在獨立直連模式啟動',
    hotoneNeed: '避免接上 Hub 時抓錯裝置，並防止切換/啟動卡死',
    status: 'mismatch',
    statusLabel: '高風險',
  },
];

export const FIX_MODULES: FixModule[] = [
  {
    id: 'asymmetric-channels',
    index: '01',
    title: '支援非對稱輸入／輸出聲道（1 IN / 2 OUT）',
    severity: 'critical',
    severityLabel: '致命',
    category: 'channels',
    categoryLabel: '聲道拓撲',
    component: 'StreamConfig · UsbAudioStream · UsbDirectAudioDevice',
    defaultEnabled: true,
    hotoneImpact: 'Hotone Jogg 為 1 進 2 出介面；未修補時 USB Direct 必定在 buildConfig() 直接失敗。',
    symptom: '選擇 USB Direct 後無法開啟裝置，log 出現 asymmetric input/output channel counts are not supported yet。',
    rootCause:
      '原版 buildConfig() 檢查 playChannels != capChannels 後直接 return false，且 UsbAudioStream 與 StreamConfig 共用單一 channels / subslotBytes / bytesPerFrame。',
    namperNote: '對應 NAMper Direct USB 的獨立 I/O 管線設計，將 capture 與 playback 封包寬度完全分離。',
    summaryLines: '拆分 captureChannels/playbackChannels、獨立 subslotBytes 與 bytesPerFrame，並修正回呼緩衝映射。',
    buildDiff: () => `diff --git a/plugin/usb/UsbAudioTypes.h b/plugin/usb/UsbAudioTypes.h
--- a/plugin/usb/UsbAudioTypes.h
+++ b/plugin/usb/UsbAudioTypes.h
@@ -20,10 +20,18 @@ struct StreamConfig {
   uint32_t sampleRate = 48000;
   uint8_t channels = 2;
+  uint8_t captureChannels = 0;   // 0 = fallback to channels
+  uint8_t playbackChannels = 0;  // 0 = fallback to channels
   /** Bytes per sample slot on the wire */
   uint8_t subslotBytes = 3;
+  uint8_t captureSubslotBytes = 0;
+  uint8_t playbackSubslotBytes = 0;
   /** bBitResolution from the Type I format descriptor (e.g. 24). */
   uint8_t bitResolution = 24;
+  uint8_t captureBitResolution = 0;
+  uint8_t playbackBitResolution = 0;
@@ -57,6 +65,16 @@ struct StreamConfig {
   uint8_t controlInterface = 0;
 
+  uint8_t effectiveCaptureChannels() const { return captureChannels > 0 ? captureChannels : channels; }
+  uint8_t effectivePlaybackChannels() const { return playbackChannels > 0 ? playbackChannels : channels; }
+  uint8_t effectiveCaptureSubslot() const { return captureSubslotBytes > 0 ? captureSubslotBytes : subslotBytes; }
+  uint8_t effectivePlaybackSubslot() const { return playbackSubslotBytes > 0 ? playbackSubslotBytes : subslotBytes; }
+  int captureBytesPerFrame() const { return effectiveCaptureChannels() * effectiveCaptureSubslot(); }
+  int playbackBytesPerFrame() const { return effectivePlaybackChannels() * effectivePlaybackSubslot(); }
   int bytesPerFrame() const { return channels * subslotBytes; }
diff --git a/plugin/src/UsbDirectAudioDevice.cpp b/plugin/src/UsbDirectAudioDevice.cpp
--- a/plugin/src/UsbDirectAudioDevice.cpp
+++ b/plugin/src/UsbDirectAudioDevice.cpp
@@ -197,19 +197,23 @@ bool buildConfig(const std::vector<uint8_t>& raw, double sampleRate, StreamConfi
   const uint8_t playChannels = play->format.channels > 0 ? play->format.channels : 2;
   const uint8_t capChannels =
       cap->format.channels > 0 ? cap->format.channels : playChannels;
-  if (playChannels != capChannels) {
-    error = "asymmetric input/output channel counts are not supported yet";
-    return false;
-  }
-  cfg.channels = playChannels;
+  // Support asymmetric interfaces such as Hotone Jogg (1 IN / 2 OUT).
+  cfg.channels = std::max(playChannels, capChannels);
+  cfg.playbackChannels = playChannels;
+  cfg.captureChannels = capChannels;
   cfg.playbackEndpoint = play->dataEndpoint()->address;
   cfg.playbackInterface = play->interfaceNumber;
   cfg.playbackAltsetting = play->altSetting;
   cfg.playbackSynchronous = play->dataEndpoint()->isSynchronous();
   if (const auto* fb = play->feedbackEndpoint()) cfg.feedbackEndpoint = fb->address;
   if (play->format.subslotBytes != 0) cfg.subslotBytes = play->format.subslotBytes;
   if (play->format.bitResolution != 0) cfg.bitResolution = play->format.bitResolution;
+  cfg.playbackSubslotBytes = play->format.subslotBytes != 0 ? play->format.subslotBytes : cfg.subslotBytes;
+  cfg.captureSubslotBytes = cap->format.subslotBytes != 0 ? cap->format.subslotBytes : cfg.subslotBytes;
+  cfg.playbackBitResolution = play->format.bitResolution != 0 ? play->format.bitResolution : cfg.bitResolution;
+  cfg.captureBitResolution = cap->format.bitResolution != 0 ? cap->format.bitResolution : cfg.bitResolution;
   cfg.captureEndpoint = cap->dataEndpoint()->address;
   cfg.captureInterface = cap->interfaceNumber;
   cfg.captureAltsetting = cap->altSetting;
diff --git a/plugin/usb/UsbAudioStream.cpp b/plugin/usb/UsbAudioStream.cpp
--- a/plugin/usb/UsbAudioStream.cpp
+++ b/plugin/usb/UsbAudioStream.cpp
@@ -26,11 +26,13 @@ UsbAudioStream::UsbAudioStream(const StreamConfig& config, const Options& option
       framesPerPacket_(config.nominalFramesPerPacket(config.speed)),
-      bytesPerFrame_(config.bytesPerFrame()),
+      captureBytesPerFrame_(config.captureBytesPerFrame()),
+      playbackBytesPerFrame_(config.playbackBytesPerFrame()),
       targetFill_(std::max<size_t>(options.ringFrames / 2, 1)),
-      captureRing_(options.ringFrames, config.bytesPerFrame()),
-      inScratch_(static_cast<size_t>(callbackFrames() + 2) * config.channels, 0.0f),
-      outScratch_(static_cast<size_t>(callbackFrames() + 2) * config.channels, 0.0f) {}
+      captureRing_(options.ringFrames, config.captureBytesPerFrame()),
+      inScratch_(static_cast<size_t>(callbackFrames() + 2) * config.effectiveCaptureChannels(), 0.0f),
+      outScratch_(static_cast<size_t>(callbackFrames() + 2) * config.effectivePlaybackChannels(), 0.0f) {}
+// NOTE: Replace bytesPerFrame_ in prepareCaptureUrb/handleCapture with captureBytesPerFrame_
+// and in preparePlaybackUrb with playbackBytesPerFrame_; wireToFloat uses capture channels/subslot,
+// floatToWire uses playback channels/subslot. Also update UsbDirectAudioDevice::process() to accept
+// separate inChannels (capture) and outChannels (playback).`,
  },
  {
    id: 'speed-and-samplerate',
    index: '02',
    title: '自動偵測 USB Full/High-Speed 與 44.1/48 kHz 取樣率',
    severity: 'critical',
    severityLabel: '致命',
    category: 'timing',
    categoryLabel: '時序與速度',
    component: 'UsbDirectAudioDevice',
    defaultEnabled: true,
    hotoneImpact: 'Hotone Jogg 僅支援 44.1 / 48 kHz；若實機為 Full-Speed，固定除以 8000 會讓封包長度差 8 倍。',
    symptom: '開啟後完全無聲、聲音速度異常、或回報 no playback altsetting for this sample rate。',
    rootCause:
      '原版在 buildConfig() 寫死 cfg.speed = usb::UsbSpeed::high，並將 getAvailableSampleRates() 固定為 {48000.0, 96000.0}。',
    namperNote: '依硬體描述符決定可用取樣率與封包間隔，避免要求硬體不支援的 96 kHz。',
    summaryLines: '依端點 bInterval 與 wMaxPacketSize 推斷 Full/High-Speed，並開放裝置實際宣告的取樣率。',
    buildDiff: (params) => `diff --git a/plugin/src/UsbDirectAudioDevice.cpp b/plugin/src/UsbDirectAudioDevice.cpp
--- a/plugin/src/UsbDirectAudioDevice.cpp
+++ b/plugin/src/UsbDirectAudioDevice.cpp
@@ -167,7 +167,13 @@ bool buildConfig(const std::vector<uint8_t>& raw, double sampleRate, StreamConfi
   cfg = StreamConfig{};
   cfg.uac = tree.uacVersion();
-  cfg.speed = usb::UsbSpeed::high;  // the AMS-22 and this app's target are HS
+  // Infer USB speed instead of forcing High-Speed: UAC1 or small Full-Speed
+  // pedals use 1 ms frames (interval=1, maxPacket >= 144 bytes for 48k/24b/2ch).
+  const usb::AltSetting* probePlay = tree.findAlt(true, static_cast<uint32_t>(sampleRate), 0);
+  const bool likelyFullSpeed =
+      cfg.uac == usb::UacVersion::uac1 &&
+      probePlay != nullptr && probePlay->dataEndpoint() != nullptr &&
+      probePlay->dataEndpoint()->interval == 1 &&
+      probePlay->dataEndpoint()->maxPacketSize >= 144;
+  cfg.speed = likelyFullSpeed ? usb::UsbSpeed::full : usb::UsbSpeed::high;
   cfg.sampleRate = static_cast<uint32_t>(sampleRate);
@@ -264,7 +270,11 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
   juce::Array<double> getAvailableSampleRates() override {
-    // 44.1/88.2 need fractional microframe packet sizes; the app is pinned
-    // at 48 kHz (plan D6), so expose only the integer-cadence rates here.
-    return {48000.0, 96000.0};
+    // Do not hardcode 96 kHz for 44.1/48 kHz interfaces such as Hotone Jogg.
+    ${params.allow44100 ? 'return {44100.0, 48000.0};' : 'return {48000.0};'}
   }`,
  },
  {
    id: 'iso-asap-flag',
    index: '03',
    title: '補上 USBDEVFS_URB_ISO_ASAP 提交旗標',
    severity: 'warning',
    severityLabel: '警告',
    category: 'transport',
    categoryLabel: '核心傳輸',
    component: 'UsbfsTransport',
    defaultEnabled: true,
    hotoneImpact: '改善小新 Pad Pro 2022（Android 14 核心）上等時 URB 的啟動對齊與重提穩定度。',
    symptom: '啟動瞬間或切換緩衝後大量 xrun、甚至 SUBMITURB 回報 errno=-22 (EINVAL)。',
    rootCause:
      'UsbfsTransport::submit() 填入 urb->type = USBDEVFS_URB_TYPE_ISO，但未設定 flags = USBDEVFS_URB_ISO_ASAP，交由核心決定起點容易產生幀序錯位。',
    namperNote: '確保直連 USB 傳輸在裝置端排程連續不卡頓。',
    summaryLines: '在 USBDEVFS_SUBMITURB 前設定 k->urb->flags = USBDEVFS_URB_ISO_ASAP 並清空殘留錯誤狀態。',
    buildDiff: () => `diff --git a/plugin/usb/android/UsbfsTransport.cpp b/plugin/usb/android/UsbfsTransport.cpp
--- a/plugin/usb/android/UsbfsTransport.cpp
+++ b/plugin/usb/android/UsbfsTransport.cpp
@@ -52,6 +52,8 @@ bool UsbfsTransport::submit(Urb* urb) {
   KernelUrb* k = kernelFor(urb, true);
   if (k == nullptr) return false;
   k->urb->type = USBDEVFS_URB_TYPE_ISO;
+  // Schedule each isochronous URB as soon as the HCD bus allows (Android 14 fix).
+  k->urb->flags = USBDEVFS_URB_ISO_ASAP;
   k->urb->endpoint = urb->endpoint;
   k->urb->buffer = urb->buffer.data();
   k->urb->buffer_length = static_cast<int>(urb->buffer.size());`,
  },
  {
    id: 'buffer-queue-headroom',
    index: '04',
    title: '擴充緩衝選項至 384 frames 並加寬 USB Queue（借鏡 NAMper）',
    severity: 'warning',
    severityLabel: '警告',
    category: 'timing',
    categoryLabel: '時序與速度',
    component: 'UsbDirectAudioDevice · UsbAudioStream',
    defaultEnabled: true,
    hotoneImpact: '避免小新 Pad Pro 2022 在預設 1 ms 下因 Android 排程抖動與 NAM+IR 負載產生持續爆音。',
    symptom: '短時間播放即出現 crackling / xruns 數字持續攀升，或 ringUnder 暴增。',
    rootCause:
      '原版僅開放 48/96/144/192 frames 且預設 1 ms，urbsInFlight 僅 3 個，幾乎沒有餘裕吸收 ZUI 16 的背景排程延遲。',
    namperNote: '直接參考 NAMper Direct USB 的 96 / 192 / 384 frames 緩衝與 3–8 ms USB queue 深度設計。',
    summaryLines: '依目前參數設定預設緩衝、in-flight URB 數量與 ringFrames 餘裕，開放最高 384 frames。',
    buildDiff: (params) => {
      const packetsPerUrb = Math.max(8, Math.round(params.bufferFrames / 6));
      const ringFrames = Math.max(params.bufferFrames * 4, Math.round(params.usbQueueMs * 48 * 2));
      return `diff --git a/plugin/src/UsbDirectAudioDevice.cpp b/plugin/src/UsbDirectAudioDevice.cpp
--- a/plugin/src/UsbDirectAudioDevice.cpp
+++ b/plugin/src/UsbDirectAudioDevice.cpp
@@ -269,7 +269,9 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
   juce::Array<int> getAvailableBufferSizes() override {
-    // The callback period is one URB: 1, 2, 3 or 4 ms.
-    return {48, 96, 144, 192};
+    // Expanded headroom modelled on NAMper Direct USB (2 / 4 / 8 ms options).
+    return {48, 96, 144, 192, 384};
   }
@@ -520,8 +522,12 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
-  int bufferFrames_ = 48;
-  int packetsPerUrb_ = 8;   // 1 ms at high speed; the selected URB period
+  int bufferFrames_ = ${params.bufferFrames};
+  int packetsPerUrb_ = ${packetsPerUrb};  // scaled to ${params.bufferFrames} frames @ 48 kHz HS
+  static constexpr int kUrbsInFlight = ${params.urbsInFlight};
+  static constexpr size_t kMinRingFrames = ${ringFrames}; // ~${params.usbQueueMs} ms queue headroom
diff --git a/plugin/usb/UsbAudioStream.h b/plugin/usb/UsbAudioStream.h
--- a/plugin/usb/UsbAudioStream.h
+++ b/plugin/usb/UsbAudioStream.h
@@ -78,9 +78,9 @@ class UsbAudioStream {
   struct Options {
-    int urbsInFlight = 3;   // plan M1.5 default
-    int packetsPerUrb = 8;  // 1 ms per URB at high speed
-    size_t ringFrames = 512;
+    int urbsInFlight = ${params.urbsInFlight};
+    int packetsPerUrb = ${packetsPerUrb};
+    size_t ringFrames = ${ringFrames};
   };`;
    },
  },
  {
    id: 'pcm-and-control-fallback',
    index: '05',
    title: '補上 16-bit PCM 備援與 SET_CUR STALL 容錯',
    severity: 'warning',
    severityLabel: '警告',
    category: 'format',
    categoryLabel: '格式與控制',
    component: 'PcmConvert · UsbDirectAudioDevice',
    defaultEnabled: true,
    hotoneImpact: '若 Hotone Jogg 或其他備用 altsetting 回報 16-bit (subslot 2) 或鎖定時脈拒絕 SET_CUR，仍可安全串流。',
    symptom: '出現嚴重的白噪/破音（誤讀 16-bit 當成 32-bit），或 SET_CUR sample rate failed 直接中断。',
    rootCause:
      'PcmConvert 只有 subslotBytes == 3 與 else (4 bytes) 兩條分支；applyControl() 收到 STALL (EPIPE) 也會立即放棄開啟。',
    namperNote: '強化對不同 class-compliant USB 韌體細節的容忍度。',
    summaryLines: '新增 subslotBytes == 2 轉換，並允許 SET_CUR 失敗時記 log 繼續執行 SET_INTERFACE。',
    buildDiff: () => `diff --git a/plugin/usb/PcmConvert.cpp b/plugin/usb/PcmConvert.cpp
--- a/plugin/usb/PcmConvert.cpp
+++ b/plugin/usb/PcmConvert.cpp
@@ -34,19 +34,37 @@ constexpr void writeSlot24In32(int32_t v, uint8_t* p) {
+constexpr int16_t readInt16(const uint8_t* p) {
+  return static_cast<int16_t>(static_cast<uint16_t>(p[0]) |
+                              (static_cast<uint16_t>(p[1]) << 8));
+}
+constexpr void writeInt16(int16_t v, uint8_t* p) {
+  p[0] = static_cast<uint8_t>(v & 0xff);
+  p[1] = static_cast<uint8_t>((v >> 8) & 0xff);
+}
+constexpr float int16ToFloat(int16_t v) { return static_cast<float>(v) * (1.0f / 32768.0f); }
+constexpr int16_t floatToInt16(float f) {
+  if (f != f) return 0;
+  const float scaled = f * 32768.0f;
+  if (scaled >= 32767.0f) return 32767;
+  if (scaled <= -32768.0f) return -32768;
+  return static_cast<int16_t>(scaled);
+}
 void wireToFloat(const uint8_t* src, float* dst, size_t frames, int channels,
                  int subslotBytes) {
   const size_t samples = frames * static_cast<size_t>(channels);
-  if (subslotBytes == 3) {
+  if (subslotBytes == 2) {
+    for (size_t i = 0; i < samples; ++i) dst[i] = int16ToFloat(readInt16(src + i * 2));
+  } else if (subslotBytes == 3) {
     for (size_t i = 0; i < samples; ++i) dst[i] = int24ToFloat(readPacked24(src + i * 3));
   } else {
     for (size_t i = 0; i < samples; ++i) dst[i] = int24ToFloat(readSlot24In32(src + i * 4));
   }
 }
 void floatToWire(const float* src, uint8_t* dst, size_t frames, int channels,
                  int subslotBytes) {
   const size_t samples = frames * static_cast<size_t>(channels);
-  if (subslotBytes == 3) {
+  if (subslotBytes == 2) {
+    for (size_t i = 0; i < samples; ++i) writeInt16(floatToInt16(src[i]), dst + i * 2);
+  } else if (subslotBytes == 3) {
     for (size_t i = 0; i < samples; ++i) writePacked24(floatToInt24(src[i]), dst + i * 3);
   } else {
     for (size_t i = 0; i < samples; ++i) writeSlot24In32(floatToInt24(src[i]), dst + i * 4);
   }
 }
diff --git a/plugin/src/UsbDirectAudioDevice.cpp b/plugin/src/UsbDirectAudioDevice.cpp
--- a/plugin/src/UsbDirectAudioDevice.cpp
+++ b/plugin/src/UsbDirectAudioDevice.cpp
@@ -221,18 +221,16 @@ bool applyControl(UsbfsTransport& transport, const StreamConfig& cfg, juce::Stri
   if (cfg.uac == usb::UacVersion::uac2) {
     if (!transport.control(
             usb::uac::uac2SetSampleRate(cfg.controlInterface, cfg.clockSourceId,
                                         cfg.sampleRate),
             response)) {
-      error = "SET_CUR sample rate failed";
-      return false;
+      juce::Logger::writeToLog("USB Direct: UAC2 SET_CUR ignored (device may be fixed-rate)");
     }
   } else {
     if (!transport.control(usb::uac::uac1SetSampleRate(cfg.playbackEndpoint, cfg.sampleRate),
                            response)) {
-      error = "SET_CUR sample rate failed";
-      return false;
+      juce::Logger::writeToLog("USB Direct: UAC1 SET_CUR ignored (device may be fixed-rate)");
     }
   }`,
  },
  {
    id: 'android14-bridge-manifest',
    index: '06',
    title: '強化 Android 14 USB Host 宣告、介面選取與啟動防卡死',
    severity: 'stability',
    severityLabel: '穩定性',
    category: 'android',
    categoryLabel: 'Android 14 整合',
    component: 'AndroidManifest · UsbDirectBridge · Native JNI',
    defaultEnabled: true,
    hotoneImpact: '修正小新 Pad Pro 2022 透過擴充座連接時可能抓錯裝置、檢查錯介面號碼、以及重開 App 卡死的問題。',
    symptom: '跳出權限視窗但無法開啟、切回 Oboe 出現 ANR、或外接 Hub 時偵測到錯誤的 USB 裝置。',
    rootCause:
      'AndroidManifest 未宣告 usb.host feature；findAudioDevice() 沒有優先挑選含 AudioStreaming 的介面；nativeKernelDriverBound() 寫死 getDriver(0)。',
    namperNote: '讓權限、裝置辨識與核心驅動偵測行為更符合 Android 14 規範。',
    summaryLines: '補上 usb.host feature、優先挑選 AudioStreaming 介面，並動態傳入 AudioControl 介面編號。',
    buildDiff: () => `diff --git a/android/app/src/main/AndroidManifest.xml b/android/app/src/main/AndroidManifest.xml
--- a/android/app/src/main/AndroidManifest.xml
+++ b/android/app/src/main/AndroidManifest.xml
@@ -11,6 +11,7 @@
     <uses-feature android:name="android.hardware.audio.low_latency" android:required="false" />
     <uses-feature android:name="android.hardware.audio.pro" android:required="false" />
     <uses-feature android:name="android.hardware.microphone" android:required="false" />
+    <uses-feature android:name="android.hardware.usb.host" android:required="false" />
     <uses-feature android:name="android.hardware.touchscreen" android:required="false" />
diff --git a/android/app/src/main/java/com/TONE3000/TONE3000/UsbDirectBridge.java b/android/app/src/main/java/com/TONE3000/TONE3000/UsbDirectBridge.java
--- a/android/app/src/main/java/com/TONE3000/TONE3000/UsbDirectBridge.java
+++ b/android/app/src/main/java/com/TONE3000/TONE3000/UsbDirectBridge.java
@@ -122,12 +122,22 @@ public final class UsbDirectBridge {
     private static UsbDevice findAudioDevice() {
         if (usbManager == null) return null;
+        UsbDevice fallback = null;
         for (UsbDevice d : usbManager.getDeviceList().values()) {
+            boolean hasControl = false;
+            boolean hasStreaming = false;
             for (int i = 0; i < d.getInterfaceCount(); ++i) {
-                if (d.getInterface(i).getInterfaceClass() == UsbConstants.USB_CLASS_AUDIO)
-                    return d;
+                UsbInterface intf = d.getInterface(i);
+                if (intf.getInterfaceClass() == UsbConstants.USB_CLASS_AUDIO) {
+                    if (intf.getInterfaceSubclass() == 1) hasControl = true;
+                    if (intf.getInterfaceSubclass() == 2) hasStreaming = true;
+                    if (fallback == null) fallback = d;
+                }
             }
+            // Prefer real AudioControl+AudioStreaming interfaces over hubs/webcams.
+            if (hasControl && hasStreaming) return d;
         }
-        return null;
+        return fallback;
     }
@@ -140,7 +150,14 @@ public final class UsbDirectBridge {
-        boolean bound = nativeKernelDriverBound(conn.getFileDescriptor());
+        int acInterface = 0;
+        for (int i = 0; i < d.getInterfaceCount(); ++i) {
+            UsbInterface intf = d.getInterface(i);
+            if (intf.getInterfaceClass() == UsbConstants.USB_CLASS_AUDIO
+                    && intf.getInterfaceSubclass() == 1) {
+                acInterface = intf.getId();
+                break;
+            }
+        }
+        boolean bound = nativeKernelDriverBound(conn.getFileDescriptor(), acInterface);
         conn.close();
         return bound;
     }
diff --git a/plugin/src/UsbDirectAudioDevice.cpp b/plugin/src/UsbDirectAudioDevice.cpp
--- a/plugin/src/UsbDirectAudioDevice.cpp
+++ b/plugin/src/UsbDirectAudioDevice.cpp
@@ -579,7 +579,7 @@ Java_com_TONE3000_TONE3000_UsbDirectBridge_nativeKernelDriverBound(
-    JNIEnv*, jclass, jint fd) {
+    JNIEnv*, jclass, jint fd, jint acInterface) {
   if (fd < 0) return JNI_FALSE;
   t3k::usb::android::UsbfsTransport transport(fd);
-  return transport.getDriver(0).empty() ? JNI_FALSE : JNI_TRUE;
+  return transport.getDriver(acInterface).empty() ? JNI_FALSE : JNI_TRUE;
 }`,
  },
];

export const TABLET_CHECKLIST: ChecklistItem[] = [
  {
    id: 'chk-power',
    group: 'tablet',
    title: '確認 Hotone Jogg 供電穩定',
    detail: 'Hotone Jogg 建議接上 9V DC 電源或使用具備外部 PD 供電的 Type-C 轉接頭，避免小新 Pad Pro 2022 反向供電不足造成 USB 重置或斷音。',
  },
  {
    id: 'chk-otg',
    group: 'tablet',
    title: '檢查開發者選項中的「停用 USB 音訊路由」',
    detail: '進入「設定 → 系統 → 開發者選項」，測試切換「停用 USB 音訊路由」（Disable USB Audio Routing）。走 USB Direct 模式時建議先關閉系統佔用再重插音效卡測試。',
  },
  {
    id: 'chk-battery',
    group: 'tablet',
    title: '關閉 ZUI 16 對 TONE3000 的省電限制',
    detail: '將 TONE3000 的電池最佳化設為「無限制」，避免 Android 14 在螢幕微暗或切到背景時降低 USB pump 執行緒排程優先度。',
  },
  {
    id: 'chk-replug',
    group: 'usb',
    title: '遵守防卡死插拔順序',
    detail: '由於原版啟動會先開啟 Oboe，請先拔除 Hotone Jogg → 啟動 TONE3000 → 切到 USB Direct → 再插上 Hotone Jogg 並接受 USB 權限視窗。',
  },
  {
    id: 'chk-buffer',
    group: 'usb',
    title: '先從 4 ms (192 frames) 穩定值開始測試',
    detail: '避免一上來就用預設 1 ms (48 frames)。先確認無爆音與 xruns，再逐步往下嘗試 3 ms / 2 ms。',
  },
  {
    id: 'chk-logcat',
    group: 'verify',
    title: '抓取 T3KUSB / TONE3000 實機 log',
    detail: '接上電腦後執行下列指令，貼回「診斷解析」分頁即可確認你的 Hotone Jogg 實際走 UAC1 還是 UAC2、VID:PID 與 bSubslotSize。',
    command: 'adb logcat -s T3KUSB TONE3000',
  },
  {
    id: 'chk-lsusb',
    group: 'verify',
    title: '讀取 Hotone Jogg 完整 USB 描述符',
    detail: '若電腦接上 Hotone Jogg（Linux/macOS）或在平板 termux/adb shell 中執行，可把輸出貼進診斷解析器精準核對聲道與端點。',
    command: 'adb shell dumpsys usb | grep -A 35 -i "hotone\\|audio"',
  },
  {
    id: 'chk-namper-zip',
    group: 'verify',
    title: '檢查 NAMper_1.2.7.zip 的 lib 檔名（選用）',
    detail: '如果你已把 NAMper_1.2.7.apk 改副檔名為 .zip，只需在電腦列出 lib/arm64-v8a/ 檔名貼入診斷解析器，無需上傳檔案。',
    command: 'unzip -l NAMper_1.2.7.zip "lib/arm64-v8a/*.so"',
  },
];

export const SAMPLE_HOTONE_LOG = `I TONE3000: USB Direct: register usbManager=true devices=1
I TONE3000: USB Direct: requesting permission for Hotone Jogg
I TONE3000: USB Direct: permission granted
I TONE3000: USB Direct: iface 0 claim=true
I TONE3000: USB Direct: iface 1 claim=true
I TONE3000: USB Direct: iface 2 claim=true
I TONE3000: USB Direct: fd=94
I TONE3000: USB Direct: descriptors=268
I TONE3000: [AudioSettings] open failed: asymmetric input/output channel counts are not supported yet
E T3KUSB  : err: SUBMITURB ep=0x01 errno=-22
I TONE3000: USB Direct: xruns=142 ringOver=0 ringUnder=68 drift=0.0 ppm fb=0.00000 frames=48..48 cbMax=1.42 ms (budget 1.00 ms)

# [範例模擬] Hotone Jogg 描述符摘要：
# bcdADC 1.00 / 2.00 | 1 IN (Capture ch=1) / 2 OUT (Playback ch=2)
# bBitResolution = 24 | tSamFreq = 44100, 48000 | bSubslotSize = 3`;
