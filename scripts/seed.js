const db = require('../src/db');
const records = require('../data/seed.json').internships;

const insert = db.prepare(`INSERT OR REPLACE INTO internships
  (id,title,domain,mode,location,skills,openings,description,company,application_url)
  VALUES (@id,@title,@domain,@mode,@location,@skills,@openings,@description,@company,@application_url)`);

try {
  db.exec('BEGIN');
  for (const item of records) {
    insert.run({
      ...item,
      skills: JSON.stringify(item.skills),
      description: item.description || `Work on practical ${item.domain} projects with guidance from a mentor.`,
      company: item.company || 'EdVyro Demo Organisation',
      application_url: item.application_url || null
    });
  }
  db.exec('COMMIT');
  console.log(`Seeded ${records.length} internship records.`);
} catch (error) {
  try { db.exec('ROLLBACK'); } catch {}
  console.error('Could not seed internship records:', error.message);
  process.exitCode = 1;
} finally {
  db.close();
}
