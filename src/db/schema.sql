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