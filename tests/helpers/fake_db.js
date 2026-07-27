//A stand-in for the mysql pool.
//
//The application talks to MySQL through exactly two shapes -- pool.query and
//pool.getConnection(...).query inside a transaction -- so a fake that matches
//those is enough to drive every route end to end. This keeps the suite
//runnable with no database present; the tradeoff is that it verifies the
//application's logic and control flow, not the SQL itself. Query text is
//captured so tests can assert on the predicates that carry authorization.
function create_fake_pool() {
  const state = {
    queries: [],
    //Ordered list of {match, rows} or {match, error}. First match wins.
    handlers: [],
    committed: 0,
    rolled_back: 0,
    released: 0,
  };

  function resolve_handler(sql, params) {
    state.queries.push({ sql: sql, params: params });
    for (const handler of state.handlers) {
      if (handler.match.test(sql)) {
        return handler;
      }
    }
    //Default: a SELECT finds nothing, a write succeeds affecting one row.
    return /^\s*SELECT/i.test(sql)
      ? { rows: [] }
      : { rows: { affectedRows: 1 } };
  }

  function run(sql, params, cb) {
    if (typeof params === "function") {
      cb = params;
      params = [];
    }
    const handler = resolve_handler(sql, params);
    //Always answer asynchronously, as the real driver does. Answering
    //synchronously would hide ordering bugs the real driver would expose.
    setImmediate(function () {
      if (handler.error) {
        return cb(handler.error, null);
      }
      return cb(null, handler.rows);
    });
  }

  const connection = {
    query: run,
    beginTransaction: function (cb) {
      setImmediate(function () {
        cb(null);
      });
    },
    commit: function (cb) {
      state.committed++;
      setImmediate(function () {
        cb(null);
      });
    },
    rollback: function (cb) {
      state.rolled_back++;
      setImmediate(function () {
        cb(null);
      });
    },
    release: function () {
      state.released++;
    },
  };

  const pool = {
    query: run,
    getConnection: function (cb) {
      setImmediate(function () {
        cb(null, connection);
      });
    },
  };

  return {
    pool: pool,
    state: state,
    //Queue a canned answer for the next query whose SQL matches.
    on: function (match, rows) {
      state.handlers.push({ match: match, rows: rows });
      return this;
    },
    fail: function (match, error) {
      state.handlers.push({ match: match, error: error });
      return this;
    },
    reset: function () {
      state.queries = [];
      state.handlers = [];
      state.committed = 0;
      state.rolled_back = 0;
      state.released = 0;
    },
  };
}

module.exports = { create_fake_pool };
