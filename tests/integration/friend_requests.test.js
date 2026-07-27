//Regression cover for the broken access control on friend requests: accepting
//or rejecting resolved a request by id alone, so any authenticated user could
//answer a request addressed to somebody else. Friendship is what gates post
//visibility, so this escalated into reading other users' private posts.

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

beforeEach(() => db.reset());

function update_matched(rows) {
  db.on(/UPDATE friend_requests/i, { affectedRows: rows });
}

describe("accepting a friend request", () => {
  test("the addressed recipient can accept", async () => {
    update_matched(1);
    db.on(/SELECT from_user, to_user FROM friend_requests/i, [
      { from_user: "alice", to_user: "bob" },
    ]);
    const res = await request(app)
      .post("/friends/acceptRequest")
      .set("access_token", token_for("bob"))
      .send({ request_id: "r1" });
    expect(res.status).toBe(200);
  });

  test("a third party cannot accept a request addressed to someone else", async () => {
    //Scoping the UPDATE by to_user means mallory's attempt matches no row.
    update_matched(0);
    const res = await request(app)
      .post("/friends/acceptRequest")
      .set("access_token", token_for("mallory"))
      .send({ request_id: "r1" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Not Authorized");
  });

  test("the authorization is carried in the UPDATE predicate", async () => {
    update_matched(0);
    await request(app)
      .post("/friends/acceptRequest")
      .set("access_token", token_for("mallory"))
      .send({ request_id: "r1" });

    const update = db.state.queries.find((q) =>
      /UPDATE friend_requests/i.test(q.sql)
    );
    //Check and write must be one statement; a separate SELECT-then-UPDATE
    //would leave a window for a concurrent accept.
    expect(update.sql).toMatch(/to_user\s*=\s*\?/);
    expect(update.params).toContain("mallory");
  });

  test("the caller's identity comes from the token, not the body", async () => {
    update_matched(0);
    await request(app)
      .post("/friends/acceptRequest")
      .set("access_token", token_for("mallory"))
      //A spoofed username in the body must be ignored.
      .send({ request_id: "r1", username: "bob", to_user: "bob" });

    const update = db.state.queries.find((q) =>
      /UPDATE friend_requests/i.test(q.sql)
    );
    expect(update.params).toContain("mallory");
    expect(update.params).not.toContain("bob");
  });

  test("replaying an accept is idempotent", async () => {
    //friendship_status='0' in the predicate means an already-answered request
    //matches nothing, so no duplicate friendship row is inserted.
    update_matched(0);
    const res = await request(app)
      .post("/friends/acceptRequest")
      .set("access_token", token_for("bob"))
      .send({ request_id: "r1" });
    expect(res.status).toBe(403);
    const inserts = db.state.queries.filter((q) =>
      /INSERT INTO friends/i.test(q.sql)
    );
    expect(inserts).toHaveLength(0);
  });

  test("a rejected accept rolls back and does not commit", async () => {
    update_matched(0);
    await request(app)
      .post("/friends/acceptRequest")
      .set("access_token", token_for("mallory"))
      .send({ request_id: "r1" });
    expect(db.state.rolled_back).toBe(1);
    expect(db.state.committed).toBe(0);
    //Regression: the rollback path used to fall through into commit, which
    //also released the same connection twice.
    expect(db.state.released).toBe(1);
  });
});

describe("rejecting a friend request", () => {
  test("the addressed recipient can reject", async () => {
    update_matched(1);
    const res = await request(app)
      .post("/friends/rejectRequest")
      .set("access_token", token_for("bob"))
      .send({ request_id: "r1" });
    expect(res.status).toBe(200);
  });

  test("a third party cannot reject someone else's request", async () => {
    update_matched(0);
    const res = await request(app)
      .post("/friends/rejectRequest")
      .set("access_token", token_for("mallory"))
      .send({ request_id: "r1" });
    expect(res.status).toBe(403);
  });
});

describe("sending a friend request", () => {
  test("a user cannot befriend themselves", async () => {
    const res = await request(app)
      .post("/friends/sendRequest")
      .set("access_token", token_for("alice"))
      .send({ to_user: "alice" });
    expect(res.status).toBe(400);
  });

  test("the sender is taken from the token", async () => {
    await request(app)
      .post("/friends/sendRequest")
      .set("access_token", token_for("alice"))
      .send({ to_user: "bob", from_user: "carol" });
    const insert = db.state.queries.find((q) =>
      /INSERT INTO friend_requests/i.test(q.sql)
    );
    expect(insert.params).toContain("alice");
    expect(insert.params).not.toContain("carol");
  });
});
