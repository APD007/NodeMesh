//Cover for the error path: the API used to serialise raw mysql errors into
//response bodies, and answered unknown routes with HTML.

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
const { token_for } = require("../helpers/auth");

beforeEach(() => {
  db.reset();
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("unknown routes", () => {
  test("answer with JSON, not Express's HTML page", async () => {
    const res = await request(app).get("/no/such/route");
    expect(res.status).toBe(404);
    expect(res.type).toBe("application/json");
    expect(res.body).toEqual({
      success: false,
      error: "Not Found",
      results: null,
    });
  });
});

describe("database failures", () => {
  //A mysql error carries the failing SQL, table and column names, and the
  //driver errno. None of that may reach the caller.
  function driver_error() {
    const error = new Error(
      "ER_NO_SUCH_TABLE: Table 'NodeMesh_dev.users' doesn't exist"
    );
    error.code = "ER_NO_SUCH_TABLE";
    error.errno = 1146;
    error.sql =
      "SELECT username, email, create_time FROM users WHERE username=?";
    return error;
  }

  test("are reported as a generic 500", async () => {
    db.fail(/SELECT username,email/i, driver_error());
    const res = await request(app)
      .get("/users/getUser/alice")
      .set("access_token", token_for("alice"));
    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Internal Server Error");
  });

  test("never leak SQL, schema names or driver codes", async () => {
    db.fail(/SELECT username,email/i, driver_error());
    const res = await request(app)
      .get("/users/getUser/alice")
      .set("access_token", token_for("alice"));
    const body = JSON.stringify(res.body);
    expect(body).not.toMatch(/ER_NO_SUCH_TABLE/);
    expect(body).not.toMatch(/NodeMesh_dev/);
    expect(body).not.toMatch(/SELECT/i);
    expect(body).not.toMatch(/1146/);
  });

  //Regression: getUser branched on `error || results.length == 0`, so an
  //outage and a genuinely missing user produced the same 404. That told the
  //caller something untrue and kept the failure out of the logs.
  test("are distinguished from a genuinely missing row", async () => {
    db.on(/SELECT username,email/i, []); //query succeeds, finds nothing
    const missing = await request(app)
      .get("/users/getUser/nobody")
      .set("access_token", token_for("alice"));
    expect(missing.status).toBe(404);
    expect(missing.body.error).toBe("User Not Found");
    expect(console.error).not.toHaveBeenCalled();

    db.reset();
    db.fail(/SELECT username,email/i, driver_error());
    const broken = await request(app)
      .get("/users/getUser/alice")
      .set("access_token", token_for("alice"));
    expect(broken.status).toBe(500);
    expect(console.error).toHaveBeenCalled();
  });

  test("are still logged in full on the server", async () => {
    db.fail(/SELECT username,email/i, driver_error());
    await request(app)
      .get("/users/getUser/alice")
      .set("access_token", token_for("alice"));
    expect(console.error).toHaveBeenCalled();
    const logged = console.error.mock.calls[0].join(" ");
    expect(logged).toMatch(/\[error\]/);
  });
});

describe("malformed requests", () => {
  test("a body over the size limit returns 413", async () => {
    const res = await request(app)
      .post("/users/signUp")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ username: "a".repeat(200000) }));
    expect(res.status).toBe(413);
  });

  test("unparseable JSON returns 400, not 500", async () => {
    const res = await request(app)
      .post("/users/signUp")
      .set("Content-Type", "application/json")
      .send("{not valid json");
    expect(res.status).toBe(400);
  });
});

describe("response envelope", () => {
  test("is consistent across success and failure", async () => {
    const failure = await request(app).get("/no/such/route");
    expect(Object.keys(failure.body).sort()).toEqual([
      "error",
      "results",
      "success",
    ]);

    const success = await request(app).get("/");
    expect(Object.keys(success.body).sort()).toEqual([
      "error",
      "results",
      "success",
    ]);
    expect(success.body.success).toBe(true);
  });
});
