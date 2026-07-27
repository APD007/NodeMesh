//Library Imports
const express = require("express");
const path = require("path");
const dotenv = require("dotenv").config();
const morgan = require("morgan");

//Define Router Files
const indexRouter = require("./routes/index");
const usersRouter = require("./routes/users");
const friendsRouter = require("./routes/friends");
const graphsRouter = require("./routes/graphs");
const postsRouter = require("./routes/posts");
//@todo Only Likes on Posts
const likesRouter = require("./routes/likes");
const commentsRouter = require("./routes/comments");

//Terminal handlers
const { not_found, error_handler } = require("./middleware/error_handler");

//Define Port
const port = process.env.PORT;
//Create Express App
const app = express();

//Parse Incoming Form Data
app.use(express.json());
//Static Routes
app.use("/static", express.static("./static"));

//Logging with morgan
app.use(morgan("tiny"));
//Define Routes
app.use("/", indexRouter);
app.use("/users", usersRouter);
app.use("/friends", friendsRouter);
app.use("/graphs", graphsRouter);
app.use("/posts", postsRouter);
//@todo Only likes on Posts
app.use("/likes", likesRouter);
app.use("/comments", commentsRouter);

//Anything that reached this point matched no route.
app.use(not_found);
//Must be last, and must keep its four-parameter signature: that is how Express
//distinguishes error middleware from ordinary middleware.
app.use(error_handler);

//Create the Server
const server = app.listen(port, function () {
  console.log(`Server is running on port ${port}`);
});

//app.listen does not pass startup failures to its callback -- it emits them on
//the server. The previous callback took an `err` argument that was never
//populated, so a failure to bind (a port already in use, for example) surfaced
//as an uncaught exception instead of the intended message. It then called
//console.err, which does not exist, and would have thrown again.
server.on("error", function (error) {
  console.error(`Error in starting the server: ${error.message}`);
  process.exit(1);
});
