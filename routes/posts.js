//Library Imports
const express = require("express");
//Local Imports
const postsController = require("../controllers/posts_controller");
const { verify_token } = require("../utils/verify_token");
const {
  build_graph,
  shortest_paths,
  load_friends,
} = require("../middleware/graph_middlewares");
const uploadFile = require("../middleware/upload_middleware");
const validate_request = require("../middleware/validate_request");
const schemas = require("../validation/schemas");

const router = express.Router();

//Populates the caller's friend and extended-friend sets in Redis, which the
//friends-scoped queries below read from.
const load_graph = [build_graph, shortest_paths, load_friends];

//Define Routes
//uploadFile must run before validation: the body of a multipart request is not
//populated until multer has parsed it.
router.post(
  "/createPost",
  [verify_token, uploadFile, validate_request(schemas.createPost)],
  postsController.createPost
);
//Feed routes take ?limit and ?offset. Validation supplies the defaults, so the
//controllers can rely on both being present and numeric.
const paginated = validate_request(schemas.pagination, "query");

router.get(
  "/getAllPublicPosts",
  [verify_token, paginated],
  postsController.getAllPublicPosts
);
router.get(
  "/getAllFriendsPosts",
  [verify_token, paginated].concat(load_graph),
  postsController.getAllFriendsPosts
);
router.get(
  "/getAllExtendedFriendsPosts",
  [verify_token, paginated].concat(load_graph),
  postsController.getAllExtendedFriendsPosts
);

//Get Single Posts
router.get(
  "/getSinglePublicPost",
  [verify_token, validate_request(schemas.postId)],
  postsController.getSinglePublicPost
);

//Validate the id before building the graph, so a malformed request is
//rejected without paying for a graph build and a shortest-path run.
const single_post_scoped = [
  verify_token,
  validate_request(schemas.postId),
].concat(load_graph);

router.get(
  "/getSingleFriendsPost",
  single_post_scoped,
  postsController.getSingleFriendsPost
);

router.get(
  "/getSingleExtendedFriendsPost",
  single_post_scoped,
  postsController.getSingleExtendedFriendsPost
);

module.exports = router;
