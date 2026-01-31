const fs = require('fs');
const path = require('path');
const { db: defaultDb } = require('../src/db/index');

// Load schema
const schemaPath = path.resolve(__dirname, 'schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf8');

// Ensure the table exists in the default database
defaultDb.exec(schema);

function populateSoccerNonprofits(db = defaultDb) {
  // Ensure we are working with the correct schema if a different db instance is passed (e.g. tests)
  // Although typically tests handle their own schema setup.
  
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

      ((name LIKE 'sc %' OR name LIKE '% sc %' OR name LIKE '% sc' OR name = 'sc' OR
      sort_name LIKE 'sc %' OR sort_name LIKE '% sc %' OR sort_name LIKE '% sc' OR sort_name = 'sc') AND state != 'SC') OR

      ntee_cd = 'N64'
    )
    AND UPPER(name) NOT IN (
      'FAIRVIEW HEIGHTS MEDICAL GROUP SC',
      'FC CORNERSTONE CHRISTIAN ACADEMY'
    )
    AND name NOT LIKE '%H D F C%'
    AND name NOT LIKE '%HD FC%'
    AND name NOT LIKE '%U F C W%'
    AND name NOT LIKE '%A F C%'
    AND name NOT LIKE '%F C C%'
    AND name NOT LIKE '%SQUASH%'
    
    -- Strict NTEE Filter: If name doesn't say Soccer/Futbol, restrict to Sports (N), Youth (O), or Unknown (Z/Null).
    -- This filters out Health (E), Housing (L), Education (B), Human Services (P), etc. matched only by "SC"/"FC".
    AND NOT (
        (ntee_cd NOT LIKE 'N%' AND ntee_cd NOT LIKE 'O%' AND ntee_cd NOT LIKE 'Z%' AND ntee_cd IS NOT NULL)
        AND name NOT LIKE '%SOCCER%' AND name NOT LIKE '%FUTBOL%'
    )

    -- Specific exclusions for identified false positives
    AND name NOT LIKE 'NATIONAL CHURCH RESIDENCES%'
    AND name NOT LIKE 'SC HEALTH%'
    AND name NOT LIKE 'SC UNIT %'
    AND name NOT LIKE 'SC SPORTS DOME%'
    AND name NOT LIKE 'SC TECHNOLOGY%'
    AND name NOT LIKE 'SC DEVELOPMENT%'
    AND name NOT LIKE 'SC VOCATIONS%'
    AND name NOT LIKE 'SC FUTURE%'
    AND name NOT LIKE 'SC THRIVE%'
    AND name NOT LIKE 'SC LAUNCH%'
    AND name NOT LIKE '%SC JOHNSON%'
    AND name NOT LIKE '%SHREVEPORT LA%'
    AND name NOT LIKE '%SHARING HOPE SC%'
    AND name NOT LIKE '%TANDEM HEALTH%'
    AND name NOT LIKE '%FOUNDATION OF SC%'
    AND name NOT LIKE '%ASSOCIATION OF SC%'
    AND name NOT LIKE '%ALLIANCE' -- Catches CENTRAL CAROLINA ... ALLIANCE if matches SC
    AND name NOT LIKE '%& SC'      -- Catches MATHEMATICS & SC
  `);

  const result = insert.run();
  console.log(`Populated soccer_nonprofits with ${result.changes} entries.`);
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
