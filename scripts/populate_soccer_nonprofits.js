const { db } = require('../src/db/index');

function populateSoccerNonprofits() {
  console.log('Populating soccer_nonprofits table...');
  console.log(`Successfully inserted ${result.changes} rows into soccer_nonprofits.`);
}

try {
  populateSoccerNonprofits();
} catch (err) {
  console.error('Error populating soccer_nonprofits:', err);
  process.exit(1);
}
