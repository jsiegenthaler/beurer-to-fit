# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/).

## [1.0] - 2026-12-19

Initial release.

### Added

- Conversion of a Beurer HealthManager Pro CSV export into FIT files for Garmin Connect, keeping the exact date and time of every measurement.
- Weight file: weight, BMI, body fat, body water, muscle, bone mass, metabolic age.
- Blood pressure file: systolic, diastolic, mean arterial pressure, pulse, irregular heartbeat.
- Four versions:
  - `Beurer-to-Garmin.js`: Shortcuts + Scriptable (iPhone / iPad), fully automatic and silent.
  - `beurer-to-fit.scriptable.js`: Scriptable (iPhone / iPad), run by hand or from the share sheet.
  - `beurer-to-fit.js`: Node.js (computer).
  - `Beurer-To-Fit.java`: Java 8 or newer (computer).
- Incremental mode in both Scriptable versions, on by default, so repeated exports don't create duplicate entries in Garmin Connect.
- `.tcx` file names for the Scriptable versions, so iOS lets you select the files on Garmin Connect's Import Data page.

[1.0]: https://github.com/jsiegenthaler/beurer-to-fit/releases/tag/v1.0
