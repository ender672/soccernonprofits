# IRS EO Info Module

This module is responsible for fetching and parsing the IRS Exempt Organizations Reference Data (EO Info).
This data is usually provided as a PDF (`eo-info.pdf`) containing definitions for various codes used in the IRS BMF and Form 990 data.

## Components

- **schema.sql**: Defines the reference tables (e.g., `eo_affiliation`, `eo_activity`, `eo_ntee`).
- **download.js**: Downloads the `eo-info.pdf` from the IRS website into `data/raw/`.
- **load.js**: 
    1. Initializes the database tables defined in `schema.sql`.
    2. Converts the PDF to text (using `pdftotext`).
    3. Parses the text and populates the reference tables.

## Usage

1. **Download Data**:
   ```bash
   node irs_eo_info/download.js
   ```

2. **Load Data**:
   ```bash
   node irs_eo_info/load.js
   ```

## Dependencies

- **pdftotext**: This module requires `pdftotext` to be installed on the system (part of `poppler-utils` on Linux/macOS).
