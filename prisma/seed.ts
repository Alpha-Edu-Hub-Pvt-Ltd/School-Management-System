/**
 * Production business data is never seeded from application code.
 * Configure subscription plans and institutional records through authorized
 * database administration workflows so PostgreSQL remains the source of truth.
 */
async function main() {
  console.info('No seed data is configured. Business records must be created through authorized database workflows.');
}

main().catch((error) => {
  console.error('Seed command failed:', error);
  process.exitCode = 1;
});
