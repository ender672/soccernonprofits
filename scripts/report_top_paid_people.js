const { db } = require('../src/db/index');

const query = `
SELECT DISTINCT
    c.name AS person_name,
    c.title,
    o.name AS organization_name,
    f.tax_year,
    (COALESCE(c.compensation_org, 0) + COALESCE(c.compensation_related, 0) + COALESCE(c.other_compensation, 0)) AS total_compensation
FROM
    irs_990_compensation c
JOIN
    irs_990_financials f ON c.object_id = f.object_id
JOIN
    soccer_nonprofits s ON c.ein = s.ein
LEFT JOIN
    irs_eo_bmf o ON c.ein = o.ein
ORDER BY
    total_compensation DESC
LIMIT 200;
`;

try {
    const results = db.prepare(query).all();

    if (results.length === 0) {
        console.log("No compensation data found for soccer nonprofits.");
    } else {
        console.table(results.map(r => ({
            'Person': r.person_name,
            'Title': r.title,
            'Organization': r.organization_name,
            'Year': r.tax_year,
            'Total Comp': new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(r.total_compensation)
        })));
    }
} catch (err) {
    console.error("Error executing query:", err);
    process.exit(1);
}
