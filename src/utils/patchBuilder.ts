import { FIX_MODULES, type PatchParams } from '../data/usbFixData';
import { VERIFIED_HOTONE_PATCH } from '../data/verifiedPatch';

export function getVerifiedFullPatch(): string {
  return VERIFIED_HOTONE_PATCH;
}

export function buildUnifiedPatch(selectedIds: string[], params: PatchParams): string {
  // When all modules are selected, return the exact git-diff-verified patch
  // tested against takiviko/tone3000-plugin (android-port) with g++ -std=c++17.
  if (selectedIds.length === FIX_MODULES.length && params.bufferFrames === 192 && params.urbsInFlight === 4 && params.allow44100) {
    return VERIFIED_HOTONE_PATCH;
  }

  const active = FIX_MODULES.filter((m) => selectedIds.includes(m.id));
  if (active.length === 0) {
    return '# 尚未勾選任何修復項目，請在左側啟用至少一項修復模組。\n';
  }

  const header = [
    '# TONE3000 USB Direct Repair Patch (Customized preview)',
    '# Target repo : https://github.com/takiviko/tone3000-plugin (branch: android-port)',
    '# Target rig  : Hotone Jogg (1 IN / 2 OUT, 24-bit, 44.1/48 kHz) + Xiaoxin Pad Pro 2022 (Android 14)',
    `# Parameters  : bufferFrames=${params.bufferFrames}, urbsInFlight=${params.urbsInFlight}, usbQueueMs=${params.usbQueueMs}, allow44100=${params.allow44100}`,
    `# Included    : ${active.map((m) => m.index + ':' + m.id).join(', ')}`,
    '# Tip         : Use the "已驗證完整 Patch" tab to download the full git-apply-ready diff.',
    '',
  ].join('\n');

  const body = active
    .map((m) => `# === [${m.index}] ${m.title} ===\n${m.buildDiff(params)}`)
    .join('\n\n');

  return `${header}${body}\n`;
}

export function buildGithubActionsWorkflow(): string {
  return `name: Build TONE3000 Android APK (Hotone Jogg Patched)

on:
  workflow_dispatch:
  push:
    branches: [main]
    paths:
      - ".github/workflows/build-android.yml"
      - "public/tone3000-hotone-jogg-usb-direct.patch"

jobs:
  build-android:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout patch repo
        uses: actions/checkout@v4

      - name: Clone takiviko/tone3000-plugin (android-port) with submodules
        run: |
          git clone --depth 1 --branch android-port --recurse-submodules --shallow-submodules \\
            https://github.com/takiviko/tone3000-plugin.git t3k-src

      - name: Apply Hotone Jogg USB Direct patch
        run: |
          git -C t3k-src apply --check "$GITHUB_WORKSPACE/public/tone3000-hotone-jogg-usb-direct.patch"
          git -C t3k-src apply "$GITHUB_WORKSPACE/public/tone3000-hotone-jogg-usb-direct.patch"
          echo "Hotone Jogg USB Direct patch applied successfully."

      - name: Sync NAM Core 0.7.0 & nam-a2-engine (ARM NEON SIMD)
        run: |
          git -C t3k-src/plugin/NeuralAmpModelerCore fetch --depth 1 origin a17870c3b0dfc0a3a49dc053d6f34d6bd2e7a018
          git -C t3k-src/plugin/NeuralAmpModelerCore checkout -f FETCH_HEAD
          git -C t3k-src/plugin/NeuralAmpModelerCore submodule update --init --recursive --depth 1
          rm -rf t3k-src/plugin/nam-a2-engine
          git clone --depth 1 https://github.com/tone-3000/nam-a2-engine.git t3k-src/plugin/nam-a2-engine
          git -C t3k-src/plugin/nam-a2-engine fetch --depth 1 origin 69e58b70d9c1bbc76befe88be1ecf23bf3603db3
          git -C t3k-src/plugin/nam-a2-engine checkout -f FETCH_HEAD

      - name: Install host dependencies for juceaide
        run: |
          sudo apt-get update
          sudo apt-get install -y build-essential git pkg-config libfreetype-dev libfontconfig1-dev

      - name: Set up JDK 21
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '21'

      - name: Set up Android SDK, NDK 27.2.12479018 & CMake 4.1.2
        shell: bash
        run: |
          SDK_DIR="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          echo "Using Android SDK at: $SDK_DIR"
          SDKMANAGER=$(command -v sdkmanager || find "$SDK_DIR/cmdline-tools" -name sdkmanager -type f 2>/dev/null | head -n 1)
          if [ -z "$SDKMANAGER" ]; then
            echo "sdkmanager not found; downloading command-line tools..."
            mkdir -p "$SDK_DIR/cmdline-tools"
            curl -sSL -o /tmp/cmdline-tools.zip \\
              https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
            unzip -q /tmp/cmdline-tools.zip -d /tmp/cmdline-tools
            mv /tmp/cmdline-tools/cmdline-tools "$SDK_DIR/cmdline-tools/latest"
            SDKMANAGER="$SDK_DIR/cmdline-tools/latest/bin/sdkmanager"
          fi
          yes | "$SDKMANAGER" --sdk_root="$SDK_DIR" --licenses > /dev/null || true
          "$SDKMANAGER" --sdk_root="$SDK_DIR" \\
            "platforms;android-36" \\
            "build-tools;36.0.0" \\
            "platform-tools" \\
            "ndk;27.2.12479018" \\
            "cmake;4.1.2"
          echo "ANDROID_HOME=$SDK_DIR" >> "$GITHUB_ENV"
          echo "ANDROID_SDK_ROOT=$SDK_DIR" >> "$GITHUB_ENV"
          echo "sdk.dir=$SDK_DIR" > t3k-src/android/local.properties

      - name: Configure TONE3000 publishable key (Secret or official community key)
        shell: bash
        env:
          SECRET_KEY: \${{ secrets.T3K_PUBLISHABLE_KEY }}
        run: |
          KEY="$SECRET_KEY"
          if [ -n "$KEY" ]; then
            echo "Using repository secret T3K_PUBLISHABLE_KEY."
          else
            KEY="$(curl -fsSL https://raw.githubusercontent.com/tone-3000/tone3000-plugin/main/.env.example \\
              | sed -n 's/^T3K_PUBLISHABLE_KEY=//p' | head -n 1 | tr -d '\\r')"
            if [ -n "$KEY" ]; then
              echo "Using TONE3000 official community publishable key."
            else
              echo "::warning::Could not fetch community T3K_PUBLISHABLE_KEY; login will be disabled in this APK."
            fi
          fi
          if [ -n "$KEY" ]; then
            printf 'T3K_PUBLISHABLE_KEY=%s\\n' "$KEY" > t3k-src/.env
            echo "T3K_PUBLISHABLE_KEY=$KEY" >> "$GITHUB_ENV"
          fi

      - name: Build Debug APK (DSP compiled at -O3)
        working-directory: t3k-src/android
        run: |
          chmod +x ./gradlew
          ./gradlew :app:assembleDebug --no-daemon

      - name: Upload APK artifact
        uses: actions/upload-artifact@v4
        with:
          name: tone3000-hotone-jogg-debug-apk
          path: t3k-src/android/app/build/outputs/apk/debug/*.apk
`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
