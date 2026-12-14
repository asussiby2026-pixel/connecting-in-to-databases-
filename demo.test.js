const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {
    openDatabase,
    runSqlFile,
    createUser,
    getUserByUsername,
    updateUserRole,
    deleteUser,
    createCategory,
    createProduct,
    listProducts,
    adjustProductStock,
    placeOrder,
    updateOrderStatus,
    getOrderSummaries,
} = require('./db');

describe('SQLite Database & DML operations', () => {
    it('executes schema.sql and dml.sql cleanly', () => {
        const db = openDatabase(':memory:');
        try {
            runSqlFile(db, path.join(__dirname, 'dml.sql'));

            const bob = getUserByUsername(db, 'bob');
            assert.equal(bob.email, 'bob@example.com');
            assert.equal(getUserByUsername(db, 'temp_user'), undefined);

            const summaries = getOrderSummaries(db);
            assert.equal(summaries.length, 1);
            assert.equal(summaries[0].username, 'bob');
            assert.equal(summaries[0].status, 'paid');
            assert.equal(summaries[0].item_count, 2);
            assert.equal(summaries[0].total_amount, 119.49);
        } finally {
            db.close();
        }
    });

    it('supports programmatic INSERT, SELECT, UPDATE, and DELETE', () => {
        const db = openDatabase(':memory:');
        try {
            const userId = createUser(db, {
                username: 'eva',
                email: 'eva@example.com',
                role: 'customer',
            });
            assert.ok(userId > 0);

            const changed = updateUserRole(db, 'eva', 'admin');
            assert.equal(changed, 1);
            assert.equal(getUserByUsername(db, 'eva').role, 'admin');

            const deleted = deleteUser(db, 'eva');
            assert.equal(deleted, 1);
            assert.equal(getUserByUsername(db, 'eva'), undefined);
        } finally {
            db.close();
        }
    });

    it('handles transactional orders and rolls back on insufficient stock', () => {
        const db = openDatabase(':memory:');
        try {
            const userId = createUser(db, { username: 'sam', email: 'sam@example.com' });
            const catId = createCategory(db, { name: 'Hardware' });
            const prodId = createProduct(db, {
                categoryId: catId,
                name: 'USB Hub',
                price: 25.0,
                stock: 3,
            });

            const orderId = placeOrder(db, userId, [{ productId: prodId, quantity: 2 }]);
            updateOrderStatus(db, orderId, 'paid');

            assert.equal(listProducts(db)[0].stock, 1);
            assert.equal(getOrderSummaries(db)[0].total_amount, 50);

            assert.throws(
                () => placeOrder(db, userId, [{ productId: prodId, quantity: 5 }]),
                /Insufficient stock/
            );
            // Stock remains unchanged after rollback
            assert.equal(listProducts(db)[0].stock, 1);
            assert.equal(getOrderSummaries(db).length, 1);
        } finally {
            db.close();
        }
    });

    it('enforces constraints and rejects invalid stock updates', () => {
        const db = openDatabase(':memory:');
        try {
            const catId = createCategory(db, { name: 'Audio' });
            const prodId = createProduct(db, {
                categoryId: catId,
                name: 'Headphones',
                price: 45,
                stock: 2,
            });

            assert.throws(() => adjustProductStock(db, prodId, -5), /Unable to adjust stock/);
            assert.throws(
                () => createUser(db, { username: 'bad', email: 'bad@example.com', role: 'super' }),
                /CHECK constraint failed/
            );
        } finally {
            db.close();
        }
    });
});
