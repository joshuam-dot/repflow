# Repflow Health for Android 14 and later

Optional companion to the Repflow web app. Version 3 supports Android device verification before each read. Enable it in the helper using your biometric or Android screen lock. It stays off until enabled. Clear any preview and code after importing. No biometric data is stored by Repflow. It requests only Android Health Connect read permissions for selected categories. Version 2 adds optional daily weight, active energy, distance, resting and average heart rate, longest exercise heart rate and sleep stages. Exercise analysis also requires heart rate access. Samsung Health needs permission to write the chosen data. In Samsung Health, open Settings → Health Connect → App permissions → Samsung Health. Sync the phone and watch first. See the [Samsung Health FAQ](https://developer.samsung.com/health/health-connect-faq.html) and [Health Connect setup](https://developer.android.com/health-and-fitness/health-connect/get-started).

Read data while the helper is open. The source is limited to Samsung Health. The last 14 local days include today, which may be incomplete. Sleep is aggregated from noon to noon to keep a typical overnight session together. Steps cover calendar days. Samsung Health and Health Connect can differ because of synchronization timing and how days are grouped.

The helper has no internet permission. It blocks normal screenshots, clears the preview after five minutes in the background, and only transfers totals when requested. Open in Repflow passes encrypted daily values to Chrome in a URL fragment. A fragment may appear in browser history. Version 2 uses AES-GCM with a new random 16-digit code per transfer. Enter that code in Repflow, including leading zeros. Links and files use the same protection. For a file instead, choose Save local JSON file and use More → Samsung Health in your usual Repflow profile. Keep the file private. Review the selected values before import. The web app stores steps with settings and sleep with the nutrition diary. Automatic strength backups exclude them. You can include these categories in a manual encrypted export or separately enabled encrypted personal backup. Revoke the helper's permissions in Health Connect settings at any time.

This is a separately signed APK distributed outside Google Play. Package ID `io.github.joshuamdot.repflow.health`. Signing certificate SHA-256 `ba0abced86d689b28df0166365063e04ebb5014186029c2f68bd37f0c2f05bcb`.

## Local build

Use a recent JDK on Windows. The project layout uses android-helper for these sources, pwa/icon-192.png as the icon, and tmp/android-tools for build inputs. Supply these artifacts under tmp/android-tools.

- android.jar from [Robolectric Android 14](https://repo.maven.apache.org/maven2/org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar)
- aapt2.exe extracted from [Google AAPT2](https://dl.google.com/dl/android/maven2/com/android/tools/build/aapt2/8.7.3-12006047/aapt2-8.7.3-12006047-windows.jar)
- r8.jar from [Google R8](https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.7.18/r8-8.7.18.jar)
- apksig.jar from [Google apksig](https://dl.google.com/dl/android/maven2/com/android/tools/build/apksig/8.7.3/apksig-8.7.3.jar)

Run build.ps1 with -JdkBin pointing to the JDK bin directory. The script creates a local signing identity on first build. Keep signing.p12 and signing.dpapi private and backed up separately. A different identity cannot update an installed copy signed by another key. Do not publish private keys or build directories.
