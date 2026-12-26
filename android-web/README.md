# Pehara Android practice client

This is source for a platform WebView app. It has two launcher entries, one for residents and one for crews. The native activities use separate processes and WebView storage. They reuse the phone listener's existing report, outbox, pairing and task flows. There is no officer login, dispatch endpoint or provider integration in this app.

## Build boundary

The project targets API 35 and requires Android 9 or later with a current Android System WebView. The Android SDK, Gradle and Android Gradle Plugin are required for an APK. No wrapper, signing keys or certificates are included. Do not put credentials in the project. The default build has no destination and displays a configuration message.

On an approved Android build machine with the required tooling already cached, set `practiceOrigin` in the ignored `android-web/gradle.properties` to the dedicated phone listener's HTTPS origin, including its port when nonstandard. Use a trusted certificate and a canonical lowercase hostname with no trailing slash, path or default port. Keep the officer listener private. Run `gradle --offline assembleDebug` from this directory. This build and installation have not been performed here.

## Host checks

From the repository root, with an existing JDK, run the following to check only the pure Java origin and navigation rules.

```powershell
javac -d tmp/android-check android-web/src/main/java/org/kavach/practice/MobileScope.java android-web/checks/ScopeTest.java
java -cp tmp/android-check org.kavach.practice.ScopeTest
```

## Device acceptance still required

1. Open Resident on the trusted practice network. Start with fictional details. Decline GPS and microphone, then check typed submission. Check explicit permission prompts and recording on a second attempt.
2. Wait for offline access, submit a report offline, close and reopen the app, then reconnect. Match one receipt, the original evidence and the desk headcount. Check Quick report separately.
3. An officer must approve a practice assignment. Paste the fresh pairing link into Crew. Check that an unrelated host, expired link and reused link fail. Pairing is session-only. QR links opened by a phone camera run in the browser, which has separate storage from the Android client.
4. Accept the task, report a blockage, clear it, and record a partial pickup. Check the remaining count in Resident. Test backgrounding, rotation and process restart. Expired sessions must request a fresh pairing. Never rely on a cached assignment.
5. Verify cleartext, foreign origins and officer navigation are blocked. Confirm no external warning, dispatch or evacuation action is available. Record the device, WebView version and results before treating the app as verified.
