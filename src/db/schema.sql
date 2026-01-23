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
    