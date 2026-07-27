jest.mock("../../config/db", () => {
  const { create_fake_pool } = require("../helpers/fake_db");
  const fake = create_fake_pool();
  return { pool: fake.pool, __fake: fake };
});
jest.mock("../../utils/redis_utils", () => {
  const { create_fake_redis } = require("../helpers/fake_redis");
  return create_fake_redis();
});

const request = require("supertest");
const app = require("../../app");
const { __fake: db } = require("../../config/db");

beforeEach(() => db.reset());

describe("/health", () => {
  test("reports the process is up without a token", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.results.status).toBe("ok");
  });

  //Liveness must not depend on the database: an orchestrator restarting a
  //healthy process because MySQL blinked makes an outage worse.
  test("stays healthy when the database is down", async () => {
    db.fail(/SELECT 1/i, new Error("ECONNREFUSED"));
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
  });
});

describe("/ready", () => {
  test("reports ready when the database answers", async () => {
    db.on(/SELECT 1/i, [{ "1": 1 }]);
    const res = await request(app).get("/ready");
    expect(res.status).toBe(200);
    expect(res.body.results.database).toBe("ok");
  });

  test("reports 503 when the database is unreachable", async () => {
    db.fail(/SELECT 1/i, new Error("ECONNREFUSED"));
    const res = await request(app).get("/ready");
    expect(res.status).toBe(503);
    expect(res.body.results.database).toBe("unavailable");
  });
});
