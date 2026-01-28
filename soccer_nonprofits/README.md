# Soccer Nonprofits Module

This module is responsible for identifying and persisting a list of soccer-related nonprofit organizations.

## Components

1.  **schema.sql**: Defines the `soccer_nonprofits` table, which stores the EINs of identified soccer organizations.
2.  **populate.js**: A script that queries the `irs_eo_bmf` table (from the `irs_bmf` module) to find organizations matching specific criteria (names containing "SOCCER", "FUTBOL", "FC", "SC", etc., or NTEE code "N64"). It populates the `soccer_nonprofits` table.
3.  **populate.test.js**: Tests for the `populate.js` script logic.

## Usage

To populate the `soccer_nonprofits` table, run the `populate.js` script:

```bash
node soccer_nonprofits/populate.js
```

To run the tests:

```bash
node --test soccer_nonprofits/populate.test.js
```

This script will:
1. Ensure the `soccer_nonprofits` table exists.
2. Clear existing entries in the table.
3. scan the `irs_eo_bmf` table for matching organizations.
4. Insert the EINs of matching organizations into `soccer_nonprofits`.
