const { db } = require('../src/db/index');
const fs = require('fs');
const path = require('path');

function generateDetailPages() {
  const detailsDir = path.join(__dirname, 'public', 'details');
  if (!fs.existsSync(detailsDir)) {
    fs.mkdirSync(detailsDir, { recursive: true });
  }

  console.log('Fetching soccer nonprofits...');
  const eins = db.prepare('SELECT ein FROM soccer_nonprofits').all().map(r => r.ein);
  
  const getBmf = db.prepare('SELECT * FROM irs_eo_bmf WHERE ein = ?');
  const getFinancials = db.prepare('SELECT * FROM irs_990_financials WHERE ein = ? ORDER BY tax_year DESC');
  const getCompensation = db.prepare('SELECT * FROM irs_990_compensation WHERE ein = ?');

  console.log(`Generating detail pages for ${eins.length} organizations...`);
  
  let count = 0;
  const startTime = Date.now();

  for (const ein of eins) {
    const bmf = getBmf.get(ein);
    if (!bmf) continue;

    const financials = getFinancials.all(ein);
    const compensation = getCompensation.all(ein);

    // Group compensation by object_id
    const compByObjectId = {};
    for (const comp of compensation) {
      if (!compByObjectId[comp.object_id]) {
        compByObjectId[comp.object_id] = [];
      }
      compByObjectId[comp.object_id].push(comp);
    }

    const html = generateHtml(bmf, financials, compByObjectId);
    fs.writeFileSync(path.join(detailsDir, `${ein}.html`), html);
    
    count++;
    if (count % 500 === 0) {
      const elapsed = (Date.now() - startTime) / 1000;
      console.log(`Generated ${count} pages (${(count/elapsed).toFixed(1)} pages/sec)...`);
    }
  }
  console.log(`
Finished generating ${count} detail pages.`);
}

function formatCurrency(amount) {
  if (amount === null || amount === undefined) return 'N/A';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  if (dateStr.length === 6) {
    return `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}`;
  }
  return dateStr;
}

function formatFiscalYearEnd(dateStr) {
  if (!dateStr || !dateStr.includes('-')) return 'N/A';
  const [year, month] = dateStr.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIndex = parseInt(month, 10) - 1;
  return `Fiscal Year Ending ${months[monthIndex]}. ${year}`;
}

function generateHtml(bmf, financials, compByObjectId) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${bmf.name} - Detailed Report</title>
    <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 40px; background-color: #f4f7f6; color: #333; }
        h1, h2, h3 { color: #2c3e50; }
        .container { max-width: 1000px; margin: 0 auto; background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
        .back-link { display: inline-block; margin-bottom: 20px; color: #2980b9; text-decoration: none; font-weight: 500; }
        .back-link:hover { text-decoration: underline; }
        
        .section { margin-bottom: 40px; border-bottom: 1px solid #eee; padding-bottom: 20px; }
        .section:last-child { border-bottom: none; }
        
        .grid-info { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 20px; }
        .info-item label { display: block; font-size: 12px; text-transform: uppercase; color: #7f8c8d; margin-bottom: 5px; }
        .info-item span { font-weight: 600; font-size: 16px; }

        table { border-collapse: collapse; width: 100%; margin-top: 15px; font-size: 14px; }
        th, td { border-bottom: 1px solid #eee; padding: 10px; text-align: left; }
        th { background-color: #f8f9fa; color: #2c3e50; font-weight: 600; }
        tr:nth-child(even) { background-color: #fcfcfc; }
        .numeric { text-align: right; font-family: 'Courier New', Courier, monospace; }
        
        .financial-year { margin-bottom: 30px; background: #fafafa; border: 1px solid #eee; border-radius: 6px; padding: 20px; }
        .financial-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #ddd; padding-bottom: 10px; margin-bottom: 15px; }
        .financial-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 15px; margin-bottom: 20px; }
        .sub-header { font-size: 14px; color: #7f8c8d; text-transform: uppercase; margin-top: 20px; margin-bottom: 10px; border-bottom: 1px solid #eee; padding-bottom: 5px; }

        @media (max-width: 768px) {
            body { margin: 10px 5px; }
            .container { padding: 15px 10px; border-radius: 0; }
            h1 { font-size: 1.5rem; }
            .grid-info { grid-template-columns: 1fr; gap: 10px; }
            .financial-header { flex-direction: column; align-items: flex-start; gap: 5px; }
            .financial-header h3 { margin: 0; }
            .financial-header span { font-size: 12px; }
            .financial-year { padding: 10px; }
            th, td { padding: 8px 4px; font-size: 13px; }
        }
    </style>
</head>
<body>
    <div class="container">
        <a href="../index.html" class="back-link">&larr; Back to Index</a>
        
        <h1>${bmf.name}</h1>
        <p class="subtitle">${bmf.city}, ${bmf.state} | EIN: ${bmf.ein}</p>

        <div class="section">
            <h2>Organization Details</h2>
            <div class="grid-info">
                <div class="info-item"><label>In Care Of</label><span>${bmf.ico || 'N/A'}</span></div>
                <div class="info-item"><label>Address</label><span>${bmf.street}<br>${bmf.city}, ${bmf.state} ${bmf.zip}</span></div>
                <div class="info-item"><label>Ruling Date</label><span>${formatDate(bmf.ruling)}</span></div>
                <div class="info-item"><label>Tax Period</label><span>${formatDate(bmf.tax_period)}</span></div>
                <div class="info-item"><label>Asset Code</label><span>${bmf.asset_cd}</span></div>
                <div class="info-item"><label>Income Code</label><span>${bmf.income_cd}</span></div>
                <div class="info-item"><label>Filing Req.</label><span>${bmf.filing_req_cd}</span></div>
                <div class="info-item"><label>PF Filing Req.</label><span>${bmf.pf_filing_req_cd}</span></div>
                <div class="info-item"><label>Status</label><span>${bmf.status}</span></div>
                <div class="info-item"><label>NTEE Code</label><span>${bmf.ntee_cd || 'N/A'}</span></div>
                <div class="info-item"><label>Sort Name</label><span>${bmf.sort_name || 'N/A'}</span></div>
            </div>
        </div>

        <div class="section">
            <h2>Financial History (Form 990)</h2>
            ${financials.length === 0 ? '<p>No Form 990 financial data available.</p>' : financials.map(fin => `
                <div class="financial-year">
                    <div class="financial-header">
                        <h3>${formatFiscalYearEnd(fin.tax_period_end)}</h3>
                        <span>Tax Year ${fin.tax_year} | ${formatDate(fin.tax_period_begin)} to ${formatDate(fin.tax_period_end)}</span>
                    </div>
                    
                    <div class="sub-header">Summary</div>
                    <div class="grid-info">
                        <div class="info-item"><label>Total Revenue</label><span class="numeric">${formatCurrency(fin.total_revenue)}</span></div>
                        <div class="info-item"><label>Total Expenses</label><span class="numeric">${formatCurrency(fin.total_expenses)}</span></div>
                        <div class="info-item"><label>Net Revenue</label><span class="numeric" style="color: ${fin.revenue_less_expenses < 0 ? 'red' : 'green'}">${formatCurrency(fin.revenue_less_expenses)}</span></div>
                        <div class="info-item"><label>Total Assets (EOY)</label><span class="numeric">${formatCurrency(fin.total_assets_eoy)}</span></div>
                        <div class="info-item"><label>Total Liabilities (EOY)</label><span class="numeric">${formatCurrency(fin.total_liabilities_eoy)}</span></div>
                        <div class="info-item"><label>Net Assets (EOY)</label><span class="numeric">${formatCurrency(fin.net_assets_eoy)}</span></div>
                    </div>

                    <div class="sub-header">Revenue Breakdown</div>
                    <div class="grid-info">
                        <div class="info-item"><label>Contributions/Grants</label><span class="numeric">${formatCurrency(fin.contributions_grants)}</span></div>
                        <div class="info-item"><label>Program Service Rev.</label><span class="numeric">${formatCurrency(fin.program_service_revenue)}</span></div>
                        <div class="info-item"><label>Investment Income</label><span class="numeric">${formatCurrency(fin.investment_income)}</span></div>
                        <div class="info-item"><label>Other Revenue</label><span class="numeric">${formatCurrency(fin.other_revenue)}</span></div>
                    </div>
                    
                    <div class="sub-header">Expense Breakdown</div>
                    <div class="grid-info">
                        <div class="info-item"><label>Grants Paid</label><span class="numeric">${formatCurrency(fin.grants_paid)}</span></div>
                        <div class="info-item"><label>Benefits Paid</label><span class="numeric">${formatCurrency(fin.benefits_paid)}</span></div>
                        <div class="info-item"><label>Salaries & Comp.</label><span class="numeric">${formatCurrency(fin.salaries_comp)}</span></div>
                        <div class="info-item"><label>Fundraising Exp.</label><span class="numeric">${formatCurrency(fin.fundraising_expenses)}</span></div>
                        <div class="info-item"><label>Other Expenses</label><span class="numeric">${formatCurrency(fin.other_expenses)}</span></div>
                    </div>

                    ${renderCompensation(compByObjectId[fin.object_id])}
                </div>
            `).join('')}
        </div>
    </div>
</body>
</html>`;
}

function renderCompensation(compensationList) {
  if (!compensationList || compensationList.length === 0) {
    return '';
  }
    
  const rows = compensationList.map(comp => `
        <tr>
            <td>${comp.name}</td>
            <td>${comp.title}</td>
            <td class="numeric">${comp.hours_per_week}</td>
            <td class="numeric">${formatCurrency(comp.compensation_org)}</td>
            <td class="numeric">${formatCurrency(comp.compensation_related)}</td>
            <td class="numeric">${formatCurrency(comp.other_compensation)}</td>
        </tr>
    `).join('');

  return `
        <div class="sub-header" style="margin-top: 25px;">Compensation</div>
        <table>
            <thead>
                <tr>
                    <th>Name</th>
                    <th>Title</th>
                    <th class="numeric">Hours/Week</th>
                    <th class="numeric">Compensation</th>
                    <th class="numeric">Related Comp.</th>
                    <th class="numeric">Other Comp.</th>
                </tr>
            </thead>
            <tbody>
                ${rows}
            </tbody>
        </table>
    `;
}

if (require.main === module) {
  try {
    generateDetailPages();
  } catch (err) {
    console.error('Error generating detail pages:', err);
    process.exit(1);
  }
}

module.exports = { generateDetailPages };