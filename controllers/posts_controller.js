const Post = require("../models/post");

module.exports.createPost = function (request, response, next) {
  let form_data = {
    username: request.auth.username,
    content: request.body.content,
    visibility: request.body.visibility,
    //multer only populates request.file when a file part was actually sent.
    //Reading .path unconditionally threw on every text-only post.
    img_src: request.file ? request.file.path : null,
  };
  Post.createPost(form_data)
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};

module.exports.getAllPublicPosts = function (request, response, next) {
  Post.getAllPublicPosts(request.query)
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};

module.exports.getAllFriendsPosts = function (request, response, next) {
  let username = request.auth.username;
  Post.getAllFriendsPosts({
    username: username,
    limit: request.query.limit,
    offset: request.query.offset,
  })
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};
module.exports.getAllExtendedFriendsPosts = function (request, response, next) {
  let username = request.auth.username;
  Post.getAllExtendedFriendsPosts({
    username: username,
    limit: request.query.limit,
    offset: request.query.offset,
  })
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};

module.exports.getSinglePublicPost = function (request, response, next) {
  let post_id = request.body.post_id;
  Post.getSinglePublicPost({ post_id: post_id })
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};

module.exports.getSingleFriendsPost = function (request, response, next) {
  let username = request.auth.username;
  let post_id = request.body.post_id;
  Post.getSingleFriendsPost({ username: username, post_id: post_id })
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};

module.exports.getSingleExtendedFriendsPost = function (
  request,
  response,
  next
) {
  let username = request.auth.username;
  let post_id = request.body.post_id;
  Post.getSingleExtendedFriendsPost({
    username: username,
    post_id: post_id,
  })
    .then(function (results) {
      return response.status(200).json({
        success: true,
        error: null,
        results: results,
      });
    })
    .catch(next);
};
