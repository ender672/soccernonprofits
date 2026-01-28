-- Database schema
CREATE TABLE IF NOT EXISTS soccer_nonprofits (
    ein TEXT PRIMARY KEY
);

-- Note:
-- irs_990_financials and irs_990_compensation tables are now in irs_xml_990/schema.sql
-- irs_eo_bmf table is in irs_bmf/schema.sql
-- Reference Tables are in irs_eo_info/schema.sql