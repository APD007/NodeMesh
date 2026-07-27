//Local Imports
const { pool } = require("../config/db");
const { uid } = require("../utils/uid");
//SendRequest
module.exports.sendRequest = function ({
  from_user: from_user,
  to_user: to_user,
}) {
  return new Promise(async function (resolve, reject) {
    let request_id = uid();
    pool.query(
      `INSERT INTO friend_requests (from_user , to_user , friendship_status, request_id) VALUES(?,?,?,?)`,
      [from_user, to_user, "0", request_id],
      function (error) {
        if (error) {
          return reject(error);
        }
        return resolve("FriendRequest Sent");
      }
    );
  });
};
//AcceptRequest
//Only the user a request was addressed to may accept it. Scoping the UPDATE
//by to_user makes the authorization check and the write a single atomic
//statement, so a concurrent accept cannot slip between check and write.
//Requiring friendship_status='0' makes the operation idempotent: replaying an
//accept affects no rows instead of inserting a duplicate friendship.
module.exports.acceptRequest = function ({
  request_id: request_id,
  username: username,
}) {
  return new Promise(function (resolve, reject) {
    pool.getConnection(function (error, connection) {
      if (error) {
        return reject(error);
      }
      connection.beginTransaction(function (error) {
        if (error) {
          connection.release();
          return reject(error);
        }
        //Abort the transaction, release the connection, then surface the cause.
        function fail(cause) {
          return connection.rollback(function () {
            connection.release();
            return reject(cause);
          });
        }
        connection.query(
          `UPDATE friend_requests SET friendship_status = ? WHERE request_id = ? AND to_user = ? AND friendship_status = ?`,
          ["1", request_id, username, "0"],
          function (error, results) {
            if (error) {
              return fail(error);
            }
            //No row matched: the request does not exist, was addressed to
            //someone else, or has already been answered. These are deliberately
            //indistinguishable so the response cannot be used to probe for
            //valid request ids belonging to other users.
            if (results.affectedRows === 0) {
              return fail("Not Authorized");
            }
            //Read the pair on the same connection as the UPDATE. The previous
            //implementation read through the pool, i.e. a different connection
            //outside this transaction, which could not see its uncommitted row.
            connection.query(
              `SELECT from_user, to_user FROM friend_requests WHERE request_id = ? AND to_user = ?`,
              [request_id, username],
              function (error, rows) {
                if (error) {
                  return fail(error);
                }
                if (rows.length === 0) {
                  return fail("Not Authorized");
                }
                connection.query(
                  `INSERT INTO friends (friend_one , friend_two) VALUES (?,?)`,
                  [rows[0].from_user, rows[0].to_user],
                  function (error) {
                    if (error) {
                      return fail(error);
                    }
                    connection.commit(function (error) {
                      if (error) {
                        return fail(error);
                      }
                      connection.release();
                      return resolve("Friend Request Accepted");
                    });
                  }
                );
              }
            );
          }
        );
      });
    });
  });
};
//RejectRequest
//Same ownership rule as acceptRequest: only the recipient may reject.
module.exports.rejectRequest = function ({
  request_id: request_id,
  username: username,
}) {
  return new Promise(function (resolve, reject) {
    pool.query(
      `UPDATE friend_requests SET friendship_status = ? WHERE request_id = ? AND to_user = ? AND friendship_status = ?`,
      ["2", request_id, username, "0"],
      function (error, results) {
        if (error) {
          return reject(error);
        }
        if (results.affectedRows === 0) {
          return reject("Not Authorized");
        }
        return resolve("Friend Request Rejected");
      }
    );
  });
};
//getAllFriends
module.exports.getAllFriends = function ({ username: username }) {
  return new Promise(async function (resolve, reject) {
    pool.query(
      `SELECT users.username, users.email, users.create_time FROM users, friends WHERE CASE WHEN friends.friend_one = ? THEN friends.friend_two = users.username WHEN friends.friend_two= ? THEN friends.friend_one= users.username END`,
      [username, username],
      function (error, results) {
        if (error) {
          return reject(error);
        }
        return resolve(results);
      }
    );
  });
};
//getMutualFriends
module.exports.getMutualFriends = function ({
  username: username,
  with_username: with_username,
}) {
  return new Promise(async function (resolve, reject) {
    pool.query(
      `SELECT users.username FROM users, friends WHERE CASE WHEN friends.friend_one = ? THEN friends.friend_two = users.username WHEN friends.friend_two = ? THEN friends.friend_one= users.username END AND users.username IN (SELECT users.username FROM users, friends WHERE CASE WHEN friends.friend_one = ? THEN friends.friend_two = users.username WHEN friends.friend_two= ? THEN friends.friend_one= users.username END)`,
      [username, username, with_username, with_username],
      function (error, results) {
        if (error) {
          return reject(error);
        }
        return resolve(results);
      }
    );
  });
};
