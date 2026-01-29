const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { parse } = require('csv-parse');
const { execSync } = require('child_process');
const { XMLParser } = require('fast-xml-parser');

const DB_PATH = path.join(__dirname, '../data/app.db');

const args = process.argv.slice(2);
const limitArg = args.find(arg => arg.startsWith('--limit='));
const LIMIT = limitArg ? parseInt(limitArg.split('=')[1]) : Infinity;

const yearArg = args.find(arg => !arg.startsWith('--'));
const YEAR = yearArg ? parseInt(yearArg) : 2024;

if (isNaN(YEAR)) {
    console.error("Invalid year provided.");
    process.exit(1);
}

const DATA_DIR = path.join(__dirname, `../data/raw/${YEAR}_990`);
const INDEX_FILE = path.join(DATA_DIR, `index_${YEAR}.csv`);

const db = new Database(DB_PATH);
db.pragma('journal_mode = MEMORY');
db.pragma('synchronous = OFF');
db.pragma('temp_store = MEMORY');

// Initialize module schema
const schemaPath = path.resolve(__dirname, 'schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf8');
db.exec(schema);

const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_"
});

const insertFinancials = db.prepare(`
    INSERT OR REPLACE INTO irs_990_financials (
        object_id, ein, tax_year, tax_period_begin, tax_period_end, return_ts, return_type,
        gross_receipts, contributions_grants, program_service_revenue, investment_income,
        other_revenue, total_revenue, grants_paid, benefits_paid, salaries_comp,
        fundraising_expenses, other_expenses, total_expenses, revenue_less_expenses,
        total_assets_boy, total_assets_eoy, total_liabilities_boy, total_liabilities_eoy,
        net_assets_boy, net_assets_eoy
    ) VALUES (
        @object_id, @ein, @tax_year, @tax_period_begin, @tax_period_end, @return_ts, @return_type,
        @gross_receipts, @contributions_grants, @program_service_revenue, @investment_income,
        @other_revenue, @total_revenue, @grants_paid, @benefits_paid, @salaries_comp,
        @fundraising_expenses, @other_expenses, @total_expenses, @revenue_less_expenses,
        @total_assets_boy, @total_assets_eoy, @total_liabilities_boy, @total_liabilities_eoy,
        @net_assets_boy, @net_assets_eoy
    )
`);

const insertCompensation = db.prepare(`
    INSERT INTO irs_990_compensation (
        object_id, ein, name, title, hours_per_week, compensation_org, compensation_related, other_compensation
    ) VALUES (
        @object_id, @ein, @name, @title, @hours_per_week, @compensation_org, @compensation_related, @other_compensation
    )
`);

async function main() {
    // 1. Load soccer EINs
    console.log('Fetching soccer nonprofit EINs...');
    const soccerEins = new Set(db.prepare('SELECT ein FROM soccer_nonprofits').all().map(r => r.ein));
    console.log(`Targeting ${soccerEins.size} soccer nonprofits.`);

    // 2. Read CSV and group by Batch ID
    console.log('Reading Index CSV and grouping by batch...');
    const batchMap = new Map(); // batch_id -> Map<object_id, row>
    
    const parserStream = fs.createReadStream(INDEX_FILE).pipe(parse({ columns: true }));
    let count = 0;
    let skipped = 0;
    let nonSoccer = 0;

    for await (const row of parserStream) {
        if (!soccerEins.has(row.EIN)) {
            nonSoccer++;
            continue;
        }

        if (count >= LIMIT) break;

        // We only care about 990, 990EZ, 990PF for now.
        if (!['990', '990EZ', '990PF'].includes(row.RETURN_TYPE)) {
            skipped++;
            continue;
        }

        const batchId = row.XML_BATCH_ID;
        if (!batchMap.has(batchId)) {
            batchMap.set(batchId, new Map());
        }
        batchMap.get(batchId).set(row.OBJECT_ID, row);
        count++;
    }
    console.log(`Index processed. Scheduled ${count} soccer-related returns. Skipped ${skipped} non-990 types. Ignored ${nonSoccer} other organizations.`);
    console.log(`Found ${batchMap.size} batches (zip files) containing relevant data.`);

    // 3. Process each batch
    let processedTotal = 0;
    for (const [batchId, entries] of batchMap) {
        if (processedTotal >= LIMIT) break;

        const zipPath = path.join(DATA_DIR, `${batchId.toUpperCase()}.zip`);
        if (!fs.existsSync(zipPath)) {
            throw new Error(`Zip file not found: ${zipPath}`);
        }

        console.log(`Processing batch: ${batchId} (${entries.size} target entries)...`);
        const countInBatch = await processZip(zipPath, entries, LIMIT - processedTotal);
        processedTotal += countInBatch;
        console.log(`Total processed so far: ${processedTotal}`);
    }
    
    console.log('Done.');
}

function processZip(zipPath, entries, limit) {
    return new Promise((resolve, reject) => {
        try {
            // Get file list using unzip -Z -1 (filenames only)
            // Increase buffer in case of many files
            let stdout;
            try {
                stdout = execSync(`unzip -Z -1 "${zipPath}"`, { 
                    encoding: 'utf8', 
                    maxBuffer: 50 * 1024 * 1024,
                    stdio: ['ignore', 'pipe', 'ignore'] 
                });
            } catch (e) {
                // unzip returns 1 for warnings. If status is 1, we can use stdout.
                if (e.status === 1 && e.stdout) {
                    stdout = e.stdout.toString();
                } else {
                    throw e;
                }
            }

            const files = stdout.split('\n').map(f => f.trim()).filter(f => f);
            
            let processedInZip = 0;
            
            db.exec('BEGIN');

            for (const fileName of files) {
                if (processedInZip >= limit) break;

                // Check if this file is interesting
                const baseName = path.basename(fileName);
                const match = baseName.match(/^(\d+)_public\.xml$/);
                
                if (!match) continue;

                const objectId = match[1];
                if (entries.has(objectId)) {
                    const row = entries.get(objectId);
                    
                    try {
                        // Extract content to stdout (-p)
                        // Use maxBuffer to handle large XML files (e.g., 50MB limit)
                        let xmlContent;
                        try {
                             xmlContent = execSync(`unzip -p "${zipPath}" "${fileName}"`, { 
                                encoding: 'utf8', 
                                maxBuffer: 50 * 1024 * 1024,
                                stdio: ['ignore', 'pipe', 'ignore'] // Ignore stderr warnings
                            });
                        } catch (e) {
                            if (e.status === 1 && e.stdout) {
                                xmlContent = e.stdout.toString();
                            } else {
                                throw e;
                            }
                        }
                        
                        processXml(xmlContent, row);
                        processedInZip++;
                        
                        if (processedInZip % 1000 === 0) {
                            db.exec('COMMIT');
                            db.exec('BEGIN');
                        }
                    } catch (e) {
                         // Propagate error to fail fast
                         throw new Error(`Error processing ${fileName} in ${zipPath}: ${e.message}`);
                    }
                }
            }
            
            db.exec('COMMIT');
            resolve(processedInZip);
        } catch (err) {
            if (db.inTransaction) db.exec('ROLLBACK');
            reject(err);
        }
    });
}

function getValue(val) {
    if (val === undefined || val === null) return null;
    if (typeof val === 'object' && val !== null) {
        return val['#text'] !== undefined ? val['#text'] : null;
    }
    return val;
}

function processXml(xmlContent, row) {
    let financials = {};
    let compensation = [];
    const parsed = parser.parse(xmlContent);
    const returnData = parsed.Return;
    
    if (!returnData) {
        throw new Error(`Missing <Return> element in XML for Object ID: ${row.OBJECT_ID}`);
    }

    const header = returnData.ReturnHeader;
    const data = returnData.ReturnData;
    const returnType = row.RETURN_TYPE;

    if (!data) {
        throw new Error(`Missing <ReturnData> element in XML for Object ID: ${row.OBJECT_ID}`);
    }

    if (returnType === '990') {
        const doc = data.IRS990;
        if (!doc) throw new Error(`Missing <IRS990> element for Object ID: ${row.OBJECT_ID}`);
        financials = extract990(doc);
        compensation = extractCompensation990(doc);
    } else if (returnType === '990EZ') {
        const doc = data.IRS990EZ;
        if (!doc) throw new Error(`Missing <IRS990EZ> element for Object ID: ${row.OBJECT_ID}`);
        financials = extract990EZ(doc);
        compensation = extractCompensation990EZ(doc);
    } else if (returnType === '990PF') {
         const doc = data.IRS990PF;
         if (!doc) throw new Error(`Missing <IRS990PF> element for Object ID: ${row.OBJECT_ID}`);
         financials = extract990PF(doc);
    }

    // Common Header Info
    financials.object_id = row.OBJECT_ID;
    financials.ein = row.EIN;
    financials.tax_year = header.TaxYr ? parseInt(getValue(header.TaxYr)) : null;
    financials.tax_period_begin = getValue(header.TaxPeriodBeginDt);
    financials.tax_period_end = getValue(header.TaxPeriodEndDt);
    financials.return_ts = getValue(header.ReturnTs);
    financials.return_type = returnType;

    const numericFields = [
        'gross_receipts', 'contributions_grants', 'program_service_revenue', 
        'investment_income', 'other_revenue', 'total_revenue', 'grants_paid', 
        'benefits_paid', 'salaries_comp', 'fundraising_expenses', 'other_expenses', 
        'total_expenses', 'revenue_less_expenses', 'total_assets_boy', 
        'total_assets_eoy', 'total_liabilities_boy', 'total_liabilities_eoy', 
        'net_assets_boy', 'net_assets_eoy'
    ];
    
    numericFields.forEach(f => {
        financials[f] = getValue(financials[f]);
        if (financials[f] === '') financials[f] = null;
    });

    insertFinancials.run(financials);
    
    for (const comp of compensation) {
        insertCompensation.run({
            object_id: row.OBJECT_ID,
            ein: row.EIN,
            name: getValue(comp.name),
            title: getValue(comp.title),
            hours_per_week: getValue(comp.hours_per_week),
            compensation_org: getValue(comp.compensation_org) || 0,
            compensation_related: getValue(comp.compensation_related) || 0,
            other_compensation: getValue(comp.other_compensation) || 0
        });
    }
}

function extractCompensation990(doc) {
    // Form 990 Part VII - Compensation
    // Form990PartVIISectionAGrp
    const comps = [];
    const sectionA = doc.Form990PartVIISectionAGrp;
    
    if (sectionA) {
        // Can be an array or single object
        const entries = Array.isArray(sectionA) ? sectionA : [sectionA];
        
        entries.forEach(entry => {
            comps.push({
                name: entry.PersonNm,
                title: entry.TitleTxt,
                hours_per_week: entry.AverageHoursPerWeekRt,
                compensation_org: entry.ReportableCompFromOrgAmt, // Box D
                compensation_related: entry.ReportableCompFromRltdOrgAmt, // Box E
                other_compensation: entry.OtherCompensationAmt // Box F
            });
        });
    }
    return comps;
}

function extractCompensation990EZ(doc) {
    // Form 990EZ Part IV
    // OfficerDirectorTrusteeEmplGrp
    const comps = [];
    const list = doc.OfficerDirectorTrusteeEmplGrp;
    
    if (list) {
        const entries = Array.isArray(list) ? list : [list];
        entries.forEach(entry => {
            comps.push({
                name: entry.PersonNm,
                title: entry.TitleTxt,
                hours_per_week: entry.AverageHoursPerWeekRt,
                compensation_org: entry.CompensationAmt,
                compensation_related: 0, // Not typically broken out on EZ like 990
                other_compensation: 0 // Not typically broken out on EZ
            });
        });
    }
    return comps;
}

function extract990(doc) {
    return {
        gross_receipts: doc.GrossReceiptsAmt,
        contributions_grants: doc.ContributionsGrantsAmt,
        program_service_revenue: doc.ProgramServiceRevenueAmt,
        investment_income: doc.InvestmentIncomeAmt,
        other_revenue: doc.OtherRevenueAmt,
        total_revenue: doc.TotalRevenueAmt || doc.CYTotalRevenueAmt,
        grants_paid: doc.GrantsAmt || doc.CYGrantsAndSimilarPaidAmt,
        benefits_paid: doc.BenefitsPaidToMembersAmt || doc.CYBenefitsPaidToMembersAmt,
        salaries_comp: doc.SalariesOtherCompEmplyBnftAmt || doc.CYSalariesCompEmpBnftPaidAmt,
        fundraising_expenses: doc.TotalFundraisingExpenseAmt || doc.CYTotalFundraisingExpenseAmt,
        other_expenses: doc.OtherExpensesAmt || doc.CYOtherExpensesAmt,
        total_expenses: doc.TotalExpensesAmt || doc.CYTotalExpensesAmt,
        revenue_less_expenses: doc.RevenueLessExpensesAmt || doc.CYRevenueLessExpensesAmt,
        
        total_assets_boy: doc.TotalAssetsBOYAmt,
        total_assets_eoy: doc.TotalAssetsEOYAmt,
        total_liabilities_boy: doc.TotalLiabilitiesBOYAmt,
        total_liabilities_eoy: doc.TotalLiabilitiesEOYAmt,
        net_assets_boy: doc.NetAssetsOrFundBalancesBOYAmt,
        net_assets_eoy: doc.NetAssetsOrFundBalancesEOYAmt
    };
}

function extract990EZ(doc) {
    return {
        gross_receipts: doc.GrossReceiptsAmt,
        contributions_grants: doc.ContributionsGiftsGrantsEtcAmt,
        program_service_revenue: doc.ProgramServiceRevenueAmt,
        investment_income: doc.InvestmentIncomeAmt,
        other_revenue: doc.OtherRevenueAmt,
        total_revenue: doc.TotalRevenueAmt,
        grants_paid: doc.GrantsAndSimilarAmountsPaidAmt,
        benefits_paid: doc.BenefitsPaidToOrForMembersAmt,
        salaries_comp: doc.SalariesOtherCompBnftAmt || doc.SalariesOtherCompEmplyBnftAmt,
        fundraising_expenses: doc.FundraisingGrossIncomeAmt, // Best available summary
        other_expenses: doc.OtherExpensesTotalAmt || doc.OtherExpensesAmt,
        total_expenses: doc.TotalExpensesAmt,
        revenue_less_expenses: doc.ExcessOrDeficitForYearAmt, // Line 18
        
        total_assets_boy: doc.TotalAssetsBOYAmt,
        total_assets_eoy: doc.TotalAssetsEOYAmt,
        total_liabilities_boy: doc.TotalLiabilitiesBOYAmt,
        total_liabilities_eoy: doc.TotalLiabilitiesEOYAmt,
        net_assets_boy: doc.NetAssetsOrFundBalancesBOYAmt,
        net_assets_eoy: doc.NetAssetsOrFundBalancesEOYAmt
    };
}

function extract990PF(doc) {
    // PF is different. Part I Analysis of Revenue and Expenses
    // AnalysisOfRevenueAndExpenses -> TotalExpensesAndDisbRevAndExpnssAmt ?
    // Mapping PF is hard without exact schema matching. I'll do a best effort for summary.
    const analysis = doc.AnalysisOfRevenueAndExpenses;
    const balance = doc.BalanceSheets;
    
    return {
        gross_receipts: null,
        contributions_grants: analysis?.ContriGiftsGrantsEtcRevAndExpnssAmt,
        program_service_revenue: null,
        investment_income: analysis?.InvstIncmRevAndExpnssAmt,
        other_revenue: analysis?.OtherIncomeRevAndExpnssAmt,
        total_revenue: analysis?.TotalRevenueRevAndExpnssAmt,
        
        grants_paid: analysis?.ContriGiftsPaidRevAndExpnssAmt, // Or similar
        benefits_paid: null,
        salaries_comp: analysis?.CompOfOfficersRevAndExpnssAmt,
        
        total_expenses: analysis?.TotalExpnsRevAndExpnssAmt,
        revenue_less_expenses: null,
        
        total_assets_boy: balance?.TotalAssetsBOYAmt,
        total_assets_eoy: balance?.TotalAssetsEOYAmt,
        total_liabilities_boy: balance?.TotalLiabilitiesBOYAmt,
        total_liabilities_eoy: balance?.TotalLiabilitiesEOYAmt,
        net_assets_boy: balance?.TotalFundNetAssetsBOYAmt,
        net_assets_eoy: balance?.TotalFundNetAssetsEOYAmt
    };
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});