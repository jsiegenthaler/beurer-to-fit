# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.1] - 2026-12-28

### Added

- README: new "Known unsupported Beurer devices" section, listing the Beurer FT 95 digital infrared clinical thermometer. Its Temperature readings appear in the HealthManager Pro export but are skipped, because Garmin Connect has no use for them.
- `examples/sample-export.csv` now includes a Temperature table, showing that an unsupported category is skipped without error.
- GitHub Actions workflow that builds `beurer-to-fit.jar` and attaches it to each published release (and can be run by hand for an existing release).

### Changed

- README: `CHANGELOG.md` added to the Repository contents table.
- `Beurer-to-Garmin.js`: comments now say "Quick Look", the current name of the Shortcuts action, instead of "Show Result".
- Version set to 1.0.1 in all four scripts (shown by `--version` and in the Scriptable popups).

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

[Unreleased]: https://github.com/jsiegenthaler/beurer-to-fit/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/jsiegenthaler/beurer-to-fit/compare/v1.0...v1.0.1
[1.0]: https://github.com/jsiegenthaler/beurer-to-fit/releases/tag/v1.0
