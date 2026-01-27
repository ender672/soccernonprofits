-- Database schema
CREATE TABLE IF NOT EXISTS irs_eo_ca (
    ein TEXT PRIMARY KEY,
    name TEXT,
    ico TEXT,
    street TEXT,
    city TEXT,
    state TEXT,
    zip TEXT,
    group_no TEXT,
    subsection TEXT,
    affiliation TEXT,
    classification TEXT,
    ruling TEXT,
    deductibility TEXT,
    foundation TEXT,
    activity TEXT,
    organization TEXT,
    status TEXT,
    tax_period TEXT,
    asset_cd TEXT,
    income_cd TEXT,
    filing_req_cd TEXT,
    pf_filing_req_cd TEXT,
    acct_pd TEXT,
    asset_amt INTEGER,
    income_amt INTEGER,
    revenue_amt INTEGER,
    ntee_cd TEXT,
    sort_name TEXT
);

CREATE TABLE IF NOT EXISTS soccer_nonprofits (
    ein TEXT PRIMARY KEY,
    FOREIGN KEY (ein) REFERENCES irs_eo_ca (ein)
);

-- Financial and Compensation Data from Form 990
CREATE TABLE IF NOT EXISTS irs_990_financials (
    object_id TEXT PRIMARY KEY,
    ein TEXT NOT NULL,
    tax_year INTEGER,
    tax_period_begin TEXT,
    tax_period_end TEXT,
    return_ts TEXT,
    return_type TEXT,
    
    -- Summary Financials
    gross_receipts INTEGER,
    
    -- Revenue
    contributions_grants INTEGER,
    program_service_revenue INTEGER,
    investment_income INTEGER,
    other_revenue INTEGER,
    total_revenue INTEGER,
    
    -- Expenses
    grants_paid INTEGER,
    benefits_paid INTEGER,
    salaries_comp INTEGER,
    fundraising_expenses INTEGER,
    other_expenses INTEGER,
    total_expenses INTEGER,
    
    -- Net
    revenue_less_expenses INTEGER,
    
    -- Assets & Liabilities
    total_assets_boy INTEGER,
    total_assets_eoy INTEGER,
    total_liabilities_boy INTEGER,
    total_liabilities_eoy INTEGER,
    net_assets_boy INTEGER,
    net_assets_eoy INTEGER,

    FOREIGN KEY (ein) REFERENCES irs_eo_ca (ein)
);

CREATE TABLE IF NOT EXISTS irs_990_compensation (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    object_id TEXT,
    ein TEXT NOT NULL,
    name TEXT,
    title TEXT,
    hours_per_week REAL,
    compensation_org INTEGER,
    compensation_related INTEGER,
    other_compensation INTEGER,
    
    FOREIGN KEY (object_id) REFERENCES irs_990_financials (object_id),
    FOREIGN KEY (ein) REFERENCES irs_eo_ca (ein)
);

-- Reference Tables extracted from EO Info PDF

CREATE TABLE IF NOT EXISTS eo_affiliation (
    code TEXT PRIMARY KEY,
    description TEXT
);

CREATE TABLE IF NOT EXISTS eo_deductibility (
    code TEXT PRIMARY KEY,
    description TEXT
);

CREATE TABLE IF NOT EXISTS eo_foundation (
    code TEXT PRIMARY KEY,
    description TEXT
);

CREATE TABLE IF NOT EXISTS eo_organization_type (
    code TEXT PRIMARY KEY,
    description TEXT
);

CREATE TABLE IF NOT EXISTS eo_status (
    code TEXT PRIMARY KEY,
    description TEXT
);

CREATE TABLE IF NOT EXISTS eo_asset (
    code TEXT PRIMARY KEY,
    description TEXT
);

CREATE TABLE IF NOT EXISTS eo_income (
    code TEXT PRIMARY KEY,
    description TEXT
);

CREATE TABLE IF NOT EXISTS eo_filing_requirement (
    code TEXT PRIMARY KEY,
    description TEXT
);

CREATE TABLE IF NOT EXISTS eo_pf_filing_requirement (
    code TEXT PRIMARY KEY,
    description TEXT
);

CREATE TABLE IF NOT EXISTS eo_ntee (
    code TEXT PRIMARY KEY,
    description TEXT
);

CREATE TABLE IF NOT EXISTS eo_activity (
    code TEXT PRIMARY KEY,
    description TEXT
);

CREATE TABLE IF NOT EXISTS eo_subsection_classification (
    subsection_code TEXT,
    classification_code TEXT,
    description TEXT,
    PRIMARY KEY (subsection_code, classification_code)
);

CREATE TABLE IF NOT EXISTS organization_activity (
    ein TEXT,
    activity_code TEXT,
    ordering INTEGER,
    PRIMARY KEY (ein, ordering),
    FOREIGN KEY (ein) REFERENCES irs_eo_ca (ein)
);