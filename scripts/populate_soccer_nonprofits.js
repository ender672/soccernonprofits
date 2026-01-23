const { db } = require('../src/db/index');

function populateSoccerNonprofits() {
  console.log('Populating soccer_nonprofits table...');

  const result = db.prepare(`
    INSERT OR IGNORE INTO soccer_nonprofits (ein)
    SELECT ein FROM irs_eo_ca
  `).run();

  console.log(`Successfully inserted ${result.changes} rows into soccer_nonprofits.`);
}

try {
  populateSoccerNonprofits();
} catch (err) {
  console.error('Error populating soccer_nonprofits:', err);
  process.exit(1);
}
