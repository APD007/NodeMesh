//In-memory stand-in for utils/redis_utils. It implements the same contract --
//JSON in, JSON out, null when absent -- so the graph middleware chain runs for
//real against it rather than being stubbed out. That matters because those
//middlewares are what populate the friend sets authorization depends on.
function create_fake_redis() {
  const store = new Map();

  function setter(key_for) {
    return async function (a, b) {
      const key = key_for(a);
      const value = key_for.length === 1 ? b : a;
      store.set(key, JSON.stringify(value));
    };
  }

  const api = {
    __store: store,
    __reset: function () {
      store.clear();
    },

    redisSetGraph: async function (data) {
      //buildGraph passes an already-serialised graph string.
      store.set("graph", JSON.stringify(data));
    },
    redisGetGraph: async function () {
      const raw = store.get("graph");
      return raw === undefined ? null : JSON.parse(raw);
    },
    redisClearGraph: async function () {
      store.delete("graph");
    },

    redisSetShortestPaths: async function (username, map) {
      store.set(`${username}_shortest_paths`, JSON.stringify(map));
    },
    redisGetShortestPaths: async function (username) {
      const raw = store.get(`${username}_shortest_paths`);
      return raw === undefined ? null : JSON.parse(raw);
    },

    redisSetFriends: async function (username, friends) {
      store.set(`${username}_friends`, JSON.stringify(friends));
    },
    redisGetFriends: async function (username) {
      const raw = store.get(`${username}_friends`);
      return raw === undefined ? null : JSON.parse(raw);
    },

    redisSetExtendedFriends: async function (username, extended) {
      store.set(`${username}_extended_friends`, JSON.stringify(extended));
    },
    redisGetExtendedFriends: async function (username) {
      const raw = store.get(`${username}_extended_friends`);
      return raw === undefined ? null : JSON.parse(raw);
    },

    redisSetFriendRecommendations: async function (username, recs) {
      store.set(`${username}_friend_recommendations`, JSON.stringify(recs));
    },
    redisGetFriendRecommendations: async function (username) {
      const raw = store.get(`${username}_friend_recommendations`);
      return raw === undefined ? null : JSON.parse(raw);
    },
  };

  //Clear helpers the application exports but these tests do not exercise.
  ["redisClearShortestPaths", "redisClearFriends", "redisClearExtendedFriends", "redisClearFriendRecommendations"].forEach(
    function (name) {
      api[name] = async function () {};
    }
  );

  return api;
}

module.exports = { create_fake_redis };
