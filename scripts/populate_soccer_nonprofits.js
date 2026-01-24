const { db: defaultDb } = require('../src/db/index');

function populateSoccerNonprofits(db = defaultDb) {
  console.log('Populating soccer_nonprofits table...');
  const insert = db.prepare(`
    INSERT OR IGNORE INTO soccer_nonprofits (ein)
    SELECT ein FROM irs_eo_ca
    WHERE 
      name LIKE '%soccer%' OR sort_name LIKE '%soccer%' OR
      name LIKE '%futbol%' OR sort_name LIKE '%futbol%' OR
      name LIKE '%atletico%' OR sort_name LIKE '%atletico%' OR
      
      name LIKE 'fc %' OR name LIKE '% fc %' OR name LIKE '% fc' OR name = 'fc' OR
      sort_name LIKE 'fc %' OR sort_name LIKE '% fc %' OR sort_name LIKE '% fc' OR sort_name = 'fc' OR
      
      name LIKE 'sc %' OR name LIKE '% sc %' OR name LIKE '% sc' OR name = 'sc' OR
      sort_name LIKE 'sc %' OR sort_name LIKE '% sc %' OR sort_name LIKE '% sc' OR sort_name = 'sc' OR

      ntee_cd = 'N64'
  `);

  const result = insert.run();
  console.log(`Successfully inserted ${result.changes} rows into soccer_nonprofits.`);
}

if (require.main === module) {
  try {
    populateSoccerNonprofits();
  } catch (err) {
    console.error('Error populating soccer_nonprofits:', err);
    process.exit(1);
  }
}

module.exports = { populateSoccerNonprofits };