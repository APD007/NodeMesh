//Library Imports
const express = require("express");

//Local Imports
const friendsController = require("../controllers/friends_controller");
const { verify_token } = require("../utils/verify_token");
const validate_request = require("../middleware/validate_request");
const schemas = require("../validation/schemas");

//Create Router
const router = express.Router();

//Define Routes
router.post(
  "/sendRequest",
  [verify_token, validate_request(schemas.sendRequest)],
  friendsController.sendRequest
);
router.post(
  "/acceptRequest",
  [verify_token, validate_request(schemas.requestId)],
  friendsController.acceptRequest
);
router.post(
  "/rejectRequest",
  [verify_token, validate_request(schemas.requestId)],
  friendsController.rejectRequest
);
router.post("/getAllFriends", verify_token, friendsController.getAllFriends);
router.post(
  "/getMutualFriends",
  [verify_token, validate_request(schemas.mutualFriends)],
  friendsController.getMutualFriends
);

module.exports = router;
