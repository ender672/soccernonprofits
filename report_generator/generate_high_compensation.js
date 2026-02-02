const { db } = require('../src/db/index');
const fs = require('fs');
const path = require('path');

function generateReport() {
  const query = `
    WITH RankedCompensation AS (
        SELECT
            c.name,
            c.title,
            c.ein,
            b.name AS org_name,
            f.tax_year,
            f.tax_period_end,
            (COALESCE(c.compensation_org, 0) + COALESCE(c.compensation_related, 0) + COALESCE(c.other_compensation, 0)) AS total_compensation,
            ROW_NUMBER() OVER (
                PARTITION BY c.name, c.ein
                ORDER BY (COALESCE(c.compensation_org, 0) + COALESCE(c.compensation_related, 0) + COALESCE(c.other_compensation, 0)) DESC
            ) as rn
        FROM irs_990_compensation c
        JOIN irs_990_financials f ON c.object_id = f.object_id
        JOIN soccer_nonprofits s ON c.ein = s.ein
        JOIN irs_eo_bmf b ON c.ein = b.ein
        WHERE (COALESCE(c.compensation_org, 0) + COALESCE(c.compensation_related, 0) + COALESCE(c.other_compensation, 0)) > 150000
    )
    SELECT * FROM RankedCompensation WHERE rn = 1
    ORDER BY total_compensation DESC;
  `;

  const rows = db.prepare(query).all();

  const outputDir = path.join(__dirname, 'public');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  function formatFiscalYearEndShort(dateStr) {
    if (!dateStr || !dateStr.includes('-')) return 'N/A';
    const [year, month] = dateStr.split('-');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthIndex = parseInt(month, 10) - 1;
    return `${months[monthIndex]}. ${year}`;
  }

  // Generate CSV
  const csvHeaders = ['Name', 'Title', 'Organization', 'EIN', 'Fiscal Year End', 'Total Compensation'];
  const csvRows = rows.map(row => {
    return [
      `"${(row.name || '').replaceAll('"', '""')}"`,
      `"${(row.title || '').replaceAll('"', '""')}"`,
      `"${(row.org_name || '').replaceAll('"', '""')}"`,
      row.ein,
      formatFiscalYearEndShort(row.tax_period_end),
      row.total_compensation
    ].join(',');
  });
  const csvContent = [csvHeaders.join(','), ...csvRows].join('\n');
  fs.writeFileSync(path.join(outputDir, 'high_compensation.csv'), csvContent);
  console.log(`CSV generated successfully at ${path.join(outputDir, 'high_compensation.csv')}`);

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>High Compensation Report (> $150k)</title>
    <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 40px; background-color: #f4f7f6; color: #333; }
        h1 { color: #2c3e50; text-align: center; }
        .container { max-width: 1200px; margin: 0 auto; background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
        table { border-collapse: collapse; width: 100%; margin-top: 20px; }
        th, td { border-bottom: 1px solid #eee; padding: 12px 15px; text-align: left; }
        th { background-color: #2c3e50; color: white; position: sticky; top: 0; cursor: pointer; user-select: none; }
        th:hover { background-color: #34495e; }
        tr:nth-child(even) { background-color: #f9f9f9; }
        tr:hover { background-color: #f1f1f1; }
        .numeric { text-align: right; font-family: 'Courier New', Courier, monospace; }
        .ein { font-family: monospace; color: #666; }
        .download-btn { display: inline-block; padding: 8px 16px; background-color: #27ae60; color: white; text-decoration: none; border-radius: 4px; font-weight: 600; font-size: 14px; margin-bottom: 10px; }
        .download-btn:hover { background-color: #2ecc71; }
        .header-actions { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
        .nav-link { margin-bottom: 20px; display: inline-block; color: #2980b9; text-decoration: none; }
        .nav-link:hover { text-decoration: underline; }
        a { color: #2980b9; text-decoration: none; }
        a:hover { text-decoration: underline; }

        @media (max-width: 768px) {
            body { margin: 10px 5px; }
            .container { padding: 10px 5px; border-radius: 0; }
            th, td { padding: 8px 4px; font-size: 13px; }
            .header-actions { flex-direction: column; align-items: flex-start; gap: 10px; }
            .download-btn { width: 100%; text-align: center; box-sizing: border-box; }
            h1 { font-size: 1.5rem; }
            .ein { display: none; }
        }
    </style>
</head>
<body>
    <div class="container">
        <a href="index.html" class="nav-link">← Back to Main Report</a>
        <h1>High Compensation Report</h1>
        <div class="header-actions">
            <p style="margin: 0;">Individuals with total compensation > $150,000 (Highest year selected per person/org).</p>
            <a href="high_compensation.csv" class="download-btn" download>Download CSV</a>
        </div>
        <table>
            <thead>
                <tr>
                    <th onclick="sortTable(0)">Name</th>
                    <th onclick="sortTable(1)">Title</th>
                    <th onclick="sortTable(2)">Organization</th>
                    <th onclick="sortTable(3)" class="ein">EIN</th>
                    <th onclick="sortTable(4)">Fiscal Year End</th>
                    <th class="numeric" onclick="sortTable(5)">Total Comp ($)</th>
                </tr>
            </thead>
            <tbody>
                ${rows.map(row => `
                    <tr>
                        <td>${row.name}</td>
                        <td>${row.title}</td>
                        <td>${row.org_name}</td>
                        <td class="ein"><a href="details/${row.ein}.html">${row.ein}</a></td>
                        <td>${formatFiscalYearEndShort(row.tax_period_end)}</td>
                        <td class="numeric">${(row.total_compensation || 0).toLocaleString()}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    </div>
    <script>
        let tableData = [];
        const tbody = document.querySelector('tbody');

        window.onload = function() {
            const rows = Array.from(tbody.querySelectorAll('tr'));
            tableData = rows.map(row => {
                const cells = row.querySelectorAll('td');
                return {
                    element: row,
                    values: [
                        cells[0].innerText.trim(),
                        cells[1].innerText.trim(),
                        cells[2].innerText.trim(),
                        cells[3].innerText.trim(),
                        cells[4].innerText.trim(),
                        parseFloat(cells[5].innerText.replace(/,/g, '')) || 0
                    ]
                };
            });
        };

        let sortDirection = 1;
        let lastSortColumn = -1;

        function sortTable(columnIndex) {
            if (lastSortColumn === columnIndex) {
                sortDirection *= -1;
            } else {
                // Default to descending for Compensation (5)
                sortDirection = (columnIndex === 5) ? -1 : 1;
                lastSortColumn = columnIndex;
            }

            tableData.sort((a, b) => {
                const valA = a.values[columnIndex];
                const valB = b.values[columnIndex];

                if (valA < valB) return -1 * sortDirection;
                if (valA > valB) return 1 * sortDirection;
                return 0;
            });

            const fragment = document.createDocumentFragment();
            tableData.forEach(item => fragment.appendChild(item.element));
            tbody.appendChild(fragment);
        }
    </script>
</body>
</html>
  `;

  fs.writeFileSync(path.join(outputDir, 'high_compensation.html'), html);
  console.log(`Report generated successfully at ${path.join(outputDir, 'high_compensation.html')}`);
}

if (require.main === module) {
  try {
    generateReport();
  } catch (err) {
    console.error('Error generating report:', err);
    process.exit(1);
  }
}

module.exports = { generateReport };
