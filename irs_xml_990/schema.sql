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
    net_assets_eoy INTEGER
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
    other_compensation INTEGER
);

CREATE TABLE IF NOT EXISTS irs_990_index (
    return_id TEXT,
    filing_type TEXT,
    ein TEXT,
    tax_period TEXT,
    sub_date TEXT,
    sub_year INTEGER,
    taxpayer_name TEXT,
    return_type TEXT,
    dln TEXT,
    object_id TEXT PRIMARY KEY,
    xml_batch_id TEXT
);