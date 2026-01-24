const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');
const { populateSoccerNonprofits } = require('../../scripts/populate_soccer_nonprofits');

const SCHEMA_PATH = path.resolve('src/db/schema.sql');

test('populate_soccer_nonprofits script populates table correctly', (t) => {
    // 1. Setup in-memory DB
    const db = new Database(':memory:');
    const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
    db.exec(schema);
    
    // 2. Insert test data
    const insert = db.prepare(`
        INSERT INTO irs_eo_ca (ein, name, sort_name, asset_amt, income_amt, revenue_amt)
        VALUES (?, ?, ?, 0, 0, 0)
    `);

    const testData = [
        // Positive Matches - Name
        { ein: '101', name: 'Downtown Soccer Club', sort_name: 'DOWNTOWN CLUB', shouldMatch: true },
        { ein: '102', name: 'City Futbol Academy', sort_name: 'CITY ACADEMY', shouldMatch: true },
        { ein: '103', name: 'Atletico San Jose', sort_name: 'SAN JOSE CLUB', shouldMatch: true },
        
        // Positive Matches - Sort Name
        { ein: '201', name: 'Youth Sports League', sort_name: 'YOUTH SOCCER ALLIANCE', shouldMatch: true },
        { ein: '202', name: 'Global Kickers', sort_name: 'GLOBAL FUTBOL', shouldMatch: true },
        { ein: '203', name: 'Runners United', sort_name: 'ATLETICO RUNNERS', shouldMatch: true },

        // Case Insensitivity Checks
        { ein: '301', name: 'uphill SOCCER team', sort_name: 'UPHILL', shouldMatch: true },
        { ein: '302', name: 'mixed Case FuTbOl', sort_name: 'MIXED', shouldMatch: true },

        // Positive Matches - Standalone FC/SC
        { ein: '401', name: 'Gotham FC', sort_name: 'GOTHAM', shouldMatch: true },          // End
        { ein: '402', name: 'FC Cincinnati', sort_name: 'CINCINNATI', shouldMatch: true },  // Start
        { ein: '403', name: 'Chicago FC United', sort_name: 'CHICAGO', shouldMatch: true }, // Middle
        { ein: '404', name: 'Some Club', sort_name: 'SOME FC', shouldMatch: true },         // Sort Name
        { ein: '405', name: 'SC Del Sol', sort_name: 'DEL SOL', shouldMatch: true },        // Start SC
        { ein: '406', name: 'Nashville SC', sort_name: 'NASHVILLE', shouldMatch: true },    // End SC
        { ein: '407', name: 'Just FC', sort_name: 'JUST', shouldMatch: true },              // "FC" word
        { ein: '408', name: 'Just SC', sort_name: 'JUST', shouldMatch: true },              // "SC" word

        // Negative Matches
        { ein: '901', name: 'Basketball Association', sort_name: 'BASKETBALL ASSOC', shouldMatch: false },
        { ein: '902', name: 'Tennis Club', sort_name: 'TENNIS CLUB', shouldMatch: false },
        { ein: '903', name: 'Community Foundation', sort_name: 'COMMUNITY FDN', shouldMatch: false },
        { ein: '904', name: 'Theatre Group', sort_name: 'THEATRE GRP', shouldMatch: false },
        
        // Negative Matches - Embedded FC/SC (Not standalone)
        { ein: '910', name: 'KFC Foundation', sort_name: 'KFC FDN', shouldMatch: false },  // Contains fc
        { ein: '911', name: 'Science Club', sort_name: 'SCIENCE', shouldMatch: false },    // Starts with Sc
        { ein: '912', name: 'Disc Golf', sort_name: 'DISC GOLF', shouldMatch: false },     // Ends with sc
        { ein: '913', name: 'School District', sort_name: 'SCHOOL', shouldMatch: false },  // Contains sc
        { ein: '914', name: 'Offcenter Art', sort_name: 'OFFCENTER', shouldMatch: false }  // Contains fc
    ];

    for (const data of testData) {
        insert.run(data.ein, data.name, data.sort_name);
    }

    // 3. Run the function under test
    populateSoccerNonprofits(db);

    // 4. Verify results
    const rows = db.prepare('SELECT * FROM soccer_nonprofits').all();
    const foundEins = rows.map(r => r.ein).sort();
    
    const expectedEins = testData
        .filter(d => d.shouldMatch)
        .map(d => d.ein)
        .sort();
    
    assert.deepStrictEqual(foundEins, expectedEins, 'Should have found exactly the matching soccer nonprofits');
});

test('populate_soccer_nonprofits script matches N64 ntee code', (t) => {
    // 1. Setup in-memory DB
    const db = new Database(':memory:');
    const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
    db.exec(schema);

    // 2. Insert test data including ntee_cd
    const insert = db.prepare(`
        INSERT INTO irs_eo_ca (ein, name, sort_name, ntee_cd, asset_amt, income_amt, revenue_amt)
        VALUES (?, ?, ?, ?, 0, 0, 0)
    `);

    const testData = [
        // Positive Matches - NTEE Code N64
        { ein: '801', name: 'Random Name', sort_name: 'RANDOM', ntee_cd: 'N64', shouldMatch: true },
        { ein: '802', name: 'Another Sport Group', sort_name: 'ANOTHER', ntee_cd: 'N64', shouldMatch: true },

        // Negative Matches - Other NTEE Codes
        { ein: '901', name: 'Random Name', sort_name: 'RANDOM', ntee_cd: 'A10', shouldMatch: false },
        { ein: '902', name: 'Basketball', sort_name: 'BASKETBALL', ntee_cd: 'N65', shouldMatch: false },
        { ein: '903', name: 'Null NTEE', sort_name: 'NULL', ntee_cd: null, shouldMatch: false },

        // Control - Still matches names
        { ein: '101', name: 'Soccer Club', sort_name: 'SOCCER', ntee_cd: 'A10', shouldMatch: true },
    ];

    for (const data of testData) {
        insert.run(data.ein, data.name, data.sort_name, data.ntee_cd);
    }

    // 3. Run the function under test
    populateSoccerNonprofits(db);

    // 4. Verify results
    const rows = db.prepare('SELECT * FROM soccer_nonprofits').all();
    const foundEins = rows.map(r => r.ein).sort();
    
    const expectedEins = testData
        .filter(d => d.shouldMatch)
        .map(d => d.ein)
        .sort();
    
    assert.deepStrictEqual(foundEins, expectedEins, 'Should match N64 codes and soccer names');
});
