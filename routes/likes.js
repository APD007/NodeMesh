//Library Imports
const express = require("express");

//Local Imports
const likesController = require("../controllers/likes_controller");
const { verify_token, verify_access } = require("../utils/verify_token");
const {
  build_graph,
  shortest_paths,
  load_friends,
} = require("../middleware/graph_middlewares");
const validate_request = require("../middleware/validate_request");
const schemas = require("../validation/schemas");

const router = express.Router();

//post_id is validated before the graph is loaded so a malformed request is
//rejected without paying for a graph build and a shortest-path run.
const post_scoped = [
  verify_token,
  validate_request(schemas.postId),
  build_graph,
  shortest_paths,
  load_friends,
  verify_access,
];

//Define Routes
router.post("/like", post_scoped, likesController.like);
router.post("/unlike", post_scoped, likesController.unlike);
router.post("/getLikes", post_scoped, likesController.getLikes);

module.exports = router;
