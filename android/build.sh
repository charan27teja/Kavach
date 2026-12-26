#!/bin/sh
# Builds the app with the portable tools in %LOCALAPPDATA%\Android (see README.md). Usage: sh android/build.sh [gradle task...]
A="$(cygpath -m "$LOCALAPPDATA")/Android"; cd "$(dirname "$0")" || exit 1
export JAVA_HOME="${JAVA_HOME_ANDROID:-$A/jdk21}" ANDROID_HOME="${ANDROID_HOME:-$A/Sdk}"
if [ -f gradlew ]; then sh ./gradlew "${@:-assembleDebug}"; else "$A/gradle-9.9.4/bin/gradle" "${@:-assembleDebug}"; fi
