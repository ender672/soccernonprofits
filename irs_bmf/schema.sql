CREATE TABLE IF NOT EXISTS irs_eo_bmf (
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

CREATE TABLE IF NOT EXISTS organization_activity (
    ein TEXT,
    activity_code TEXT,
    ordering INTEGER,
    PRIMARY KEY (ein, ordering)
);