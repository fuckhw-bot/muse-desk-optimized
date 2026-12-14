# QA 2.3.1

Android CI Verify tag failed for 2.3.0: versionCode was 20230, CI expects major*10000+minor*100+patch = 20300.
Bumped all channels to 2.3.1 / Android versionCode 20301 (desktop package.json + lockfile top two, Android gradle/Manifest/APP_VERSION/UpdateManager, NAS manifest/server.py/cmd/main, README). CI verify logic simulated locally: tag=2.3.1 versionName=2.3.1 versionCode=20301 expected=20301 PASS. Not pushed/tagged.
