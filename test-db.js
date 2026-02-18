// test-db.js
const mysql = require('mysql2');

const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'nani84421',
    port: 5320,  // Your MySQL port
    database: 'canteen_system'
});

db.connect((err) => {
    if (err) {
        console.error('❌ Database connection failed:', err.message);
        console.log('\n🔧 Troubleshooting:');
        console.log('1. Is MySQL running on port 5320?');
        console.log('2. Is password correct?');
        console.log('3. Is canteen_system database created?');
    } else {
        console.log('✅ Connected to MySQL successfully!');
        
        // Test query
        db.query('SELECT 1 + 1 AS solution', (err, results) => {
            if (err) throw err;
            console.log(`✅ Query test: 1 + 1 = ${results[0].solution}`);
        });
        
        // Check database
        db.query('SHOW DATABASES', (err, results) => {
            if (err) throw err;
            console.log('\n📊 Available databases:');
            results.forEach(row => console.log(`  - ${row.Database}`));
        });
    }
    db.end();
});