const fs = require('node:fs');
const path = require('node:path');
const {
    DEFAULT_DB_PATH,
    openDatabase,
    runSqlFile,
    createUser,
    getUserByUsername,
    listUsers,
    updateUserRole,
    deleteUser,
    listProducts,
    placeOrder,
    updateOrderStatus,
    getOrderSummaries,
} = require('./db');

function main() {
    // Recreate app.db cleanly so the demo output is repeatable
    if (fs.existsSync(DEFAULT_DB_PATH)) {
        fs.unlinkSync(DEFAULT_DB_PATH);
    }

    const db = openDatabase(DEFAULT_DB_PATH);

    try {
        console.log('1. Applying dml.sql seed and DML script...');
        runSqlFile(db, path.join(__dirname, 'dml.sql'));

        console.log('\n2. Initial users (SELECT):');
        console.table(listUsers(db));

        console.log('\n3. Programmatic INSERT, UPDATE, DELETE on users:');
        const daveId = createUser(db, {
            username: 'dave',
            email: 'dave@example.com',
            role: 'customer',
        });
        console.log(`Inserted user 'dave' with id=${daveId}`);

        updateUserRole(db, 'dave', 'admin');
        console.log('Updated dave role:', getUserByUsername(db, 'dave'));

        const charlie = getUserByUsername(db, 'charlie');
        const products = listProducts(db);
        const book = products.find((p) => p.name === 'SQLite Internals Guide');

        console.log('\n4. Transactional order placement (INSERT order + order_items + UPDATE stock):');
        const orderId = placeOrder(db, charlie.id, [{ productId: book.id, quantity: 2 }]);
        updateOrderStatus(db, orderId, 'shipped');
        console.log(`Placed and shipped order id=${orderId} for charlie`);

        console.log('\n5. Products after stock updates:');
        console.table(listProducts(db));

        console.log('\n6. Order summaries (JOIN + GROUP BY):');
        console.table(getOrderSummaries(db));

        const removed = deleteUser(db, 'dave');
        console.log(`\n7. Deleted user 'dave' (rows affected: ${removed})`);
    } finally {
        db.close();
    }
}

main();
