const Like = require("../models/like");

module.exports.like = function (request, response, next) {
  let username = request.auth.username;
  let post_id = request.body.post_id;
  Like.like({ username: username, post_id: post_id })
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};

module.exports.unlike = function (request, response, next) {
  let username = request.auth.username;
  let post_id = request.body.post_id;
  Like.unlike({ username: username, post_id: post_id })
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};

module.exports.getLikes = function (request, response, next) {
  let post_id = request.body.post_id;
  Like.getLikes({ post_id: post_id })
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};
