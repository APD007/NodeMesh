const Graph = require("../../utils/DataStructures");

//The friendship graph from the seeded data in static/documentation.
function seeded_graph() {
  const edges = [
    ["name1", "name2"],
    ["name1", "name3"],
    ["name1", "name4"],
    ["name1", "name7"],
    ["name2", "name5"],
    ["name3", "name4"],
    ["name3", "name6"],
    ["name7", "name12"],
    ["name7", "name3"],
    ["name7", "name8"],
    ["name7", "name9"],
    ["name8", "name9"],
    ["name9", "name10"],
  ];
  const graph = new Graph();
  edges.forEach(function (edge) {
    graph.addEdge(edge[0], edge[1]);
  });
  return graph;
}

describe("Graph.shortestPaths", () => {
  test("distance to self is 0", () => {
    expect(seeded_graph().shortestPaths("name1").name1).toBe(0);
  });

  test("direct friends are at distance 1", () => {
    const d = seeded_graph().shortestPaths("name1");
    ["name2", "name3", "name4", "name7"].forEach(function (friend) {
      expect(d[friend]).toBe(1);
    });
  });

  test("friends of friends are at distance 2", () => {
    const d = seeded_graph().shortestPaths("name1");
    expect(d.name5).toBe(2); //via name2
    expect(d.name6).toBe(2); //via name3
    expect(d.name8).toBe(2); //via name7
  });

  test("takes the shortest of several available routes", () => {
    //name10 is reachable as name1 -> name7 -> name9 -> name10.
    expect(seeded_graph().shortestPaths("name1").name10).toBe(3);
  });

  test("disconnected users are unreachable", () => {
    const graph = seeded_graph();
    graph.addVertex("hermit");
    expect(graph.shortestPaths("name1").hermit).toBe(Infinity);
  });

  test("a user absent from the graph does not throw", () => {
    //Happens for any account with no friendship rows.
    expect(() => new Graph().shortestPaths("ghost")).not.toThrow();
    expect(seeded_graph().shortestPaths("ghost").name1).toBe(Infinity);
  });

  test("unreachable distances survive a Redis round trip as non-matching", () => {
    //Distances are JSON-encoded into Redis, which turns Infinity into null.
    //loadFriends then buckets on ranges, and null must fall in neither.
    const d = JSON.parse(
      JSON.stringify(seeded_graph().shortestPaths("ghost"))
    );
    expect(d.name1).toBeNull();
    expect(d.name1 === 1).toBe(false);
    expect(d.name1 >= 2 && d.name1 < 5).toBe(false);
  });

  test("friendships are undirected", () => {
    const graph = new Graph();
    graph.addEdge("a", "b");
    expect(graph.shortestPaths("a").b).toBe(1);
    expect(graph.shortestPaths("b").a).toBe(1);
  });
});

describe("Graph serialisation", () => {
  test("a graph survives a stringify/load round trip", () => {
    const before = seeded_graph();
    const after = new Graph(before.stringify());
    expect(after.shortestPaths("name1")).toEqual(before.shortestPaths("name1"));
  });
});

describe("Graph.getJaccardCoefficient", () => {
  test("is 0 against oneself", () => {
    expect(seeded_graph().getJaccardCoefficient("name1", "name1")).toBe(0);
  });

  test("is 0 when no friends are shared", () => {
    const graph = new Graph();
    graph.addEdge("a", "b");
    graph.addEdge("c", "d");
    expect(graph.getJaccardCoefficient("a", "c")).toBe(0);
  });

  test("is 1 when the neighbour sets are identical", () => {
    const graph = new Graph();
    graph.addEdge("a", "x");
    graph.addEdge("b", "x");
    //a and b both have exactly {x}.
    expect(graph.getJaccardCoefficient("a", "b")).toBe(1);
  });

  test("is intersection over union", () => {
    const graph = new Graph();
    //a: {x, y}   b: {x, z}   intersection {x} = 1, union {x,y,z} = 3
    graph.addEdge("a", "x");
    graph.addEdge("a", "y");
    graph.addEdge("b", "x");
    graph.addEdge("b", "z");
    expect(graph.getJaccardCoefficient("a", "b")).toBeCloseTo(0.33, 2);
  });

  test("returns 0 rather than NaN when both users have no friends", () => {
    const graph = new Graph();
    graph.addVertex("a");
    graph.addVertex("b");
    const score = graph.getJaccardCoefficient("a", "b");
    expect(Number.isNaN(score)).toBe(false);
    expect(score).toBe(0);
  });

  test("returns 0 rather than throwing for an unknown user", () => {
    expect(() =>
      seeded_graph().getJaccardCoefficient("name1", "ghost")
    ).not.toThrow();
    expect(seeded_graph().getJaccardCoefficient("name1", "ghost")).toBe(0);
  });
});

describe("Graph.recommendFriends", () => {
  test("ranks by descending similarity", () => {
    const scores = seeded_graph()
      .recommendFriends("name1")
      .map(function (entry) {
        return entry.probability;
      });
    const sorted = [...scores].sort(function (a, b) {
      return b - a;
    });
    expect(scores).toEqual(sorted);
  });

  test("scores every user in the graph", () => {
    const graph = seeded_graph();
    expect(graph.recommendFriends("name1")).toHaveLength(graph.getGraph().size);
  });

  test("produces no NaN scores", () => {
    const graph = seeded_graph();
    graph.addVertex("hermit");
    graph.recommendFriends("hermit").forEach(function (entry) {
      expect(Number.isNaN(entry.probability)).toBe(false);
    });
  });
});
