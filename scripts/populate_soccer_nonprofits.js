const { db: defaultDb } = require('../src/db/index');

function populateSoccerNonprofits(db = defaultDb) {
  console.log('Populating soccer_nonprofits table...');
  // TODO: Implement logic
  // console.log(`Successfully inserted ${result.changes} rows into soccer_nonprofits.`);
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