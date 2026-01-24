const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');
const { populateSoccerNonprofits } = require('../../scripts/populate_soccer_nonprofits');

const SCHEMA_PATH = path.resolve('src/db/schema.sql');
const SCHEMA = fs.readFileSync(SCHEMA_PATH, 'utf8');

// --- Helper Functions ---

const setupTestDb = () => {
    const db = new Database(':memory:');
    db.exec(SCHEMA);
    return db;
};

const insertTestNonprofits = (db, nonprofits) => {
    const insert = db.prepare(`
        INSERT INTO irs_eo_ca (ein, name, sort_name, ntee_cd, asset_amt, income_amt, revenue_amt)
        VALUES (@ein, @name, @sort_name, @ntee_cd, 0, 0, 0)
    `);

    const insertMany = db.transaction((rows) => {
        for (const row of rows) {
            insert.run({
                ein: row.ein,
                name: row.name,
                sort_name: row.sort_name,
                ntee_cd: row.ntee_cd || null
            });
        }
    });

    insertMany(nonprofits);
};

const getIdentifiedSoccerEins = (db) => {
    const rows = db.prepare('SELECT ein FROM soccer_nonprofits ORDER BY ein').all();
    return rows.map(r => r.ein);
};

const getExpectedEins = (testData) => {
    return testData
        .filter(d => d.shouldMatch)
        .map(d => d.ein)
        .sort();
};

// --- Tests ---

test('populate_soccer_nonprofits script matches names and sort_names correctly', () => {
    // 1. Setup
    const db = setupTestDb();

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
        { ein: '401', name: 'Gotham FC', sort_name: 'GOTHAM', shouldMatch: true },          
        { ein: '402', name: 'FC Cincinnati', sort_name: 'CINCINNATI', shouldMatch: true },  
        { ein: '403', name: 'Chicago FC United', sort_name: 'CHICAGO', shouldMatch: true }, 
        { ein: '404', name: 'Some Club', sort_name: 'SOME FC', shouldMatch: true },         
        { ein: '405', name: 'SC Del Sol', sort_name: 'DEL SOL', shouldMatch: true },        
        { ein: '406', name: 'Nashville SC', sort_name: 'NASHVILLE', shouldMatch: true },    
        { ein: '407', name: 'Just FC', sort_name: 'JUST', shouldMatch: true },              
        { ein: '408', name: 'Just SC', sort_name: 'JUST', shouldMatch: true },              

        // Negative Matches
        { ein: '901', name: 'Basketball Association', sort_name: 'BASKETBALL ASSOC', shouldMatch: false },
        { ein: '902', name: 'Tennis Club', sort_name: 'TENNIS CLUB', shouldMatch: false },
        { ein: '903', name: 'Community Foundation', sort_name: 'COMMUNITY FDN', shouldMatch: false },
        { ein: '904', name: 'Theatre Group', sort_name: 'THEATRE GRP', shouldMatch: false },
        
        // Negative Matches - Embedded FC/SC (Not standalone)
        { ein: '910', name: 'KFC Foundation', sort_name: 'KFC FDN', shouldMatch: false },
        { ein: '911', name: 'Science Club', sort_name: 'SCIENCE', shouldMatch: false },
        { ein: '912', name: 'Disc Golf', sort_name: 'DISC GOLF', shouldMatch: false },
        { ein: '913', name: 'School District', sort_name: 'SCHOOL', shouldMatch: false },
        { ein: '914', name: 'Offcenter Art', sort_name: 'OFFCENTER', shouldMatch: false }
    ];

    insertTestNonprofits(db, testData);

    // 2. Execute
    populateSoccerNonprofits(db);

    // 3. Verify
    const actual = getIdentifiedSoccerEins(db);
    const expected = getExpectedEins(testData);

    assert.deepStrictEqual(actual, expected, 'Should have found exactly the matching soccer nonprofits based on names');
});

test('populate_soccer_nonprofits script matches N64 ntee code', () => {
    // 1. Setup
    const db = setupTestDb();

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

    insertTestNonprofits(db, testData);

    // 2. Execute
    populateSoccerNonprofits(db);

    // 3. Verify
    const actual = getIdentifiedSoccerEins(db);
    const expected = getExpectedEins(testData);

    assert.deepStrictEqual(actual, expected, 'Should match N64 codes and soccer names correctly');
});