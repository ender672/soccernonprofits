const fs = require('fs');
const { db, schemaPath } = require('../src/db/index');

function initDb() {
  console.log('Initializing database...');
  try {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schema);
    console.log('Database initialized successfully.');
  } catch (error) {
    console.error('Error initializing database:', error);
    process.exit(1);
  }
}

initDb();
