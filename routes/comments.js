//Library Imports
const express = require("express");

//Local Imports
const commentsController = require("../controllers/comments_controllers");
const { verify_token, verify_access } = require("../utils/verify_token");
const {
  build_graph,
  shortest_paths,
  load_friends,
} = require("../middleware/graph_middlewares");
const validate_request = require("../middleware/validate_request");
const schemas = require("../validation/schemas");

const router = express.Router();

//verify_access authorizes against request.body.post_id, so every route below
//must supply one -- including deleteComment, which identifies the row by
//comment_id but is authorized by the post that comment belongs to.
function post_scoped(schema) {
  return [
    verify_token,
    validate_request(schema),
    build_graph,
    shortest_paths,
    load_friends,
    verify_access,
  ];
}

//Define Routes
router.post(
  "/createComment",
  post_scoped(schemas.createComment),
  commentsController.createComment
);

router.post(
  "/deleteComment",
  post_scoped(schemas.deleteComment),
  commentsController.deleteComment
);

router.post(
  "/getCommentsForPost",
  post_scoped(schemas.postId),
  commentsController.getCommentsForPost
);

module.exports = router;
