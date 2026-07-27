//Local Imports
const { pool } = require("../config/db");

const {
  redisGetFriends,
  redisGetExtendedFriends,
} = require("../utils/redis_utils");
const { uid } = require("../utils/uid");

module.exports.createPost = function ({
  username: username,
  content: content,
  visibility: visibility,
  img_src: img_src,
}) {
  return new Promise(async function (resolve, reject) {
    let post_id = uid();
    pool.query(
      `INSERT INTO posts (post_id, content, visibility, username, img_src) VALUES (?,?,?,?,?)`,
      [post_id, content, visibility, username, img_src],
      function (error) {
        if (error) {
          return reject(error);
        }
        return resolve();
      }
    );
  });
};

//Ordering is by create_time with post_id as a tiebreak, so a page boundary
//cannot duplicate or skip a row when two posts share a timestamp.
const FEED_ORDER = `ORDER BY create_time DESC, post_id DESC LIMIT ? OFFSET ?`;

module.exports.getAllPublicPosts = function ({
  limit: limit,
  offset: offset,
}) {
  return new Promise(function (resolve, reject) {
    pool.query(
      `SELECT * FROM posts WHERE visibility=? ${FEED_ORDER}`,
      ["0", limit, offset],
      function (error, results) {
        if (error) {
          return reject(error);
        }
        return resolve(results);
      }
    );
  });
};

//Fetches one page of posts authored by a given set of users.
//
//These queries previously selected every post at the requested visibility --
//across the entire table, for all users -- and then filtered them down in
//Node. Serving one feed transferred the whole corpus, and there was no
//pagination anywhere, so cost grew with total posts rather than with page
//size.
//
//The audience still comes from the Redis graph rather than from a SQL join on
//`friends`. That is deliberate: verify_access authorizes against exactly these
//sets, so deriving the feed from the same source keeps what a user may list
//and what they may open in agreement. A join would be self-contained but could
//disagree with the authorization path whenever the cache is stale.
//
//The tradeoff is that the audience arrives as an IN list, so its size is
//bounded by the user's extended network rather than by the page. For the
//distances in use here -- 1 for friends, 2 to 4 for extended -- that stays
//small. A user whose extended network reached tens of thousands would want a
//join against a materialised audience table instead.
function page_of_posts_by(authors, visibility, limit, offset) {
  return new Promise(function (resolve, reject) {
    //IN () is a syntax error, and a user with no friends has an empty feed
    //regardless, so answer without a round trip.
    if (!authors || authors.length === 0) {
      return resolve([]);
    }
    const placeholders = authors.map(function () {
      return "?";
    });
    pool.query(
      `SELECT * FROM posts WHERE visibility=? AND username IN (${placeholders.join(",")}) ${FEED_ORDER}`,
      [visibility].concat(authors, [limit, offset]),
      function (error, results) {
        if (error) {
          return reject(error);
        }
        return resolve(results);
      }
    );
  });
}

module.exports.getAllFriendsPosts = function ({
  username: username,
  limit: limit,
  offset: offset,
}) {
  return new Promise(async function (resolve, reject) {
    let friends;
    try {
      friends = await redisGetFriends(username);
    } catch (error) {
      return reject(error);
    }
    return page_of_posts_by(friends, "1", limit, offset).then(resolve, reject);
  });
};

module.exports.getAllExtendedFriendsPosts = function ({
  username: username,
  limit: limit,
  offset: offset,
}) {
  return new Promise(async function (resolve, reject) {
    let extended_friends;
    try {
      extended_friends = await redisGetExtendedFriends(username);
    } catch (error) {
      return reject(error);
    }
    return page_of_posts_by(extended_friends, "2", limit, offset).then(
      resolve,
      reject
    );
  });
};

module.exports.getSinglePublicPost = function ({ post_id: post_id }) {
  return new Promise(async function (resolve, reject) {
    pool.query(
      `SELECT * FROM posts WHERE post_id=? AND visibility=?`,
      [post_id, "0"],
      async function (error, results) {
        if (error) {
          return reject(error);
        } else if (results.length == 0) {
          return reject("No Post with such id exists");
        } else {
          return resolve(results[0]);
        }
      }
    );
  });
};

//Get single friends post => check if the user is authorized to see this post
module.exports.getSingleFriendsPost = function ({
  post_id: post_id,
  username: username,
}) {
  return new Promise(async function (resolve, reject) {
    pool.query(
      `SELECT * FROM posts WHERE post_id=? AND visibility=?`,
      [post_id, "1"],
      async function (error, results) {
        if (error) {
          return reject(error);
        } else if (results.length == 0) {
          return reject("Post with such id does not exist");
        } else {
          let rows = Object.values(JSON.parse(JSON.stringify(results)));
          let user_friends;
          try {
            user_friends = new Set(await redisGetFriends(username));
          } catch (error) {
            return reject(error);
          }
          let friends_post = rows.filter(function (row) {
            return user_friends.has(row.username);
          });
          if (friends_post.length == 0) {
            return reject("Not Authorized");
          }
          return resolve(friends_post);
        }
      }
    );
  });
};

module.exports.getSingleExtendedFriendsPost = function ({
  post_id: post_id,
  username: username,
}) {
  return new Promise(async function (resolve, reject) {
    pool.query(
      `SELECT * FROM posts WHERE post_id=? AND visibility=?`,
      [post_id, "2"],
      async function (error, results) {
        if (error) {
          return reject(error);
        } else if (results.length == 0) {
          return reject("Post with such id does not exist");
        } else {
          let rows = Object.values(JSON.parse(JSON.stringify(results)));
          let user_extended_friends;
          try {
            user_extended_friends = new Set(
              await redisGetExtendedFriends(username)
            );
          } catch (error) {
            return reject(error);
          }
          let extended_friends_post = rows.filter(function (row) {
            return user_extended_friends.has(row.username);
          });

          if (extended_friends_post.length == 0) {
            return reject("Not Authorized");
          }

          return resolve(extended_friends_post);
        }
      }
    );
  });
};
