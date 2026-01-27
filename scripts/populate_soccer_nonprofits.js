const { db: defaultDb } = require('../src/db/index');

function populateSoccerNonprofits(db = defaultDb) {
  db.prepare('DELETE FROM soccer_nonprofits').run();

  const insert = db.prepare(`
    INSERT OR IGNORE INTO soccer_nonprofits (ein)
    SELECT ein FROM irs_eo_bmf
    WHERE (
      name LIKE '%soccer%' OR sort_name LIKE '%soccer%' OR
      name LIKE '%futbol%' OR sort_name LIKE '%futbol%' OR
      name LIKE '%atletico%' OR sort_name LIKE '%atletico%' OR
      
      name LIKE 'fc %' OR name LIKE '% fc %' OR name LIKE '% fc' OR name = 'fc' OR
      sort_name LIKE 'fc %' OR sort_name LIKE '% fc %' OR sort_name LIKE '% fc' OR sort_name = 'fc' OR
      
      name LIKE 'f c %' OR name LIKE '% f c %' OR name LIKE '% f c' OR
      sort_name LIKE 'f c %' OR sort_name LIKE '% f c %' OR sort_name LIKE '% f c' OR

      name LIKE 'sc %' OR name LIKE '% sc %' OR name LIKE '% sc' OR name = 'sc' OR
      sort_name LIKE 'sc %' OR sort_name LIKE '% sc %' OR sort_name LIKE '% sc' OR sort_name = 'sc' OR

      ntee_cd = 'N64'
    )
    AND UPPER(name) NOT IN (
      'FAIRVIEW HEIGHTS MEDICAL GROUP SC',
      'FC CORNERSTONE CHRISTIAN ACADEMY'
    )
    AND name NOT LIKE '%H D F C%'
    AND name NOT LIKE '%U F C W%'
    AND name NOT LIKE '%A F C%'
    AND name NOT LIKE '%F C C%'
  `);

  insert.run();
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