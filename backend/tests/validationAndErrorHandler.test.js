import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { z, ZodError } from 'zod';

import { validate } from '../src/validators/validate.js';
import { paginationQuerySchema, reportPaginationQuerySchema } from '../src/validators/paginationSchemas.js';
import { loginSchema } from '../src/validators/authSchemas.js';
import app from '../src/app.js';

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

test('validate({ query }) handles Express 5 getter-only req.query and populates req.validatedQuery', () => {
  const mw = validate({ query: paginationQuerySchema });
  const req = {
    get query() {
      return { page: '2', limit: '50' };
    },
  };
  const res = createMockRes();
  let nextCalled = false;

  mw(req, res, (err) => {
    assert.ifError(err);
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.deepEqual(req.validatedQuery, { page: 2, limit: 50 });
});

test('validate({ query }) rejects invalid numeric query params with 400', () => {
  const mw = validate({ query: reportPaginationQuerySchema });
  const req = {
    get query() {
      return { page: '1', threshold: 'abc' };
    },
  };
  const res = createMockRes();
  let nextCalled = false;

  mw(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, 'Validation failed');
  assert.equal(res.body.errors[0].field, 'threshold');
});

test('Zod v4 schemas use custom required messages without required_error', () => {
  const res = loginSchema.safeParse({});
  assert.equal(res.success, false);
  assert.equal(res.error.issues[0].message, 'ERP ID is required');
  assert.equal(res.error.issues[1].message, 'Password is required');
});

test('Express app global error handler catches ZodError v4 (.issues) cleanly without 500 crash', async () => {
  const testApp = express();
  testApp.get('/zod-boom', (req, res, next) => {
    const parsed = z.object({ count: z.number() }).safeParse({ count: 'bad' });
    next(new ZodError(parsed.error.issues));
  });
  // Reuse the global error handler middleware stack from app
  const errorMiddleware = app.router.stack.at(-1).handle;
  testApp.use(errorMiddleware);

  const server = http.createServer(testApp);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${port}/zod-boom`);
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.message, 'Validation failed');
    assert.equal(body.errors[0].field, 'count');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
