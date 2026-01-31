# Soccer Nonprofits

This project builds a database of soccer nonprofits with financial data.

## Project Structure

*   `data/`: Data storage (gitignored).
*   `docs/`: Documentation, including `database_schema.md`.
*   `irs_bmf/`: IRS Business Master File (BMF) data pipeline.
*   `irs_eo_info/`: IRS Exempt Organization Reference data pipeline.
*   `irs_xml_990/`: IRS Form 990 (XML) data pipeline.
*   `soccer_nonprofits/`: Logic for identifying and processing soccer nonprofits.
*   `report_generator/`: Generates static HTML reports from the database.
*   `src/`: Reusable code modules (DB connection).
