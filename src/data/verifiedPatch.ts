// Auto-generated from public/tone3000-hotone-jogg-usb-direct.patch (Patch v4.13)
export const VERIFIED_HOTONE_PATCH = `diff --git a/android/app/src/main/AndroidManifest.xml b/android/app/src/main/AndroidManifest.xml
index 73f425f..49f0332 100644
--- a/android/app/src/main/AndroidManifest.xml
+++ b/android/app/src/main/AndroidManifest.xml
@@ -13,6 +13,7 @@
     <uses-feature android:name="android.hardware.audio.low_latency" android:required="false" />
     <uses-feature android:name="android.hardware.audio.pro" android:required="false" />
     <uses-feature android:name="android.hardware.microphone" android:required="false" />
+    <uses-feature android:name="android.hardware.usb.host" android:required="false" />
     <uses-feature android:name="android.hardware.touchscreen" android:required="false" />
 
     <!-- mipmap-*/ic_launcher(_round).png are plugin/icon/icon.png (same
diff --git a/android/app/src/main/java/com/TONE3000/TONE3000/MainActivity.java b/android/app/src/main/java/com/TONE3000/TONE3000/MainActivity.java
index e9fc93a..0f72692 100644
--- a/android/app/src/main/java/com/TONE3000/TONE3000/MainActivity.java
+++ b/android/app/src/main/java/com/TONE3000/TONE3000/MainActivity.java
@@ -5,9 +5,16 @@ import android.content.Intent;
 import android.content.SharedPreferences;
 import android.content.pm.ApplicationInfo;
 import android.content.pm.PackageManager;
+import android.graphics.Color;
+import android.graphics.drawable.ColorDrawable;
 import android.os.Build;
 import android.os.Bundle;
 import android.util.Log;
+import android.view.View;
+import android.view.Window;
+import android.view.WindowInsets;
+import android.view.WindowInsetsController;
+import android.view.WindowManager;
 
 import java.io.File;
 import java.io.IOException;
@@ -80,6 +87,86 @@ public class MainActivity extends JuceActivity
         UsbDirectBridge.ensurePermission (this);
 
         requestNotificationsOnce();
+        scheduleImmersiveBars();
+    }
+
+    @Override
+    protected void onResume()
+    {
+        super.onResume();
+        scheduleImmersiveBars();
+    }
+
+    @Override
+    public void onWindowFocusChanged (boolean hasFocus)
+    {
+        super.onWindowFocusChanged (hasFocus);
+
+        if (hasFocus)
+            scheduleImmersiveBars();
+    }
+
+    // Deferred and guarded: JUCE 9's JuceActivity already runs initEdgeToEdge()
+    // and cutout mode, so we only ask the attached decor view to hide the
+    // transient system bars once layout is ready.
+    @SuppressWarnings ("deprecation")
+    private void scheduleImmersiveBars()
+    {
+        final Window window = getWindow();
+        if (window == null)
+            return;
+
+        final View decor = window.getDecorView();
+        if (decor == null)
+            return;
+
+        decor.post (() ->
+        {
+            try
+            {
+                if (isFinishing() || isDestroyed())
+                    return;
+
+                // Keep the screen awake while the app is open on stage/practice.
+                window.addFlags (WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
+
+                // Keep underlying window surfaces pure black so a 1 px rounding gap
+                // or nav divider never flashes white (e.g. Razer Edge 2400x1080).
+                window.setBackgroundDrawable (new ColorDrawable (Color.BLACK));
+                decor.setBackgroundColor (Color.BLACK);
+                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P)
+                    window.setNavigationBarDividerColor (Color.BLACK);
+                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && Build.VERSION.SDK_INT < 35)
+                {
+                    window.setNavigationBarColor (Color.BLACK);
+                    window.setStatusBarColor (Color.BLACK);
+                }
+
+                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R)
+                {
+                    WindowInsetsController controller = decor.getWindowInsetsController();
+                    if (controller != null)
+                    {
+                        controller.hide (WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
+                        controller.setSystemBarsBehavior (WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
+                    }
+                }
+                else
+                {
+                    decor.setSystemUiVisibility (
+                        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
+                        | View.SYSTEM_UI_FLAG_FULLSCREEN
+                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
+                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
+                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
+                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
+                }
+            }
+            catch (Throwable t)
+            {
+                Log.w ("TONE3000", "Immersive bars unavailable", t);
+            }
+        });
     }
 
     @Override
diff --git a/android/app/src/main/java/com/TONE3000/TONE3000/UsbDirectBridge.java b/android/app/src/main/java/com/TONE3000/TONE3000/UsbDirectBridge.java
index 77a293b..d03fa49 100644
--- a/android/app/src/main/java/com/TONE3000/TONE3000/UsbDirectBridge.java
+++ b/android/app/src/main/java/com/TONE3000/TONE3000/UsbDirectBridge.java
@@ -134,13 +134,22 @@ public final class UsbDirectBridge {
 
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
+            // Prefer interfaces exposing both AudioControl and AudioStreaming.
+            if (hasControl && hasStreaming) return d;
         }
-        return null;
+        return fallback;
     }
 
     /**
@@ -157,7 +166,16 @@ public final class UsbDirectBridge {
         if (d == null || usbManager == null || !usbManager.hasPermission(d)) return false;
         UsbDeviceConnection conn = usbManager.openDevice(d);
         if (conn == null) return false;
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
@@ -192,5 +210,5 @@ public final class UsbDirectBridge {
     private static native boolean nativeQuirkIgnoresInterface(int vid, int pid, int iface);
 
     /** USBDEVFS_GETDRIVER on interface 0 (plugin/usb/android/UsbfsTransport). */
-    private static native boolean nativeKernelDriverBound(int fd);
+    private static native boolean nativeKernelDriverBound(int fd, int acInterface);
 }
diff --git a/plugin/include/UsbDirectAudioDevice.h b/plugin/include/UsbDirectAudioDevice.h
index 635002f..01b065c 100644
--- a/plugin/include/UsbDirectAudioDevice.h
+++ b/plugin/include/UsbDirectAudioDevice.h
@@ -22,6 +22,8 @@ class AudioDeviceDiagnostics {
   virtual ~AudioDeviceDiagnostics() = default;
   // Measured clock drift in ppm, or 0 when the backend does not estimate it.
   virtual double getDriftPpm() const = 0;
+  // Compact live diagnostic summary for single-USB-C tablets without adb.
+  virtual juce::String getDiagnosticLine() const { return {}; }
 };
 
 // True when snd-usb-audio is still bound to the AudioControl interface (a
diff --git a/plugin/src/StandaloneAudioSettings.cpp b/plugin/src/StandaloneAudioSettings.cpp
index 3303d27..cc6d4fd 100644
--- a/plugin/src/StandaloneAudioSettings.cpp
+++ b/plugin/src/StandaloneAudioSettings.cpp
@@ -39,6 +39,11 @@ constexpr int kMaxActiveInputChannels = 2;
 // to JUCE's own "audioSetup" / "shouldMuteInput" values).
 constexpr auto kRememberedSetupsKey = "t3kDeviceSetups";
 constexpr auto kPoliciesAppliedKey = "t3kAudioPoliciesApplied";
+#if JUCE_ANDROID
+constexpr auto kLastDeviceTypeKey = "t3kLastDeviceType";
+constexpr auto kLastInputDeviceKey = "t3kLastInputDevice";
+constexpr auto kLastOutputDeviceKey = "t3kLastOutputDevice";
+#endif
 
 juce::StandalonePluginHolder* holder() {
 #if JucePlugin_Build_Standalone && !JUCE_USE_CUSTOM_PLUGIN_STANDALONE_APP
@@ -154,6 +159,54 @@ StandaloneAudioSettings::StandaloneAudioSettings(TONE3000Processor& p,
                                     ? dm->getCurrentAudioDevice()->getName()
                                     : juce::String("none")));
       applyRememberedOrPreferredSetup();
+    } else if (auto* h = holder(); h != nullptr && h->settings != nullptr) {
+      // Restore the user's last Android driver ("USB Direct" / "Oboe") and
+      // input/output device names. JUCE loads audioSetup before "USB Direct"
+      // is registered, so without this Android always fell back to Oboe.
+      auto* p = h->settings.get();
+      const auto savedType = p->getValue(kLastDeviceTypeKey).trim();
+      const auto savedIn = p->getValue(kLastInputDeviceKey);
+      const auto savedOut = p->getValue(kLastOutputDeviceKey);
+
+      auto hasDevices = [&](const juce::String& typeName) {
+        for (auto* type : dm->getAvailableDeviceTypes()) {
+          if (type->getTypeName() == typeName) {
+            type->scanForDevices();
+            return !type->getDeviceNames(false).isEmpty() ||
+                   !type->getDeviceNames(true).isEmpty();
+          }
+        }
+        return false;
+      };
+
+      if (savedType.isNotEmpty() && savedType != dm->getCurrentAudioDeviceType() &&
+          hasDevices(savedType)) {
+        dm->setCurrentAudioDeviceType(savedType, true);
+      }
+
+      if (savedType.isEmpty() || savedType == dm->getCurrentAudioDeviceType()) {
+        if (auto* currentType = dm->getCurrentDeviceTypeObject()) {
+          currentType->scanForDevices();
+          auto setup = dm->getAudioDeviceSetup();
+          bool changed = false;
+          if (savedIn.isNotEmpty() && currentType->getDeviceNames(true).contains(savedIn) &&
+              setup.inputDeviceName != savedIn) {
+            setup.inputDeviceName = savedIn;
+            changed = true;
+          }
+          if (savedOut.isNotEmpty() && currentType->getDeviceNames(false).contains(savedOut) &&
+              setup.outputDeviceName != savedOut) {
+            setup.outputDeviceName = savedOut;
+            changed = true;
+          }
+          if (changed) {
+            setup.sampleRate = 0;
+            setup.bufferSize = 0;
+            dm->setAudioDeviceSetup(setup, true);
+          }
+        }
+        applyRememberedOrPreferredSetup();
+      }
     }
   }
 #endif
@@ -194,8 +247,11 @@ void StandaloneAudioSettings::changeListenerCallback(juce::ChangeBroadcaster*) {
           juce::String(device->getInputLatencyInSamples()) + " / out " +
           juce::String(device->getOutputLatencyInSamples()) + " samples, xruns " +
           juce::String(device->getXRunCount());
-      if (auto* diag = dynamic_cast<t3k::AudioDeviceDiagnostics*>(device))
+      if (auto* diag = dynamic_cast<t3k::AudioDeviceDiagnostics*>(device)) {
         line << ", drift " << juce::String(diag->getDriftPpm(), 1) << " ppm";
+        const auto dbg = diag->getDiagnosticLine();
+        if (dbg.isNotEmpty()) line << " | " << dbg;
+      }
       juce::Logger::writeToLog(line);
     }
   }
@@ -311,14 +367,17 @@ juce::var StandaloneAudioSettings::getState() {
   obj->setProperty("xrunCount", device != nullptr ? device->getXRunCount() : 0);
   double driftPpm = 0.0;
   bool hasDrift = false;
+  juce::String usbDebug;
 #if JUCE_ANDROID
   if (auto* diag = dynamic_cast<t3k::AudioDeviceDiagnostics*>(device)) {
     driftPpm = diag->getDriftPpm();
     hasDrift = true;
+    usbDebug = diag->getDiagnosticLine();
   }
 #endif
   obj->setProperty("driftPpm", driftPpm);
   obj->setProperty("hasDrift", hasDrift);
+  obj->setProperty("usbDebug", usbDebug);
 
   obj->setProperty("hasControlPanel", device != nullptr && device->hasControlPanel());
   obj->setProperty("hearYourself",
@@ -1068,6 +1127,22 @@ bool StandaloneAudioSettings::computeFeedbackRisk() const {
 juce::var StandaloneAudioSettings::finishApply(const juce::String& error) {
   if (error.isEmpty()) {
     rememberCurrentSetup();
+#if JUCE_ANDROID
+    // Persist driver + device names eagerly so Android killing the process
+    // never drops the user's audio interface selection.
+    if (auto* dm = deviceManager()) {
+      if (auto* h = holder(); h != nullptr && h->settings != nullptr) {
+        auto* p = h->settings.get();
+        const auto setup = dm->getAudioDeviceSetup();
+        p->setValue(kLastDeviceTypeKey, dm->getCurrentAudioDeviceType());
+        p->setValue(kLastInputDeviceKey, setup.inputDeviceName);
+        p->setValue(kLastOutputDeviceKey, setup.outputDeviceName);
+        if (auto* pf = dynamic_cast<juce::PropertiesFile*>(p))
+          pf->saveIfNeeded();
+        h->saveAudioDeviceState();
+      }
+    }
+#endif
     applyMonitoringPolicy();
   } else {
     // Failures are rare and were the hardest thing to diagnose remotely;
diff --git a/plugin/src/UsbDirectAudioDevice.cpp b/plugin/src/UsbDirectAudioDevice.cpp
index d433733..f8e3116 100644
--- a/plugin/src/UsbDirectAudioDevice.cpp
+++ b/plugin/src/UsbDirectAudioDevice.cpp
@@ -167,7 +167,13 @@ bool buildConfig(const std::vector<uint8_t>& raw, double sampleRate, StreamConfi
   }
   cfg = StreamConfig{};
   cfg.uac = tree.uacVersion();
-  cfg.speed = usb::UsbSpeed::high;  // the AMS-22 and this app's target are HS
+  const usb::AltSetting* probePlay = tree.findAlt(true, static_cast<uint32_t>(sampleRate), 0);
+  const bool likelyFullSpeed =
+      cfg.uac == usb::UacVersion::uac1 &&
+      probePlay != nullptr && probePlay->dataEndpoint() != nullptr &&
+      probePlay->dataEndpoint()->interval == 1 &&
+      probePlay->dataEndpoint()->maxPacketSize >= 144;
+  cfg.speed = likelyFullSpeed ? usb::UsbSpeed::full : usb::UsbSpeed::high;
   cfg.sampleRate = static_cast<uint32_t>(sampleRate);
   cfg.channels = 0;  // decided from the selected altsetting below
   cfg.bitResolution = 24;
@@ -197,19 +203,38 @@ bool buildConfig(const std::vector<uint8_t>& raw, double sampleRate, StreamConfi
   const uint8_t playChannels = play->format.channels > 0 ? play->format.channels : 2;
   const uint8_t capChannels =
       cap->format.channels > 0 ? cap->format.channels : playChannels;
-  if (playChannels != capChannels) {
-    error = "asymmetric input/output channel counts are not supported yet";
-    return false;
-  }
-  cfg.channels = playChannels;
+  // Support asymmetric channel counts (e.g. Hotone Jogg 1 IN / 2 OUT).
+  cfg.channels = std::max(playChannels, capChannels);
+  cfg.playbackChannels = playChannels;
+  cfg.captureChannels = capChannels;
+  auto effectiveMaxPacket = [](uint16_t raw) -> uint16_t {
+    const uint16_t base = static_cast<uint16_t>(raw & 0x07FFu);
+    const uint16_t mult = static_cast<uint16_t>(1u + ((raw >> 11) & 0x03u));
+    return static_cast<uint16_t>(base * mult);
+  };
   cfg.playbackEndpoint = play->dataEndpoint()->address;
+  cfg.playbackMaxPacketSize = effectiveMaxPacket(play->dataEndpoint()->maxPacketSize);
   cfg.playbackInterface = play->interfaceNumber;
   cfg.playbackAltsetting = play->altSetting;
   cfg.playbackSynchronous = play->dataEndpoint()->isSynchronous();
-  if (const auto* fb = play->feedbackEndpoint()) cfg.feedbackEndpoint = fb->address;
+  if (const auto* fb = play->feedbackEndpoint()) {
+    cfg.feedbackEndpoint = fb->address;
+    if (fb->maxPacketSize == 3) {
+      cfg.feedback16_16 = false;
+      cfg.feedbackBytes = 3;
+    } else if (fb->maxPacketSize >= 4) {
+      cfg.feedback16_16 = cfg.uac == usb::UacVersion::uac2;
+      cfg.feedbackBytes = cfg.feedback16_16 ? 4 : 3;
+    }
+  }
   if (play->format.subslotBytes != 0) cfg.subslotBytes = play->format.subslotBytes;
   if (play->format.bitResolution != 0) cfg.bitResolution = play->format.bitResolution;
+  cfg.playbackSubslotBytes = play->format.subslotBytes != 0 ? play->format.subslotBytes : cfg.subslotBytes;
+  cfg.captureSubslotBytes = cap->format.subslotBytes != 0 ? cap->format.subslotBytes : cfg.subslotBytes;
+  cfg.playbackBitResolution = play->format.bitResolution != 0 ? play->format.bitResolution : cfg.bitResolution;
+  cfg.captureBitResolution = cap->format.bitResolution != 0 ? cap->format.bitResolution : cfg.bitResolution;
   cfg.captureEndpoint = cap->dataEndpoint()->address;
+  cfg.captureMaxPacketSize = effectiveMaxPacket(cap->dataEndpoint()->maxPacketSize);
   cfg.captureInterface = cap->interfaceNumber;
   cfg.captureAltsetting = cap->altSetting;
   if (const usb::Entity* clock = tree.rateClockSource()) cfg.clockSourceId = clock->id;
@@ -225,14 +250,12 @@ bool applyControl(UsbfsTransport& transport, const StreamConfig& cfg, juce::Stri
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
   }
   if (!transport.setInterface(cfg.playbackInterface, cfg.playbackAltsetting)) {
@@ -262,36 +285,46 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
     return stream_ != nullptr ? stream_->captureStats().driftPpm : 0.0;
   }
 
+  juce::String getDiagnosticLine() const override {
+    return buildDiagLine();
+  }
+
   juce::StringArray getOutputChannelNames() override {
     juce::StringArray names;
-    for (int i = 0; i < wireChannels_; ++i) names.add("Output " + juce::String(i + 1));
+    const int count = wireOutChannels_ > 0 ? wireOutChannels_ : wireChannels_;
+    for (int i = 0; i < count; ++i) names.add("Output " + juce::String(i + 1));
     return names;
   }
   juce::StringArray getInputChannelNames() override {
     juce::StringArray names;
-    for (int i = 0; i < wireChannels_; ++i) names.add("Input " + juce::String(i + 1));
+    const int count = wireInChannels_ > 0 ? wireInChannels_ : wireChannels_;
+    for (int i = 0; i < count; ++i) names.add("Input " + juce::String(i + 1));
     return names;
   }
 
   juce::Array<double> getAvailableSampleRates() override {
-    // 44.1/88.2 need fractional microframe packet sizes; the app is pinned
-    // at 48 kHz (plan D6), so expose only the integer-cadence rates here.
-    return {48000.0, 96000.0};
+    // Include 44.1 kHz for 44.1/48 kHz pedals such as Hotone Jogg.
+    return {44100.0, 48000.0, 96000.0};
   }
 
   juce::Array<int> getAvailableBufferSizes() override {
-    // The callback period is one URB: 1, 2, 3 or 4 ms. At high speed a packet
-    // carries sampleRate/8000 frames, so 8/16/24/32 packets give 48/96/144/192
-    // frames at 48 kHz (96/192/288/384 at 96 kHz). Longer periods relax the
-    // DSP deadline and add exactly that much latency.
+    const int divisor = config_.speed == usb::UsbSpeed::full ? 1000 : 8000;
     const int framesPerPacket =
-        juce::jmax(1, static_cast<int>(config_.sampleRate) / 8000);
+        juce::jmax(1, static_cast<int>(config_.sampleRate) / divisor);
     juce::Array<int> sizes;
-    for (int packets : {8, 16, 24, 32}) sizes.add(packets * framesPerPacket);
+    if (config_.speed == usb::UsbSpeed::full) {
+      for (int packets : {2, 3, 4, 8}) sizes.add(packets * framesPerPacket);
+    } else {
+      for (int packets : {8, 16, 24, 32, 64}) sizes.add(packets * framesPerPacket);
+    }
     return sizes;
   }
 
-  int getDefaultBufferSize() override { return getAvailableBufferSizes()[0]; }
+  int getDefaultBufferSize() override {
+    const auto sizes = getAvailableBufferSizes();
+    // Default to ~4 ms headroom (192 frames @ 48 kHz) rather than 1 ms.
+    return sizes.size() >= 4 ? sizes[3] : sizes[0];
+  }
 
   juce::String open(const juce::BigInteger& inputChannels,
                     const juce::BigInteger& outputChannels, double sampleRate,
@@ -345,21 +378,24 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
       return lastError_;
     }
 
-    wireChannels_ = juce::jmax(1, static_cast<int>(config_.channels));
-    inputMap_ = channelsFromMask(inputChannels);
-    outputMap_ = channelsFromMask(outputChannels);
-    const int framesPerPacket = config_.nominalFramesPerPacket(config_.speed);
-    // Buffer size = one URB. Snap the request to the supported periods
-    // (8/16/24/32 packets = 1/2/3/4 ms at high speed); 0 means the 1 ms
-    // default. A remembered generic value like 128 lands on 2 ms rather than
-    // a packet count the UI cannot express.
+    wireInChannels_ = juce::jmax(1, static_cast<int>(config_.effectiveCaptureChannels()));
+    wireOutChannels_ = juce::jmax(1, static_cast<int>(config_.effectivePlaybackChannels()));
+    wireChannels_ = juce::jmax(wireInChannels_, wireOutChannels_);
+    inputMap_ = channelsFromMask(inputChannels, wireInChannels_);
+    outputMap_ = channelsFromMask(outputChannels, wireOutChannels_);
+    const int framesPerPacket = juce::jmax(1, config_.nominalFramesPerPacket(config_.speed));
+    const std::vector<int> allowedPackets =
+        config_.speed == usb::UsbSpeed::full
+            ? std::vector<int>{2, 3, 4, 8}
+            : std::vector<int>{8, 16, 24, 32, 64};
+    const int defaultPackets = config_.speed == usb::UsbSpeed::full ? 4 : 32;
     const int requestedPackets =
         bufferSizeSamples > 0
             ? (bufferSizeSamples + framesPerPacket / 2) / framesPerPacket
-            : 8;
-    packetsPerUrb_ = 8;
-    int bestDelta = std::abs(8 - requestedPackets);
-    for (int candidate : {16, 24, 32}) {
+            : defaultPackets;
+    packetsPerUrb_ = defaultPackets;
+    int bestDelta = std::abs(defaultPackets - requestedPackets);
+    for (int candidate : allowedPackets) {
       const int delta = std::abs(candidate - requestedPackets);
       if (delta < bestDelta) {
         bestDelta = delta;
@@ -368,18 +404,17 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
     }
     bufferFrames_ = packetsPerUrb_ * framesPerPacket;
     maxFrames_ = bufferFrames_ + 2;
-    inputBuffer_.setSize(wireChannels_, maxFrames_);
-    outputBuffer_.setSize(wireChannels_, maxFrames_);
+    inputBuffer_.setSize(wireInChannels_, maxFrames_);
+    outputBuffer_.setSize(wireOutChannels_, maxFrames_);
     inputBuffer_.clear();
     outputBuffer_.clear();
 
     UsbAudioStream::Options options;
     options.packetsPerUrb = packetsPerUrb_;
     options.urbsInFlight = kUrbsInFlight;
-    // 128 frames at 48 kHz is 2.7 ms, of which the pacer targets half. This
-    // was measured against 512 (8.9 ms RTL) and 96 (no further gain):
-    // results-m2-soak.txt / the M2.4 report.
-    options.ringFrames = static_cast<size_t>(std::max(128, 2 * bufferFrames_));
+    // Give Android 14 scheduling headroom (~4 ms+ ring floor, scaling with buffer).
+    ringFrames_ = static_cast<size_t>(std::max(384, 3 * bufferFrames_));
+    options.ringFrames = ringFrames_;
     options.nowNs = [] {
       return static_cast<uint64_t>(
           std::chrono::duration_cast<std::chrono::nanoseconds>(
@@ -399,11 +434,13 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
     baselineRingUnder_ = static_cast<int>(stream_->playbackStats().ringUnderruns);
     baselineRingOver_ = static_cast<int>(stream_->captureStats().ringOverruns);
     open_ = true;
+    exitReason_ = "ready";
     juce::Logger::writeToLog("USB Direct: open " + juce::String(sampleRate_, 0) +
                              " Hz, " + juce::String(bufferFrames_) + "-frame blocks, " +
                              juce::String(packetsPerUrb_) + "x" +
                              juce::String(kUrbsInFlight) + " URBs, ring " +
-                             juce::String(static_cast<int>(options.ringFrames)));
+                             juce::String(static_cast<int>(options.ringFrames)) + " | " +
+                             buildDiagLine());
     return {};
   }
 
@@ -491,12 +528,12 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
   }
 
  private:
-  std::vector<int> channelsFromMask(const juce::BigInteger& mask) const {
+  std::vector<int> channelsFromMask(const juce::BigInteger& mask, int maxChannels) const {
     std::vector<int> channels;
-    for (int i = 0; i < wireChannels_; ++i)
+    for (int i = 0; i < maxChannels; ++i)
       if (mask[i]) channels.push_back(i);
     if (channels.empty())
-      for (int i = 0; i < wireChannels_; ++i) channels.push_back(i);
+      for (int i = 0; i < maxChannels; ++i) channels.push_back(i);
     return channels;
   }
 
@@ -507,12 +544,61 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
   }
 
   int ringTargetFrames() const {
-    const size_t ring = stream_ != nullptr ? static_cast<size_t>(std::max(128, 2 * bufferFrames_))
-                                           : 128;
+    const size_t ring = ringFrames_ > 0 ? ringFrames_
+                                        : static_cast<size_t>(std::max(384, 3 * bufferFrames_));
     return static_cast<int>(ring / 2);
   }
 
+  juce::String buildDiagLine() const {
+    juce::String s;
+    s << (config_.uac == usb::UacVersion::uac2 ? "uac2" : "uac1")
+      << (config_.speed == usb::UsbSpeed::high ? " HS" : " FS")
+      << " " << static_cast<int>(config_.effectiveCaptureChannels())
+      << ">" << static_cast<int>(config_.effectivePlaybackChannels())
+      << " sub=" << static_cast<int>(config_.effectiveCaptureSubslot())
+      << "/" << static_cast<int>(config_.effectivePlaybackSubslot())
+      << " ep=" << juce::String::toHexString(config_.captureEndpoint)
+      << "/" << juce::String::toHexString(config_.playbackEndpoint)
+      << " fb=" << juce::String::toHexString(config_.feedbackEndpoint)
+      << " syn=" << (config_.playbackSynchronous ? 1 : 0)
+      << " pkt=" << static_cast<int>(config_.captureMaxPacketSize)
+      << "/" << static_cast<int>(config_.playbackMaxPacketSize);
+    if (transport_ != nullptr) {
+      s << " asap=" << (transport_->usingIsoAsap() ? 1 : 0)
+        << " rErr=" << transport_->lastReapErrno()
+        << " sErr=" << transport_->lastSubmitErrno()
+        << " cErr=" << transport_->lastControlErrno()
+        << " gone=" << (transport_->deviceGone() ? 1 : 0);
+    }
+    if (stream_ != nullptr) {
+      const auto& cs = stream_->captureStats();
+      const auto& ps = stream_->playbackStats();
+      const auto& fs = stream_->feedbackStats();
+      s << " urbs=" << juce::String(static_cast<juce::int64>(cs.urbsReaped))
+        << "/" << juce::String(static_cast<juce::int64>(ps.urbsReaped))
+        << "/" << juce::String(static_cast<juce::int64>(fs.urbsReaped))
+        << " st=" << cs.lastUrbStatus << "/" << ps.lastUrbStatus
+        << " q=" << juce::String(static_cast<juce::int64>(stream_->retryQueueSize()))
+        << " und=" << juce::String(static_cast<juce::int64>(ps.ringUnderruns))
+        << " ovr=" << juce::String(static_cast<juce::int64>(cs.ringOverruns))
+        << " run=" << (stream_->running() ? 1 : 0);
+      if (config_.feedbackEndpoint != 0 || fs.feedbackPackets > 0) {
+        s << " rawFb=0x" << juce::String::toHexString(static_cast<juce::int64>(fs.lastFeedbackRaw))
+          << "(" << juce::String(fs.feedbackValue, 3) << ")";
+      }
+    }
+    const juce::SpinLock::ScopedLockType lock(diagLock_);
+    if (exitReason_.isNotEmpty()) s << " state=" << exitReason_;
+    return s;
+  }
+
+  void setExitReason(const juce::String& reason) {
+    const juce::SpinLock::ScopedLockType lock(diagLock_);
+    exitReason_ = reason;
+  }
+
   void process(const float* in, float* out, int frames, int /*channels*/) override {
+    if (frames <= 0 || frames > maxFrames_) return;
     const int inChannels = static_cast<int>(inputMap_.size());
     const int outChannels = static_cast<int>(outputMap_.size());
     for (int ch = 0; ch < inChannels; ++ch) {
@@ -569,6 +655,7 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
     // helper and the kernel may deny it, so the pump runs at normal priority
     // and the ring/URB depth absorb scheduling jitter.
     auto lastLog = std::chrono::steady_clock::now();
+    setExitReason("running");
     resetCallbackWindow();
     while (!stopRequested_.load()) {
       bool progressed = false;
@@ -577,28 +664,28 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
         progressed = true;
       }
       if (!progressed) {
-        if (!stream_->pumpOnce(50) && !stream_->running()) break;
+        if (!stream_->pumpOnce(50) && !stream_->running()) {
+          setExitReason(transport_ != nullptr && transport_->deviceGone() ? "deviceGone"
+                                                                          : "streamStopped");
+          break;
+        }
       }
       const auto now = std::chrono::steady_clock::now();
-      if (now - lastLog > std::chrono::seconds(10)) {
+      if (now - lastLog > std::chrono::seconds(2)) {
         lastLog = now;
         juce::Logger::writeToLog(
             "USB Direct: xruns=" + juce::String(static_cast<int>(
                                        stream_->captureStats().xruns +
                                        stream_->playbackStats().xruns)) +
-            " ringOver=" + juce::String(static_cast<int>(
-                                 stream_->captureStats().ringOverruns)) +
-            " ringUnder=" + juce::String(static_cast<int>(
-                                  stream_->playbackStats().ringUnderruns)) +
             " drift=" + juce::String(stream_->captureStats().driftPpm, 1) + " ppm" +
-            " fb=" + juce::String(stream_->feedbackStats().feedbackValue, 5) +
             " frames=" + juce::String(callbackMaxFrames_ > 0 ? callbackMinFrames_ : 0) + ".." +
             juce::String(callbackMaxFrames_) +
-            " cbMax=" + juce::String(callbackMaxMs_, 2) + " ms (budget " +
-            juce::String(1000.0 * bufferFrames_ / sampleRate_, 2) + " ms)");
+            " cbMax=" + juce::String(callbackMaxMs_, 2) + " ms | " + buildDiagLine());
         resetCallbackWindow();
       }
     }
+    if (stopRequested_.load()) setExitReason("stopRequested");
+    juce::Logger::writeToLog("USB Direct: pumpLoop exit | " + buildDiagLine());
   }
 
   StreamConfig config_;
@@ -616,8 +703,11 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
   juce::AudioBuffer<float> inputBuffer_;
   juce::AudioBuffer<float> outputBuffer_;
   int wireChannels_ = kDefaultWireChannels;
-  int bufferFrames_ = 48;
+  int wireInChannels_ = kDefaultWireChannels;
+  int wireOutChannels_ = kDefaultWireChannels;
+  int bufferFrames_ = 192;
   int packetsPerUrb_ = 8;   // 1 ms at high speed; the selected URB period
+  size_t ringFrames_ = 576;
   int maxFrames_ = 50;
   double sampleRate_ = 48000.0;
   int fd_ = -1;
@@ -626,6 +716,8 @@ class UsbDirectAudioIODevice final : public juce::AudioIODevice,
   bool open_ = false;
   bool playing_ = false;
   juce::String lastError_;
+  mutable juce::SpinLock diagLock_;
+  juce::String exitReason_;
 };
 
 }  // namespace
@@ -683,10 +775,11 @@ Java_com_TONE3000_TONE3000_UsbDirectBridge_nativeQuirkIgnoresInterface(
 // settings guard uses this to refuse an Oboe open that would otherwise block
 // inside the audio HAL (ANR 2026-10-19) until the AMS-22 is replugged.
 extern "C" JNIEXPORT jboolean JNICALL
-Java_com_TONE3000_TONE3000_UsbDirectBridge_nativeKernelDriverBound(JNIEnv*, jclass, jint fd) {
+Java_com_TONE3000_TONE3000_UsbDirectBridge_nativeKernelDriverBound(JNIEnv*, jclass, jint fd,
+                                                                   jint acInterface) {
   if (fd < 0) return JNI_FALSE;
   t3k::usb::android::UsbfsTransport transport(fd);
-  return transport.getDriver(0).empty() ? JNI_FALSE : JNI_TRUE;
+  return transport.getDriver(acInterface >= 0 ? acInterface : 0).empty() ? JNI_FALSE : JNI_TRUE;
 }
 
 #endif  // JUCE_ANDROID
diff --git a/plugin/ui/NativeEditor.cpp b/plugin/ui/NativeEditor.cpp
index fd0d1ee..bf4713e 100644
--- a/plugin/ui/NativeEditor.cpp
+++ b/plugin/ui/NativeEditor.cpp
@@ -166,7 +166,12 @@ void NativeEditor::setExtraContentHeight(int total, int persistent) {
 
   // A taller box keeps the current scale until the (possibly async or
   // refused) host resize lands, or the grace period ends.
+#if !(JUCE_IOS || JUCE_ANDROID)
   shrinkAllowedAtMs_ = grew ? juce::Time::currentTimeMillis() + kShrinkGraceMs : 0;
+#else
+  juce::ignoreUnused(grew);
+  shrinkAllowedAtMs_ = 0;
+#endif
 #if JUCE_IOS || JUCE_ANDROID
   // The window is the screen; it cannot grow. The column gives up the
   // strip's height from its stretch, or the box shrinks to fit.
@@ -200,12 +205,22 @@ void NativeEditor::fitRoot() {
   } else {
     stopTimer();
   }
+  int rootW = design::kWidth;
+#if JUCE_IOS || JUCE_ANDROID
+  // On ultrawide phones (e.g. 19.3:9 / 20:9), widen the design box to fill
+  // the full screen width instead of leaving black side bars.
+  if (fit.stretch == 0 && fit.scale > 0.0 && getWidth() > 0 && getHeight() > 0) {
+    const int fullW = static_cast<int>(std::floor(getWidth() / fit.scale));
+    rootW = juce::jmax(design::kWidth, fullW);
+  }
+#endif
+  root_.setDesignWidth(rootW);
   root_.setStretch(fit.stretch);
   root_.setTransform(juce::AffineTransform::scale(static_cast<float>(fit.scale)));
   services_.zoom.set(fit.scale);
-  // Top-anchored, horizontally centred: the stretch fills the height, and a
-  // letterboxed box leaves its black at the sides and the bottom.
-  root_.setTopLeftPosition(juce::roundToInt((getWidth() - design::kWidth * fit.scale) / 2), 0);
+  // Top-anchored, horizontally centred: fills the full screen width on
+  // ultrawide mobile and preserves desktop letterboxing behaviour.
+  root_.setTopLeftPosition(juce::roundToInt((getWidth() - rootW * fit.scale) / 2), 0);
 }
 
 void NativeEditor::paint(juce::Graphics& g) { g.fillAll(juce::Colours::black); }
@@ -265,9 +280,13 @@ void NativeEditor::parentHierarchyChanged() {
   // constructor's design-size guess would stick. The displays aren't known
   // at construction time but are once we're parented; the window's own
   // bounds aren't reliable yet (they can still be a placeholder).
-  if (auto* display = juce::Desktop::getInstance().getDisplays().getPrimaryDisplay())
-    setSize(juce::roundToInt(display->userBounds.getWidth()),
-            juce::roundToInt(display->userBounds.getHeight()));
+  // Use logicalBounds (full display incl. cutout / hidden system bars) so
+  // the editor fills the screen edge-to-edge; fall back to userBounds if empty.
+  if (auto* display = juce::Desktop::getInstance().getDisplays().getPrimaryDisplay()) {
+    const auto bounds = display->logicalBounds.isEmpty() ? display->userBounds : display->logicalBounds;
+    if (!bounds.isEmpty())
+      setSize(juce::roundToInt(bounds.getWidth()), juce::roundToInt(bounds.getHeight()));
+  }
 #endif
 #if !(JUCE_IOS || JUCE_ANDROID)
   if (auto* window = dynamic_cast<juce::DocumentWindow*>(getTopLevelComponent())) {
diff --git a/plugin/ui/core/Design.h b/plugin/ui/core/Design.h
index 3a2736a..8f928ec 100644
--- a/plugin/ui/core/Design.h
+++ b/plugin/ui/core/Design.h
@@ -26,19 +26,6 @@ inline constexpr int kHeight = 578;
 // Chrome strips that grow the window instead of squishing the core.
 inline constexpr int kBannerHeight = 44;   // AppBanner.tsx
 inline constexpr int kHintHeight = 36;     // HintBar.tsx
-inline constexpr int kHeaderHeight = 64;   // PluginHeader.tsx
-inline constexpr int kPlateHeight = 108;   // Faceplate.tsx
-// The main screen's column between header and faceplate at kHeight (the
-// chain gallery's and block detail's room before any stretch).
-inline constexpr int kColumnHeight = kHeight - kHeaderHeight - kPlateHeight;
-
-// Editor window scale range: the width picks the scale, 1x to 2x.
-inline constexpr double kMaxScale = 2.0;
-// How far the column may stretch beyond kHeight (design px, at any scale):
-// one core height covers every landscape screen (an iPad's 4:3 asks for
-// about 90) while a dragged-out window still reads as the plugin.
-inline constexpr int kMaxStretch = kHeight;
-
 // Platform flags, known at compile time. kCoarsePointer is a touch
 // platform (no hover, ever); it fixes the hint copy and seeds
 // Services::pointer, which on a desktop build follows the input that
@@ -58,6 +45,19 @@ inline constexpr bool kCoarsePointer = true;
 inline constexpr bool kCoarsePointer = false;
 #endif
 
+inline constexpr int kHeaderHeight = kCoarsePointer ? 76 : 64;    // PluginHeader.tsx
+inline constexpr int kPlateHeight = kCoarsePointer ? 152 : 108;   // Faceplate.tsx (1.4x on touch)
+// The main screen's column between header and faceplate at kHeight (the
+// chain gallery's and block detail's room before any stretch).
+inline constexpr int kColumnHeight = kHeight - kHeaderHeight - kPlateHeight;
+
+// Editor window scale range: the width picks the scale, 1x to 2x.
+inline constexpr double kMaxScale = 2.0;
+// How far the column may stretch beyond kHeight (design px, at any scale):
+// one core height covers every landscape screen (an iPad's 4:3 asks for
+// about 90) while a dragged-out window still reads as the plugin.
+inline constexpr int kMaxStretch = kHeight;
+
 #if JUCE_MAC || JUCE_IOS
 inline constexpr bool kAppleModifierGlyphs = true;
 #else
diff --git a/plugin/ui/model/AudioDeviceState.cpp b/plugin/ui/model/AudioDeviceState.cpp
index 063a95f..4ef2649 100644
--- a/plugin/ui/model/AudioDeviceState.cpp
+++ b/plugin/ui/model/AudioDeviceState.cpp
@@ -31,6 +31,7 @@ AudioDeviceState AudioDeviceState::parse(const juce::var& v) {
   s.xrunCount = integer(v, "xrunCount");
   s.driftPpm = num(v, "driftPpm");
   s.hasDrift = boolean(v, "hasDrift");
+  s.usbDebug = str(v, "usbDebug");
   s.hasControlPanel = boolean(v, "hasControlPanel");
   s.hearYourself = boolean(v, "hearYourself", true);
   s.feedbackRisk = boolean(v, "feedbackRisk");
diff --git a/plugin/ui/model/AudioDeviceState.h b/plugin/ui/model/AudioDeviceState.h
index 229958e..5b69c6c 100644
--- a/plugin/ui/model/AudioDeviceState.h
+++ b/plugin/ui/model/AudioDeviceState.h
@@ -42,6 +42,7 @@ struct AudioDeviceState {
   int xrunCount = 0;
   double driftPpm = 0;
   bool hasDrift = false;
+  juce::String usbDebug;
   bool hasControlPanel = false;
   bool hearYourself = true;
   bool feedbackRisk = false;
diff --git a/plugin/ui/services/HintBus.h b/plugin/ui/services/HintBus.h
index fdaf3e7..537dbec 100644
--- a/plugin/ui/services/HintBus.h
+++ b/plugin/ui/services/HintBus.h
@@ -27,8 +27,15 @@ public:
   void pin(const juce::String& text);
   void unpin(const juce::String& text);
 
-  // Whether the hint bar shows at all (per-machine preference, on by default).
-  bool enabled() const { return prefs_.getBool(UiPrefs::kShowHints, true); }
+  // Whether the hint bar shows at all (per-machine preference; off by default
+  // on touch devices so the UI gets the extra 36 design px of height).
+  bool enabled() const {
+#if JUCE_ANDROID || JUCE_IOS
+    return prefs_.getBool(UiPrefs::kShowHints, false);
+#else
+    return prefs_.getBool(UiPrefs::kShowHints, true);
+#endif
+  }
   void setEnabled(bool enabled);
 
   void addListener(Listener* l) { listeners.add(l); }
diff --git a/plugin/ui/services/UiPrefs.h b/plugin/ui/services/UiPrefs.h
index fe122c6..307ecec 100644
--- a/plugin/ui/services/UiPrefs.h
+++ b/plugin/ui/services/UiPrefs.h
@@ -61,6 +61,8 @@ public:
   // Faceplate effect groups (view only; a powered effect shows regardless).
   static constexpr const char* kShowGateControl = "t3k.showGateControl";
   static constexpr const char* kShowPitchControl = "t3k.showPitchControl";
+  // Bottom faceplate pin state (false = auto-hide floating drawer on touch).
+  static constexpr const char* kFaceplatePinned = "t3k.faceplatePinned";
   static constexpr const char* kShowPresetPcNumbers = "t3k.showPresetPcNumbers";
   static constexpr const char* kTokens = "t3k_tokens";
   static constexpr const char* kCachedUser = "t3k.cachedUser";
diff --git a/plugin/ui/views/ChainScreen.cpp b/plugin/ui/views/ChainScreen.cpp
index 1442162..40df26d 100644
--- a/plugin/ui/views/ChainScreen.cpp
+++ b/plugin/ui/views/ChainScreen.cpp
@@ -45,6 +45,7 @@ void ChainScreen::openDetail(const std::string& blockId) {
   addAndMakeVisible(*detail_);
   gallery_.setVisible(false);
   resized();
+  if (onDetailOpened) onDetailOpened();
 }
 
 void ChainScreen::closeDetail() {
@@ -53,6 +54,7 @@ void ChainScreen::closeDetail() {
   detail_.reset();
   gallery_.setVisible(true);
   resized();
+  if (onDetailClosed) onDetailClosed();
 }
 
 void ChainScreen::returnToGallery() {
diff --git a/plugin/ui/views/ChainScreen.h b/plugin/ui/views/ChainScreen.h
index 07ab0f5..04d366f 100644
--- a/plugin/ui/views/ChainScreen.h
+++ b/plugin/ui/views/ChainScreen.h
@@ -25,6 +25,11 @@ public:
 
   // Launch the Select flow (add at an insert slot, or swap a tone block).
   std::function<void(ChainSide side, const std::string& targetBlockId)> onSelectTone;
+  // Fired when a loaded block's detail view opens or closes (used to auto-show
+  // / tuck the floating faceplate when unpinned).
+  std::function<void()> onDetailOpened;
+  std::function<void()> onDetailClosed;
+  bool detailOpen() const { return detail_ != nullptr; }
 
   // Preset load / reset: close the detail view and rewind the gallery.
   void returnToGallery();
diff --git a/plugin/ui/views/Faceplate.cpp b/plugin/ui/views/Faceplate.cpp
index 6bc35db..9a95c93 100644
--- a/plugin/ui/views/Faceplate.cpp
+++ b/plugin/ui/views/Faceplate.cpp
@@ -97,6 +97,58 @@ constexpr ModeOption kStereoChainsOption{InputMode::stereo, "Stereo", help::Key:
 // Mono row is hidden and a Dual Mono selection shows as Stereo (that's what
 // it does there). While a chain branch is active the chain has a single mono
 // source, so the stereo feeds are unavailable (native enforces the same).
+class Faceplate::PinButton : public Clickable {
+public:
+  PinButton() : Clickable("Pin controls") {
+    setMouseCursor(juce::MouseCursor::PointingHandCursor);
+  }
+  void setPinned(bool pinned) {
+    if (pinned_ == pinned) return;
+    pinned_ = pinned;
+    repaint();
+  }
+  void paintButton(juce::Graphics& g, bool highlighted, bool) override {
+    const auto box = getLocalBounds().toFloat();
+    if (pinned_ || highlighted)
+      paint::fill(g, box, 5.0f, pinned_ ? theme::kHighlight : theme::kHighlight.withAlpha(0.10f));
+    const auto colour = pinned_ ? theme::kWhite : theme::kMuted;
+    const auto c = box.getCentre();
+    juce::Path pin;
+    // Minimal push-pin glyph centred in the button.
+    const float s = design::kCoarsePointer ? 1.65f : 1.0f;
+    pin.startNewSubPath(c.x - 3.5f * s, c.y - 4.5f * s);
+    pin.lineTo(c.x + 3.5f * s, c.y - 4.5f * s);
+    pin.lineTo(c.x + 2.2f * s, c.y - 0.5f * s);
+    pin.lineTo(c.x + 4.5f * s, c.y + 1.5f * s);
+    pin.lineTo(c.x - 4.5f * s, c.y + 1.5f * s);
+    pin.lineTo(c.x - 2.2f * s, c.y - 0.5f * s);
+    pin.closeSubPath();
+    pin.startNewSubPath(c.x, c.y + 1.5f * s);
+    pin.lineTo(c.x, c.y + 5.5f * s);
+    g.setColour(colour);
+    g.strokePath(pin, juce::PathStrokeType(design::kCoarsePointer ? 1.9f : 1.3f,
+                                             juce::PathStrokeType::curved,
+                                             juce::PathStrokeType::rounded));
+  }
+
+private:
+  bool pinned_ = true;
+};
+
+class Faceplate::HideButton : public Clickable {
+public:
+  HideButton() : Clickable("Hide controls") {
+    setMouseCursor(juce::MouseCursor::PointingHandCursor);
+  }
+  void paintButton(juce::Graphics& g, bool highlighted, bool) override {
+    const auto box = getLocalBounds().toFloat();
+    if (highlighted) paint::fill(g, box, 5.0f, theme::kHighlight.withAlpha(0.12f));
+    const float cs = design::kCoarsePointer ? 22.0f : 13.0f;
+    Icons::draw(g, Icon::ChevronDown, juce::Rectangle<float>(cs, cs).withCentre(box.getCentre()),
+                highlighted ? theme::kWhite : theme::kMuted);
+  }
+};
+
 class Faceplate::InputModeButton : public Clickable {
 public:
   explicit InputModeButton(Services& services) : Clickable("Input Mode"), services_(services) {
@@ -243,30 +295,45 @@ Faceplate::Faceplate(Services& services)
       spreadEnabled_(services.backend, "spreadEnabled") {
   setOpaque(true);
 
-  addAndMakeVisible(input_);
-  addChildComponent(*inputMode_);
+  controlsLayer_.setInterceptsMouseClicks(false, true);
+  addAndMakeVisible(controlsLayer_);
+
+  controlsLayer_.addAndMakeVisible(input_);
+  controlsLayer_.addChildComponent(*inputMode_);
   // The effects start hidden; syncFlags shows what the view settings and
   // the power switches ask for.
-  addChildComponent(gate_);
-  addChildComponent(pitch_);
+  controlsLayer_.addChildComponent(gate_);
+  controlsLayer_.addChildComponent(pitch_);
 
   // Powered-off section: knobs + labels dim and go inert; the power button
   // stays outside the dimmed wrapper, bright and clickable.
   for (auto* k : {&bass_, &middle_, &treble_}) toneDim_.addAndMakeVisible(*k);
   toneDim_.setOff(!tonePower_.value(), false);
   tonePower_.onValueChange = [this](bool on) { toneDim_.setOff(!on); };
-  addAndMakeVisible(toneDim_);
-  addAndMakeVisible(tonePower_);
+  controlsLayer_.addAndMakeVisible(toneDim_);
+  controlsLayer_.addAndMakeVisible(tonePower_);
 
   // Its hint (the reason it's dimmed) is set by syncFlags.
   imageDim_.addChildComponent(spread_);
   imageDim_.addChildComponent(align_);
-  addAndMakeVisible(imageDim_);
+  controlsLayer_.addAndMakeVisible(imageDim_);
 
   autoBalance_.onClick = [this] { services_.autoBalance.toggle(); };
-  addChildComponent(autoBalance_);
-  addChildComponent(balance_);
-  addAndMakeVisible(output_);
+  controlsLayer_.addChildComponent(autoBalance_);
+  controlsLayer_.addChildComponent(balance_);
+  controlsLayer_.addAndMakeVisible(output_);
+
+  pinButton_ = std::make_unique<PinButton>();
+  pinButton_->onClick = [this] {
+    if (onTogglePin) onTogglePin();
+  };
+  addAndMakeVisible(*pinButton_);
+
+  hideButton_ = std::make_unique<HideButton>();
+  hideButton_->onClick = [this] {
+    if (onCollapse) onCollapse();
+  };
+  addAndMakeVisible(*hideButton_);
 
   for (auto* p : {&spreadEnabled_, &gateEnabled_, &pitchEnabled_}) p->onChange = [this] { syncFlags(); };
   services_.prefs.addListener(this);
@@ -338,13 +405,42 @@ void Faceplate::syncFlags() {
   balance_.setVisible(balanceActive);
 }
 
+void Faceplate::setPinned(bool pinned) {
+  pinned_ = pinned;
+  if (pinButton_ != nullptr) pinButton_->setPinned(pinned);
+  repaint();
+}
+
+void Faceplate::setControlsVisible(bool show) {
+  if (pinButton_ != nullptr) pinButton_->setVisible(show);
+  if (hideButton_ != nullptr) hideButton_->setVisible(show);
+}
+
 void Faceplate::paint(juce::Graphics& g) {
   g.fillAll(theme::kSurfaceRaised);
-  paint::hairlineH(g, 0, static_cast<float>(getWidth()), 0, theme::kBorder);
+  paint::hairlineH(g, 0, static_cast<float>(getWidth()), 0,
+                   pinned_ ? theme::kBorder : theme::kWhite.withAlpha(0.24f));
+  if (!pinned_) {
+    // Subtle pill handle indicator when floating over the signal chain.
+    paint::fill(g, juce::Rectangle<float>(36.0f, 3.0f).withCentre({getWidth() * 0.5f, 6.0f}),
+                1.5f, theme::kMuted.withAlpha(0.45f));
+  }
 }
 
 void Faceplate::resized() {
-  const auto content = getLocalBounds().reduced(kPadX, kPadY);
+  constexpr int kBaseHeight = 108;
+  const float scale = design::kCoarsePointer
+                          ? juce::jlimit(1.0f, 1.4f, static_cast<float>(getWidth()) / 880.0f)
+                          : 1.0f;
+  const int logicW = design::kCoarsePointer ? juce::roundToInt(getWidth() / scale) : getWidth();
+  const int logicH = design::kCoarsePointer ? kBaseHeight : getHeight();
+  const int layerY = design::kCoarsePointer ? (getHeight() - juce::roundToInt(logicH * scale)) / 2 : 0;
+  controlsLayer_.setBounds(0, 0, logicW, logicH);
+  controlsLayer_.setTransform(design::kCoarsePointer
+                                  ? juce::AffineTransform::scale(scale).translated(0.0f, static_cast<float>(layerY))
+                                  : juce::AffineTransform());
+
+  const auto content = juce::Rectangle<int>(logicW, logicH).reduced(kPadX, kPadY);
   const int baseline = content.getBottom();  // every label slot ends here
   const int knobBottom = baseline + Knob::kEditorOverflow;
   const auto knobY = [&](int size) { return knobBottom - Knob::heightFor(size); };
@@ -363,8 +459,12 @@ void Faceplate::resized() {
   const int imageW = StereoImageGroup::kWidth;
   const int outputW = box + kGroupGap + secondary + kGroupGap + primary;
   const int peers = 4 + (effectsW > 0 ? 1 : 0);
-  const float gap =
-      (content.getWidth() - (inputW + effectsW + toneW + imageW + outputW)) / static_cast<float>(peers - 1);
+  const float spare =
+      static_cast<float>(content.getWidth() - (inputW + effectsW + toneW + imageW + outputW));
+  const float ctrlReserve = design::kCoarsePointer
+                                ? juce::jlimit(0.0f, 72.0f, spare - 4.0f * static_cast<float>(peers - 1))
+                                : 0.0f;
+  const float gap = juce::jmax(4.0f, (spare - ctrlReserve) / static_cast<float>(peers - 1));
 
   float x = static_cast<float>(content.getX());
   const auto at = design::snap;
@@ -397,13 +497,43 @@ void Faceplate::resized() {
   imageDim_.setBounds(at(x), knobBottom - StereoImageGroup::height(), imageW, StereoImageGroup::height());
   spread_.setTopLeftPosition(0, 0);
   align_.setTopLeftPosition(0, 0);
-  x += imageW + gap;
+  x += imageW + gap + ctrlReserve;
 
   // [=][Bal][Output]: the (=) sits on the outer edge, keeping Bal next to the
   // main knob.
   autoBalance_.setTopLeftPosition(at(x), chromeY);
   balance_.setTopLeftPosition(at(x) + box + kGroupGap, knobY(secondary));
   output_.setTopLeftPosition(at(x) + box + kGroupGap + secondary + kGroupGap, knobY(primary));
+
+  if (design::kCoarsePointer) {
+    constexpr int kBtnSize = 42;
+    constexpr int kBtnGap = 8;
+    const int leftEdge = juce::roundToInt(imageDim_.getRight() * scale);
+    const int rightEdge = juce::roundToInt(autoBalance_.getX() * scale);
+    const int slotW = rightEdge - leftEdge;
+    const int midX = (leftEdge + rightEdge) / 2;
+    if (slotW >= kBtnSize * 2 + kBtnGap + 4) {
+      const int totalW = kBtnSize * 2 + kBtnGap;
+      const int y = (getHeight() - kBtnSize) / 2;
+      if (pinButton_ != nullptr) pinButton_->setBounds(midX - totalW / 2, y, kBtnSize, kBtnSize);
+      if (hideButton_ != nullptr) hideButton_->setBounds(midX - totalW / 2 + kBtnSize + kBtnGap, y, kBtnSize, kBtnSize);
+    } else {
+      const int vGap = 6;
+      const int totalH = kBtnSize * 2 + vGap;
+      const int y = (getHeight() - totalH) / 2;
+      if (pinButton_ != nullptr) pinButton_->setBounds(midX - kBtnSize / 2, y, kBtnSize, kBtnSize);
+      if (hideButton_ != nullptr) hideButton_->setBounds(midX - kBtnSize / 2, y + kBtnSize + vGap, kBtnSize, kBtnSize);
+    }
+  } else {
+    constexpr int kCtrlW = 24;
+    constexpr int kCtrlH = 20;
+    constexpr int kCtrlGap = 4;
+    constexpr int kCtrlY = 4;
+    if (hideButton_ != nullptr)
+      hideButton_->setBounds(getWidth() - kCtrlW - 8, kCtrlY, kCtrlW, kCtrlH);
+    if (pinButton_ != nullptr)
+      pinButton_->setBounds(getWidth() - kCtrlW * 2 - kCtrlGap - 8, kCtrlY, kCtrlW, kCtrlH);
+  }
 }
 
 }  // namespace t3k::ui
diff --git a/plugin/ui/views/Faceplate.h b/plugin/ui/views/Faceplate.h
index 6de45f1..a88b543 100644
--- a/plugin/ui/views/Faceplate.h
+++ b/plugin/ui/views/Faceplate.h
@@ -19,6 +19,7 @@
 
 #include <juce_gui_basics/juce_gui_basics.h>
 
+#include <functional>
 #include <memory>
 
 #include "GateGroup.h"
@@ -42,11 +43,18 @@ public:
   explicit Faceplate(Services& services);
   ~Faceplate() override;
 
+  void setPinned(bool pinned);
+  void setControlsVisible(bool show);
+  std::function<void()> onTogglePin;
+  std::function<void()> onCollapse;
+
   void paint(juce::Graphics& g) override;
   void resized() override;
 
 private:
   class InputModeButton;
+  class PinButton;
+  class HideButton;
 
   void chainChanged(const ChainState&) override { syncFlags(); }
   void autoMeasureChanged() override;
@@ -56,6 +64,7 @@ private:
   void showEffect(juce::Component& group, bool show);
 
   Services& services_;
+  juce::Component controlsLayer_;
 
   ParamKnob input_;
   std::unique_ptr<InputModeButton> inputMode_;
@@ -81,6 +90,9 @@ private:
 
   // Mono-mode spread makes the balance trim audible on a stereo rig.
   ParamBinding spreadEnabled_;
+  std::unique_ptr<PinButton> pinButton_;
+  std::unique_ptr<HideButton> hideButton_;
+  bool pinned_ = true;
 };
 
 }  // namespace t3k::ui
diff --git a/plugin/ui/views/MainScreen.h b/plugin/ui/views/MainScreen.h
index 5df87d0..99d0412 100644
--- a/plugin/ui/views/MainScreen.h
+++ b/plugin/ui/views/MainScreen.h
@@ -9,6 +9,7 @@
 #include "services/ParamBinding.h"
 #include "services/Services.h"
 #include "ChainScreen.h"
+#include "core/Design.h"
 #include "widgets/DbMeter.h"
 
 namespace t3k::ui {
@@ -17,7 +18,7 @@ class MainScreen : public juce::Component, private ChainStore::Listener {
 public:
   static constexpr int kPadX = 24;
   // 358 matches Figma's BLOCK column (title + gap + card).
-  static constexpr int kMeterHeight = 358;
+  static constexpr int kMeterHeight = design::kCoarsePointer ? 336 : 358;
 
   explicit MainScreen(Services& services);
   ~MainScreen() override;
diff --git a/plugin/ui/views/PluginHeader.cpp b/plugin/ui/views/PluginHeader.cpp
index 951b456..483d870 100644
--- a/plugin/ui/views/PluginHeader.cpp
+++ b/plugin/ui/views/PluginHeader.cpp
@@ -12,8 +12,8 @@ namespace t3k::ui {
 
 namespace {
 constexpr int kPadX = 24;
-constexpr int kGroupGap = 40;  // between header items
-constexpr int kPairGap = 16;   // tight pairs (undo/redo)
+constexpr int kGroupGap = design::kCoarsePointer ? 28 : 40;  // between header items
+constexpr int kPairGap = design::kCoarsePointer ? 12 : 16;   // tight pairs (undo/redo)
 constexpr int kLogoWidth = 160;
 constexpr int kLogoHeight = 24;  // 160 * 32 / 210, rounded like the browser
 }  // namespace
@@ -35,7 +35,7 @@ PluginHeader::PluginHeader(Services& services)
     : services_(services),
       logo_(std::make_unique<LogoLink>()),
       presetBar_(services),
-      tuner_(custom_icons::kTuningFork, 28, 18) {
+      tuner_(custom_icons::kTuningFork, design::kCoarsePointer ? 44 : 28, design::kCoarsePointer ? 26 : 18) {
   addAndMakeVisible(*logo_);
   addAndMakeVisible(presetBar_);
 
diff --git a/plugin/ui/views/PluginHeader.h b/plugin/ui/views/PluginHeader.h
index 29a7950..8bb4fbb 100644
--- a/plugin/ui/views/PluginHeader.h
+++ b/plugin/ui/views/PluginHeader.h
@@ -45,8 +45,9 @@ private:
   PresetBar presetBar_;
   StereoModeToggle stereo_;
   IconButton tuner_;
-  IconButton undo_{Icon::Undo2, 28};
-  IconButton redo_{Icon::Redo2, 28};
+  static constexpr int kIconBox = design::kCoarsePointer ? 40 : 28;
+  IconButton undo_{Icon::Undo2, kIconBox};
+  IconButton redo_{Icon::Redo2, kIconBox};
   AccountMenu account_;
   bool tunerShown_ = false;
 };
diff --git a/plugin/ui/views/PluginRoot.cpp b/plugin/ui/views/PluginRoot.cpp
index 9aaa2e6..e3e467d 100644
--- a/plugin/ui/views/PluginRoot.cpp
+++ b/plugin/ui/views/PluginRoot.cpp
@@ -3,15 +3,51 @@
 #include "core/Design.h"
 #include "core/Help.h"
 #include "core/NoDefaultFocus.h"
+#include "core/Fonts.h"
+#include "core/Icons.h"
+#include "core/Paint.h"
 #include "core/Theme.h"
+#include "widgets/Clickable.h"
 
 namespace t3k::ui {
 
 namespace {
 // Faceplate.tsx PLATE_HEIGHT; the toast floats 24px above it.
 constexpr int kToastGap = 24;
+constexpr int kHandleWidth = design::kCoarsePointer ? 156 : 116;
+constexpr int kHandleHeight = design::kCoarsePointer ? 25 : 24;
+constexpr int kHandleBottomGap = design::kCoarsePointer ? 6 : 6;
 }  // namespace
 
+class PluginRoot::FaceplateHandle : public Clickable {
+public:
+  FaceplateHandle() : Clickable("Show controls") {
+    setMouseCursor(juce::MouseCursor::PointingHandCursor);
+  }
+  void paintButton(juce::Graphics& g, bool highlighted, bool) override {
+    const auto box = getLocalBounds().toFloat();
+    const float radius = box.getHeight() * 0.5f;
+    paint::fill(g, box, radius,
+                highlighted ? theme::kSurfaceRaised.brighter(0.10f) : theme::kSurfaceRaised.withAlpha(0.94f));
+    paint::border(g, box, radius,
+                  highlighted ? theme::kWhite.withAlpha(0.45f) : theme::kBorder, 1.0f);
+    const auto font = Fonts::sans(design::kCoarsePointer ? 19 : 11, true);
+    const float iconS = design::kCoarsePointer ? 18.0f : 12.0f;
+    const float gap = design::kCoarsePointer ? 6.0f : 6.0f;
+    const float textW = Fonts::width(font, "Controls");
+    const float totalW = iconS + gap + textW;
+    const float startX = (box.getWidth() - totalW) * 0.5f;
+    Icons::draw(g, Icon::ChevronUp,
+                juce::Rectangle<float>(iconS, iconS).withCentre({startX + iconS * 0.5f, box.getCentreY()}),
+                highlighted ? theme::kWhite : theme::kMuted);
+    paint::text(g, "Controls",
+                juce::Rectangle<int>(juce::roundToInt(startX + iconS + gap), 0,
+                                     juce::roundToInt(textW + 6.0f), getHeight()),
+                font, highlighted ? theme::kWhite : theme::kMuted,
+                juce::Justification::centredLeft);
+  }
+};
+
 PluginRoot::PluginRoot(Services& services)
     : services_(services),
       header_(services),
@@ -52,6 +88,16 @@ PluginRoot::PluginRoot(Services& services)
   main_.chainScreen().onSelectTone = [this](ChainSide side, const std::string& id) {
     services_.loadFlow.select(side, id);
   };
+  main_.chainScreen().onDetailOpened = [this] {
+    // Keep floating Controls collapsed when entering a block; user opens it via the handle.
+  };
+  main_.chainScreen().onDetailClosed = [this] {
+    if (!faceplatePinned_ && faceplatePopped_) {
+      faceplatePopped_ = false;
+      syncTakeovers();
+      resized();
+    }
+  };
   services_.loadFlow.onShowBrowser = [this](bool show) { setBrowserShown(show); };
   // A browse-intent login (a sign-in CTA inside the browser) comes back to
   // the browser.
@@ -59,9 +105,36 @@ PluginRoot::PluginRoot(Services& services)
 
   header_.onOpenSettings = [this] { openSettings(); };
 
+  faceplatePinned_ = services_.prefs.getBool(UiPrefs::kFaceplatePinned, !design::kCoarsePointer);
+  faceplate_.setPinned(faceplatePinned_);
+  faceplate_.onTogglePin = [this] {
+    faceplatePinned_ = !faceplatePinned_;
+    services_.prefs.setBool(UiPrefs::kFaceplatePinned, faceplatePinned_);
+    faceplate_.setPinned(faceplatePinned_);
+    faceplatePopped_ = faceplatePinned_;
+    syncTakeovers();
+    resized();
+  };
+  faceplate_.onCollapse = [this] {
+    faceplatePinned_ = false;
+    faceplatePopped_ = false;
+    services_.prefs.setBool(UiPrefs::kFaceplatePinned, false);
+    faceplate_.setPinned(false);
+    syncTakeovers();
+    resized();
+  };
+
+  faceplateHandle_ = std::make_unique<FaceplateHandle>();
+  faceplateHandle_->onClick = [this] {
+    faceplatePopped_ = true;
+    syncTakeovers();
+    resized();
+  };
+
   addAndMakeVisible(header_);
   addAndMakeVisible(main_);
   addAndMakeVisible(faceplate_);
+  addChildComponent(*faceplateHandle_);
   addChildComponent(hintBar_);
   addChildComponent(banner_);
 
@@ -83,6 +156,7 @@ PluginRoot::PluginRoot(Services& services)
   connectionProblemChanged();
   updateNoticeChanged();
   authFlowChanged();
+  syncTakeovers();
 }
 
 PluginRoot::~PluginRoot() {
@@ -207,10 +281,17 @@ void PluginRoot::setStretch(int px) {
   applyDesignSize();
 }
 
+void PluginRoot::setDesignWidth(int px) {
+  px = juce::jmax(design::kWidth, px);
+  if (px == designWidth_) return;
+  designWidth_ = px;
+  applyDesignSize();
+}
+
 void PluginRoot::applyDesignSize() {
   const int hintExtra = hintsVisible_ ? design::kHintHeight : 0;
   const int bannerExtra = bannerPhase_ != BannerPhase::hidden ? AppBanner::kHeight : 0;
-  setSize(design::kWidth, design::kHeight + stretch_ + bannerExtra + hintExtra);
+  setSize(designWidth_, design::kHeight + stretch_ + bannerExtra + hintExtra);
 }
 
 // Banner choreography
@@ -320,8 +401,30 @@ void PluginRoot::FocusPolicy::mouseDown(const juce::MouseEvent& e) {
   // focus (a text field) has already done so: keep focus when it sits on the
   // pressed component's line of ancestry either way (an editor inside its
   // field, a row inside its popover).
-  auto* focused = juce::Component::getCurrentlyFocusedComponent();
   auto* pressed = e.eventComponent;
+  if (pressed != nullptr && !root_.faceplatePinned_ && root_.faceplatePopped_ &&
+      !root_.tunerShown() && !root_.browserShown() && !root_.signInShown() &&
+      root_.settings_ == nullptr) {
+    const bool inFaceplate =
+        pressed == &root_.faceplate_ || root_.faceplate_.isParentOf(pressed);
+    const bool inHandle = root_.faceplateHandle_ != nullptr &&
+                          (pressed == root_.faceplateHandle_.get() ||
+                           root_.faceplateHandle_->isParentOf(pressed));
+    const bool inOverlay =
+        pressed == &root_.overlay_ || root_.overlay_.isParentOf(pressed);
+    const bool inHeader =
+        pressed == &root_.header_ || root_.header_.isParentOf(pressed);
+    const bool inGallery =
+        pressed == &root_.main_.chainScreen().gallery() ||
+        root_.main_.chainScreen().gallery().isParentOf(pressed);
+    if (!inFaceplate && !inHandle && !inOverlay && !inHeader && !inGallery) {
+      root_.faceplatePopped_ = false;
+      root_.syncTakeovers();
+      root_.resized();
+    }
+  }
+
+  auto* focused = juce::Component::getCurrentlyFocusedComponent();
   if (focused == nullptr || pressed == nullptr || !root_.isParentOf(focused)) return;
   if (focused == pressed || focused->isParentOf(pressed) || pressed->isParentOf(focused)) return;
   focused->giveAwayKeyboardFocus();
@@ -330,9 +433,17 @@ void PluginRoot::FocusPolicy::mouseDown(const juce::MouseEvent& e) {
 bool PluginRoot::keyPressed(const juce::KeyPress& key) {
   if (key != juce::KeyPress::escapeKey) return false;
   auto* focused = getCurrentlyFocusedComponent();
-  if (focused == nullptr || !isParentOf(focused)) return false;
-  focused->giveAwayKeyboardFocus();
-  return true;
+  if (focused != nullptr && isParentOf(focused)) {
+    focused->giveAwayKeyboardFocus();
+    return true;
+  }
+  if (!faceplatePinned_ && faceplatePopped_ && !tunerShown() && !browserShown() && !signInShown()) {
+    faceplatePopped_ = false;
+    syncTakeovers();
+    resized();
+    return true;
+  }
+  return false;
 }
 
 void PluginRoot::bannerShow() {
@@ -406,10 +517,27 @@ void PluginRoot::setBrowserShown(bool shown) {
 void PluginRoot::syncTakeovers() {
   const bool tuner = tunerShown(), browser = browserShown(), signIn = signInShown();
   const bool column = browser || signIn;  // something covers the whole column
+  const bool showPlate = tuner || (!column && (faceplatePinned_ || faceplatePopped_));
   main_.setVisible(!tuner && !column);
-  faceplate_.setVisible(tuner || !column);
+  faceplate_.setVisible(showPlate);
+  faceplate_.setControlsVisible(!tuner && !column);
+  if (faceplateHandle_ != nullptr) {
+    faceplateHandle_->setVisible(!tuner && !column && !showPlate);
+  }
   if (browser_) browser_->setVisible(!tuner && !signIn);
   if (signIn_) signIn_->setVisible(!tuner);
+  if (showPlate && !tuner && !column) {
+    if (settings_ != nullptr)
+      faceplate_.toBehind(settings_.get());
+    else
+      faceplate_.toBehind(&overlay_);
+  }
+  if (faceplateHandle_ != nullptr && faceplateHandle_->isVisible()) {
+    if (settings_ != nullptr)
+      faceplateHandle_->toBehind(settings_.get());
+    else
+      faceplateHandle_->toBehind(&overlay_);
+  }
 }
 
 void PluginRoot::closeTunerThen(const std::function<void()>& fn) {
@@ -469,21 +597,39 @@ void PluginRoot::resized() {
   // plus the stretch); while the window has the strip's space but the
   // banner isn't shown yet, the gap at the bottom is black on black.
   const int slotH = bannerPhase_ == BannerPhase::shown ? AppBanner::kHeight : 0;
-  banner_.setBounds(0, 0, design::kWidth, AppBanner::kHeight);
+  banner_.setBounds(0, 0, designWidth_, AppBanner::kHeight);
   const int hintH = hintsVisible_ ? design::kHintHeight : 0;
   const int coreH = design::kHeight + stretch_;
-  auto column = juce::Rectangle<int>(0, slotH, design::kWidth, coreH + hintH);
+  auto column = juce::Rectangle<int>(0, slotH, designWidth_, coreH + hintH);
   if (hintsVisible_) hintBar_.setBounds(column.removeFromBottom(hintH));
   header_.setBounds(column.removeFromTop(PluginHeader::kHeight));
   if (browser_) browser_->setBounds(column);  // the rest, faceplate included
   if (signIn_) signIn_->setBounds(column);
-  faceplate_.setBounds(column.removeFromBottom(Faceplate::kHeight));
+  const bool tuner = tunerShown();
+  const bool columnTakeover = browserShown() || signInShown();
+  const bool showPlate = tuner || (!columnTakeover && (faceplatePinned_ || faceplatePopped_));
+  const bool dockedPlate = tuner || (faceplatePinned_ && !columnTakeover);
+
+  if (dockedPlate) {
+    faceplate_.setBounds(column.removeFromBottom(Faceplate::kHeight));
+  } else if (showPlate) {
+    // Floating drawer: keep main_ full height so opening/closing never jumps.
+    faceplate_.setBounds(column.getX(), column.getBottom() - Faceplate::kHeight,
+                         column.getWidth(), Faceplate::kHeight);
+  }
   main_.setBounds(column);
   if (tuner_) tuner_->setBounds(column);
+  if (faceplateHandle_ != nullptr) {
+    faceplateHandle_->setBounds(column.getCentreX() - kHandleWidth / 2,
+                                column.getBottom() - kHandleHeight - kHandleBottomGap,
+                                kHandleWidth, kHandleHeight);
+  }
 
-  // The toast floats above the faceplate, measured from the overlay's bottom.
+  // The toast floats above whichever bottom control is visible.
   const int belowColumn = getHeight() - (slotH + coreH + hintH);
-  toast_.setBottomOffset(belowColumn + design::kPlateHeight + hintH + kToastGap);
+  const int bottomReserve =
+      showPlate ? design::kPlateHeight : (kHandleHeight + kHandleBottomGap);
+  toast_.setBottomOffset(belowColumn + bottomReserve + hintH + kToastGap);
 }
 
 }  // namespace t3k::ui
diff --git a/plugin/ui/views/PluginRoot.h b/plugin/ui/views/PluginRoot.h
index cef96e9..ed55407 100644
--- a/plugin/ui/views/PluginRoot.h
+++ b/plugin/ui/views/PluginRoot.h
@@ -85,6 +85,8 @@ public:
   // header). The shell sets it from the window it has; 0 is the design.
   void setStretch(int px);
   int stretch() const { return stretch_; }
+  void setDesignWidth(int px);
+  int designWidth() const { return designWidth_; }
 
   Services& services() { return services_; }
   juce::Component& overlayLayer() override { return overlay_; }
@@ -168,6 +170,10 @@ private:
   std::unique_ptr<TunerView> tuner_;
   std::unique_ptr<SettingsScreen> settings_;
   Faceplate faceplate_;
+  class FaceplateHandle;
+  std::unique_ptr<FaceplateHandle> faceplateHandle_;
+  bool faceplatePinned_ = true;
+  bool faceplatePopped_ = false;
   AppBanner banner_;
   juce::Component overlay_;
   ToastView toast_;
@@ -177,6 +183,7 @@ private:
   PointerTracker pointerTracker_;
   bool hintsVisible_ = true;
   int stretch_ = 0;
+  int designWidth_ = design::kWidth;
 
   BannerPhase bannerPhase_ = BannerPhase::hidden;
   DelayedCall bannerWait_;
diff --git a/plugin/ui/views/PresetBar.cpp b/plugin/ui/views/PresetBar.cpp
index 03eb9c1..d10e71e 100644
--- a/plugin/ui/views/PresetBar.cpp
+++ b/plugin/ui/views/PresetBar.cpp
@@ -20,8 +20,8 @@ namespace {
 const juce::Colour kMutedText = theme::kGray;
 constexpr int kPanelGap = 10;    // top: calc(100% + 10)
 constexpr int kPanelInset = -8;  // left: -8
-constexpr int kRowHeight = 32;
-constexpr int kSectionHeaderHeight = 32;  // 14px bold + 8px padding top/bottom
+constexpr int kRowHeight = design::kCoarsePointer ? 45 : 32;
+constexpr int kSectionHeaderHeight = design::kCoarsePointer ? 40 : 32;  // 14px bold + 8px padding top/bottom
 constexpr int kListMaxHeight = 362;
 constexpr int kListPadTop = 10, kListPadBottom = 12;
 
@@ -80,7 +80,8 @@ public:
   }
   void setLit(bool lit) { lit_ = lit; repaint(); }
   void paintButton(juce::Graphics& g, bool, bool) override {
-    const auto box = juce::Rectangle<float>(14, 14).withCentre(getLocalBounds().toFloat().getCentre());
+    const float s = design::kCoarsePointer ? 20.0f : 14.0f;
+    const auto box = juce::Rectangle<float>(s, s).withCentre(getLocalBounds().toFloat().getCentre());
     Icons::draw(g, icon_, box, lit_ ? theme::kWhite : kMutedText);
   }
 
@@ -101,7 +102,7 @@ public:
     repaint();
   }
   void paintButton(juce::Graphics& g, bool, bool) override {
-    paint::text(g, text_, getLocalBounds().reduced(6, 0), Fonts::sans(14),
+    paint::text(g, text_, getLocalBounds().reduced(6, 0), Fonts::sans(design::kCoarsePointer ? 20 : 14),
                 active_ ? theme::kWhite : kMutedText, juce::Justification::centred);
   }
 
@@ -113,11 +114,11 @@ private:
 // Save popover
 class PresetBar::SavePanel : public Popover {
 public:
-  static constexpr int kWidth = 280;
-  static constexpr int kPad = 16;
-  static constexpr int kTitleHeight = 16;
-  static constexpr int kInputHeight = 35;  // 13px text + 9px padding + 1px border
-  static constexpr int kButtonHeight = 35;
+  static constexpr int kWidth = design::kCoarsePointer ? 340 : 280;
+  static constexpr int kPad = design::kCoarsePointer ? 20 : 16;
+  static constexpr int kTitleHeight = design::kCoarsePointer ? 22 : 16;
+  static constexpr int kInputHeight = design::kCoarsePointer ? 48 : 35;  // 13px text + 9px padding + 1px border
+  static constexpr int kButtonHeight = design::kCoarsePointer ? 48 : 35;
 
   explicit SavePanel(PresetBar& owner) : owner_(owner) {
     setSize(kWidth, kBorder * 2 + kPad + kTitleHeight + 12 + kInputHeight + 12 + kButtonHeight + kPad);
@@ -141,12 +142,12 @@ public:
     paint::fill(g, box, theme::kPanelCorner, theme::kPanelBg);
     paint::border(g, box, theme::kPanelCorner, theme::kBorder);
     paint::text(g, "Save Preset", contentBounds().reduced(kPad).removeFromTop(kTitleHeight),
-                Fonts::sans(14, true), theme::kWhite);
+                Fonts::sans(design::kCoarsePointer ? 19 : 14, true), theme::kWhite);
     // Outline pill: border rgba(235,235,245,0.6), label white / muted.
     const bool enabled = name_.text().trim().isNotEmpty();
     const auto b = saveButton_.getBounds().toFloat();
     paint::border(g, b, b.getHeight() / 2, juce::Colour(235, 235, 245).withAlpha(0.6f));
-    paint::text(g, "Save", saveButton_.getBounds(), Fonts::sans(13),
+    paint::text(g, "Save", saveButton_.getBounds(), Fonts::sans(design::kCoarsePointer ? 18 : 13),
                 enabled ? theme::kWhite : kMutedText, juce::Justification::centred);
   }
 
@@ -183,16 +184,38 @@ private:
 // Preset browser
 class PresetBar::BrowsePanel : public Popover {
 public:
-  static constexpr int kWidth = 360;
+  static constexpr int kWidth = design::kCoarsePointer ? 440 : 360;
   static constexpr int kPad = 12;
-  static constexpr int kSearchHeight = 33;  // 13px text + 8px padding + 1px border
+  static constexpr int kSearchHeight = design::kCoarsePointer ? 46 : 33;
+  static constexpr int kToolBtn = design::kCoarsePointer ? 40 : 29;
 
   explicit BrowsePanel(PresetBar& owner) : owner_(owner) {
+    addAndMakeVisible(title_);
+
     search_.setPlaceholder("Search presets");
     search_.setPadding(8, 32, 12);
     search_.setLeadingIcon(Icon::Search, 14, 12, kMutedText);
     search_.onChange = [this](const juce::String&) { rebuild(); };
-    addAndMakeVisible(search_);
+    addChildComponent(search_);
+
+    searchToggle_.setTitle("Search presets");
+    searchToggle_.setHelpText("Search presets");
+    searchToggle_.onClick = [this] {
+      searching_ = !searching_;
+      search_.setVisible(searching_);
+      title_.setVisible(!searching_);
+      searchToggle_.setFilled(searching_);
+      searchToggle_.setColour(searching_ ? theme::kWhite : kMutedText);
+      if (searching_) {
+        resized();
+        search_.focus();
+      } else {
+        search_.setText({});
+        unfocusAllComponents();
+        rebuild();
+      }
+    };
+    addAndMakeVisible(searchToggle_);
 
     pcToggle_.onClick = [this] {
       owner_.services_.prefs.setBool(UiPrefs::kShowPresetPcNumbers, !showPc());
@@ -210,12 +233,17 @@ public:
 
   void show() {
     search_.setText({});
+    searching_ = false;
+    search_.setVisible(false);
+    title_.setVisible(true);
+    searchToggle_.setFilled(false);
+    searchToggle_.setColour(kMutedText);
     renamingId_.clear();
     reordering_ = false;
     ordered_.reset();
     rebuild();
     open(owner_, Align::left, kPanelGap, kPanelInset);
-    search_.focus();
+    // Keep keyboard dismissed when opening Presets; user taps the search icon to filter.
   }
 
   // Store refresh: drop the optimistic order unless a drag is in flight.
@@ -233,12 +261,16 @@ public:
   void resized() override {
     auto area = contentBounds().reduced(kPad, 0).withTrimmedTop(kPad);
     auto row = area.removeFromTop(kSearchHeight);
-    // Row: search (flex 1) · [PC toggle] · [reorder toggle], gap 6.
+    // Row: title or search (flex 1) · [search toggle] · [PC toggle] · [reorder toggle], gap 6.
     if (reorderToggle_.isVisible())
-      reorderToggle_.setBounds(row.removeFromRight(29).withSizeKeepingCentre(29, 29)),
+      reorderToggle_.setBounds(row.removeFromRight(kToolBtn).withSizeKeepingCentre(kToolBtn, kToolBtn)),
           row.removeFromRight(6);
     if (pcToggle_.isVisible())
-      pcToggle_.setBounds(row.removeFromRight(29).withSizeKeepingCentre(29, 29)), row.removeFromRight(6);
+      pcToggle_.setBounds(row.removeFromRight(kToolBtn).withSizeKeepingCentre(kToolBtn, kToolBtn)),
+          row.removeFromRight(6);
+    searchToggle_.setBounds(row.removeFromRight(kToolBtn).withSizeKeepingCentre(kToolBtn, kToolBtn));
+    row.removeFromRight(6);
+    title_.setBounds(row);
     search_.setBounds(row);
     viewport_.setBounds(area);
     content_.setSize(viewport_.getWidth(), content_.getHeight());
@@ -264,9 +296,16 @@ private:
   void endDrag(Row& row);
 
   PresetBar& owner_;
+  Label title_{"Presets", Fonts::sans(design::kCoarsePointer ? 20 : 14, true), theme::kWhite,
+               juce::BorderSize<int>(0, 4, 0, 4)};
   TextField search_;
-  GlyphButton pcToggle_{Icon::MidiPort, 15, 7, help::Key::presetPcToggle};
-  GlyphButton reorderToggle_{Icon::ArrowUpDown, 15, 7, help::Key::presetReorder};
+  GlyphButton searchToggle_{Icon::Search, design::kCoarsePointer ? 21 : 15,
+                            design::kCoarsePointer ? 9 : 7, help::Key::presetBrowse};
+  GlyphButton pcToggle_{Icon::MidiPort, design::kCoarsePointer ? 21 : 15,
+                        design::kCoarsePointer ? 9 : 7, help::Key::presetPcToggle};
+  GlyphButton reorderToggle_{Icon::ArrowUpDown, design::kCoarsePointer ? 21 : 15,
+                             design::kCoarsePointer ? 9 : 7, help::Key::presetReorder};
+  bool searching_ = false;
   DragScroller viewport_{DragScroller::Axis::vertical, DragScroller::Keys::none};  // the arrows walk the rows
   juce::Component content_;
   std::vector<std::unique_ptr<juce::Component>> items_;  // headers, rows, empty text
@@ -304,19 +343,19 @@ public:
     }
 
     if (sortable_) {
-      grip_ = std::make_unique<GlyphButton>(Icon::GripVertical, 14, 3, help::Key::presetDrag);
+      grip_ = std::make_unique<GlyphButton>(Icon::GripVertical, design::kCoarsePointer ? 20 : 14, design::kCoarsePointer ? 7 : 3, help::Key::presetDrag);
       grip_->setMouseCursor(juce::MouseCursor::DraggingHandCursor);
       grip_->setViewportIgnoreDragFlag(true);  // a drag on the grip sorts the row; the list does not pan
       grip_->addMouseListener(this, false);
       addAndMakeVisible(*grip_);
     } else if (!preset_.factory && !renaming_) {
-      pencil_ = std::make_unique<GlyphButton>(Icon::Pencil, 13, 3, help::Key::presetRename);
+      pencil_ = std::make_unique<GlyphButton>(Icon::Pencil, design::kCoarsePointer ? 18 : 13, design::kCoarsePointer ? 7 : 3, help::Key::presetRename);
       pencil_->onClick = [this] {
         panel_.renamingId_ = preset_.id;
         panel_.rebuild();
       };
       addAndMakeVisible(*pencil_);
-      trash_ = std::make_unique<GlyphButton>(Icon::Trash2, 13, 3, help::Key::presetDelete);
+      trash_ = std::make_unique<GlyphButton>(Icon::Trash2, design::kCoarsePointer ? 18 : 13, design::kCoarsePointer ? 7 : 3, help::Key::presetDelete);
       trash_->onClick = [this] { panel_.owner_.services_.presets.remove(preset_.id); };
       addAndMakeVisible(*trash_);
     }
@@ -382,7 +421,7 @@ private:
   public:
     NameButton(const juce::String& text, bool active) : Clickable(text), text_(text), active_(active) {}
     void paintButton(juce::Graphics& g, bool, bool) override {
-      paint::text(g, text_, getLocalBounds(), Fonts::sans(14), active_ ? theme::kWhite : kMutedText);
+      paint::text(g, text_, getLocalBounds(), Fonts::sans(design::kCoarsePointer ? 20 : 14), active_ ? theme::kWhite : kMutedText);
     }
 
   private:
@@ -446,7 +485,7 @@ void PresetBar::BrowsePanel::rebuild() {
     for (const auto& p : filtered) {
       if (p.factory != factory) continue;
       if (!any) {
-        items_.push_back(std::make_unique<Label>(title, Fonts::sans(14, true), theme::kGray,
+        items_.push_back(std::make_unique<Label>(title, Fonts::sans(design::kCoarsePointer ? 19 : 14, true), theme::kGray,
                                                  juce::BorderSize<int>(8, 4, 8, 4)));
         any = true;
       }
@@ -463,7 +502,7 @@ void PresetBar::BrowsePanel::rebuild() {
   addSection("TONE3000", true);
   if (filtered.empty())
     items_.push_back(std::make_unique<Label>(
-        presets.empty() ? "No presets yet. Save one to get started." : "No matches.", Fonts::sans(13),
+        presets.empty() ? "No presets yet. Save one to get started." : "No matches.", Fonts::sans(design::kCoarsePointer ? 18 : 13),
         kMutedText, juce::BorderSize<int>(12, 4, 12, 4)));
 
   for (auto& item : items_) content_.addAndMakeVisible(*item);
@@ -676,11 +715,12 @@ void PresetBar::paint(juce::Graphics& g) {
 
 void PresetBar::resized() {
   auto pill = getLocalBounds().removeFromLeft(kPillWidth).reduced(4, 0);
-  prev_->setBounds(pill.removeFromLeft(22));
-  next_->setBounds(pill.removeFromRight(22));
+  const int chevW = design::kCoarsePointer ? 36 : 22;
+  prev_->setBounds(pill.removeFromLeft(chevW));
+  next_->setBounds(pill.removeFromRight(chevW));
   name_->setBounds(pill);
-  save_.setBounds(kPillWidth + 8, (kHeight - 28) / 2, 28, 28);
-  newButton_.setBounds(kPillWidth + 8 + 28 + 8, (kHeight - 28) / 2, 28, 28);
+  save_.setBounds(kPillWidth + 8, (kHeight - kActionSize) / 2, kActionSize, kActionSize);
+  newButton_.setBounds(kPillWidth + 8 + kActionSize + 8, (kHeight - kActionSize) / 2, kActionSize, kActionSize);
 }
 
 }  // namespace t3k::ui
diff --git a/plugin/ui/views/PresetBar.h b/plugin/ui/views/PresetBar.h
index 8faeb64..b5a1b2e 100644
--- a/plugin/ui/views/PresetBar.h
+++ b/plugin/ui/views/PresetBar.h
@@ -11,6 +11,7 @@
 
 #include <juce_gui_basics/juce_gui_basics.h>
 
+#include "core/Design.h"
 #include "services/Services.h"
 #include "widgets/IconButton.h"
 
@@ -21,9 +22,10 @@ class PresetBar : public juce::Component,
                   private ChainStore::Listener,
                   private UiPrefs::Listener {
 public:
-  static constexpr int kHeight = 36;
-  static constexpr int kPillWidth = 202;
-  static constexpr int kWidth = kPillWidth + 8 + 28 + 8 + 28;
+  static constexpr int kActionSize = design::kCoarsePointer ? 40 : 28;
+  static constexpr int kHeight = design::kCoarsePointer ? 50 : 36;
+  static constexpr int kPillWidth = design::kCoarsePointer ? 284 : 202;
+  static constexpr int kWidth = kPillWidth + 8 + kActionSize + 8 + kActionSize;
 
   explicit PresetBar(Services& services);
   ~PresetBar() override;
@@ -61,8 +63,8 @@ private:
   Services& services_;
   std::unique_ptr<Chevron> prev_, next_;
   std::unique_ptr<NameButton> name_;
-  IconButton save_{Icon::Save, 28};
-  IconButton newButton_{Icon::Plus, 28};
+  IconButton save_{Icon::Save, kActionSize};
+  IconButton newButton_{Icon::Plus, kActionSize};
   std::unique_ptr<SavePanel> savePanel_;
   std::unique_ptr<BrowsePanel> browsePanel_;
 };
diff --git a/plugin/ui/views/block/BlockCard.cpp b/plugin/ui/views/block/BlockCard.cpp
index e3a0261..d86ad69 100644
--- a/plugin/ui/views/block/BlockCard.cpp
+++ b/plugin/ui/views/block/BlockCard.cpp
@@ -13,7 +13,15 @@
 namespace t3k::ui {
 
 namespace {
-constexpr int kHeaderGap = 24;
+constexpr int kHeaderGap = design::kCoarsePointer ? 8 : 24;
+constexpr int kHeaderBtnSize = design::kCoarsePointer ? 55 : theme::kIconBoxSize;
+constexpr int kHeaderIconSize = design::kCoarsePointer ? 30 : theme::kIconSize;
+constexpr int kNormalizeBtnSize = design::kCoarsePointer ? 36 : theme::kIconBoxSize;
+constexpr int kHeaderTextBoxH = design::kCoarsePointer ? 28 : theme::kTextBoxHeight;
+constexpr float kHeaderTextFontPx = design::kCoarsePointer ? 17.0f : 12.0f;
+constexpr int kHeaderTextPadX = design::kCoarsePointer ? 7 : 4;
+constexpr float kEqViewIconPx = design::kCoarsePointer ? 22.0f : 16.0f;
+constexpr float kKnobScale = design::kCoarsePointer ? 1.4f : 1.0f;
 constexpr int kBodyGap = 24;
 constexpr int kImageSize = 192;
 constexpr int kImageSizeInfo = 160;
@@ -22,8 +30,8 @@ constexpr int kRailMeterLength = 160;
 constexpr int kRailGap = 12;
 constexpr int kNormalizeGap = 10;
 constexpr int kInfoBottomPad = 24;
-constexpr int kEqPillPadX = 12, kEqPillPadY = 4, kEqPillGap = 16;
-constexpr int kSelectHeight = 36;
+constexpr int kEqPillPadX = design::kCoarsePointer ? 8 : 12, kEqPillPadY = design::kCoarsePointer ? 3 : 4, kEqPillGap = design::kCoarsePointer ? 8 : 16;
+constexpr int kSelectHeight = ModelSelect::kHeight;
 constexpr float kImageBusyOpacity = 0.35f;
 const juce::Colour kNestedTrack(118, 118, 128);
 
@@ -49,14 +57,16 @@ void pinBottom(juce::Component& child, int columnX, int columnW, int bottom) {
 // model carries calibration data, GRAY when it doesn't.
 class BlockCard::Indicator : public juce::Component {
 public:
-  Indicator() { setSize(theme::kIconBoxSize, theme::kIconBoxSize); }
+  Indicator() { setSize(kHeaderBtnSize, kHeaderBtnSize); }
   void set(bool active) {
     active_ = active;
     setHelpText(help::text(active ? help::Key::blockCalibrated : help::Key::blockUncalibrated));
     repaint();
   }
   void paint(juce::Graphics& g) override {
-    Icons::draw(g, Icon::Gauge, juce::Rectangle<float>(theme::kIconSize, theme::kIconSize).withCentre(getLocalBounds().toFloat().getCentre()),
+    Icons::draw(g, Icon::Gauge,
+                juce::Rectangle<float>(static_cast<float>(kHeaderIconSize), static_cast<float>(kHeaderIconSize))
+                    .withCentre(getLocalBounds().toFloat().getCentre()),
                 active_ ? theme::kWhite : theme::kGray);
   }
 
@@ -107,6 +117,12 @@ BlockCard::~BlockCard() {
 
 // Construction
 void BlockCard::buildHeader() {
+  for (auto* b : {&power_, &eqPower_, &info_, &share_, &swap_, &remove_})
+    b->setSize(kHeaderBtnSize, kHeaderBtnSize);
+  if constexpr (design::kCoarsePointer) {
+    pre_.applyMetrics(kHeaderTextFontPx, kHeaderTextPadX, kHeaderTextBoxH);
+    eq_.applyMetrics(kHeaderTextFontPx, kHeaderTextPadX, kHeaderTextBoxH);
+  }
   power_.onClick = [this] {
     enabled_ = !enabled_;
     services_.chain.setBlockParam(block_.blockId, "enabled", enabled_);
@@ -138,10 +154,13 @@ void BlockCard::buildHeader() {
 
   auto viewStyle = SegmentedText::selection();
   viewStyle.track = kNestedTrack.withAlpha(0.24f);
+  viewStyle.fontPx = kHeaderTextFontPx;
+  viewStyle.height = kHeaderTextBoxH;
+  viewStyle.padX = kHeaderTextPadX;
   eqView_ = std::make_unique<SegmentedText>(
       std::vector<SegmentedText::Cell>{
-          {"Sliders", help::text(help::Key::eqSlidersView), custom_icons::kEqSliders, 16},
-          {"Curve", help::text(help::Key::eqCurveView), custom_icons::kEqCurve, 16}},
+          {"Sliders", help::text(help::Key::eqSlidersView), custom_icons::kEqSliders, kEqViewIconPx},
+          {"Curve", help::text(help::Key::eqCurveView), custom_icons::kEqCurve, kEqViewIconPx}},
       viewStyle);
   eqView_->onCellClick = [this](int index) {
     eqViewMode_ = index == 0 ? BlockEqView::View::sliders : BlockEqView::View::graph;
@@ -175,15 +194,27 @@ void BlockCard::buildBody() {
   in_.onChange = [this](float v) { services_.chain.setBlockParam(block_.blockId, "inputGain", static_cast<double>(v)); };
   out_.onChange = [this](float v) { services_.chain.setBlockParam(block_.blockId, "outputGain", static_cast<double>(v)); };
   mix_.onChange = [this](float v) { services_.chain.setBlockParam(block_.blockId, "mix", static_cast<double>(v)); };
-  for (auto* knob : {&in_, &out_, &mix_}) body_.addAndMakeVisible(*knob);
+  auto setupKnobWrap = [this](juce::Component& wrap, Knob& knob) {
+    wrap.setInterceptsMouseClicks(false, true);
+    wrap.setSize(juce::roundToInt(knob.getWidth() * kKnobScale),
+                 juce::roundToInt(knob.getHeight() * kKnobScale));
+    knob.setTopLeftPosition(0, 0);
+    if constexpr (design::kCoarsePointer) knob.setTransform(juce::AffineTransform::scale(kKnobScale));
+    wrap.addAndMakeVisible(knob);
+    body_.addAndMakeVisible(wrap);
+  };
+  setupKnobWrap(inWrap_, in_);
+  setupKnobWrap(outWrap_, out_);
+  setupKnobWrap(mixWrap_, mix_);
 
   normalize_.onClick = [this] {
     normalizeOn_ = !normalizeOn_;
     services_.chain.setBlockParam(block_.blockId, "normalize", normalizeOn_);
     syncFromBlock();
   };
+  normalize_.setSize(kNormalizeBtnSize, kNormalizeBtnSize);
   normalizeWrap_.addAndMakeVisible(normalize_);
-  normalizeWrap_.setSize(theme::kIconBoxSize, theme::kIconBoxSize);
+  normalizeWrap_.setSize(kNormalizeBtnSize, kNormalizeBtnSize);
   body_.addChildComponent(normalizeWrap_);
 
   image_.setCornerRadius(kImageRadius);
@@ -308,10 +339,14 @@ void BlockCard::syncHeader() {
   if (signature != sizeSignature_) {
     sizeSignature_ = signature;
     size_.reset();
+    auto sizeStyle = SegmentedText::selection();
+    sizeStyle.fontPx = kHeaderTextFontPx;
+    sizeStyle.height = kHeaderTextBoxH;
+    sizeStyle.padX = kHeaderTextPadX;
     if (wantCells == 2) {
       size_ = std::make_unique<SegmentedText>(
           std::vector<SegmentedText::Cell>{{"LITE", help::Key::blockSize}, {"FULL", help::Key::blockSize}},
-          SegmentedText::selection());
+          sizeStyle);
       size_->onCellClick = [this](int index) {
         slimFull_ = index == 1;
         services_.chain.setBlockSlimSize(block_.blockId, slimFull_ ? kSlimSizeFull : kSlimSizeLite);
@@ -322,7 +357,7 @@ void BlockCard::syncHeader() {
       // the setting.
       size_ = std::make_unique<SegmentedText>(
           std::vector<SegmentedText::Cell>{{slimFull_ ? "FULL" : "LITE", help::Key::blockSizeChip}},
-          SegmentedText::selection());
+          sizeStyle);
       size_->setInteractive(false);
     }
     if (size_) addAndMakeVisible(*size_);
@@ -461,7 +496,7 @@ void BlockCard::setShowInfo(bool show) {
 void BlockCard::setBodyView() {
   const auto view = body();
   if (eqEditor_) eqEditor_->setVisible(view == Body::eq);
-  for (auto* c : std::initializer_list<juce::Component*>{&inMeter_, &outMeter_, &in_, &out_, &mix_, &selectWrap_})
+  for (auto* c : std::initializer_list<juce::Component*>{&inMeter_, &outMeter_, &inWrap_, &outWrap_, &mixWrap_, &selectWrap_})
     c->setVisible(view == Body::tone);
   normalizeWrap_.setVisible(view == Body::tone && isNam() &&
                             services_.prefs.getBool(UiPrefs::kShowBlockNormalizeControl, false));
@@ -543,33 +578,33 @@ void BlockCard::layoutHeader(juce::Rectangle<int> header) {
 
 void BlockCard::layoutToneBody(juce::Rectangle<int> body) {
   const auto content = body.reduced(kBodyPadding);
-  const int knobW = theme::kKnobSizeSecondary;
+  const int knobW = inWrap_.getWidth();
   const int bottom = content.getBottom();
 
   // In rail: meter centred in the space above the knob (gap 12).
   int x = content.getX();
-  pinBottom(in_, x, knobW, bottom);
-  auto meterSlot = juce::Rectangle<int>(x, content.getY(), knobW, in_.getY() - kRailGap - content.getY());
+  pinBottom(inWrap_, x, knobW, bottom);
+  auto meterSlot = juce::Rectangle<int>(x, content.getY(), knobW, inWrap_.getY() - kRailGap - content.getY());
   inMeter_.setCentrePosition(meterSlot.getCentre());
 
   // Out rail (right-aligned): the meter stays over the Out knob whether or
   // not the normalize button widens the bottom row to its left.
   const bool normalize = normalizeWrap_.isVisible();
-  const int outRailW = knobW + (normalize ? theme::kIconBoxSize + kNormalizeGap : 0);
+  const int outRailW = knobW + (normalize ? kNormalizeBtnSize + kNormalizeGap : 0);
   const int outX = content.getRight() - outRailW;
-  pinBottom(out_, content.getRight() - knobW, knobW, bottom);
-  meterSlot = juce::Rectangle<int>(content.getRight() - knobW, content.getY(), knobW, out_.getY() - kRailGap - content.getY());
+  pinBottom(outWrap_, content.getRight() - knobW, knobW, bottom);
+  meterSlot = juce::Rectangle<int>(content.getRight() - knobW, content.getY(), knobW, outWrap_.getY() - kRailGap - content.getY());
   outMeter_.setCentrePosition(meterSlot.getCentre());
   if (normalize) {
     // Bottom-aligned with the knob, nudged up to centre on the knob face.
-    const int nudge = (knobW - theme::kIconBoxSize) / 2;
-    normalizeWrap_.setTopLeftPosition(outX, bottom - theme::kIconBoxSize - nudge);
+    const int nudge = (knobW - kNormalizeBtnSize) / 2;
+    normalizeWrap_.setTopLeftPosition(outX, bottom - kNormalizeBtnSize - nudge);
     normalize_.setTopLeftPosition(0, 0);
   }
 
   // Mix column.
   const int mixX = outX - kBodyGap - knobW;
-  pinBottom(mix_, mixX, knobW, bottom);
+  pinBottom(mixWrap_, mixX, knobW, bottom);
 
   // Centre column: artwork + meta on top, the picker spanning the bottom.
   const int centreX = x + knobW + kBodyGap;
diff --git a/plugin/ui/views/block/BlockCard.h b/plugin/ui/views/block/BlockCard.h
index 6074e6a..ca032e7 100644
--- a/plugin/ui/views/block/BlockCard.h
+++ b/plugin/ui/views/block/BlockCard.h
@@ -20,6 +20,7 @@
 #include <vector>
 
 #include "BlockEqView.h"
+#include "core/Design.h"
 #include "ToneMeta.h"
 #include "core/AsyncScope.h"
 #include "model/ChainState.h"
@@ -45,8 +46,8 @@ public:
   // chainLayout.tsx: 16px-radius card, 45px chrome header, 275px padded
   // body (the last 2px hide under the border, so 273 show).
   static constexpr int kWidth = 800;
-  static constexpr int kHeaderHeight = 45;
-  static constexpr int kBodyHeight = 275;
+  static constexpr int kHeaderHeight = design::kCoarsePointer ? 67 : 45;
+  static constexpr int kBodyHeight = design::kCoarsePointer ? 308 : 275;
   static constexpr int kBodyPadding = 16;
   static constexpr int kHeight = kHeaderHeight + kBodyHeight;
   static constexpr int kRadius = 16;
@@ -132,6 +133,7 @@ private:
   // Body (tone / info views live in \`body_\`, which dims while bypassed)
   DimGroup body_;
   LiveDotMeter inMeter_, outMeter_;
+  juce::Component inWrap_, outWrap_, mixWrap_;
   Knob in_, out_, mix_;
   juce::Component normalizeWrap_;
   ChromeIconButton normalize_{Icon::Equal, ChromeIconButton::Tone::power, help::Key::blockNormalize};
diff --git a/plugin/ui/views/block/BlockDetail.cpp b/plugin/ui/views/block/BlockDetail.cpp
index 13ebf36..7ae7418 100644
--- a/plugin/ui/views/block/BlockDetail.cpp
+++ b/plugin/ui/views/block/BlockDetail.cpp
@@ -96,8 +96,9 @@ void BlockDetail::layout() {
   const int cardTop = back_->getBottom() + kBackGap;
   const int room = getHeight() - cardTop - kPadY - card_->getHeight();
   card_->setTopLeftPosition(x, cardTop + std::max(0, room) / 2);
-  column_.setSize(getWidth(), infoOpen_ ? std::max(card_->getBottom() + kPadY, getHeight()) : getHeight());
-  if (!infoOpen_) scroller_->setViewPosition(0, 0);
+  const bool scrollable = infoOpen_ || room < 0;
+  column_.setSize(getWidth(), scrollable ? std::max(card_->getBottom() + kPadY, getHeight()) : getHeight());
+  if (!scrollable) scroller_->setViewPosition(0, 0);
 }
 
 }  // namespace t3k::ui
diff --git a/plugin/ui/views/gallery/ChainView.cpp b/plugin/ui/views/gallery/ChainView.cpp
index 24177d8..a7ec50e 100644
--- a/plugin/ui/views/gallery/ChainView.cpp
+++ b/plugin/ui/views/gallery/ChainView.cpp
@@ -4,6 +4,7 @@
 #include <cmath>
 
 #include "GalleryGeometry.h"
+#include "core/Design.h"
 #include "core/Fonts.h"
 #include "core/Paint.h"
 #include "core/Theme.h"
@@ -12,7 +13,7 @@
 namespace t3k::ui {
 
 namespace {
-constexpr int kTitleSize = 16;
+constexpr int kTitleSize = design::kCoarsePointer ? 28 : 16;
 
 template <typename T>
 void arrayMove(std::vector<T>& v, int from, int to) {
@@ -109,7 +110,17 @@ ChainView::ChainView(Services& services)
 
 ChainView::~ChainView() { services_.chain.removeListener(this); }
 
-int ChainView::tileSize() const { return gallery::tileSize(stereo()); }
+int ChainView::tileSize() const {
+  const int base = gallery::tileSize(stereo());
+  if constexpr (design::kCoarsePointer) {
+    if (scroller_ != nullptr && scroller_->getHeight() > 0) {
+      const int avail = scroller_->getHeight();
+      const int maxTile = stereo() ? (avail - gallery::kLaneGap - 16) / 2 : (avail - 24);
+      if (maxTile > 100 && maxTile < base) return maxTile;
+    }
+  }
+  return base;
+}
 
 // State
 void ChainView::chainChanged(const ChainState&) { syncFromNative(); }
@@ -180,6 +191,9 @@ void ChainView::resized() {
   if (stereo()) rail_.setBounds(area.removeFromLeft(StereoPanRail::kWidth).withSizeKeepingCentre(
       StereoPanRail::kWidth, rail_.getHeight()));
   scroller_->setBounds(area);
+  if constexpr (design::kCoarsePointer) {
+    if (left_.tileSize() != tileSize()) applyLanes();
+  }
   layoutColumn();
 }
 
@@ -241,7 +255,7 @@ void ChainView::paint(juce::Graphics& g) {
   // first tile (the lane's edge-fade inset).
   const auto font = Fonts::mono(kTitleSize);
   const int x = scroller_->getX() + gallery::kEdgeFadeWidth;
-  paint::text(g, "SIGNAL CHAIN", {x, kPadY, 300, juce::roundToInt(kTitleSize * 1.2f)}, font,
+  paint::text(g, "SIGNAL CHAIN", {x, kPadY, design::kCoarsePointer ? 560 : 300, juce::roundToInt(kTitleSize * 1.2f)}, font,
               theme::kWhite);
 }
 
diff --git a/plugin/ui/views/gallery/GalleryGeometry.h b/plugin/ui/views/gallery/GalleryGeometry.h
index 8dcc86e..14ffe83 100644
--- a/plugin/ui/views/gallery/GalleryGeometry.h
+++ b/plugin/ui/views/gallery/GalleryGeometry.h
@@ -5,11 +5,13 @@
 
 #include <juce_graphics/juce_graphics.h>
 
+#include "core/Design.h"
+
 namespace t3k::ui::gallery {
 
-inline constexpr int kTileSize = 224;
+inline constexpr int kTileSize = design::kCoarsePointer ? 290 : 224;
 // Stereo shows two lanes, so its tiles shrink to fit the fixed height.
-inline constexpr int kStereoTileSize = 160;
+inline constexpr int kStereoTileSize = design::kCoarsePointer ? 210 : 160;
 // Gap between tiles: the visible run of each connector line.
 inline constexpr int kTileGap = 24;
 // Vertical gap between the two stereo lanes.
@@ -33,7 +35,7 @@ inline int tileSize(bool stereo) { return stereo ? kStereoTileSize : kTileSize;
 
 // Plus glyph: 48 on mono tiles (224), 40 on stereo (160). Half of that is
 // the radius the routing lines run edge-to-circle against.
-inline int plusIconSize(int tile) { return tile <= kStereoTileSize ? 40 : 48; }
+inline int plusIconSize(int tile) { return tile <= 160 ? 40 : (tile >= 280 ? 58 : 48); }
 
 // Lucide's circle-plus draws its circle at r=10 inside the 24-unit viewBox,
 // so the visible ring sits 2/24 of the rendered size in from the icon's
diff --git a/plugin/ui/views/gallery/ToneTile.cpp b/plugin/ui/views/gallery/ToneTile.cpp
index f7c9939..6e43e76 100644
--- a/plugin/ui/views/gallery/ToneTile.cpp
+++ b/plugin/ui/views/gallery/ToneTile.cpp
@@ -127,11 +127,11 @@ void ToneTile::resized() {
 
   chrome_.setBounds(box.withHeight(kChromeHeight));
   const int y = kChromePad;
-  power_.setBounds(kChromePad, y, theme::kIconBoxSize, theme::kIconBoxSize);
-  remove_.setBounds(getWidth() - kChromePad - theme::kIconBoxSize, y, theme::kIconBoxSize,
-                    theme::kIconBoxSize);
-  swap_.setBounds(remove_.getX() - kChromeGap - theme::kIconBoxSize, y, theme::kIconBoxSize,
-                  theme::kIconBoxSize);
+  power_.setBounds(kChromePad, y, kChromeButtonSize, kChromeButtonSize);
+  remove_.setBounds(getWidth() - kChromePad - kChromeButtonSize, y, kChromeButtonSize,
+                    kChromeButtonSize);
+  swap_.setBounds(remove_.getX() - kChromeGap - kChromeButtonSize, y, kChromeButtonSize,
+                  kChromeButtonSize);
 
   ledSlot_.setTopLeftPosition(getWidth() - kLedInset - BlockLed::kSize,
                               getHeight() - kLedInset - BlockLed::kSize);
diff --git a/plugin/ui/views/gallery/ToneTile.h b/plugin/ui/views/gallery/ToneTile.h
index 2eec71f..2092b1d 100644
--- a/plugin/ui/views/gallery/ToneTile.h
+++ b/plugin/ui/views/gallery/ToneTile.h
@@ -7,6 +7,8 @@
 #include <juce_gui_basics/juce_gui_basics.h>
 
 #include "GalleryTile.h"
+#include "core/Design.h"
+#include "core/Theme.h"
 #include "core/AlphaTween.h"
 #include "model/ChainState.h"
 #include "widgets/BlockLed.h"
@@ -20,9 +22,10 @@ namespace t3k::ui {
 
 class ToneTile : public GalleryTile, private Pointer::Listener {
 public:
-  static constexpr int kChromeHeight = 32;
-  static constexpr int kChromePad = 4;
-  static constexpr int kChromeGap = 16;
+  static constexpr int kChromeButtonSize = design::kCoarsePointer ? 55 : theme::kIconBoxSize;
+  static constexpr int kChromeHeight = design::kCoarsePointer ? 67 : 32;
+  static constexpr int kChromePad = design::kCoarsePointer ? 6 : 4;
+  static constexpr int kChromeGap = design::kCoarsePointer ? 8 : 16;
   static constexpr int kLedInset = 8;
   static constexpr int kGlyphSize = 64;
 
diff --git a/plugin/ui/views/settings/SettingsScreen.cpp b/plugin/ui/views/settings/SettingsScreen.cpp
index d80ceff..8762154 100644
--- a/plugin/ui/views/settings/SettingsScreen.cpp
+++ b/plugin/ui/views/settings/SettingsScreen.cpp
@@ -2,6 +2,7 @@
 
 #include <cmath>
 
+#include "core/Design.h"
 #include "core/Fonts.h"
 #include "core/NoDefaultFocus.h"
 #include "core/Paint.h"
@@ -181,11 +182,27 @@ juce::Rectangle<int> SettingsScreen::columnBounds() const {
 }
 
 void SettingsScreen::layoutColumn() {
-  const auto column = columnBounds().reduced(kPadX, 0);
-  const int stackH = juce::roundToInt(stack_.heightFor(static_cast<float>(column.getWidth())));
-  const int contentH = juce::jmax(getHeight(), kPadTop + stackH + kPadBottom);
-  content_.setSize(getWidth(), contentH);
-  stack_.setBounds(column.getX(), kPadTop, column.getWidth(), stackH);
+  if constexpr (design::kCoarsePointer) {
+    constexpr float kTouchScale = 1.4f;
+    constexpr int kTouchMaxWidth = 620;
+    const float maxOuterW = juce::jmin(static_cast<float>(kTouchMaxWidth), getWidth() / kTouchScale);
+    const int logicColW = juce::jmax(200, juce::roundToInt(maxOuterW) - 2 * kPadX);
+    const int stackH = juce::roundToInt(stack_.heightFor(static_cast<float>(logicColW)));
+    const int scaledW = juce::roundToInt(logicColW * kTouchScale);
+    const int scaledH = juce::roundToInt(stackH * kTouchScale);
+    const int contentH = juce::jmax(getHeight(), kPadTop + scaledH + kPadBottom);
+    content_.setSize(getWidth(), contentH);
+    const int x = (getWidth() - scaledW) / 2;
+    stack_.setBounds(0, 0, logicColW, stackH);
+    stack_.setTransform(juce::AffineTransform::scale(kTouchScale)
+                            .translated(static_cast<float>(x), static_cast<float>(kPadTop)));
+  } else {
+    const auto column = columnBounds().reduced(kPadX, 0);
+    const int stackH = juce::roundToInt(stack_.heightFor(static_cast<float>(column.getWidth())));
+    const int contentH = juce::jmax(getHeight(), kPadTop + stackH + kPadBottom);
+    content_.setSize(getWidth(), contentH);
+    stack_.setBounds(column.getX(), kPadTop, column.getWidth(), stackH);
+  }
 }
 
 void SettingsScreen::paint(juce::Graphics& g) { g.fillAll(theme::kBlack); }
diff --git a/plugin/ui/views/settings/SystemSettingsPage.cpp b/plugin/ui/views/settings/SystemSettingsPage.cpp
index bbd3b61..5db2caa 100644
--- a/plugin/ui/views/settings/SystemSettingsPage.cpp
+++ b/plugin/ui/views/settings/SystemSettingsPage.cpp
@@ -62,6 +62,10 @@ juce::String diagnosticsCaption(const AudioDeviceState& s) {
     if (text.isNotEmpty()) text << "  \\xc2\\xb7  ";
     text << "drift: " << juce::String(s.driftPpm, 1) << " ppm";
   }
+  if (s.usbDebug.isNotEmpty()) {
+    if (text.isNotEmpty()) text << "  \\xc2\\xb7  ";
+    text << s.usbDebug;
+  }
   return text;
 }
 
diff --git a/plugin/ui/widgets/ChromeIconButton.cpp b/plugin/ui/widgets/ChromeIconButton.cpp
index d6b7174..5b46f76 100644
--- a/plugin/ui/widgets/ChromeIconButton.cpp
+++ b/plugin/ui/widgets/ChromeIconButton.cpp
@@ -87,7 +87,8 @@ void ChromeIconButton::paintButton(juce::Graphics& g, bool, bool) {
   if (fill) paint::fill(g, box, theme::kIconBoxRadius, fill->withMultipliedAlpha(alpha));
   if (border) paint::border(g, box, theme::kIconBoxRadius, border->withMultipliedAlpha(alpha));
 
-  const auto glyph = juce::Rectangle<float>(theme::kIconSize, theme::kIconSize).withCentre(box.getCentre());
+  const float glyphSize = box.getWidth() >= 50.0f ? 30.0f : (box.getWidth() >= 34.0f ? 20.0f : (box.getWidth() >= 28.0f ? 18.0f : static_cast<float>(theme::kIconSize)));
+  const auto glyph = juce::Rectangle<float>(glyphSize, glyphSize).withCentre(box.getCentre());
   if (svg_ != nullptr)
     Icons::draw(g, svg_, glyph, colour.withMultipliedAlpha(alpha));
   else if (icon_)
diff --git a/plugin/ui/widgets/ChromeTextButton.cpp b/plugin/ui/widgets/ChromeTextButton.cpp
index ffc9f36..9fbbfb9 100644
--- a/plugin/ui/widgets/ChromeTextButton.cpp
+++ b/plugin/ui/widgets/ChromeTextButton.cpp
@@ -13,8 +13,8 @@ ChromeTextButton::ChromeTextButton(juce::String label, help::Key help)
   setHelpText(help::text(help));
   setMouseCursor(juce::MouseCursor::PointingHandCursor);
   // border-box: 4px padding inside a 1px border each side.
-  const float text = Fonts::width(Fonts::mono(kFontPx), label_);
-  setSize(juce::roundToInt(text + 2 * (kPadX + 1)), theme::kTextBoxHeight);
+  const float text = Fonts::width(Fonts::mono(fontPx_), label_);
+  setSize(juce::roundToInt(text + 2 * (padX_ + 1)), theme::kTextBoxHeight);
 }
 
 void ChromeTextButton::setArmed(bool armed) {
@@ -23,6 +23,14 @@ void ChromeTextButton::setArmed(bool armed) {
   repaint();
 }
 
+void ChromeTextButton::applyMetrics(float fontPx, int padX, int height) {
+  fontPx_ = fontPx;
+  padX_ = padX;
+  const float text = Fonts::width(Fonts::mono(fontPx_), label_);
+  setSize(juce::roundToInt(text + 2 * (padX_ + 1)), height);
+  repaint();
+}
+
 void ChromeTextButton::setOpen(bool open) {
   if (open_ == open) return;
   open_ = open;
@@ -39,7 +47,7 @@ void ChromeTextButton::paintButton(juce::Graphics& g, bool, bool) {
   } else {
     paint::border(g, box, theme::kIconBoxRadius, theme::kBorder.withMultipliedAlpha(alpha));
   }
-  paint::capText(g, label_, box, Fonts::mono(kFontPx), kFontPx, fg.withMultipliedAlpha(alpha));
+  paint::capText(g, label_, box, Fonts::mono(fontPx_), fontPx_, fg.withMultipliedAlpha(alpha));
 }
 
 }  // namespace t3k::ui
diff --git a/plugin/ui/widgets/ChromeTextButton.h b/plugin/ui/widgets/ChromeTextButton.h
index 74967fc..84c542d 100644
--- a/plugin/ui/widgets/ChromeTextButton.h
+++ b/plugin/ui/widgets/ChromeTextButton.h
@@ -20,15 +20,18 @@ public:
 
   void setArmed(bool armed);
   void setOpen(bool open);
+  void applyMetrics(float fontPx, int padX, int height);
   bool isArmed() const { return armed_; }
   bool isOpen() const { return open_; }
 
   void paintButton(juce::Graphics& g, bool highlighted, bool down) override;
 
 private:
-  static constexpr float kFontPx = 12;
-  static constexpr int kPadX = 4;
+  static constexpr float kDefaultFontPx = 12;
+  static constexpr int kDefaultPadX = 4;
 
+  float fontPx_ = kDefaultFontPx;
+  int padX_ = kDefaultPadX;
   juce::String label_;
   bool armed_ = false, open_ = false;
 };
diff --git a/plugin/ui/widgets/ModelSelect.cpp b/plugin/ui/widgets/ModelSelect.cpp
index 1a4cf5a..5c778e4 100644
--- a/plugin/ui/widgets/ModelSelect.cpp
+++ b/plugin/ui/widgets/ModelSelect.cpp
@@ -12,15 +12,15 @@
 namespace t3k::ui {
 
 namespace {
-constexpr int kPadX = 12;
-constexpr int kGap = 10;
-constexpr int kChevron = 20;
-constexpr int kCountWidth = 70;
-constexpr int kDividerMarginY = 8;
-constexpr float kNameFontPx = 14;
-constexpr float kCountFontPx = 13;
-constexpr int kCountIcon = 14;
-constexpr int kCountGap = 6;
+constexpr int kPadX = design::kCoarsePointer ? 16 : 12;
+constexpr int kGap = design::kCoarsePointer ? 12 : 10;
+constexpr int kChevron = design::kCoarsePointer ? 28 : 20;
+constexpr int kCountWidth = design::kCoarsePointer ? 98 : 70;
+constexpr int kDividerMarginY = design::kCoarsePointer ? 10 : 8;
+constexpr float kNameFontPx = design::kCoarsePointer ? 20 : 14;
+constexpr float kCountFontPx = design::kCoarsePointer ? 18 : 13;
+constexpr int kCountIcon = design::kCoarsePointer ? 20 : 14;
+constexpr int kCountGap = design::kCoarsePointer ? 8 : 6;
 constexpr float kTrackRadius = 8;
 constexpr int kListGap = 4;
 constexpr int kRowPadX = 16;
diff --git a/plugin/ui/widgets/ModelSelect.h b/plugin/ui/widgets/ModelSelect.h
index 5e76730..7d616be 100644
--- a/plugin/ui/widgets/ModelSelect.h
+++ b/plugin/ui/widgets/ModelSelect.h
@@ -8,6 +8,8 @@
 
 #include <juce_gui_basics/juce_gui_basics.h>
 
+#include "core/Design.h"
+
 #include <functional>
 #include <memory>
 #include <vector>
@@ -21,8 +23,8 @@ public:
     juce::String name;
   };
 
-  static constexpr int kHeight = 36;
-  static constexpr int kRowHeight = 41;  // 12px pads + ~17px line
+  static constexpr int kHeight = design::kCoarsePointer ? 50 : 36;
+  static constexpr int kRowHeight = design::kCoarsePointer ? 56 : 41;  // 12px pads + ~17px line
   static constexpr int kMaxVisibleRows = 5;
 
   ModelSelect();
diff --git a/plugin/ui/widgets/SegmentedText.cpp b/plugin/ui/widgets/SegmentedText.cpp
index f10e5e3..6d5bd6b 100644
--- a/plugin/ui/widgets/SegmentedText.cpp
+++ b/plugin/ui/widgets/SegmentedText.cpp
@@ -9,7 +9,7 @@
 namespace t3k::ui {
 
 namespace {
-constexpr int kCellPadX = 4;
+constexpr int kDefaultCellPadX = 4;
 }  // namespace
 
 class SegmentedText::Segment : public Clickable {
@@ -23,7 +23,8 @@ public:
 
   int preferredWidth() const {
     const float content = cell_.svg != nullptr ? cell_.iconPx : Fonts::width(Fonts::mono(style_.fontPx), cell_.label);
-    return std::max(style_.minCellWidth, juce::roundToInt(content) + 2 * kCellPadX);
+    const int padX = style_.padX > 0 ? style_.padX : kDefaultCellPadX;
+    return std::max(style_.minCellWidth, juce::roundToInt(content) + 2 * padX);
   }
 
   // Fills are painted by the group (clipped to the rounded track); the cell
@@ -61,7 +62,7 @@ SegmentedText::SegmentedText(std::vector<Cell> cells, Style style) : style_(styl
     width += seg->preferredWidth();
     cells_.push_back(std::move(seg));
   }
-  setSize(width, theme::kTextBoxHeight);
+  setSize(width, style_.height > 0 ? style_.height : theme::kTextBoxHeight);
 }
 
 SegmentedText::~SegmentedText() = default;
diff --git a/plugin/ui/widgets/SegmentedText.h b/plugin/ui/widgets/SegmentedText.h
index 13f3e6c..2e584ef 100644
--- a/plugin/ui/widgets/SegmentedText.h
+++ b/plugin/ui/widgets/SegmentedText.h
@@ -24,6 +24,9 @@ public:
     std::optional<juce::Colour> track;
     // Minimum cell width (the pan rail's [S|Ø] squares up to ICON_BOX).
     int minCellWidth = 0;
+    // Optional overrides (0 / 4 keep the default chrome box metrics).
+    int height = 0;
+    int padX = 4;
   };
   // Grey idle, house-armed yellow while engaged (solo / polarity).
   static Style armed();
diff --git a/plugin/usb/ClockModel.cpp b/plugin/usb/ClockModel.cpp
index d983532..d6e34d4 100644
--- a/plugin/usb/ClockModel.cpp
+++ b/plugin/usb/ClockModel.cpp
@@ -9,8 +9,11 @@ namespace {
 // The device rate may legitimately wander a few hundred ppm, and a cold
 // start can read a little worse, but a feedback value far outside this band
 // is a garbled packet, not a clock.
-constexpr double kMinFeedbackRatio = 0.5;
-constexpr double kMaxFeedbackRatio = 2.0;
+// Clamp tightly (+/-5% = +/-50,000 ppm) so a misinterpreted or garbled
+// feedback packet cannot yank playback pacing out of the buffer headroom.
+constexpr double kMinFeedbackRatio = 0.95;
+constexpr double kMaxFeedbackRatio = 1.05;
+constexpr uint64_t kMinDriftWindowNs = 200ull * 1000 * 1000;
 
 }  // namespace
 
@@ -18,6 +21,7 @@ ClockModel::ClockModel(double nominalRate, double kp, double ki)
     : nominalRate_(nominalRate), kp_(kp), ki_(ki) {}
 
 void ClockModel::addCaptureFrames(int64_t frames, uint64_t elapsedNs) {
+  if (frames <= 0 || elapsedNs == 0) return;
   windowFrames_ += frames;
   windowNs_ += elapsedNs;
   // Keep the window bounded (~10 s) so the estimate tracks slow temperature
@@ -31,9 +35,9 @@ void ClockModel::addCaptureFrames(int64_t frames, uint64_t elapsedNs) {
 }
 
 void ClockModel::setFeedback(double framesPerPacket, int nominalPerPacket) {
-  if (nominalPerPacket <= 0) return;
+  if (nominalPerPacket <= 0 || !std::isfinite(framesPerPacket)) return;
   const double ratio = framesPerPacket / static_cast<double>(nominalPerPacket);
-  if (ratio < kMinFeedbackRatio || ratio > kMaxFeedbackRatio) return;
+  if (!std::isfinite(ratio) || ratio < kMinFeedbackRatio || ratio > kMaxFeedbackRatio) return;
   feedbackValid_ = true;
   feedbackValue_ = framesPerPacket;
   feedbackRatio_ = ratio;
@@ -48,7 +52,7 @@ void ClockModel::clearFeedback() {
 
 double ClockModel::measuredRate() const {
   if (feedbackValid_) return nominalRate_ * feedbackRatio_;
-  if (windowNs_ == 0) return nominalRate_;
+  if (windowNs_ < kMinDriftWindowNs) return nominalRate_;
   return static_cast<double>(windowFrames_) * 1e9 / static_cast<double>(windowNs_);
 }
 
diff --git a/plugin/usb/PcmConvert.cpp b/plugin/usb/PcmConvert.cpp
index bfe21ff..049178c 100644
--- a/plugin/usb/PcmConvert.cpp
+++ b/plugin/usb/PcmConvert.cpp
@@ -34,12 +34,36 @@ constexpr void writeSlot24In32(int32_t v, uint8_t* p) {
   p[3] = static_cast<uint8_t>((v >> 16) & 0xff);
 }
 
+constexpr int16_t readInt16(const uint8_t* p) {
+  return static_cast<int16_t>(static_cast<uint16_t>(p[0]) |
+                              (static_cast<uint16_t>(p[1]) << 8));
+}
+
+constexpr void writeInt16(int16_t v, uint8_t* p) {
+  p[0] = static_cast<uint8_t>(v & 0xff);
+  p[1] = static_cast<uint8_t>((v >> 8) & 0xff);
+}
+
+constexpr float int16ToFloat(int16_t v) {
+  return static_cast<float>(v) * (1.0f / 32768.0f);
+}
+
+constexpr int16_t floatToInt16(float f) {
+  if (f != f) return 0;
+  const float scaled = f * 32768.0f;
+  if (scaled >= 32767.0f) return 32767;
+  if (scaled <= -32768.0f) return -32768;
+  return static_cast<int16_t>(scaled);
+}
+
 }  // namespace
 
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
@@ -49,7 +73,9 @@ void wireToFloat(const uint8_t* src, float* dst, size_t frames, int channels,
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
diff --git a/plugin/usb/UsbAudioStream.cpp b/plugin/usb/UsbAudioStream.cpp
index 189767c..016e361 100644
--- a/plugin/usb/UsbAudioStream.cpp
+++ b/plugin/usb/UsbAudioStream.cpp
@@ -34,13 +34,21 @@ UsbAudioStream::UsbAudioStream(const StreamConfig& config, const Options& option
       callback_(callback),
       clock_(static_cast<double>(config.sampleRate)),
       framesPerPacket_(config.nominalFramesPerPacket(config.speed)),
-      bytesPerFrame_(config.bytesPerFrame()),
+      captureChannels_(std::max<int>(1, config.effectiveCaptureChannels())),
+      playbackChannels_(std::max<int>(1, config.effectivePlaybackChannels())),
+      strideChannels_(std::max(captureChannels_, playbackChannels_)),
+      captureSubslot_(std::max<int>(1, config.effectiveCaptureSubslot())),
+      playbackSubslot_(std::max<int>(1, config.effectivePlaybackSubslot())),
+      captureBytesPerFrame_(config.captureBytesPerFrame()),
+      playbackBytesPerFrame_(config.playbackBytesPerFrame()),
       targetFill_(std::max<size_t>(options.ringFrames / 2, 1)),
-      captureRing_(options.ringFrames, config.bytesPerFrame()),
+      captureRing_(options.ringFrames, static_cast<size_t>(config.captureBytesPerFrame())),
       // Pacing may add a frame to the nominal URB (plan section 6.4), so the
-      // callback buffers must hold one more frame than callbackFrames().
-      inScratch_(static_cast<size_t>(callbackFrames() + 2) * config.channels, 0.0f),
-      outScratch_(static_cast<size_t>(callbackFrames() + 2) * config.channels, 0.0f) {}
+      // callback buffers must hold extra headroom beyond callbackFrames().
+      inScratch_(static_cast<size_t>(callbackFrames() + 2) * strideChannels_, 0.0f),
+      outScratch_(static_cast<size_t>(callbackFrames() + 2) * strideChannels_, 0.0f),
+      inWireFloat_(static_cast<size_t>(callbackFrames() + 2) * captureChannels_, 0.0f),
+      outWireFloat_(static_cast<size_t>(callbackFrames() + 2) * playbackChannels_, 0.0f) {}
 
 int UsbAudioStream::callbackFrames() const {
   return options_.packetsPerUrb * framesPerPacket_;
@@ -61,9 +69,14 @@ void UsbAudioStream::prepareCaptureUrb(Urb& urb) {
   urb.packetLengths.assign(options_.packetsPerUrb, 0);
   urb.packetActual.assign(options_.packetsPerUrb, 0);
   urb.packetStatus.assign(options_.packetsPerUrb, 0);
-  // Capture packets tolerate +/-1 frame (plan section 6.3): ask for the max
-  // and believe actual_length on reap.
-  const uint32_t packetMax = static_cast<uint32_t>((framesPerPacket_ + 1) * bytesPerFrame_);
+  // Capture packets tolerate +/-1 frame (plan section 6.3): ask for the max,
+  // capped by the endpoint's wMaxPacketSize so usbfs never returns -EMSGSIZE.
+  int maxCaptureFrames = framesPerPacket_ + 1;
+  if (config_.captureMaxPacketSize > 0 && captureBytesPerFrame_ > 0) {
+    const int epMaxFrames = static_cast<int>(config_.captureMaxPacketSize) / captureBytesPerFrame_;
+    if (epMaxFrames > 0) maxCaptureFrames = std::min(maxCaptureFrames, epMaxFrames);
+  }
+  const uint32_t packetMax = static_cast<uint32_t>(maxCaptureFrames * captureBytesPerFrame_);
   for (uint32_t& len : urb.packetLengths) len = packetMax;
   urb.buffer.assign(packetMax * options_.packetsPerUrb, 0);
 }
@@ -96,41 +109,86 @@ void UsbAudioStream::preparePlaybackUrb(Urb& urb) {
   // the integrator can latch at +1 with the ring pinned at target (every
   // callback one frame short, 2026-10-28).
   const int nominalTotal = callbackFrames();
-  const int total =
-      config_.playbackSynchronous
+  // Check wMaxPacketSize: if the playback endpoint cannot carry even one
+  // extra frame per packet (e.g. Hotone Jogg UAC1 FS 288-byte OUT ep at
+  // 48 kHz 2ch 24-bit), submitting +1 frame triggers -EMSGSIZE (errno 90) and
+  // traps the URB in retryQueue_. Keep those endpoints at nominal cadence.
+  int maxPlayFramesPerPacket = framesPerPacket_ + 1;
+  if (config_.playbackMaxPacketSize > 0 && playbackBytesPerFrame_ > 0) {
+    const int epMaxFrames =
+        static_cast<int>(config_.playbackMaxPacketSize) / playbackBytesPerFrame_;
+    if (epMaxFrames > 0) maxPlayFramesPerPacket = epMaxFrames;
+  }
+  const bool fixedPacketSize =
+      config_.playbackSynchronous || maxPlayFramesPerPacket <= framesPerPacket_;
+  // Scratch and JUCE audio buffers hold callbackFrames() + 2 frames; clamp so
+  // pacing skew can never overflow them or exceed wMaxPacketSize.
+  const int rawTotal =
+      fixedPacketSize
           ? nominalTotal
-          : std::max(1, clock_.playbackFramesPerPacket(
-                            nominalTotal, captureRing_.readAvailable(), targetFill_));
+          : clock_.playbackFramesPerPacket(
+                nominalTotal, captureRing_.readAvailable(), targetFill_);
+  const int maxExtra = std::min(2, std::max(0, maxPlayFramesPerPacket - framesPerPacket_));
+  const int total = std::clamp(rawTotal, std::max(1, nominalTotal - 2), nominalTotal + maxExtra);
   const int adjust = total - nominalTotal;
 
   size_t bytes = 0;
   for (int p = 0; p < options_.packetsPerUrb; ++p) {
-    const int frames = std::max(0, framesPerPacket_ + (p == options_.packetsPerUrb - 1
-                                                           ? adjust
-                                                           : 0));
-    urb.packetLengths[p] = static_cast<uint32_t>(frames * bytesPerFrame_);
+    int frames = std::max(0, framesPerPacket_ + (p == options_.packetsPerUrb - 1
+                                                     ? adjust
+                                                     : 0));
+    if (config_.playbackMaxPacketSize > 0 && playbackBytesPerFrame_ > 0) {
+      frames = std::min(frames, maxPlayFramesPerPacket);
+    }
+    urb.packetLengths[p] = static_cast<uint32_t>(frames * playbackBytesPerFrame_);
     bytes += urb.packetLengths[p];
   }
   urb.buffer.assign(bytes, 0);
 
-  // Run the DSP directly into the URB: capture ring in, wire bytes out. The
-  // only intermediate copy in the whole path is the capture ring (D3).
-  const int frames = static_cast<int>(bytes / static_cast<size_t>(bytesPerFrame_));
-  wireScratch_.resize(static_cast<size_t>(frames) * bytesPerFrame_);
+  // Run the DSP directly into the URB: capture ring in, wire bytes out.
+  // Supports asymmetric channel counts (e.g. 1 IN / 2 OUT) while keeping the
+  // Callback stride uniform at max(captureChannels, playbackChannels).
+  const int frames = static_cast<int>(bytes / static_cast<size_t>(playbackBytesPerFrame_));
+  wireScratch_.resize(static_cast<size_t>(frames) * static_cast<size_t>(captureBytesPerFrame_));
   // Output policy (plan M2.2): a short capture repeats the last frame rather
   // than handing the DSP a hole, and the underrun is counted.
   captureRing_.readOrRepeat(wireScratch_.data(), static_cast<size_t>(frames));
   playbackStats_.ringUnderruns = captureRing_.underruns();
-  pcm::wireToFloat(wireScratch_.data(), inScratch_.data(), static_cast<size_t>(frames),
-                   config_.channels, config_.subslotBytes);
-  std::fill(outScratch_.begin(), outScratch_.end(), 0.0f);
-  callback_.process(inScratch_.data(), outScratch_.data(), frames, config_.channels);
-  pcm::floatToWire(outScratch_.data(), urb.buffer.data(), static_cast<size_t>(frames),
-                   config_.channels, config_.subslotBytes);
+  if (captureChannels_ == strideChannels_ && playbackChannels_ == strideChannels_) {
+    pcm::wireToFloat(wireScratch_.data(), inScratch_.data(), static_cast<size_t>(frames),
+                     captureChannels_, captureSubslot_);
+    std::fill(outScratch_.begin(), outScratch_.end(), 0.0f);
+    callback_.process(inScratch_.data(), outScratch_.data(), frames, strideChannels_);
+    pcm::floatToWire(outScratch_.data(), urb.buffer.data(), static_cast<size_t>(frames),
+                     playbackChannels_, playbackSubslot_);
+  } else {
+    inWireFloat_.resize(static_cast<size_t>(frames) * static_cast<size_t>(captureChannels_));
+    outWireFloat_.resize(static_cast<size_t>(frames) * static_cast<size_t>(playbackChannels_));
+    pcm::wireToFloat(wireScratch_.data(), inWireFloat_.data(), static_cast<size_t>(frames),
+                     captureChannels_, captureSubslot_);
+    std::fill(inScratch_.begin(), inScratch_.end(), 0.0f);
+    for (int f = 0; f < frames; ++f) {
+      for (int c = 0; c < captureChannels_; ++c) {
+        inScratch_[static_cast<size_t>(f) * strideChannels_ + c] =
+            inWireFloat_[static_cast<size_t>(f) * captureChannels_ + c];
+      }
+    }
+    std::fill(outScratch_.begin(), outScratch_.end(), 0.0f);
+    callback_.process(inScratch_.data(), outScratch_.data(), frames, strideChannels_);
+    for (int f = 0; f < frames; ++f) {
+      for (int c = 0; c < playbackChannels_; ++c) {
+        outWireFloat_[static_cast<size_t>(f) * playbackChannels_ + c] =
+            outScratch_[static_cast<size_t>(f) * strideChannels_ + c];
+      }
+    }
+    pcm::floatToWire(outWireFloat_.data(), urb.buffer.data(), static_cast<size_t>(frames),
+                     playbackChannels_, playbackSubslot_);
+  }
 }
 
 void UsbAudioStream::handleCapture(Urb& urb) {
   ++captureStats_.urbsReaped;
+  captureStats_.lastUrbStatus = urb.status;
   // One URB-level error (e.g. -ECONNRESET after DISCARDURB, or a protocol
   // error) counts as one xrun; the per-packet checks below would otherwise
   // report the same failure once per packet.
@@ -156,18 +214,18 @@ void UsbAudioStream::handleCapture(Urb& urb) {
     ++captureStats_.packets;
     // Xrun check against the nominal packet with the documented +/-1 frame
     // tolerance (the allocation is nominal+1; actual_length decides).
-    const uint32_t nominal = static_cast<uint32_t>(framesPerPacket_ * bytesPerFrame_);
+    const uint32_t nominal = static_cast<uint32_t>(framesPerPacket_ * captureBytesPerFrame_);
     const uint32_t actual = urb.packetActual[p];
-    const uint32_t tolerance = static_cast<uint32_t>(bytesPerFrame_);
+    const uint32_t tolerance = static_cast<uint32_t>(captureBytesPerFrame_);
     if (!urbError && (urb.packetStatus[p] != 0 || actual + tolerance < nominal ||
                       actual > nominal + tolerance)) {
       noteXrun(captureStats_);
     }
     if (actual > 0 && urb.packetStatus[p] == 0) {
       captureRing_.writeDropOldest(urb.buffer.data() + offset,
-                                   actual / static_cast<size_t>(bytesPerFrame_));
+                                   actual / static_cast<size_t>(captureBytesPerFrame_));
       captureStats_.bytesTransferred += actual;
-      framesInUrb += actual / bytesPerFrame_;
+      framesInUrb += actual / captureBytesPerFrame_;
     }
     offset += urb.packetLengths[p];
   }
@@ -201,9 +259,11 @@ void UsbAudioStream::updateDriftStats() {
 
 void UsbAudioStream::handleFeedback(Urb& urb) {
   ++feedbackStats_.urbsReaped;
+  feedbackStats_.lastUrbStatus = urb.status;
   const size_t fbBytes = std::max<uint8_t>(config_.feedbackBytes, 1);
   size_t offset = 0;
   const uint8_t* lastValid = nullptr;
+  uint32_t lastValidActual = 0;
 
   // Walk the URB's own packet count, not options_.packetsPerUrb: the
   // feedback URB carries kFeedbackPackets (its own 8-packet cadence) no
@@ -218,6 +278,7 @@ void UsbAudioStream::handleFeedback(Urb& urb) {
       ++feedbackStats_.feedbackErrors;
     } else {
       lastValid = urb.buffer.data() + offset;
+      lastValidActual = actual;
       ++feedbackStats_.feedbackPackets;
     }
     offset += urb.packetLengths[p];
@@ -228,6 +289,13 @@ void UsbAudioStream::handleFeedback(Urb& urb) {
     return;  // a URB with no usable packet: keep the previous estimate
   }
 
+  uint32_t rawFb = 0;
+  const size_t copyBytes = std::min<size_t>(std::min<uint32_t>(lastValidActual, 4u), fbBytes);
+  for (size_t b = 0; b < copyBytes; ++b) {
+    rawFb |= static_cast<uint32_t>(lastValid[b]) << (b * 8);
+  }
+  feedbackStats_.lastFeedbackRaw = rawFb;
+  feedbackStats_.feedbackBytesSeen = static_cast<uint8_t>(lastValidActual);
   const double value = ClockModel::parseFeedback(lastValid, config_.feedback16_16);
   clock_.setFeedback(value, framesPerPacket_);
   feedbackStats_.feedbackValue = value;
@@ -237,6 +305,7 @@ void UsbAudioStream::handleFeedback(Urb& urb) {
 
 void UsbAudioStream::handlePlayback(Urb& urb) {
   ++playbackStats_.urbsReaped;
+  playbackStats_.lastUrbStatus = urb.status;
   const bool urbError = urb.status != 0;
   if (urbError) noteXrun(playbackStats_);
   if (!urbError && lastPlaybackStartFrame_ >= 0) {
@@ -451,6 +520,9 @@ bool UsbAudioStream::pumpOnce(int timeoutMs) {
   }
   urb->inFlight = false;
   if (isDeviceGone(urb->status)) {
+    StreamStats& stats =
+        urb->isFeedback ? feedbackStats_ : (urb->isCapture ? captureStats_ : playbackStats_);
+    stats.lastUrbStatus = urb->status;
     running_ = false;  // unplug: stop resubmitting (plan pitfall 4)
     return true;
   }
diff --git a/plugin/usb/UsbAudioStream.h b/plugin/usb/UsbAudioStream.h
index 3bdad0b..53495a0 100644
--- a/plugin/usb/UsbAudioStream.h
+++ b/plugin/usb/UsbAudioStream.h
@@ -118,6 +118,8 @@ class UsbAudioStream {
   const StreamStats& playbackStats() const { return playbackStats_; }
   const StreamStats& feedbackStats() const { return feedbackStats_; }
   ClockModel& clock() { return clock_; }
+  bool feedbackEnabled() const { return feedbackEnabled_; }
+  size_t retryQueueSize() const { return retryQueue_.size(); }
 
   int inFlightCount() const;
 
@@ -149,7 +151,13 @@ class UsbAudioStream {
   Callback& callback_;
   ClockModel clock_;
   int framesPerPacket_;
-  int bytesPerFrame_;
+  int captureChannels_;
+  int playbackChannels_;
+  int strideChannels_;
+  int captureSubslot_;
+  int playbackSubslot_;
+  int captureBytesPerFrame_;
+  int playbackBytesPerFrame_;
   size_t targetFill_;
 
   std::vector<std::unique_ptr<Urb>> urbs_;
@@ -159,6 +167,8 @@ class UsbAudioStream {
   AudioRing captureRing_;
   std::vector<float> inScratch_;
   std::vector<float> outScratch_;
+  std::vector<float> inWireFloat_;
+  std::vector<float> outWireFloat_;
   std::vector<uint8_t> wireScratch_;
 
   StreamStats captureStats_;
diff --git a/plugin/usb/UsbAudioTypes.h b/plugin/usb/UsbAudioTypes.h
index 306ee61..f378204 100644
--- a/plugin/usb/UsbAudioTypes.h
+++ b/plugin/usb/UsbAudioTypes.h
@@ -28,16 +28,29 @@ struct StreamConfig {
   UsbSpeed speed = UsbSpeed::high;
   uint32_t sampleRate = 48000;
   uint8_t channels = 2;
-  /** Bytes per sample slot on the wire: 3 = packed 24-bit LE, 4 = 32-bit slot
-      with bitResolution significant bits. Read from bSubslotSize; never
-      assume (the plan's pitfall 3). */
+  /** Per-direction overrides for asymmetric interfaces (e.g. Hotone Jogg
+      1 IN / 2 OUT). 0 falls back to the shared field above. */
+  uint8_t captureChannels = 0;
+  uint8_t playbackChannels = 0;
+  /** Bytes per sample slot on the wire: 2 = 16-bit LE, 3 = packed 24-bit LE,
+      4 = 32-bit slot with bitResolution significant bits. Read from
+      bSubslotSize; never assume (the plan's pitfall 3). */
   uint8_t subslotBytes = 3;
+  uint8_t captureSubslotBytes = 0;
+  uint8_t playbackSubslotBytes = 0;
   /** bBitResolution from the Type I format descriptor (e.g. 24). */
   uint8_t bitResolution = 24;
+  uint8_t captureBitResolution = 0;
+  uint8_t playbackBitResolution = 0;
   /** Data endpoint addresses including the direction bit (0 = absent, so a
       capture-only or playback-only device is expressible). */
   uint8_t playbackEndpoint = 0x02;
   uint8_t captureEndpoint = 0x81;
+  /** Maximum isochronous packet payload (bytes) from wMaxPacketSize (0 = unset).
+      Linux usbdevfs returns -EMSGSIZE (errno 90) if any submitted packet exceeds
+      this limit (seen on Hotone Jogg UAC1 Full-Speed playback ep=0x02). */
+  uint16_t playbackMaxPacketSize = 0;
+  uint16_t captureMaxPacketSize = 0;
   /** Explicit feedback endpoint address, or 0 for implicit feedback. */
   uint8_t feedbackEndpoint = 0;
   /** The playback data endpoint is isochronous with sync type Synchronous
@@ -63,6 +76,26 @@ struct StreamConfig {
   /** AudioControl interface number (wIndex low byte of class requests). */
   uint8_t controlInterface = 0;
 
+  uint8_t effectiveCaptureChannels() const {
+    return captureChannels > 0 ? captureChannels : channels;
+  }
+  uint8_t effectivePlaybackChannels() const {
+    return playbackChannels > 0 ? playbackChannels : channels;
+  }
+  uint8_t effectiveCaptureSubslot() const {
+    return captureSubslotBytes > 0 ? captureSubslotBytes : subslotBytes;
+  }
+  uint8_t effectivePlaybackSubslot() const {
+    return playbackSubslotBytes > 0 ? playbackSubslotBytes : subslotBytes;
+  }
+  int captureBytesPerFrame() const {
+    return static_cast<int>(effectiveCaptureChannels()) *
+           static_cast<int>(effectiveCaptureSubslot());
+  }
+  int playbackBytesPerFrame() const {
+    return static_cast<int>(effectivePlaybackChannels()) *
+           static_cast<int>(effectivePlaybackSubslot());
+  }
   int bytesPerFrame() const { return channels * subslotBytes; }
   /** Frames per packet at the nominal rate and cadence. */
   int nominalFramesPerPacket(const UsbSpeed speed) const {
@@ -104,6 +137,10 @@ struct StreamStats {
       queue instead of shortening the pool permanently. */
   uint64_t submitFailures = 0;
   uint64_t submitRetries = 0;
+  /** Diagnostics surfaced to Android logs and the on-screen USB Direct readout. */
+  int lastUrbStatus = 0;
+  uint32_t lastFeedbackRaw = 0;
+  uint8_t feedbackBytesSeen = 0;
 };
 
 }  // namespace t3k::usb
diff --git a/plugin/usb/android/UsbfsTransport.cpp b/plugin/usb/android/UsbfsTransport.cpp
index cbb63bc..ea45b41 100644
--- a/plugin/usb/android/UsbfsTransport.cpp
+++ b/plugin/usb/android/UsbfsTransport.cpp
@@ -52,6 +52,9 @@ bool UsbfsTransport::submit(Urb* urb) {
   KernelUrb* k = kernelFor(urb, true);
   if (k == nullptr) return false;
   k->urb->type = USBDEVFS_URB_TYPE_ISO;
+  // Prefer ISO_ASAP on Android 14 HCDs, but fall back cleanly to flags=0 if
+  // the kernel rejects ISO_ASAP with EINVAL.
+  k->urb->flags = useIsoAsap_.load() ? USBDEVFS_URB_ISO_ASAP : 0;
   k->urb->endpoint = urb->endpoint;
   k->urb->buffer = urb->buffer.data();
   k->urb->buffer_length = static_cast<int>(urb->buffer.size());
@@ -66,7 +69,19 @@ bool UsbfsTransport::submit(Urb* urb) {
     packets[p].status = 0;
   }
   if (::ioctl(fd_, USBDEVFS_SUBMITURB, k->urb) < 0) {
-    USB_LOG("err: SUBMITURB ep=0x%02x errno=%d", urb->endpoint, errno);
+    int err = errno;
+    if (err == EINVAL && useIsoAsap_.load()) {
+      useIsoAsap_.store(false);
+      k->urb->flags = 0;
+      if (::ioctl(fd_, USBDEVFS_SUBMITURB, k->urb) == 0) {
+        USB_LOG("info: SUBMITURB ep=0x%02x fell back to flags=0", urb->endpoint);
+        return true;
+      }
+      err = errno;
+    }
+    lastSubmitErrno_.store(err);
+    USB_LOG("err: SUBMITURB ep=0x%02x errno=%d asap=%d", urb->endpoint, err,
+            useIsoAsap_.load() ? 1 : 0);
     return false;
   }
   return true;
@@ -96,10 +111,14 @@ Urb* UsbfsTransport::reap(int timeoutMs) {
       }
       return urb;
     }
-    if (errno != EAGAIN && errno != EWOULDBLOCK) {
-      if (!deviceGone_) {
-        deviceGone_ = true;
-        USB_LOG("stream: device gone (REAPURB errno=%d)", errno);
+    const int err = errno;
+    if (err == EINTR) {
+      continue;
+    }
+    if (err != EAGAIN && err != EWOULDBLOCK) {
+      lastReapErrno_.store(err);
+      if (!deviceGone_.exchange(true)) {
+        USB_LOG("stream: device gone (REAPURB errno=%d)", err);
       }
       return nullptr;
     }
@@ -134,8 +153,10 @@ bool UsbfsTransport::control(const CtrlRequest& req, std::vector<uint8_t>& respo
   }
   const int n = ::ioctl(fd_, USBDEVFS_CONTROL, &ctrl);
   if (n < 0) {
+    const int err = errno;
+    lastControlErrno_.store(err);
     USB_LOG("err: CONTROL type=0x%02x req=0x%02x errno=%d", req.bmRequestType,
-            req.bRequest, errno);
+            req.bRequest, err);
     return false;
   }
   response.assign(buf, buf + n);
diff --git a/plugin/usb/android/UsbfsTransport.h b/plugin/usb/android/UsbfsTransport.h
index e100f01..d58e3f1 100644
--- a/plugin/usb/android/UsbfsTransport.h
+++ b/plugin/usb/android/UsbfsTransport.h
@@ -11,6 +11,7 @@
 
 #include <linux/usbdevice_fs.h>
 
+#include <atomic>
 #include <map>
 #include <memory>
 #include <string>
@@ -34,6 +35,11 @@ class UsbfsTransport : public UrbTransport {
       ioctl error. */
   void clearDeviceGone() { deviceGone_ = false; }
 
+  int lastReapErrno() const { return lastReapErrno_.load(); }
+  int lastSubmitErrno() const { return lastSubmitErrno_.load(); }
+  int lastControlErrno() const { return lastControlErrno_.load(); }
+  bool usingIsoAsap() const { return useIsoAsap_.load(); }
+
   /** Class/standard control transfer (plan section 6.2). */
   bool control(const CtrlRequest& req, std::vector<uint8_t>& response);
 
@@ -59,7 +65,11 @@ class UsbfsTransport : public UrbTransport {
   KernelUrb* kernelFor(Urb* urb, bool create);
 
   int fd_;
-  bool deviceGone_ = false;
+  std::atomic<bool> deviceGone_{false};
+  std::atomic<int> lastReapErrno_{0};
+  std::atomic<int> lastSubmitErrno_{0};
+  std::atomic<int> lastControlErrno_{0};
+  std::atomic<bool> useIsoAsap_{true};
   std::map<Urb*, std::unique_ptr<KernelUrb>> map_;
 };
 
`;
