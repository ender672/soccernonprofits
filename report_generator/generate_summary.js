const { db } = require('../src/db/index');
const fs = require('fs');
const path = require('path');

function generateReport() {
  const query = `
    SELECT 
      b.ein,
      b.name,
      b.sort_name,
      b.city,
      b.state,
      b.income_amt,
      b.asset_amt
    FROM irs_eo_bmf b
    JOIN soccer_nonprofits s ON b.ein = s.ein
    ORDER BY b.name ASC
  `;

  const rows = db.prepare(query).all();

  const outputDir = path.join(__dirname, 'public');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Generate CSV
  const csvHeaders = ['EIN', 'Name', 'Sort Name', 'City', 'State', 'Income', 'Assets'];
  const csvRows = rows.map(row => {
    return [
      row.ein,
      `"${(row.name || '').replace(/"/g, '""')}"`,
      `"${(row.sort_name || '').replace(/"/g, '""')}"`,
      `"${(row.city || '').replace(/"/g, '""')}"`,
      row.state,
      row.income_amt || 0,
      row.asset_amt || 0
    ].join(',');
  });
  const csvContent = [csvHeaders.join(','), ...csvRows].join('\n');
  fs.writeFileSync(path.join(outputDir, 'soccer_nonprofits.csv'), csvContent);
  console.log(`CSV generated successfully at ${path.join(outputDir, 'soccer_nonprofits.csv')}`);

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Soccer Non-Profits Report</title>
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
        a { color: #2980b9; text-decoration: none; }
        a:hover { text-decoration: underline; }
    </style>
</head>
<body>
    <div class="container">
        <h1>Soccer Non-Profits</h1>
        <div class="header-actions">
            <p style="margin: 0;">All soccer-related non-profits sorted alphabetically (from IRS Business Master File).</p>
            <div>
                <a href="high_compensation.html" class="download-btn" style="background-color: #3498db; margin-right: 10px;">View High Compensation Report</a>
                <a href="soccer_nonprofits.csv" class="download-btn" download>Download CSV</a>
            </div>
        </div>
        <table>
            <thead>
                <tr>
                    <th onclick="sortTable(0)">EIN</th>
                    <th onclick="sortTable(1)">Name</th>
                    <th onclick="sortTable(2)">Sort Name</th>
                    <th onclick="sortTable(3)">City</th>
                    <th onclick="sortTable(4)">State</th>
                    <th class="numeric" onclick="sortTable(5)">Income ($)</th>
                    <th class="numeric" onclick="sortTable(6)">Assets ($)</th>
                </tr>
            </thead>
            <tbody>
                ${rows.map(row => `
                    <tr>
                        <td class="ein">${row.ein}</td>
                        <td><a href="details/${row.ein}.html">${row.name}</a></td>
                        <td>${row.sort_name || ''}</td>
                        <td>${row.city}</td>
                        <td>${row.state}</td>
                        <td class="numeric">${(row.income_amt || 0).toLocaleString()}</td>
                        <td class="numeric">${(row.asset_amt || 0).toLocaleString()}</td>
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
                        parseFloat(cells[5].innerText.replace(/,/g, '')) || 0,
                        parseFloat(cells[6].innerText.replace(/,/g, '')) || 0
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
                // Default to descending for Income (5) and Assets (6)
                sortDirection = (columnIndex === 5 || columnIndex === 6) ? -1 : 1;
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

  fs.writeFileSync(path.join(outputDir, 'index.html'), html);
  console.log(`Report generated successfully at ${path.join(outputDir, 'index.html')}`);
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
