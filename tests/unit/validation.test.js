const schemas = require("../../validation/schemas");

describe("signUp", () => {
  const valid = {
    username: "alice_01",
    email: "alice@example.com",
    password: "correct horse battery",
  };

  test("accepts a well-formed registration", () => {
    expect(schemas.signUp.safeParse(valid).success).toBe(true);
  });

  test.each([
    ["a short username", { username: "ab" }],
    ["a long username", { username: "a".repeat(31) }],
    ["a username with punctuation", { username: "alice!" }],
    ["a username with spaces", { username: "alice smith" }],
    ["a malformed email", { email: "not-an-email" }],
    ["a short password", { password: "short" }],
  ])("rejects %s", (_label, override) => {
    expect(schemas.signUp.safeParse({ ...valid, ...override }).success).toBe(
      false
    );
  });

  test("reports every problem at once rather than one per round trip", () => {
    const result = schemas.signUp.safeParse({
      username: "a!",
      email: "nope",
      password: "x",
    });
    expect(result.success).toBe(false);
    const fields = new Set(result.error.issues.map((i) => i.path[0]));
    expect(fields).toEqual(new Set(["username", "email", "password"]));
  });

  test("strips unknown keys so they cannot reach a model", () => {
    const parsed = schemas.signUp.parse({ ...valid, is_admin: true });
    expect(parsed).not.toHaveProperty("is_admin");
  });
});

describe("login", () => {
  //The seeded accounts have single-character passwords. Enforcing the signup
  //minimum here would lock out every existing user for no security gain: the
  //credential check is what matters, not the shape.
  test("does not impose the signup password minimum", () => {
    expect(
      schemas.login.safeParse({ username: "name7", password: "7" }).success
    ).toBe(true);
  });

  test("still requires both fields", () => {
    expect(schemas.login.safeParse({ username: "name7" }).success).toBe(false);
    expect(
      schemas.login.safeParse({ username: "", password: "7" }).success
    ).toBe(false);
  });
});

describe("createPost", () => {
  test("accepts visibility as a string or a number", () => {
    ["0", "1", "2"].forEach((v) => {
      expect(
        schemas.createPost.parse({ content: "hi", visibility: v }).visibility
      ).toBe(v);
    });
    [0, 1, 2].forEach((v) => {
      expect(
        schemas.createPost.parse({ content: "hi", visibility: v }).visibility
      ).toBe(String(v));
    });
  });

  test("rejects a visibility outside the column's enum", () => {
    [3, "3", "public", true, null].forEach((v) => {
      expect(
        schemas.createPost.safeParse({ content: "hi", visibility: v }).success
      ).toBe(false);
    });
  });

  test("rejects content longer than the varchar(255) column", () => {
    expect(
      schemas.createPost.safeParse({
        content: "a".repeat(256),
        visibility: "0",
      }).success
    ).toBe(false);
    expect(
      schemas.createPost.safeParse({
        content: "a".repeat(255),
        visibility: "0",
      }).success
    ).toBe(true);
  });

  test("rejects empty or whitespace-only content", () => {
    expect(
      schemas.createPost.safeParse({ content: "   ", visibility: "0" }).success
    ).toBe(false);
  });

  test("trims content", () => {
    expect(
      schemas.createPost.parse({ content: "  hi  ", visibility: "0" }).content
    ).toBe("hi");
  });
});

describe("identifier schemas", () => {
  test("post_id is required", () => {
    expect(schemas.postId.safeParse({}).success).toBe(false);
    expect(schemas.postId.safeParse({ post_id: "" }).success).toBe(false);
    expect(schemas.postId.safeParse({ post_id: "abc123" }).success).toBe(true);
  });

  //deleteComment is authorized against the post, so it needs both ids.
  test("deleteComment requires post_id as well as comment_id", () => {
    expect(schemas.deleteComment.safeParse({ comment_id: "c1" }).success).toBe(
      false
    );
    expect(
      schemas.deleteComment.safeParse({ comment_id: "c1", post_id: "p1" })
        .success
    ).toBe(true);
  });
});
