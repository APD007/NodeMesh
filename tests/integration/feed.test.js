//The feed queries used to select every post at a given visibility across the
//whole table and filter them down in Node, with no pagination anywhere.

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

const USERS = ["alice", "bob", "carol", "dave", "mallory"].map((u) => ({
  username: u,
}));
const FRIENDSHIPS = [
  { friend_one: "alice", friend_two: "bob" },
  { friend_one: "bob", friend_two: "carol" },
  { friend_one: "carol", friend_two: "dave" },
];

beforeEach(() => {
  db.reset();
  require("../../utils/redis_utils").__reset();
  db.on(/SELECT username FROM users/i, USERS);
  db.on(/SELECT friend_one\s*,\s*friend_two FROM friends/i, FRIENDSHIPS);
  db.on(/SELECT \* FROM posts/i, []);
});

function feed_query() {
  return db.state.queries.find((q) => /SELECT \* FROM posts/i.test(q.sql));
}

describe("the friends feed", () => {
  test("restricts authors in SQL rather than filtering in Node", async () => {
    await request(app)
      .get("/posts/getAllFriendsPosts")
      .set("access_token", token_for("alice"));
    const q = feed_query();
    expect(q.sql).toMatch(/username IN \(/i);
    //alice's only distance-1 friend is bob
    expect(q.params).toContain("bob");
    expect(q.params).not.toContain("carol");
  });

  test("applies a bounded page by default", async () => {
    await request(app)
      .get("/posts/getAllFriendsPosts")
      .set("access_token", token_for("alice"));
    const q = feed_query();
    expect(q.sql).toMatch(/LIMIT \? OFFSET \?/i);
    expect(q.params.slice(-2)).toEqual([20, 0]);
  });

  test("honours limit and offset", async () => {
    await request(app)
      .get("/posts/getAllFriendsPosts?limit=5&offset=40")
      .set("access_token", token_for("alice"));
    expect(feed_query().params.slice(-2)).toEqual([5, 40]);
  });

  test("orders deterministically so pages cannot skip or repeat rows", async () => {
    await request(app)
      .get("/posts/getAllFriendsPosts")
      .set("access_token", token_for("alice"));
    expect(feed_query().sql).toMatch(
      /ORDER BY create_time DESC, post_id DESC/i
    );
  });

  test("a user with no friends does not query at all", async () => {
    await request(app)
      .get("/posts/getAllFriendsPosts")
      .set("access_token", token_for("mallory"));
    //IN () is invalid SQL, and the feed is empty regardless.
    expect(feed_query()).toBeUndefined();
  });

  test("returns an empty list for a user with no friends", async () => {
    const res = await request(app)
      .get("/posts/getAllFriendsPosts")
      .set("access_token", token_for("mallory"));
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([]);
  });
});

describe("the extended friends feed", () => {
  test("selects the distance 2-4 audience, not direct friends", async () => {
    await request(app)
      .get("/posts/getAllExtendedFriendsPosts")
      .set("access_token", token_for("alice"));
    const q = feed_query();
    //From alice: carol is 2, dave is 3; bob is a direct friend and excluded.
    expect(q.params).toContain("carol");
    expect(q.params).toContain("dave");
    expect(q.params).not.toContain("bob");
  });
});

describe("pagination validation", () => {
  test("rejects a limit above the ceiling", async () => {
    const res = await request(app)
      .get("/posts/getAllPublicPosts?limit=5000")
      .set("access_token", token_for("alice"));
    expect(res.status).toBe(400);
  });

  test.each([["limit=0"], ["limit=-1"], ["offset=-5"], ["limit=abc"]])(
    "rejects ?%s",
    async (qs) => {
      const res = await request(app)
        .get(`/posts/getAllPublicPosts?${qs}`)
        .set("access_token", token_for("alice"));
      expect(res.status).toBe(400);
    }
  );

  test("the public feed is paginated too", async () => {
    await request(app)
      .get("/posts/getAllPublicPosts?limit=7&offset=14")
      .set("access_token", token_for("alice"));
    expect(feed_query().params.slice(-2)).toEqual([7, 14]);
  });
});
