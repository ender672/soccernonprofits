const fs = require('fs');
const path = require('path');
const { db } = require('../src/db');

// Initialize module schema to ensure organization_activity table exists
const schemaPath = path.resolve(__dirname, 'schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf8');
db.exec(schema);

console.log('Populating organization_activity table...');

const populateActivities = db.transaction(() => {
    // Clear existing data to allow re-running
    db.prepare('DELETE FROM organization_activity').run();

    // Insert first activity code
    db.prepare(`
        INSERT INTO organization_activity (ein, activity_code, ordering)
        SELECT ein, substr(activity, 1, 3), 1
        FROM irs_eo_bmf
        WHERE substr(activity, 1, 3) != '000'
    `).run();

    // Insert second activity code
    db.prepare(`
        INSERT INTO organization_activity (ein, activity_code, ordering)
        SELECT ein, substr(activity, 4, 3), 2
        FROM irs_eo_bmf
        WHERE substr(activity, 4, 3) != '000'
    `).run();

    // Insert third activity code
    db.prepare(`
        INSERT INTO organization_activity (ein, activity_code, ordering)
        SELECT ein, substr(activity, 7, 3), 3
        FROM irs_eo_bmf
        WHERE substr(activity, 7, 3) != '000'
    `).run();
});

try {
    populateActivities();
    console.log('Successfully populated organization_activity table.');
} catch (err) {
    console.error('Error populating organization_activity table:', err);
    process.exit(1);
}
