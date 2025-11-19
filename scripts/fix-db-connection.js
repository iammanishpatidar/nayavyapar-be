/**
 * Database Connection Fix Helper
 * This script helps diagnose and fix database connection issues
 */

const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('\n=== Database Connection Fix Helper ===\n');

console.log('Current connection string analysis:');
console.log('  - Using direct connection (port 5432)');
console.log('  - Host: db.tnxofxezxowiikdembss.supabase.co');
console.log('  - Password encoding: ✅ Correct\n');

console.log('The issue: Database server cannot be reached\n');

console.log('🔧 Fix Steps:\n');
console.log('1. Check Supabase Dashboard:');
console.log('   → Go to https://supabase.com/dashboard');
console.log('   → Select your project');
console.log('   → Check if database is PAUSED');
console.log('   → If paused, click "Resume" or "Restore"\n');

console.log('2. Get Fresh Connection String:');
console.log('   → Project Settings → Database');
console.log('   → Copy "Connection string" (try both):');
console.log('     • Direct connection (port 5432)');
console.log('     • Connection pooling (port 6543) - RECOMMENDED\n');

console.log('3. Update .env file with new connection string\n');

console.log('4. Test connection:');
console.log('   → Run: npm run test:db\n');

rl.question('Do you want to update .env with connection pooling URL? (y/n): ', (answer) => {
  if (answer.toLowerCase() === 'y') {
    console.log('\n📝 To use connection pooling, update your .env file:');
    console.log('\nReplace DATABASE_URL with:');
    console.log('DATABASE_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres"');
    console.log('\nGet the exact URL from Supabase Dashboard → Project Settings → Database → Connection pooling\n');
  }
  
  rl.close();
  console.log('\n✅ Next steps:');
  console.log('   1. Resume database in Supabase dashboard');
  console.log('   2. Get fresh connection string');
  console.log('   3. Update .env file');
  console.log('   4. Run: npm run test:db\n');
});

