# NodeMesh

A social networking REST API where **post visibility is derived from distance in a friendship graph** rather than from a friendship flag.

This is a backend service. There is no frontend.

---

## The idea

Most social applications store a boolean: are these two users friends? NodeMesh instead treats the user base as an undirected graph, with a friendship as an edge, and asks how far apart two people are.

A post declares one of three audiences:

| `visibility` | Audience           | Graph distance from the author |
| ------------ | ------------------ | ------------------------------ |
| `0`          | Public             | any                            |
| `1`          | Friends            | 1                              |
| `2`          | Friends of friends | 2 to 4                         |

Authorization is then a graph query: _may this user reach the author within the distance the post allows?_ The same idea drives friend recommendations, which rank candidates by the **Jaccard coefficient** of their neighbour sets — the proportion of a pair's combined friends that they have in common.

---

## How a request flows

Reading a friends-only feed touches every layer:

```
GET /posts/getAllFriendsPosts
      |
      v
verify_token          JWT from the access_token header -> request.auth.username
      |
      v
validate_request      ?limit and ?offset parsed, bounded and defaulted
      |
      v
build_graph           on a cache miss: load users and friendships, build an
                      adjacency map, store it in Redis
      |
      v
shortest_paths        BFS from the caller; cache the distance map
      |
      v
load_friends          bucket distances into friends (1) and extended (2-4)
      |
      v
controller -> model   SELECT one page of posts authored by that set
```

The graph is built once and cached; the per-user distance map and friend sets are derived from it and cached separately.

---

## Running it

```bash
cp .env.example .env
docker compose up --build
curl http://localhost:8000/health
```

Compose starts MySQL, Redis and the application together. The database loads its schema and seed rows from `static/documentation/` on first run, so there is data to query immediately. The seeded accounts are `name1` … `name12`, each with a password equal to its digits (`name7` / `7`) — development fixtures, not something to carry into a deployment.

To run against your own services instead:

```bash
npm install
cp .env.example .env      # point DB_HOST and REDIS_URL at your instances
npm start
```

---

## Configuration

| Variable      | Purpose                                                             |
| ------------- | ------------------------------------------------------------------- |
| `PORT`        | Port the server binds                                               |
| `DB_HOST`     | MySQL host                                                          |
| `DB_USER`     | MySQL user                                                          |
| `DB_PASSWORD` | MySQL password                                                      |
| `DB_NAME`     | MySQL database                                                      |
| `DB_PORT`     | MySQL port                                                          |
| `REDIS_URL`   | Redis connection string, e.g. `redis://127.0.0.1:6379`              |
| `EXPIRY`      | Seconds a cached graph, distance map or friend set survives         |
| `SIGN_SECRET` | JWT signing secret — anyone holding it can mint tokens              |
| `SALT_ROUNDS` | bcrypt cost factor                                                  |
| `FILE_PATH`   | Directory uploads are written to                                    |
| `CORS_ORIGIN` | Comma-separated origin allowlist; empty denies all cross-origin use |

`.env.example` carries working defaults that match `docker-compose.yml`.

---

## API

Authenticated routes expect the token in an **`access_token` header** (not `Authorization: Bearer`).

Every response uses the same envelope:

```json
{ "success": true, "error": null, "results": {} }
```

### Service

| Method | Path      | Auth | Notes                               |
| ------ | --------- | ---- | ----------------------------------- |
| GET    | `/`       | —    | Liveness banner                     |
| GET    | `/health` | —    | Process is up; checks no dependency |
| GET    | `/ready`  | —    | 503 when MySQL is unreachable       |

### Users

| Method | Path                       | Auth | Notes                                          |
| ------ | -------------------------- | ---- | ---------------------------------------------- |
| POST   | `/users/signUp`            | —    | Username 3–30 chars, password ≥ 8, valid email |
| POST   | `/users/login`             | —    | Returns a 24-hour token                        |
| GET    | `/users/getAllUsers`       | ✓    |                                                |
| GET    | `/users/getUser/:username` | ✓    |                                                |

`signUp` and `login` are rate limited to 10 attempts per 15 minutes per address.

### Friends

| Method | Path                        | Auth | Notes                                   |
| ------ | --------------------------- | ---- | --------------------------------------- |
| POST   | `/friends/sendRequest`      | ✓    | `to_user`                               |
| POST   | `/friends/acceptRequest`    | ✓    | Only the addressed recipient may accept |
| POST   | `/friends/rejectRequest`    | ✓    | Only the addressed recipient may reject |
| POST   | `/friends/getAllFriends`    | ✓    |                                         |
| POST   | `/friends/getMutualFriends` | ✓    | `with_username`                         |

### Graph

| Method | Path                         | Auth | Notes                         |
| ------ | ---------------------------- | ---- | ----------------------------- |
| GET    | `/graphs/getFriends`         | ✓    | Distance 1                    |
| GET    | `/graphs/getExtendedFriends` | ✓    | Distance 2–4                  |
| GET    | `/graphs/getRecommendations` | ✓    | Ranked by Jaccard coefficient |

### Posts

| Method | Path                                  | Auth | Notes                                      |
| ------ | ------------------------------------- | ---- | ------------------------------------------ |
| POST   | `/posts/createPost`                   | ✓    | multipart; optional `img_src` image ≤ 5 MB |
| GET    | `/posts/getAllPublicPosts`            | ✓    | `?limit` (≤ 100, default 20), `?offset`    |
| GET    | `/posts/getAllFriendsPosts`           | ✓    | paginated                                  |
| GET    | `/posts/getAllExtendedFriendsPosts`   | ✓    | paginated                                  |
| GET    | `/posts/getSinglePublicPost`          | ✓    | `post_id`                                  |
| GET    | `/posts/getSingleFriendsPost`         | ✓    | `post_id`                                  |
| GET    | `/posts/getSingleExtendedFriendsPost` | ✓    | `post_id`                                  |

### Likes and comments

| Method | Path                           | Auth | Notes                                |
| ------ | ------------------------------ | ---- | ------------------------------------ |
| POST   | `/likes/like`                  | ✓    | `post_id`                            |
| POST   | `/likes/unlike`                | ✓    | `post_id`                            |
| POST   | `/likes/getLikes`              | ✓    | `post_id`                            |
| POST   | `/comments/createComment`      | ✓    | `post_id`, `content`                 |
| POST   | `/comments/deleteComment`      | ✓    | `post_id`, `comment_id`; author only |
| POST   | `/comments/getCommentsForPost` | ✓    | `post_id`                            |

All six are gated by the post's visibility, so you cannot like or read comments on a post you could not read yourself.

---

## Data model

Six tables, defined in `static/documentation/`:

```
users ──< friend_requests >── users        pending / accepted / rejected
users ──< friends >── users                an undirected edge
users ──< posts                            visibility 0 | 1 | 2
posts ──< comments >── users
posts ──< likes >── users
```

`users.username` is the primary key and is referenced directly by every other table.

---

## Development

```bash
npm test              # jest, 86 tests
npm run test:coverage
npm run lint
npm run format
```

The suite replaces MySQL and Redis with in-process fakes, so it runs with no services present. The database fake records every statement, which lets tests assert that authorization lives in the SQL predicate rather than being applied after the fact in application code.

Coverage concentrates on what carries security: the visibility matrix as a table, token handling, the friend-request access control, and that database errors never leak SQL or schema names.

CI runs lint, formatting and the suite on Node 20 and 22, then builds the image and brings the full compose stack up to check `/health` and `/ready` against a real MySQL and Redis — the path the mocked suite cannot cover.

---

## Design notes

**The feed reads its audience from Redis, not from a SQL join.** A join on `friends` would be self-contained, but authorization consults the cached graph sets, and deriving the feed from a different source could list posts the caller is then refused. Agreement between the two is worth more than the independence. The cost is that the audience travels as an `IN` list bounded by network size rather than page size — fine at distances 1–4, and a materialised audience table if that ever stopped being true.

**Shortest paths use BFS, not Dijkstra.** Every friendship edge has weight 1, so a priority queue buys nothing. Measured 1.15×–1.5× faster depending on graph shape — a modest win; the honest reason is that it is the correct algorithm for the graph, not the speed.

**Liveness and readiness are separate.** `/health` deliberately ignores dependencies, so an orchestrator does not restart a healthy process because the database blinked.

---

## Known limitations

- **Shortest paths are recomputed per request.** They should be invalidated on friendship change and computed then, not on every read.
- **No index on `create_time` or `visibility`,** so feed queries sort without one.
- **`mysql@2` cannot speak MySQL 8's default auth plugin.** Compose pins `mysql_native_password` to work around it; migrating to `mysql2` is the real fix and brings a promise interface with it.
- **`username` as primary key** means usernames can never change, and widens every foreign key.
- **`utf8mb3` columns** cannot store emoji, and post content is capped at 255 characters.
- **No refresh tokens or revocation.** A token is valid for 24 hours regardless.
- **The Postman collection in `static/documentation/` predates the current API** and does not reflect pagination, the error format, or the health endpoints.

---

## Layout

```
├── app.js                     Express app assembly
├── server.js                  process entry point
├── config/db.js               MySQL pool
├── routes/                    routing and middleware chains
├── controllers/               request/response handling
├── models/                    SQL and data access
├── middleware/
│   ├── error_handler.js       central error mapping, JSON 404
│   ├── graph_middlewares.js   graph / shortest-path / friend-set loaders
│   ├── middleware_utils.js    their implementations
│   ├── upload_middleware.js   multer, image-only, 5 MB
│   └── validate_request.js    schema validation factory
├── validation/schemas.js      zod schemas per route
├── utils/
│   ├── DataStructures.js      Graph: BFS, Jaccard, serialisation
│   ├── redis_utils.js         cache helpers over one shared client
│   ├── verify_token.js        JWT and post-visibility middleware
│   ├── uid.js                 CSPRNG identifiers
│   └── validate*.js           credential and uniqueness checks
├── tests/
│   ├── unit/                  graph algorithms, validation schemas
│   ├── integration/           authorization, feeds, errors, health
│   └── helpers/               MySQL and Redis fakes
└── static/documentation/      schema dumps, Postman collection
```
