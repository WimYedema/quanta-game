QuantaLevels.add("throw", {
  "format": "quanta-grammar/1",
  "name": "Throw",
  "box": [0, 0, 32, 75],
  "play": {
    "states": ["P", "M", "D", "I"],
    "startState": "P",
    "startMass": 22,
    "needMass": 13,
    "plan": [[0.25, "P"], [0.5, "M"], [5, "P"]],
    "lines": [
      { "t": 0.6, "text": "A loose charge in a pocket. Take it with you, packet: Minus holds a Plus stone close." },
      { "t": 4, "text": "Plus pushes it away. The plates aim it. Mind the sink." },
      { "at": "ready", "text": "Clever. You plugged my sink with my stone. I will have that cleared." }
    ]
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[8.6, 0], [8.6, 54]], "weight": 0.8, "side": -1, "corners": [] },
        { "id": "wall-2", "pts": [[8.6, 63], [8.6, 75]], "weight": 0.8, "side": -1, "corners": [] },
        { "id": "wall-3", "pts": [[22.6, 0], [22.6, 75]], "weight": 0.8, "side": -1, "corners": [] },
        { "id": "wall-4", "pts": [[3, 53.6], [3, 63.8]], "weight": 0.8, "side": -1, "corners": [] },
        { "id": "wall-5", "pts": [[3, 53.6], [9.8, 53.6]], "weight": 1.5, "side": 1, "corners": [] },
        { "id": "wall-6", "pts": [[3, 63], [9.8, 63]], "weight": 1.5, "side": 1, "corners": [] },
        { "id": "wall-7", "pts": [[9.4, 28], [9.4, 49]], "weight": 0.8, "side": -1, "corners": [], "charge": "P" },
        { "id": "wall-8", "pts": [[21.8, 28], [21.8, 49]], "weight": 0.8, "side": -1, "corners": [], "charge": "P" }
      ],
      "currents": [
        { "id": "current-1", "pts": [[16, 74.5], [16, 1]], "width": 13, "speed": 8.5 }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 16, "y": 71 },
        { "id": "cargo-1", "type": "cargo", "x": 8, "y": 58.5, "sail": 1.5 },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 9.8, "y": 23.5, "w": 12.4, "h": 3, "cap": 0, "eats": "all" },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 9.5, "y": 2, "w": 13, "h": 7 }
      ]
    }
  ]
});
