#!/bin/bash
set -e

echo "=== Installing Android SDK & Build Tools on VPS ==="
apt-get install -y unzip wget openjdk-17-jdk

mkdir -p /opt/android-sdk/cmdline-tools
if [ ! -d "/opt/android-sdk/cmdline-tools/latest" ]; then
  wget -q https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip -O /tmp/cmdline-tools.zip
  unzip -q -o /tmp/cmdline-tools.zip -d /opt/android-sdk/cmdline-tools
  rm -rf /opt/android-sdk/cmdline-tools/latest
  mv /opt/android-sdk/cmdline-tools/cmdline-tools /opt/android-sdk/cmdline-tools/latest
  rm -f /tmp/cmdline-tools.zip
fi

export ANDROID_HOME=/opt/android-sdk
export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools

echo "=== Accepting Licenses & Installing Platforms ==="
yes | sdkmanager --licenses || true
sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0"

echo "sdk.dir=/opt/android-sdk" > /var/www/audiodrop/apps/mobile/android/local.properties

echo "=== Building Android Release APK ==="
cd /var/www/audiodrop/apps/mobile/android
chmod +x gradlew
./gradlew assembleRelease

echo "=== Copying Built APK ==="
cp app/build/outputs/apk/release/app-release.apk /var/www/audiodrop/apps/mobile/dist/audiodrop-release.apk || true
echo "=== Android APK Build Complete ==="
