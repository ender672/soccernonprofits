# IRS BMF Data Module

This module is responsible for fetching and loading the IRS Exempt Organizations Business Master File (EO BMF) data, and normalizing activity codes.

## Components

- **schema.sql**: Defines the `irs_eo_bmf` table and `organization_activity` table structure.
- **download.js**: Downloads the raw CSV files from the IRS website into `data/raw/`.
- **load.js**: Parses the CSV files and loads them into the `irs_eo_bmf` database table.
- **normalize_activities.js**: Normalizes the concatenated activity codes from `irs_eo_bmf` into the `organization_activity` table.

## Usage

1. Run `node irs_bmf/download.js` to download the latest data.
2. Run `node irs_bmf/load.js` to load the data into the database.
3. Run `node irs_bmf/normalize_activities.js` to populate the normalized activity codes.