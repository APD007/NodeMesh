//Library Imports
const jwt = require("jsonwebtoken");
const { pool } = require("../config/db");
const { redisGetFriends, redisGetExtendedFriends } = require("./redis_utils");

function verify_token(request, response, next) {
  if (request.headers.access_token) {
    jwt.verify(
      request.headers.access_token,
      process.env.SIGN_SECRET,
      function (error, decoded) {
        if (error) {
          return response.status(401).json({
            success: false,
            error: error,
            results: null,
          });
        }
        request.auth = {};
        request.auth.username = decoded.username;
        next();
      }
    );
  } else {
    response.status(401).json({
      success: false,
      error: "Access Code Not included in the header of the request",
      results: null,
    });
  }
}

//Authorizes an action on the single post named by request.body.post_id.
//Visibility is 0 = public, 1 = friends (graph distance 1), 2 = friends of
//friends (distance 2-4). The friend sets this reads are populated into Redis
//by the build_graph -> shortest_paths -> load_friends chain, which must run
//before this middleware.
function verify_access(request, response, next) {
  let username = request.auth.username;
  let post_id = request.body.post_id;

  pool.query(
    `SELECT username, visibility FROM posts WHERE post_id=?`,
    [post_id],
    async function (error, results) {
      if (error) {
        return response.status(400).json({
          success: false,
          error: error,
          results: null,
        });
      }
      //This previously dereferenced results[0] unconditionally, so an unknown
      //post_id threw inside the driver callback. That throw is asynchronous and
      //has no surrounding try/catch, so it terminated the process rather than
      //failing the request.
      if (!results || results.length === 0) {
        return response.status(404).json({
          success: false,
          error: "No Post with such id exists",
          results: null,
        });
      }

      let post_created_by = results[0].username;
      let post_visibility = parseInt(results[0].visibility);

      //A post is always visible to its author. The author is at graph distance
      //0 from themselves and so appears in neither the friends nor the extended
      //friends set, which previously locked users out of their own non-public
      //posts.
      if (post_visibility === 0 || post_created_by === username) {
        return next();
      }

      let audience;
      try {
        audience = new Set(
          post_visibility === 1
            ? await redisGetFriends(username)
            : await redisGetExtendedFriends(username)
        );
      } catch (error) {
        return response.status(400).json({
          success: false,
          error: error,
          results: null,
        });
      }

      if (audience.has(post_created_by)) {
        return next();
      }
      //Denials previously returned 400 carrying `error: error`, which at this
      //point is always null, so the client received a failure with no reason.
      //A cache miss yields an empty set and therefore also denies: fail closed.
      return response.status(403).json({
        success: false,
        error: "Not Authorized",
        results: null,
      });
    }
  );
}

module.exports = {
  verify_token,
  verify_access,
};
