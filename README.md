# SQLite Database & DML Setup

Self-contained SQLite database setup and Data Manipulation Language (DML) implementation using Node.js built-in `node:sqlite` (zero external dependencies).

## Files

- `schema.sql` — DDL defining `users`, `categories`, `products`, `orders`, and `order_items` with foreign keys, check constraints, and indexes.
- `dml.sql` — Standalone SQL DML script demonstrating `INSERT`, `SELECT` (`JOIN`, `GROUP BY`), `UPDATE`, and `DELETE`.
- `db.js` — Reusable Node.js database module exposing parameterized DML operations and transaction support.
- `demo.js` — Initializes `app.db`, executes `dml.sql`, and runs programmatic CRUD/order operations.
- `demo.test.js` — Automated tests using `node:test`.

## Usage

Run the demo (creates/updates `app.db`):

```bash
npm start
```

Run the test suite:

```bash
npm test
```
