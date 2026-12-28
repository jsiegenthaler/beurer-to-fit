# beurer-to-fit

Convert a **Beurer HealthManager Pro** CSV export (weight / body composition and blood pressure) into **FIT files** that you can import into **Garmin Connect** with the exact date **and time** of every measurement.

FIT (Flexible and Interoperable Data Transfer) is Garmin's own openly published file format for fitness and health data, not exclusive to Garmin Connect.

Four versions are provided to convert the CSV file to FIT files: two run directly on an iPhone / iPad (**Shortcuts + Scriptable** and **Scriptable**, using the free [Scriptable](https://scriptable.app) app, which runs JavaScript scripts on iOS), and two on a computer (**Node.js** and **Java**). The two Scriptable versions are built specifically around Garmin Connect's iOS quirks (the `.tcx` naming workaround, the Import Data page, Garmin's sign-in page) and are less likely to suit a different destination as-is. The Node.js and Java versions just write plain `.fit` files, so they're useful for feeding other software that reads FIT too (see [Other apps that can use FIT files](#other-apps-that-can-use-fit-files) further down).

- **Weight file**: weight, BMI, body fat, body water, muscle, bone mass, metabolic age
- **Blood pressure file**: systolic, diastolic, mean arterial pressure, pulse, irregular heartbeat
- No extra libraries or packages: all you need is the Scriptable app (iPhone / iPad), Node.js or Java (computer).
- Nothing is uploaded anywhere: the conversion runs entirely on your own device.

> **Not affiliated.** This is an independent hobby project. It is not affiliated with, endorsed by or supported by Beurer GmbH or Garmin Ltd. "Beurer", "HealthManager Pro", "Garmin" and "Garmin Connect" are trademarks of their respective owners and are used here only to describe what the tool works with.
>
> **Not a medical device.** Values are passed on as Beurer exports them. Do not use this tool as a basis for medical decisions.

## Why

Garmin Connect's built-in CSV import for weight has no time-of-day column, so every imported measurement lands at midnight UTC. A FIT file carries the exact timestamp, and Garmin Connect's **Import Data** accepts it. HealthManager Pro can export all its measurements as CSV, but not as FIT. This tool bridges the two.

## Quick start

### 1. Export from the Beurer app

In **HealthManager Pro**: **Menu** (top left) > **Export data** (in the **Services** section). Alternatively, open any measurement category, e.g. **Weight**, scroll down and select **Show all measurements** > **Menu** (top right) > **Export**; both open the same Export screen.

On the Export screen, choose the period using **Start date** and **End date** → choose the categories **Blood pressure** and/or **Weight** → select the format **CSV** and tap **Share**. This opens the iOS **share sheet**: the panel that lists the apps and actions you can send a file to.

With [incremental mode](#scriptable-iphone--ipad) (on by default in the Scriptable versions), you can leave the dates as they are: readings that were already converted are skipped. Then the only setting to change on each export is **Format**, from the default **PDF** to **CSV**.

Use the file exactly as the app writes it; do not edit it. Save the file, or open it with one of the versions below from the share sheet (see [Convert](#2-convert)).

### 2. Convert

Pick one of the four versions, listed in order of preference, and provide it with the CSV file:

**1. Shortcuts + Scriptable** (directly on your iPhone / iPad, **recommended**: fully automatic and silent, no tap needed once set up): see [Shortcuts + Scriptable](#shortcuts--scriptable-iphone--ipad) below.

**2. Scriptable** (on your iPhone / iPad, without a Shortcut, run by hand or from the share sheet; simpler to set up, but from the share sheet it asks where to save and needs a tap to open Garmin Connect): see [Scriptable](#scriptable-iphone--ipad) below.

**3. Node.js** (on a computer running Node.js 16 or newer; developed and tested with Node.js 22; download [`beurer-to-fit.js`](https://github.com/jsiegenthaler/beurer-to-fit/blob/master/beurer-to-fit.js))

```
node beurer-to-fit.js examples/sample-export.csv
```

**4. Java** (on a computer running Java 8 or newer; get `beurer-to-fit.jar` from the [Releases](../../releases) page, or see [Building the jar](#building-the-jar))

```
java -jar beurer-to-fit.jar examples/sample-export.csv
```

These commands use the sample file included in this repository. To convert your own export, replace `examples/sample-export.csv` with the path to your file, e.g. `node beurer-to-fit.js "C:\Users\me\Downloads\HealthManager Pro Export.csv"` (use quotes if the path contains spaces).

The two Scriptable versions save the FIT files to Downloads (plain Scriptable from the share sheet asks where); the Node.js and Java versions write them next to the CSV (or into the folder you give as a second argument). One file is created per category found in the export. The two Scriptable versions (see [below](#shortcuts--scriptable-iphone--ipad)) use short, fixed names, with a `.tcx` extension so iOS lets you select them in Garmin Connect's file picker; the Node.js and Java versions name them after the CSV, with a `.fit` extension — same FIT content either way, the Scriptable names are just shorter and easier to read on a phone screen. If that exact name is already taken in the save folder (an earlier, not-yet-imported run), `-2`, `-3`, ... is added, so a repeat conversion never silently overwrites a file you haven't imported yet:

| Category in the CSV | Scriptable output (or `-2`, `-3`, ... if taken) | Node.js / Java output               |
| -------------------- | ------------------------------------------------ | ------------------------------------ |
| Weight                | `BeurerWeight.tcx`                                | `<export name>_Weight.fit`           |
| Blood pressure        | `BeurerBloodPressure.tcx`                         | `<export name>_Blood_Pressure.fit`   |

A CSV with only one of the two categories works too, and then only that file is created. Example output (shortened) from the Node.js version:

```
Time zone: Europe/Berlin
Weight:
  line 15: 79.6 kg, bmi 24.6, fat 18.9 %, water 55 %, muscle 31.36 kg (39.4 %), bone 3.2 kg, met.age -, 2026-09-01T05:10:00Z (UTC)
  line 16: 79.2 kg, bmi 24.4, fat 18.7 %, water 55.2 %, muscle 31.36 kg (39.6 %), bone 3.2 kg, met.age -, 2026-09-03T05:05:00Z (UTC)
  ...
  Wrote 6 measurement(s) to examples/sample-export_Weight.fit
Blood pressure:
  line 27: 118/78 mmHg, MAP 91, pulse 64, rhythm regular, 2026-09-02T05:30:00Z (UTC)
  ...
  line 31: 127/84 mmHg, MAP 98, pulse 71, rhythm irregular, 2026-09-07T17:40:00Z (UTC)
  Wrote 5 measurement(s) to examples/sample-export_Blood_Pressure.fit
```

### 3. Import into Garmin Connect

The FIT file is imported into [Garmin Connect](https://connect.garmin.com/) **on the web**, in a browser such as Safari or Chrome. **The Garmin Connect mobile app cannot import files**, so on an iPhone or iPad use Safari, not the app.

**Getting to the [_Import Data_](https://connect.garmin.com/app/import-data) page:**

- **Scriptable:** the Scriptable versions open the [Garmin Connect Import Data](https://connect.garmin.com/app/import-data) page directly for you. [Shortcuts + Scriptable](#shortcuts--scriptable-iphone--ipad) opens it on its own; plain [Scriptable](#scriptable-iphone--ipad) opens it with the **Open Garmin Connect** button in its last popup.
- **Manually** (e.g. after Node.js or Java): open [Garmin Connect](https://connect.garmin.com/) **on the web** → _Upload or Import Activity_ (the upload cloud icon) → _Import Data_, or go straight to [Import Data](https://connect.garmin.com/app/import-data).

However you get to _Import Data_, you still need to select the file(s) and click the _Import Data_ button to run the import.

**On an iPhone or iPad** the file selector greys out `.fit` files, so they cannot be selected. This is an iOS quirk of the web page's file filter, not a problem with the file. Garmin reads a file by its content, not by its name, so a FIT file **renamed to `.tcx` or `.gpx`** can be selected and imports normally (both tested on an iPhone). Both Scriptable versions ([Shortcuts + Scriptable](#shortcuts--scriptable-iphone--ipad), recommended, and [Scriptable](#scriptable-iphone--ipad)) name their files `.tcx` for this reason. To import `.fit` files from the Node.js or Java version on a phone, rename them to `.tcx` or `.gpx` in the Files app first.

Garmin Connect will process the file and show _Import Complete_ once successful.

- After import, the data will immediately be visible in Garmin Connect Health Stats.
- **Weight: re-importing the same measurement never overwrites existing data, and Garmin Connect is smarter about it than you might expect, but watch for records with fewer fields:**
  - **Same timestamp, different tools:** entries are kept side by side, not merged. The author ran a second tool (WeightSyncr) daily, and this tool weekly or monthly for the same scale's full readings (weight, BMI, fat, water, muscle, bone). Since version 3.3.0, WeightSyncr syncs body fat and BMI alongside weight; earlier versions synced weight only. Garmin Connect then shows two entries for the days that overlap — one with weight, body fat and BMI from the daily WeightSyncr sync, one with the full set of values from this tool, including water, muscle and bone — making the "keep this one" record easy to spot. Delete the record with fewer fields, as explained below.
  - **Same timestamp, identical values, imported again** (e.g. re-running this tool on an overlapping export): Garmin Connect recognises the exact duplicate and shows only one record, not two.
  - **Same timestamp, but the values differ from what's already there** (e.g. a re-export that now has body fat where the earlier one didn't): a new, separate record is added rather than replacing the existing one.

  In short: re-running a weight import that overlaps a previous one never overwrites or corrupts existing data, and often Garmin Connect quietly avoids adding a second record at all.

  **However, when two records share the same timestamp and one has fewer fields than the other** (e.g. one imported via WeightSyncr with only weight, BMI and body fat, and one imported via this tool with the full set), **the missing fields affect the graphs in Garmin Connect.** Confirmed by testing: Skeletal Muscle Mass, Bone Mass and Body Water % were no longer shown in the graphs for that weigh-in, because the WeightSyncr record could not supply them. In this situation, delete the record with fewer fields in Garmin Connect: show the **Weight** graph at the **1d** (one day) scale, then open the menu (vertical ellipsis) → _Delete a Weigh-In_. Deleting is only possible while the weight graph is shown at the 1 day scale.

- **Blood pressure: re-importing the same measurement is not corrupting, but it is not de-duplicated either — be careful.** Confirmed by testing: importing the exact same reading three times creates three identical entries, all at the same timestamp, not one. Unlike weight, re-running a blood pressure import over a period you've already imported **will** leave real duplicates behind, so for blood pressure it's worth exporting only the period since your last import, or deleting the overlapping entries afterwards. The two Scriptable versions offer an **incremental mode** (see [below](#scriptable-iphone--ipad)) built for exactly this. It is on by default: the first run converts everything, and later runs only add readings that are new since the last run.

## Shortcuts + Scriptable (iPhone / iPad)

**This is the recommended way on iPhone / iPad**, built for full, silent automation: a small Apple Shortcut receives the CSV from Beurer's share sheet, hands it to a Scriptable script (`Beurer-to-Garmin.js`) to do the conversion, and then opens Garmin Connect's _Import Data_ page in Safari with the generated FIT file — renamed `.tcx`, so iOS lets you select it — ready and waiting in Downloads. In practice: export from HealthManager Pro, share it, and the next thing you see is Garmin Connect's import page with the file to pick.

This Shortcuts-based approach is needed because **a Scriptable script run directly from the share sheet cannot reliably open another app** (Safari, to reach Garmin Connect) on its own — the [Scriptable section](#scriptable-iphone--ipad) below works around that with a button needing one tap. **An Apple Shortcut can** open another app by itself, so wrapping the conversion in a one-step Shortcut removes even that tap. The script never shows a popup: Siri/Shortcuts cannot display Scriptable's alerts, so any problem is returned as plain text instead, via the Shortcut's own output, not a popup on screen. When run with no file at all (started from the Home Screen or Siri with nothing to process), it does nothing and sets no output, on purpose, so the Shortcut never needs an _If has input_ check around this step; a real problem, such as a file that isn't a usable Beurer export, still comes back as visible `Error: ...` text.

Setup:

1. Install the free [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) app from the App Store.
2. On your iPhone / iPad, open the plain-text script **[Beurer-to-Garmin.js](https://raw.githubusercontent.com/jsiegenthaler/beurer-to-fit/master/Beurer-to-Garmin.js)** in Safari. This is the Shortcut version of the script; `beurer-to-fit.scriptable.js` is for the [Scriptable](#scriptable-iphone--ipad) version without a Shortcut. Touch and hold the text, tap **Select All**, then **Copy**. In Scriptable, tap **+** to create a new script, paste, and name the script **Beurer-to-Garmin** (tap the title at the top to rename it). Alternatively, save the file into the Scriptable folder in iCloud Drive with the Files app.
   Tip: a `.js` file is a plain text file. You can change the file extension to `.txt` and send it to your phone as an email attachment, then copy and paste its content into Scriptable. If you have an iPad linked to the same Apple account, setting up on the iPad is easier due to the larger screen size.
3. In Scriptable's settings (gear icon) open _File Bookmarks_, add a bookmark named **Downloads** and choose your Downloads folder. A **file bookmark** is Scriptable's saved permission to read and write a folder, so scripts can save there without asking each time. This script requires it — unlike the other Scriptable version, it does not fall back to asking where to save.
4. Make the Apple Shortcut, as described in [Make the Apple Shortcut](#make-the-apple-shortcut) below.
5. Export the CSV in HealthManager Pro and choose your Shortcut in the share sheet. It saves the FIT file(s) — named `.tcx`, for the same iOS file-picker reason as the Scriptable version — to Downloads, and opens Garmin Connect's _Import Data_ page in Safari, where you select the file(s) (see [Import into Garmin Connect](#3-import-into-garmin-connect)).

### Make the Apple Shortcut

The Shortcut has three actions: it receives the CSV from the share sheet, runs the Scriptable script on it, and opens Garmin Connect's _Import Data_ page. You build it once in Apple's **Shortcuts** app (steps written for iOS 27.3; preinstalled on iPhone / iPad; if you deleted it, get it again from the [App Store](https://apps.apple.com/app/shortcuts/id915249334)). Do steps 1 to 3 of the setup above first, so that Scriptable and the script already exist.

1. Open **Shortcuts** and tap **+** to create a new shortcut (bottom centre on an iPhone, top right on an iPad).
2. Tap the name at the top (e.g. "New Shortcut"), choose **Rename** and call it **Garmin Importer**. This is the name you will pick in the share sheet.
3. Make it appear in the share sheet: a new shortcut opens with the action search panel expanded; swipe it down to collapse it and reveal the **ⓘ** (details) button at the bottom. Tap **ⓘ**, turn on **Show in Share Sheet**, then tap the **✓** (check mark, top right) to save and close. A first action, _Receive **Apps and 18 more** from **Share Sheet**_, appears at the top.
4. Tap the blue **Apps and 18 more**, tap **Clear**, select **Files** only, and close the list. In the same action, leave _If there's no input_ at **Continue**: the script simply does nothing when there's no file.
5. Add the conversion: tap **Search** at the bottom, type **Run Script**, and choose **Run Script** from **Scriptable**. Tap **Script** and choose **Beurer-to-Garmin**. The script receives the shared file as **Shortcut Input**, the output of the first action.
6. Add the Garmin page: tap **Search**, type **Open URLs**, add it, tap **URL** and enter `https://connect.garmin.com/app/import-data`.
7. Optional: to see a confirmation (e.g. `Saved: BeurerWeight.tcx`) or an error message, add **Quick Look** between _Run Script_ and _Open URLs_; it shows the **Script Result** of the Scriptable script. This adds one popup, so the flow is no longer fully silent; a good choice while you test, and you can remove it later.
8. Tap **<** (top left) to close the shortcut editor. The shortcut is saved automatically.

To use it, export the CSV in HealthManager Pro, tap **Share**, and choose **Garmin Importer** in the share sheet (scroll down the list of actions if you don't see it; you can add it to your favourites with _Edit Actions_).

**Nothing is left cluttering your device from this.** The CSV that iOS hands to the script when it runs this way is a temporary copy — not the original file in Beurer's app, and not something that ends up in Downloads — and iOS cleans it up on its own shortly afterwards. The only file this run adds to Downloads is the generated `.tcx`. The `PROCESSED_CSV_SUFFIX` rename described below only does anything visible when the script is started **manually** on a real file, e.g. one already sitting in Downloads (see the [Scriptable section](#scriptable-iphone--ipad) below); from the share sheet there's nothing persistent to rename.

**Incremental mode (`INCREMENTAL`):** the same feature as in the [Scriptable section](#scriptable-iphone--ipad) below, and configured the same way — see **Incremental mode** there for the full explanation, including why it particularly matters for blood pressure and its "simple watermark, not a full sync" limitation. It is on by default here too, so both scripts behave the same. Here it always has a folder to work with, since this script requires the Downloads bookmark to run at all. To convert everything again, delete `beurer-to-garmin-state.json` from the Downloads folder.

When Safari opens the _Import Data_ page, Garmin Connect may occasionally ask you to sign in again (Garmin's single sign-on, or SSO, page); that's normal and outside this tool's control.

The script also runs standalone inside Scriptable (useful for testing), but without a Shortcut around it there is no share sheet entry point and nothing opens Garmin Connect afterwards.

**You don't need to change any settings: the defaults work.** Change one only if you have a reason to, by editing its line near the top of the script in Scriptable.

Settings at the top of the script:

| Setting                      | Default                         | Meaning                                                                                                             |
| ---------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `TIME_ZONE`                  | `null`                          | Time zone of the measurement times, e.g. `'Europe/London'`; `null` is the device's time zone                        |
| `SAVE_FOLDER_BOOKMARK`       | `'Downloads'`                   | Name of the required Scriptable file bookmark for the save folder                                                   |
| `FILE_EXTENSION`             | `'tcx'`                         | Extension of the saved files: `'tcx'` or `'gpx'` (both selectable on iOS), or `'fit'` for real `.fit` names         |
| `RENAME_PROCESSED_CSV`       | `true`                          | After a successful conversion, rename the source CSV (append `PROCESSED_CSV_SUFFIX`); `false` keeps the name        |
| `PROCESSED_CSV_SUFFIX`       | `'.processed'`                  | Text appended to a converted CSV's name, e.g. `export.csv` -> `export.csv.processed`                                |
| `AUTODELETE`                 | `false`                         | Delete this script's own old `.tcx` files from the Downloads bookmark before writing new ones; off by default       |
| `AUTODELETE_AGE_HOURS`       | `24 * 7` (7 days)               | How old (in hours) one of this script's own `.tcx` files must be before `AUTODELETE` removes it                     |
| `INCREMENTAL`                | `true`                          | Only convert measurements newer than the last successful run, per category, instead of every measurement every time |
| `INCREMENTAL_STATE_FILE`     | `'beurer-to-garmin-state.json'` | Where the last-seen timestamps are stored, inside the Downloads bookmark folder                                     |
| `OUTPUT_NAME_WEIGHT`         | `'BeurerWeight'`                | Base name of the saved weight file, e.g. `BeurerWeight.tcx`                                                         |
| `OUTPUT_NAME_BLOOD_PRESSURE` | `'BeurerBloodPressure'`         | Base name of the saved blood pressure file                                                                          |

**AUTODELETE** only ever removes files this script itself created — those matching `OUTPUT_NAME_WEIGHT` or `OUTPUT_NAME_BLOOD_PRESSURE` (optionally followed by `-2`, `-3`, ...) with the `FILE_EXTENSION` extension, e.g. `BeurerWeight.tcx` or `BeurerWeight-2.tcx` — in the Downloads bookmark folder. It never touches the source CSV, its renamed `.processed` copy, the incremental state file, or any other file, and it runs before saving, so a new run's own output is never at risk even with a very short age. Turn it on if you run this daily or weekly and don't want old `.tcx` files to pile up in Downloads; leave it off (the default) to keep a full local history of every file this tool has produced.

## Scriptable (iPhone / iPad)

`beurer-to-fit.scriptable.js` does the same conversion inside the free [Scriptable](https://scriptable.app) app, so you can go straight from the Beurer app on your phone to files you can import into Garmin Connect.

> **Tip: for a fully silent flow, use [Shortcuts + Scriptable](#shortcuts--scriptable-iphone--ipad) instead.** Run from the share sheet, this version asks where to save each file and needs one tap to open Garmin Connect. The Shortcuts + Scriptable version saves straight to Downloads and opens Garmin Connect's _Import Data_ page on its own, with no popups. This version is still useful if you prefer to start the conversion by hand in Scriptable.

1. Install the free [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) app from the App Store. On your iPhone / iPad, open the plain-text script **[beurer-to-fit.scriptable.js](https://raw.githubusercontent.com/jsiegenthaler/beurer-to-fit/master/beurer-to-fit.scriptable.js)** in Safari. Touch and hold the text, tap **Select All**, then **Copy**. In Scriptable, tap **+**, paste, and name the script (tap the title at the top to rename it), e.g. **Beurer to FIT**.
   Tip: a `.js` file is a plain text file. You can change the file extension to `.txt` and send it to your phone as an email attachment, then copy and paste its content into Scriptable. If you have an iPad linked to the same Apple account, setting up on the iPad is easier due to the larger screen size.
2. To run it from the share sheet: in the script's settings select **File URLs** under _Share Sheet_ > _Share Sheet Inputs_. Leave **Always Run in App** **off**: in testing, with it on, sharing a file to the script showed nothing at all, while with it off the script ran normally.
3. Optional: in Scriptable's settings (gear icon) open _File Bookmarks_, add a bookmark named **Downloads** and choose your Downloads folder. The script then saves the files there without asking, and when you start it by hand it lists the newest CSV files of that folder to choose from. A bookmark made in Scriptable's settings only works when the script runs inside the Scriptable app, so **from the share sheet the script asks where to save each file** (the Files picker usually opens where you saved last). This cannot currently be avoided: the Shortcuts app's _Create File Bookmark_ action only bookmarks a single file, not a folder (confirmed by testing), so it cannot stand in for a Downloads bookmark there. To avoid the save dialogs, use [Shortcuts + Scriptable](#shortcuts--scriptable-iphone--ipad): run through a Shortcut, the script can use the Downloads bookmark and saves without asking.
4. Export the CSV in HealthManager Pro and choose Scriptable in the share sheet. Or run the script in Scriptable: with the Downloads bookmark it lists the newest `HealthManager…csv` files, newest first and with all other files hidden; without it, the Files picker opens (only CSV files can be selected, other files are greyed out, which iOS does not let an app change).
5. The script shows how many measurements it found and then saves the files (or asks where to save them). Its last popup has an **Open Garmin Connect** button that opens the _Import Data_ page in Safari (with [Shortcuts + Scriptable](#shortcuts--scriptable-iphone--ipad) this page opens on its own, with no tap), where you select the files (see [Import into Garmin Connect](#3-import-into-garmin-connect)). Alternatively, transfer the files to a PC (e.g. by email) and import them there.

**The saved files are named `.tcx`, but they are FIT files.** iOS greys out `.fit` files in a web page's file selector, and Garmin identifies a file by its content, so the `.tcx` name only makes the file selectable. `.gpx` works the same way (set `FILE_EXTENSION` to `'gpx'`; see the table below), but `.tcx` is the default: `.gpx` is commonly claimed by other GPS apps on an iOS device (hiking, mapping, tracking apps), so a `.gpx` file is more likely to be offered to the wrong app or confuse the user about what it is, while `.tcx` normally has no such association. Other programs may still take such a file for GPX or TCX, so do not open it in a GPS viewer. If you transfer the files to a PC, a FIT file with a different extension is read correctly there too, and you can also rename them back to `.fit`.

**You don't need to change any settings: the defaults work.** Change one only if you have a reason to, by editing its line near the top of the script in Scriptable.

Settings at the top of the script:

| Setting                      | Default                                        | Meaning                                                                                                                                                                              |
| ---------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `TIME_ZONE`                  | `null`                                         | Time zone of the measurement times, e.g. `'Europe/London'`; `null` is the device's time zone                                                                                         |
| `FILE_EXTENSION`             | `'tcx'`                                        | Extension of the saved files: `'tcx'` or `'gpx'` (both selectable on iOS), or `'fit'` for real `.fit` names                                                                          |
| `SAVE_FOLDER_BOOKMARK`       | `'Downloads'`                                  | Name of the Scriptable file bookmark for the save folder (only usable when the script runs inside the Scriptable app)                                                                    |
| `SHOW_DIAGNOSTICS`           | `true`                                         | Show progress popups (_file received_, _converted_) when a file arrives from the share sheet or Shortcuts; set to `false` once everything works                                      |
| `PICK_CSV_ONLY`              | `true`                                         | When you start the script by hand, the Files picker shows only CSV files (it can filter by file type, not by file name); `false` shows all files                                     |
| `OPEN_GARMIN_IMPORT`         | `'safari'`                                     | The last popup gets an _Open Garmin Connect_ button: `'safari'` opens the Safari app, `'inapp'` a browser view inside Scriptable, `'off'` no button                                  |
| `GARMIN_IMPORT_URL`          | `'https://connect.garmin.com/app/import-data'` | The page the button opens                                                                                                                                                            |
| `AUTO_OPEN_GARMIN`           | `false`                                        | `true` opens the Garmin page right after saving, without the final popup and its button (needs `OPEN_GARMIN_IMPORT` not `'off'`)                                                     |
| `RECENT_FILES_FROM_BOOKMARK` | `true`                                         | When started by hand: list the newest CSV files of the bookmark folder (other files hidden) instead of the Files picker; _Other file..._ in the list opens the picker                |
| `CSV_NAME_PREFIX`            | `'HealthManager'`                              | Only files whose name starts with this text are listed; `''` lists every CSV                                                                                                         |
| `RECENT_FILES_SHOWN`         | `6`                                            | How many files the list shows                                                                                                                                                        |
| `RENAME_PROCESSED_CSV`       | `true`                                         | After a successful conversion, rename the source CSV (append `PROCESSED_CSV_SUFFIX`) so it no longer ends in `.csv`; best-effort, failures are only logged                           |
| `PROCESSED_CSV_SUFFIX`       | `'.processed'`                                 | Text appended to a converted CSV's name, e.g. `export.csv` -> `export.csv.processed`                                                                                                 |
| `INCREMENTAL`                | `true`                                         | Only convert measurements newer than the last successful run, per category; needs a usable `SAVE_FOLDER_BOOKMARK` to remember where it left off, else it just runs a full conversion |
| `INCREMENTAL_STATE_FILE`     | `'beurer-to-fit-state.json'`                   | Where the last-seen timestamps are stored, inside the Downloads bookmark folder                                                                                                      |
| `OUTPUT_NAME_WEIGHT`         | `'BeurerWeight'`                               | Base name of the saved weight file, e.g. `BeurerWeight.tcx`                                                                                                                          |
| `OUTPUT_NAME_BLOOD_PRESSURE` | `'BeurerBloodPressure'`                        | Base name of the saved blood pressure file                                                                                                                                           |

**Silent flow:** set `SHOW_DIAGNOSTICS` to `false` and `AUTO_OPEN_GARMIN` to `true`. When run **by hand** in Scriptable with the Downloads bookmark, the script saves the files and opens Garmin Connect's _Import Data_ page with no popup at all. **From the share sheet it is not fully silent**: in testing, opening Safari without a preceding tap worked when the script ran in the app but not from the share sheet, so `AUTO_OPEN_GARMIN` has no effect there and the final popup with its **Open Garmin Connect** button is shown instead, needing one tap; the save dialogs also still appear there (see step 3). After opening the page the script waits 1.5 seconds before it ends, because ending immediately can cancel the request. **For a fully silent flow from the share sheet, use [Shortcuts + Scriptable](#shortcuts--scriptable-iphone--ipad)**: there an Apple Shortcut opens Garmin Connect, so there are no save dialogs and no tap.

**Why the source CSV gets renamed:** Garmin Connect's _Import Data_ page also accepts plain `.csv` weight files (its own native, timeless import). Left as `.csv`, the original Beurer export sits next to the generated `.tcx` file and both are selectable there, risking the wrong pick — the raw export has no time-of-day and lacks the body-composition fields. Renaming it to e.g. `....csv.processed` removes it from that picker, and, as a side effect, from this script's own list of files to convert (step 4), so the same export can't be picked twice by mistake. Set `RENAME_PROCESSED_CSV` to `false` to keep the original name. This only visibly affects a real file, e.g. one picked from the Downloads bookmark; from the share sheet, iOS hands the script a temporary copy that it cleans up on its own regardless, so there's nothing left to notice either way.

**Incremental mode (`INCREMENTAL`):** for someone converting the same, growing export on a recurring schedule, this avoids re-importing readings that were already sent to Garmin Connect. After a successful conversion run, the newest timestamp actually written is remembered per category (weight, blood pressure) in `INCREMENTAL_STATE_FILE`, inside the Downloads bookmark folder. The next run only converts measurements strictly newer than that, and if there's nothing new for either category it says so instead of creating an empty-handed error. This matters most for **blood pressure**: unlike weight, Garmin Connect does not de-duplicate blood pressure readings on its own (see [Import into Garmin Connect](#3-import-into-garmin-connect)), so without incremental mode, a repeated or overlapping export creates real duplicate entries there every time. It's a simple watermark, not a full sync: a reading dated earlier than the last-remembered timestamp — for example a backfilled or corrected entry — is treated as already handled and skipped, even if it's genuinely new. It needs a usable `SAVE_FOLDER_BOOKMARK` to remember its place; without one, it silently behaves as a full run instead.

It is **on by default**, so the default settings never create duplicate blood pressure entries on a repeated run. This is safe for a first-time user: the very first run with the bookmark has nothing remembered yet, so it converts everything, and a user who hasn't set up the bookmark yet simply gets a normal full run with no error. Two things to know: a run counts as done once the files are saved, even if you then don't import them into Garmin Connect, and incremental mode only works when the script is run inside the Scriptable app, because the bookmark is not available from the share sheet. [Shortcuts + Scriptable](#shortcuts--scriptable-iphone--ipad) does not have this limit: it uses the bookmark on every run, including from the share sheet. To convert everything again, delete `beurer-to-fit-state.json` from the Downloads folder, or set `INCREMENTAL` to `false`.

**About the _Open Garmin Connect_ button:** if the Garmin Connect app is installed, iOS may open the link in that app instead of Safari; then set `GARMIN_IMPORT_URL` to `'x-safari-https://connect.garmin.com/app/import-data'`, which forces Safari. If the button does nothing when the script was started from the share sheet (an extension may not be allowed to open another app), set `OPEN_GARMIN_IMPORT` to `'inapp'`; that browser view may not share Safari's Garmin login. Or use [Shortcuts + Scriptable](#shortcuts--scriptable-iphone--ipad), where an Apple Shortcut opens Safari instead, which works reliably.

**If nothing seems to happen when you share the CSV:** first check that **Always Run in App** is off for the script. With `SHOW_DIAGNOSTICS` on, a file that arrives from the share sheet shows up to three popups: _file received_, then _converted_ (what was found, and whether the script runs in the app or in the share sheet extension), then the result. The last popup you see shows how far the script got: none at all means it was not started; only _file received_ means it stopped while reading or converting; _converted_ without a result means it stopped while saving. If a popup says _no CSV received_, it lists what arrived (file URLs, URLs, texts, images): select the matching inputs under _Share Sheet_ > _Share Sheet Inputs_ (**File URLs**, or **Text** if the Beurer app shares the export as text), keep **Always Run in App** off, and share again. Scriptable's documentation suggests running in the app for very large shared files; a Beurer export is only a few KB.

A file with the same name in the save folder is never replaced: `-2`, `-3`, ... is added to the new file's name instead (see [Convert](#2-convert)). The Scriptable version produces the same FIT content as the Node.js version when both are given the same input and settings (only the file-creation time stored inside each FIT file differs).

## Command line options (Node.js / Java)

```
node beurer-to-fit.js <export.csv> [output-folder] [--tz <zone>]
java -jar beurer-to-fit.jar <export.csv> [output-folder] [--tz <zone>]
```

| Argument        | Meaning                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------- |
| `export.csv`    | The Beurer export, unchanged (required)                                                       |
| `output-folder` | Where to write the FIT files (default: the folder of the CSV)                                 |
| `--tz <zone>`   | Time zone of the measurement times, e.g. `Europe/London` (default: this computer's time zone) |
| `--help`, `-h`  | Show help                                                                                     |
| `--version`     | Show the version                                                                              |

### Time zones

Beurer exports local times **without** a time zone, but FIT files store UTC. The tool reads the times as local time of the computer running it (or of `--tz`) and converts to UTC, taking summer/winter time into account. Garmin Connect then shows the measurement at the original local time.

Use `--tz` if the measurements were taken in a different zone than the one your computer is set to. In the one hour that happens twice when the clocks go back, the earlier (summer time) moment is used; a time inside the hour skipped when the clocks go forward is moved forward.

## What is converted

The tool reads the two **individual measurement tables** of the export ("Weight" and "Blood pressure"). Beurer's summary tables (_Whole day_, _Morning_, _Evening_) are ignored, and so are other categories such as **Temperature** (see [Known unsupported Beurer devices](#known-unsupported-beurer-devices)). Columns are found by their header name, so their order does not matter.

### Weight

| Beurer column              | Unit  | Written to FIT as | Notes                                                                     |
| -------------------------- | ----- | ----------------- | ------------------------------------------------------------------------- |
| Date, Time                 |       | timestamp         | `dd.mm.yyyy`, `hh:mm`                                                     |
| kg                         | kg    | weight            | required                                                                  |
| BMI                        | kg/m² | BMI               | if empty, calculated from the height in the export's "User details" block |
| Body fat                   | %     | body fat          |                                                                           |
| Water                      | %     | body water        |                                                                           |
| Muscles                    | %     | muscle mass       | **converted to kg**: weight × % / 100                                     |
| Bone                       | kg    | bone mass         |                                                                           |
| Metabolic age              | years | metabolic age     |                                                                           |
| Pulse, Comment, Medication |       | not written       | the FIT weight message has no field for them                              |

### Blood pressure

| Beurer column       | Unit   | Written to FIT as      | Notes                                                |
| ------------------- | ------ | ---------------------- | ---------------------------------------------------- |
| Date, Time          |        | timestamp              | as above                                             |
| Sys, Dia            | mmHg   | systolic, diastolic    | required                                             |
| Pulse               | bpm    | heart rate             |                                                      |
| MAP                 | mmHg   | mean arterial pressure | rounded to whole mmHg; if empty, (sys + 2 × dia) / 3 |
| IHB, HSD            | Yes/No | heart rhythm           | "Yes" in either column is stored as irregular        |
| Comment, Medication |        | not written            | the FIT blood pressure message has no text field     |

An empty cell or `0` means "not measured" and the value is left out. Decimals may use `.` or `,`. Exact duplicate rows (same time and same values, for example from a double sync) are written only once. UTF-8 (with or without BOM) and Windows "ANSI" files are both read.

## Limitations

- **Only the export layout seen so far is supported**: English app language, `;` as separator, dates as `dd.mm.yyyy`, 24-hour times, kilograms and centimetres, English column names. Beurer does not document the CSV layout. Exports made with other app languages or in other regions (for example the USA, which might use `mm/dd/yyyy` dates, 12-hour times or pounds) have not been seen. Such a file is **not silently misread**: the tool stops with an error that names the line, or reports that no table was found. If that happens, please open an issue (see below).
- Only weight and blood pressure are converted. Other categories in the export (temperature, and possibly others such as activity or sleep) are ignored; an export that contains only such categories stops with the error _No weight or blood pressure table found in the export_.
- Muscle is converted from a percentage to kilograms. Beurer's "muscle" may not be measured the same way as the muscle mass of a Garmin scale, so trends are more meaningful than comparing the number to another device.
- Notes and medication cannot be transferred: the FIT format has no field for them.
- Garmin can change what its import accepts at any time. The FIT files use `manufacturer = 255` ("development"), the value intended for self-made files.

## Reporting an unsupported export

Please open an issue and include **only** the header row(s) of the table plus **one data row with the values changed**. Do **not** attach your real export: it contains your name, date of birth and all your measurements.

## Support for other Beurer devices

These tools were built and tested using:

- **Beurer BF 720** diagnostic bathroom scale
- **Beurer BM 54** upper-arm blood pressure monitor
- **Beurer HealthManager Pro** v1.22.1 - 1.23.0

They currently cover Beurer's weight/body-composition scales and blood pressure monitors, because those are the devices behind the export categories ("Weight" and "Blood pressure") whose values Garmin Connect can import. Other Beurer devices could be supported in the future if needed, provided their values are supported by Garmin Connect. If you have a Beurer device you'd like to see added, please contact the author by [opening a GitHub issue](../../issues), supplying a HealthManager Pro export showing that device's category and the values it contains (with any personal details removed or replaced, as described above).

If a device other than the ones listed above produces unwanted or unexpected results with these scripts, please [open a GitHub issue](../../issues).

### Known unsupported Beurer devices

These devices work with HealthManager Pro and their readings appear in its CSV export, but this tool ignores them because Garmin Connect has no use for their data. They are listed here as confirmation that an export containing them still converts its weight and blood pressure readings normally, with no error.

| Device                                                   | Export category | Observed                                                                                                          |
| -------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Beurer FT 95** digital infrared clinical thermometer    | Temperature     | Connects to HealthManager Pro over Bluetooth; exported as a _Temperature_ table (date, time, °C); skipped by all four versions |

## Other apps that can use FIT files

This tool was built and tested with a focus on Garmin Connect, and it's the only destination that has actually been tried. FIT is Garmin's own file format, but it's openly published, and support for it (particularly for **activity** files — rides, runs) is common across endurance-training software generally. Support for a **standalone monitoring file** with no activity attached — just `weight_scale` or `blood_pressure` readings, which is what this tool produces and what Garmin Connect's _Import Data_ page is built to accept — is a narrower, less common feature, and hasn't been confirmed for any platform below. If you try one of these, or another platform entirely, and it works (or doesn't), [opening a GitHub issue](../../issues) to let others know would be genuinely useful.

Alphabetically:

- **[FitnessSyncer](https://www.fitnesssyncer.com/)** — a cloud data aggregator that bridges many fitness and health services to each other, including weight and body-composition data; it isn't primarily a "drop a FIT file in" tool the way Garmin Connect's importer is.
- **[GoldenCheetah](https://www.goldencheetah.org/)** — free, open-source desktop training-analysis software. It imports `.fit` **activity** files directly; its separate body-measurement tracking is documented as coming from CSV import or a connected scale service (e.g. Withings), not from a standalone FIT file.
- **[Health Sync](https://healthsync.app/)** (Android/iOS) — a paid app that syncs health data, including weight, between services such as Google Fit, Samsung Health, Fitbit and Garmin Connect.
- **[Intervals.icu](https://intervals.icu/)** — a free, detailed endurance-training analytics platform with strong FIT support for **activities**; its own API documentation shows wellness data (weight, body fat) going in as JSON through a dedicated endpoint, not as an uploaded FIT file.
- **[Runalyze](https://runalyze.com/)** — a detailed training-analysis platform; it accepts `.fit` **activity** files directly, and separately tracks weight, body fat, body water and muscle mass, sourced from connected providers (Garmin, Polar, Fitbit) or CSV/Dropbox import.
- **[TrainingPeaks](https://www.trainingpeaks.com/)** — a widely used coaching and training-analysis platform with broad FIT support for **activities**; support for a standalone weight or body-fat FIT file could not be confirmed.

## Privacy

The tools read your CSV and write FIT files locally. They make no network connections and have no dependencies. The `.gitignore` in this repository excludes `*.csv` and `*.fit` (except `examples/sample-export.csv`) so that you do not commit your own health data by accident if you fork or modify the project.

## Building the jar

The jar is not committed. A GitHub Actions workflow (`.github/workflows/release-jar.yml`) builds it and attaches it to every published release, so the [Releases](../../releases) page always has a ready-made jar. To build it yourself you need a JDK (8 or newer):

```
javac -source 8 -target 8 Beurer-To-Fit.java
jar cfe beurer-to-fit.jar BeurerToFit *.class
```

(A newer JDK prints a warning that source/target 8 is obsolete; that is harmless. The resulting jar runs on Java 8 and newer.)

With a JDK 11 or newer you can also skip the build and run the source directly:

```
java Beurer-To-Fit.java examples/sample-export.csv
```

## Repository contents

| File                          | Purpose                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------- |
| [`Beurer-to-Garmin.js`](https://github.com/jsiegenthaler/beurer-to-fit/blob/master/Beurer-to-Garmin.js)         | Scriptable version for an Apple Shortcut: fully automatic, no popups          |
| [`beurer-to-fit.scriptable.js`](https://github.com/jsiegenthaler/beurer-to-fit/blob/master/beurer-to-fit.scriptable.js) | Scriptable (iOS / iPadOS) version: run by hand, or from the share sheet        |
| [`beurer-to-fit.js`](https://github.com/jsiegenthaler/beurer-to-fit/blob/master/beurer-to-fit.js)            | Node.js version                                                                |
| [`Beurer-To-Fit.java`](https://github.com/jsiegenthaler/beurer-to-fit/blob/master/Beurer-To-Fit.java)          | Java version (Java 8 or newer)                                                |
| `examples/sample-export.csv`  | Invented sample export (fictional person) to try the tools                    |
| `CHANGELOG.md`                | Version history                                                                |
| `LICENSE`                     | MIT license                                                                    |

The top of `beurer-to-fit.scriptable.js`, `beurer-to-fit.js` and `Beurer-To-Fit.java` documents the input format, the column mapping and all rules in detail. `Beurer-to-Garmin.js` reuses the same tested FIT-writing and CSV-parsing code as `beurer-to-fit.scriptable.js` (copied in, not shared at runtime), so a fix to that logic has to be applied in both files, as it does across all versions here.

## License

[MIT](LICENSE)
