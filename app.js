//Builds the Express application. Kept separate from server.js so tests can
//drive the app in-process with supertest without binding a port.
//Library Imports
const express = require("express");
const morgan = require("morgan");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const { register, httpRequestDuration } = require("./utils/metrics");

//Define Router Files
const indexRouter = require("./routes/index");
const usersRouter = require("./routes/users");
const friendsRouter = require("./routes/friends");
const graphsRouter = require("./routes/graphs");
const postsRouter = require("./routes/posts");
const likesRouter = require("./routes/likes");
const commentsRouter = require("./routes/comments");

//Terminal handlers
const { not_found, error_handler } = require("./middleware/error_handler");

const app = express();

//Security headers. Of these, X-Content-Type-Options: nosniff matters most
//here: user uploads are served from /static on this same origin, so it stops
//the browser from second-guessing a stored file's declared content type.
app.use(helmet());

//No browser client exists yet, so no origin is trusted by default. Set
//CORS_ORIGIN to a comma-separated list when one is added, rather than
//reflecting arbitrary origins.
const allowed_origins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map(function (origin) {
    return origin.trim();
  })
  .filter(Boolean);
app.use(cors({ origin: allowed_origins.length > 0 ? allowed_origins : false }));

//Bounded so a single request cannot buffer an arbitrary amount of JSON.
app.use(express.json({ limit: "100kb" }));

//Rate limiting is disabled under test so that a suite exercising the same
//endpoint repeatedly is not throttled by earlier cases. The limiter itself is
//covered by its own test, which enables it explicitly.
if (process.env.NODE_ENV !== "test") {
  //Blanket ceiling on request volume per address.
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: {
        success: false,
        error: "Too many requests, please try again later",
        results: null,
      },
    })
  );

  //Credential endpoints get a far tighter budget. Login was previously
  //unthrottled, so an attacker could test passwords against a known username
  //as fast as the server would answer. Successful logins are not counted, so a
  //legitimate user is never locked out by their own activity.
  app.use(
    ["/users/login", "/users/signUp"],
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10,
      skipSuccessfulRequests: true,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: {
        success: false,
        error: "Too many attempts, please try again later",
        results: null,
      },
    })
  );
}

//Static Routes
app.use("/static", express.static("./static"));

//Request logging, silenced under test to keep suite output readable.
if (process.env.NODE_ENV !== "test") {
  app.use(morgan("tiny"));
}

//Latency and status for every request. Registered before the routers so it
//observes the whole chain, including the graph middlewares. request.route is
//only populated after routing, so the path template is read on finish; falling
//back to "unmatched" keeps 404 floods from creating a label per bad URL.
app.use(function (request, response, next) {
  const done = httpRequestDuration.startTimer();
  response.on("finish", function () {
    const route =
      (request.route && request.baseUrl + request.route.path) || "unmatched";
    done({
      method: request.method,
      route: route,
      status: response.statusCode,
    });
  });
  next();
});

//Scrape endpoint. Deliberately unauthenticated and outside the rate limiter:
//a scraper polling every 15s must never be throttled, and the payload carries
//no user data.
app.get("/metrics", async function (request, response) {
  response.set("Content-Type", register.contentType);
  return response.send(await register.metrics());
});

//Define Routes
app.use("/", indexRouter);
app.use("/users", usersRouter);
app.use("/friends", friendsRouter);
app.use("/graphs", graphsRouter);
app.use("/posts", postsRouter);
app.use("/likes", likesRouter);
app.use("/comments", commentsRouter);

//Anything that reached this point matched no route.
app.use(not_found);
//Must be last, and must keep its four-parameter signature: that is how Express
//distinguishes error middleware from ordinary middleware.
app.use(error_handler);

module.exports = app;
