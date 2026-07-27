//Exercises the authorization rules that decide who may read and act on a post.
//These are the rules that carry the application's security, and they were the
//source of several of the defects this suite now guards against.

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
const redis = require("../../utils/redis_utils");
const { token_for } = require("../helpers/auth");

//A small network: alice -- bob -- carol -- dave.
//From alice: bob is distance 1, carol 2, dave 3, mallory unreachable.
const USERS = [
  { username: "alice" },
  { username: "bob" },
  { username: "carol" },
  { username: "dave" },
  { username: "mallory" },
];
const FRIENDSHIPS = [
  { friend_one: "alice", friend_two: "bob" },
  { friend_one: "bob", friend_two: "carol" },
  { friend_one: "carol", friend_two: "dave" },
];

function seed_graph_source() {
  db.on(/SELECT username FROM users/i, USERS);
  db.on(/SELECT friend_one\s*,\s*friend_two FROM friends/i, FRIENDSHIPS);
}

//Registers a post for verify_access to authorize against.
function seed_post(owner, visibility) {
  db.on(/SELECT username, visibility FROM posts/i, [
    { username: owner, visibility: visibility },
  ]);
}

beforeEach(() => {
  db.reset();
  redis.__reset();
  seed_graph_source();
});

describe("authentication", () => {
  test("rejects a request with no token", async () => {
    const res = await request(app)
      .post("/likes/getLikes")
      .send({ post_id: "p1" });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test("rejects a malformed token", async () => {
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", "not-a-jwt")
      .send({ post_id: "p1" });
    expect(res.status).toBe(401);
  });

  test("rejects a token signed with the wrong secret", async () => {
    const jwt = require("jsonwebtoken");
    const forged = jwt.sign({ username: "alice" }, "wrong-secret");
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", forged)
      .send({ post_id: "p1" });
    expect(res.status).toBe(401);
  });

  test("rejects an expired token", async () => {
    const jwt = require("jsonwebtoken");
    const stale = jwt.sign({ username: "alice" }, process.env.SIGN_SECRET, {
      expiresIn: "-1s",
    });
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", stale)
      .send({ post_id: "p1" });
    expect(res.status).toBe(401);
  });
});

describe("post visibility", () => {
  test("a public post is readable by an unrelated user", async () => {
    seed_post("dave", "0");
    db.on(/SELECT \* FROM likes/i, []);
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", token_for("mallory"))
      .send({ post_id: "p1" });
    expect(res.status).toBe(200);
  });

  test("a friends-only post is readable by a direct friend", async () => {
    seed_post("bob", "1"); //bob is alice's friend
    db.on(/SELECT \* FROM likes/i, []);
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", token_for("alice"))
      .send({ post_id: "p1" });
    expect(res.status).toBe(200);
  });

  test("a friends-only post is NOT readable by a friend of a friend", async () => {
    seed_post("carol", "1"); //carol is at distance 2 from alice
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", token_for("alice"))
      .send({ post_id: "p1" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Not Authorized");
  });

  test("a friends-only post is NOT readable by an unconnected user", async () => {
    seed_post("bob", "1");
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", token_for("mallory"))
      .send({ post_id: "p1" });
    expect(res.status).toBe(403);
  });

  test("an extended-friends post is readable at distance 2", async () => {
    seed_post("carol", "2");
    db.on(/SELECT \* FROM likes/i, []);
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", token_for("alice"))
      .send({ post_id: "p1" });
    expect(res.status).toBe(200);
  });

  test("an extended-friends post is NOT readable by an unconnected user", async () => {
    seed_post("carol", "2");
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", token_for("mallory"))
      .send({ post_id: "p1" });
    expect(res.status).toBe(403);
  });

  //Regression: the author sits at graph distance 0 and so appears in neither
  //the friends nor the extended-friends set. They were previously locked out
  //of their own non-public posts.
  test("an author may always act on their own friends-only post", async () => {
    seed_post("alice", "1");
    db.on(/SELECT \* FROM likes/i, []);
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", token_for("alice"))
      .send({ post_id: "p1" });
    expect(res.status).toBe(200);
  });

  test("an author may always act on their own extended-friends post", async () => {
    seed_post("alice", "2");
    db.on(/SELECT \* FROM likes/i, []);
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", token_for("alice"))
      .send({ post_id: "p1" });
    expect(res.status).toBe(200);
  });

  //Regression: this previously dereferenced results[0] unconditionally and
  //threw inside the driver callback, terminating the process.
  test("an unknown post id returns 404 instead of crashing", async () => {
    db.on(/SELECT username, visibility FROM posts/i, []);
    const res = await request(app)
      .post("/likes/getLikes")
      .set("access_token", token_for("alice"))
      .send({ post_id: "does-not-exist" });
    expect(res.status).toBe(404);
  });
});

describe("comments are gated by the same rules", () => {
  test("reading comments on a friends-only post is denied to outsiders", async () => {
    seed_post("carol", "1");
    const res = await request(app)
      .post("/comments/getCommentsForPost")
      .set("access_token", token_for("mallory"))
      .send({ post_id: "p1" });
    expect(res.status).toBe(403);
  });

  test("commenting on a post you cannot see is denied", async () => {
    seed_post("carol", "1");
    const res = await request(app)
      .post("/comments/createComment")
      .set("access_token", token_for("mallory"))
      .send({ post_id: "p1", content: "hello" });
    expect(res.status).toBe(403);
  });
});
