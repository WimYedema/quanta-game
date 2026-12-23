QuantaLevels.add("sieve", {
  "format": "quanta-grammar/1",
  "name": "Sieve",
  "box": [0, 0, 32, 80],
  "play": {
    "states": ["P", "M", "D", "I"],
    "startState": "P",
    "startMass": 22,
    "needMass": 14,
    "plan": [[0.5, "D"], [3.25, "P"], [6.75, "M"]],
    "lines": [
      { "t": 0.6, "text": "Downhill now. This stretch is quick, packet: the sinks take small things, the sieve takes nothing big." },
      { "t": 4.5, "text": "Between like plates, a like charge rides the middle." },
      { "at": "ready", "text": "Good. Fast and obedient. That is what the Lattice likes." }
    ],
    "checkpoint": true
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[7.7, 0], [7.7, 80]], "weight": 0.8, "side": -1, "corners": [] },
        { "id": "wall-2", "pts": [[23.5, 0], [23.5, 80]], "weight": 0.8, "side": -1, "corners": [] },
        { "id": "wall-3", "pts": [[0, 28], [8.5, 28]], "weight": 1.5, "side": 1, "corners": [] },
        { "id": "wall-4", "pts": [[23.5, 28], [32, 28]], "weight": 1.5, "side": 1, "corners": [] },
        { "id": "wall-5", "pts": [[8.5, 33], [8.5, 49]], "weight": 0.8, "side": -1, "corners": [], "charge": "P" },
        { "id": "wall-6", "pts": [[22.7, 33], [22.7, 49]], "weight": 0.8, "side": -1, "corners": [], "charge": "P" },
        { "id": "wall-7", "pts": [[8.5, 53], [8.5, 68]], "weight": 0.8, "side": -1, "corners": [], "charge": "P" },
        { "id": "wall-8", "pts": [[22.7, 53], [22.7, 68]], "weight": 0.8, "side": -1, "corners": [], "charge": "M" },
        { "id": "wall-9", "pts": [[0, 69.5], [8.9, 69.5]], "weight": 1.5, "side": 1, "corners": [] },
        { "id": "wall-10", "pts": [[16, 69.5], [32, 69.5]], "weight": 1.5, "side": 1, "corners": [] }
      ],
      "currents": [
        { "id": "current-1", "pts": [[16, 1], [16, 79]], "width": 14.5, "speed": 8.75 }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 16, "y": 4.5 },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 8.5, "y": 16.5, "w": 15, "h": 2.5, "cap": 0 },
        { "id": "membrane-1", "type": "zone", "as": "membrane", "x": 8.5, "y": 28, "w": 15, "h": 1.5, "filter": "sieve" },
        { "id": "sink-2", "type": "zone", "as": "drain", "x": 9.7, "y": 34, "w": 1.3, "h": 14, "cap": 0, "eats": "all" },
        { "id": "sink-3", "type": "zone", "as": "drain", "x": 21, "y": 34, "w": 1.3, "h": 14, "cap": 0, "eats": "all" },
        { "id": "sink-4", "type": "zone", "as": "drain", "x": 16.5, "y": 65, "w": 6.6, "h": 3.5, "cap": 0, "eats": "all" },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 8.5, "y": 72, "w": 15, "h": 7.5 }
      ]
    }
  ]
});
