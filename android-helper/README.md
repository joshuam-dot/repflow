# Repflow Health 4.1 for Android 14 and later

The optional Android helper is read-only and has no internet permission. Samsung Health must first [share your chosen categories with Health Connect](https://developer.samsung.com/health/health-connect-faq.html). Sync your phone and watch. Steps use calendar days. Sleep totals use noon to noon. The helper reads the last 14 local days including today, which can be incomplete. Sleep stages and workout heart rate use the longest matching session. Workout pulse needs heart rate and exercise permissions.

## Set up automatic sync

1. Update the Repflow web app first. In your usual Chrome profile check your workout history. Install this APK over the existing helper and keep the web app installed.
2. In Repflow Health choose the categories to sync. Steps and sleep are preselected. Tap **Pair for automatic sync** and approve the requested Health Connect permissions.
3. Tap **Copy pairing key**, then **Continue pairing in Repflow**. In Chrome, press and hold the key field and choose **Paste**. Choose whether to show recovery suggestions and tap **Pair and import**. Keep the key private. If you started pairing before updating and the key is gone, tap **Stop automatic sync and erase key** in the helper, then pair again. This leaves your workout log intact. If sync is already working, no new key is needed.
4. Return to Repflow Health and tap **Add Repflow Sync shortcut**. Confirm the Android prompt. Use that shortcut to refresh and open your existing log. If your launcher does not support pinning, use **Sync and open Repflow** in the helper. The ordinary browser icon just opens the log.
5. Optionally tap **Enable daily refresh**. This requires [background access](https://developer.android.com/health-and-fitness/health-connect/read-data) on Android 15 or compatible updated Android 14 devices. Android schedules this job and can delay it. The helper holds one encrypted snapshot as a fallback for up to 48 hours. Opening the shortcut requests a fresh read first. The browser imports when opened and unlocked, never while it is closed. Requiring verification for each read disables daily jobs.

**More → Samsung Health** shows the last imported reading time and the recovery toggle. Fresh readings replace earlier synced totals for the same date. Manual values and corrections take priority. Recovery hints compare recent sleep and activity and never adjust training automatically. To change categories or end sync, tap **Stop automatic sync and erase key** in the helper and **Disconnect this browser** in Repflow. Revoke permissions in Android Health Connect. Existing diary entries remain until separately removed.

## Privacy and manual import

Copying is optional. Type the key if you share your clipboard across devices or use a clipboard history tool. The helper marks the clip [sensitive](https://developer.android.com/develop/ui/views/touch-and-input/copy-paste) to hide the Android preview. After a minute it tries to clear that specific clip while in focus or on return. This cannot erase clipboard history elsewhere.

Android Keystore and a non-exportable browser key protect AES-GCM transfers. The one-time key is never put in a URL, backup or server request. The encrypted payload travels in a URL fragment that Chrome may retain in history. Use a trusted, locked device and your own Chrome profile. Ordinary app storage is separate from transfer encryption. Enable Repflow's local encryption and privacy lock in Settings for more protection. Automatic readings are excluded from Repflow's cloud snapshots. Local encrypted exports can include them when you select settings and nutrition. Photos and pairing keys stay on your device.

For manual import, choose **Read Health Connect**. Open the encrypted preview or save the encrypted file. Enter the separate 16-digit code in Repflow and review your selection. The preview and pairing display clear after five minutes away. Manual imports can be included in the optional encrypted personal backup.

This is a separately signed APK distributed outside Google Play. Package ID `io.github.joshuamdot.repflow.health`. Signing certificate SHA-256 `ba0abced86d689b28df0166365063e04ebb5014186029c2f68bd37f0c2f05bcb`.

## Local build

Use a recent JDK on Windows. The project layout uses android-helper for these sources, pwa/icon-192.png as the icon, and tmp/android-tools for build inputs. Supply these artifacts under tmp/android-tools.

- android.jar from [Robolectric Android 14](https://repo.maven.apache.org/maven2/org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar)
- aapt2.exe extracted from [Google AAPT2](https://dl.google.com/dl/android/maven2/com/android/tools/build/aapt2/8.7.3-12006047/aapt2-8.7.3-12006047-windows.jar)
- r8.jar from [Google R8](https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.7.18/r8-8.7.18.jar)
- apksig.jar from [Google apksig](https://dl.google.com/dl/android/maven2/com/android/tools/build/apksig/8.7.3/apksig-8.7.3.jar)

Run build.ps1 with -JdkBin pointing to the JDK bin directory. The script creates a local signing identity on first build. Keep signing.p12 and signing.dpapi private and backed up separately. A different identity cannot update an installed copy signed by another key. Do not publish private keys or build directories.
