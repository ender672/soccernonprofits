# Database Schema Documentation

This document describes the database schema used in the project. The schema is designed to store Exempt Organization (EO) data from the IRS Business Master File (BMF) and related reference data.

## Main Tables

### `irs_eo_bmf`
This table stores the main Exempt Organization data. It is based on the IRS EO BMF extract.

**Responsible Module:** `irs_bmf`

| Column | Description |
| :--- | :--- |
| `ein` | **Primary Key**. Employer Identification Number (EIN). A nine-digit number assigned by the IRS. |
| `name` | Primary Name of Organization. |
| `ico` | In Care of Name. Person to whose attention correspondence should be directed. |
| `street` | Street Address. |
| `city` | City. |
| `state` | State. |
| `zip` | Zip Code. |
| `group_no` | Group Exemption Number (GEN). Four-digit number for central/parent organizations. |
| `subsection` | Subsection Code. Defines category under 501(c). |
| `affiliation` | Affiliation Code. Defines organizational grouping (e.g., Central, Intermediate, Independent). |
| `classification` | Classification Code(s). Further breakdown of subsection. |
| `ruling` | Ruling Date (YYYYMM). Date of ruling or determination letter recognizing exempt status. |
| `deductibility` | Deductibility Code. Signifies if contributions are deductible. |
| `foundation` | Foundation Code. Type of foundation (e.g., Private, Church, School). |
| `activity` | Activity Codes. Consists of three 3-digit codes concatenated together (9 characters total). Reflects purposes, activities, or type (obsolete, replaced by NTEE). |
| `organization` | Organization Code. Type of organization (Corp, Trust, etc.). |
| `status` | Exempt Organization Status Code. Type of exemption held (Unconditional, Conditional, etc.). |
| `tax_period` | Tax Period. Tax period of the latest return filed (YYYYMM). |
| `asset_cd` | Asset Code. Range of book value of assets. |
| `income_cd` | Income Code. Range of income amount. |
| `filing_req_cd` | Filing Requirement Code. Primary return required to file (990, 990EZ, etc.). |
| `pf_filing_req_cd` | PF Filing Requirement Code. Required to file 990-PF. |
| `acct_pd` | Accounting Period. Fiscal year ending date (MM). |
| `asset_amt` | Asset Amount. Book Value Total Assets End of Year from most recent return. |
| `income_amt` | Income Amount. Total Revenue + Expenses added back from most recent return. |
| `revenue_amt` | Form 990 Revenue Amount. |
| `ntee_cd` | National Taxonomy of Exempt Entities (NTEE) Code. Classifies primary exempt activity. |
| `sort_name` | Sort Name (Secondary Name Line). Doing business as, trade name, etc. |

### `soccer_nonprofits`
This table identifies organizations specifically identified as soccer-related nonprofits.

**Responsible Module:** `soccer_nonprofits`

| Column | Description |
| :--- | :--- |
| `ein` | **Primary Key**. References `irs_eo_bmf(ein)`. |

### `irs_990_financials`
This table stores high-level financial summary data from Form 990, 990-EZ, or 990-PF.

**Responsible Module:** `irs_xml_990`

| Column | Description |
| :--- | :--- |
| `object_id` | **Primary Key**. Unique ID for the return submission (from IRS index). |
| `ein` | Employer Identification Number. |
| `tax_year` | The tax year of the return. |
| `tax_period_begin` | Start date of the tax period (YYYY-MM-DD). |
| `tax_period_end` | End date of the tax period (YYYY-MM-DD). |
| `return_ts` | Timestamp when the return was submitted. |
| `return_type` | Type of return (990, 990EZ, 990PF, etc.). |
| `gross_receipts` | Total gross receipts reported. |
| `contributions_grants` | Total contributions and grants received. |
| `program_service_revenue` | Total program service revenue. |
| `investment_income` | Total investment income. |
| `other_revenue` | Total other revenue. |
| `total_revenue` | Total revenue (current year). |
| `grants_paid` | Total grants and similar amounts paid. |
| `benefits_paid` | Total benefits paid to or for members. |
| `salaries_comp` | Total salaries, other compensation, employee benefits. |
| `fundraising_expenses` | Total fundraising expenses. |
| `other_expenses` | Total other expenses. |
| `total_expenses` | Total expenses (current year). |
| `revenue_less_expenses` | Net revenue (Total Revenue - Total Expenses). |
| `total_assets_boy` | Total assets at the beginning of the year. |
| `total_assets_eoy` | Total assets at the end of the year. |
| `total_liabilities_boy` | Total liabilities at the beginning of the year. |
| `total_liabilities_eoy` | Total liabilities at the end of the year. |
| `net_assets_boy` | Net assets or fund balances at the beginning of the year. |
| `net_assets_eoy` | Net assets or fund balances at the end of the year. |

### `irs_990_compensation`
This table stores compensation details for individual officers, directors, trustees, and key employees.

**Responsible Module:** `irs_xml_990`

| Column | Description |
| :--- | :--- |
| `id` | **Primary Key**. Auto-incrementing identifier. |
| `object_id` | References `irs_990_financials(object_id)`. |
| `ein` | Employer Identification Number. |
| `name` | Name of the individual. |
| `title` | Title or position held. |
| `hours_per_week` | Average hours per week devoted to position. |
| `compensation_org` | Reportable compensation from the organization. |
| `compensation_related` | Reportable compensation from related organizations. |
| `other_compensation` | Other compensation from the organization and related organizations. |

### `organization_activity`
This table normalizes the `activity` column from `irs_eo_bmf` by breaking it down into individual codes.

**Responsible Module:** `irs_bmf`

| Column | Description |
| :--- | :--- |
| `ein` | **Primary Key**. References `irs_eo_bmf(ein)`. |
| `ordering` | **Primary Key**. The position of the activity code (1, 2, or 3). |
| `activity_code` | Corresponds to `eo_activity(code)`. (Note: Not a strict reference due to legacy codes in source data). |

## Reference Tables

These tables provide descriptions for the codes used in `irs_eo_bmf`. All reference tables are managed by the `irs_eo_info` module.

### `eo_affiliation`

| Column | Description |
| :--- | :--- |
| `code` | **Primary Key**. |
| `description` | Description. |

*   **1**: Central - National/Regional/Geographic grouping (no group exemption)
*   **2**: Intermediate - National/Regional/Geographic grouping (no group exemption)
*   **3**: Independent - Independent organization or auxiliary
*   **6**: Central - Parent (group ruling), not church/501(c)(1)
*   **7**: Intermediate - Group exemption intermediate
*   **8**: Central - Parent (group ruling), church/501(c)(1)
*   **9**: Subordinate - Subordinate in a group ruling

### `eo_deductibility`

| Column | Description |
| :--- | :--- |
| `code` | **Primary Key**. |
| `description` | Description. |

*   **1**: Contributions are deductible.
*   **2**: Contributions are not deductible.
*   **4**: Contributions are deductible by treaty (foreign organizations).

### `eo_foundation`

| Column | Description |
| :--- | :--- |
| `code` | **Primary Key**. |
| `description` | Description. |

*   **00**: All organizations except 501(c)(3)
*   **02**: Private operating foundation exempt from paying excise taxes on investment income
*   **03**: Private operating foundation (other)
*   **04**: Private non-operating foundation
*   **09**: Suspense
*   **10**: Church 170(b)(1)(A)(i)
*   **11**: School 170(b)(1)(A)(ii)
*   **12**: Hospital or medical research organization 170(b)(1)(A)(iii)
*   **13**: Organization that operates for the benefit of a college or university and is owned or operated by a governmental unit
*   **14**: Governmental unit 170(b)(1)(A)(v)
*   **15**: Organization that receives a substantial part of its support from a governmental unit or the general public
*   **16**: Organization that normally receives no more than one-third of its support from gross investment income and unrelated business income and at the same time more than one-third of its support from contributions, fees, and gross receipts related to exempt purposes
*   **17**: Organizations operated solely for the benefit of and in conjunction with organizations described in 10 through 16 above
*   **18**: Organization organized and operated to test for public safety
*   **21**: 509(a)(3) Type I
*   **22**: 509(a)(3) Type II
*   **23**: 509(a)(3) Type III functionally integrated
*   **24**: 509(a)(3) Type III not functionally integrated

### `eo_organization_type`

| Column | Description |
| :--- | :--- |
| `code` | **Primary Key**. |
| `description` | Description. |

*   **1**: Corporation
*   **2**: Trust
*   **3**: Co-operative
*   **4**: Partnership
*   **5**: Association

### `eo_status`

| Column | Description |
| :--- | :--- |
| `code` | **Primary Key**. |
| `description` | Description. |

*   **01**: Unconditional Exemption
*   **02**: Conditional Exemption
*   **12**: Trust described in section 4947(a)(2) of the Internal Revenue Code
*   **25**: Organization terminating its private foundation status under section 507(b)(1)(B) of the Code

### `eo_asset`

| Column | Description |
| :--- | :--- |
| `code` | **Primary Key**. |
| `description` | Description. |

### `eo_income`

| Column | Description |
| :--- | :--- |
| `code` | **Primary Key**. |
| `description` | Description. |

Codes representing ranges for Assets and Income (shared values).

*   **0**: 0
*   **1**: 1 to 9,999
*   **2**: 10,000 to 24,999
*   **3**: 25,000 to 99,999
*   **4**: 100,000 to 499,999
*   **5**: 500,000 to 999,999
*   **6**: 1,000,000 to 4,999,999
*   **7**: 5,000,000 to 9,999,999
*   **8**: 10,000,000 to 49,999,999
*   **9**: 50,000,000 to greater

### `eo_filing_requirement`

| Column | Description |
| :--- | :--- |
| `code` | **Primary Key**. |
| `description` | Description. |

*   **01**: 990 (all other) or 990EZ return
*   **02**: 990 - Required to file Form 990-N - Income less than $50,000 per year
*   **03**: 990 - Group return
*   **04**: 990 - Required to file Form 990-BL, Black Lung Trusts
*   **06**: 990 - Not required to file (church)
*   **07**: 990 - Government 501(c)(1)
*   **13**: 990 - Not required to file (religious organization)
*   **14**: 990 - Not required to file (instrumentalities of states or political subdivisions)
*   **00**: 990 - Not required to file (all other)

### `eo_pf_filing_requirement`

| Column | Description |
| :--- | :--- |
| `code` | **Primary Key**. |
| `description` | Description. |

*   **1**: 990-PF return
*   **0**: No 990-PF return

### `eo_subsection_classification`

Mapping of Subsection and Classification codes to descriptions.

| Column | Description |
| :--- | :--- |
| `subsection_code` | **Primary Key**. |
| `classification_code` | **Primary Key**. |
| `description` | Description. |

(Partial list of common codes)

*   **01 / 1**: Government Instrumentality
*   **02 / 1**: Title-Holding Corporation
*   **03 / 1**: Charitable Organization
*   **03 / 2**: Educational Organization
*   **03 / 3**: Literary Organization
*   **03 / 4**: Organization to Prevent Cruelty to Animals
*   **03 / 5**: Organization to Prevent Cruelty to Children
*   **03 / 6**: Organization for Public Safety Testing
*   **03 / 7**: Religious Organization
*   **03 / 8**: Scientific Organization
*   **04 / 1**: Civic League
*   **04 / 2**: Local Association of Employees
*   **04 / 3**: Social Welfare Organization
*   **05 / 1**: Agricultural Organization
*   **05 / 2**: Horticultural Organization
*   **05 / 3**: Labor Organization
*   **06 / 1**: Board of Trade
*   **06 / 2**: Business League
*   **06 / 3**: Chamber of Commerce
*   **06 / 4**: Real Estate Board
*   **07 / 1**: Pleasure, Recreational, or Social Club
*   ... (See full EO Info documentation for all codes)

### `eo_activity`

Reference table for activity codes. Note that the `activity` column in the `irs_eo_bmf` table contains three of these 3-digit codes concatenated together (e.g., "001000000").

| Column | Description |
| :--- | :--- |
| `code` | **Primary Key**. |
| `description` | Description. |

Codes formerly used to reflect organization's purposes (obsolete, replaced by NTEE). Examples:
*   **001-029**: Religious Activities
*   **030-059**: Schools, Colleges and Related Activities
*   **060-119**: Cultural, Historical of Other Educational Activities
*   **150-179**: Health Services
*   ... (See full EO Info documentation for all codes)

### `eo_ntee`

National Taxonomy of Exempt Entities (NTEE) Code.

| Column | Description |
| :--- | :--- |
| `code` | **Primary Key**. |
| `description` | Description. |

*   **A**: Arts, Culture and Humanities
*   **B**: Education
*   **C**: Environment
*   **D**: Animal-Related
*   **E**: Health Care
*   **F**: Mental Health & Crisis Intervention
*   **G**: Voluntary Health Associations & Medical Disciplines
*   **H**: Medical Research
*   **I**: Crime & Legal-Related
*   **J**: Employment
*   **K**: Food, Agriculture and Nutrition
*   **L**: Housing & Shelter
*   **M**: Public Safety, Disaster Preparedness and Relief
*   **N**: Recreation & Sports (e.g., N64 Soccer)
*   **O**: Youth Development
*   **P**: Human Services
*   **Q**: International, Foreign Affairs and National Security
*   **R**: Civil Rights, Social Action & Advocacy
*   **S**: Community Improvement & Capacity Building
*   **T**: Philanthropy, Voluntarism and Grantmaking Foundations
*   **U**: Science & Technology
*   **V**: Social Science
*   **W**: Public & Societal Benefit
*   **X**: Religion-Related
*   **Y**: Mutual & Membership Benefit
*   **Z**: Unknown