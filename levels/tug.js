QuantaLevels.add("tug", {
  "format": "quanta-grammar/1",
  "name": "Tug",
  "box": [0, 0, 32, 140],
  "play": {
    "hint": "A + cargo floats in the bay on the left. Minus pulls it along, Plus pushes it away. Past the fork, shove it into the still water on the right (the socket): the gate stays open only while it sits there. The loop brings you round again; then be Dense, and the heavy lane takes you out.",
    "states": ["P", "M", "D"],
    "startState": "P",
    "startMass": 22,
    "needMass": 9,
    "plan": [[0.5, "M"], [13, "P"], [32, "D"]],
    "lines": [
      { "t": 0.6, "text": "Some things need carrying. Minus pulls a + body close; Plus pushes it away." },
      { "t": 9, "text": "Put it in the socket on the right. The gate stays open while it sits there." },
      { "at": "ready", "text": "Tidy. I like a tidy packet." }
    ],
    "checkpoint": true
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[21, 48.5], [32, 48.5]], "weight": 1.5, "side": 1, "corners": [] },
        { "id": "wall-2", "pts": [[20.4, 85], [20.4, 131.5]], "weight": 1.2, "side": -1, "corners": [] },
        { "id": "wall-3", "pts": [[0, 119], [10, 119]], "weight": 1.5, "side": 1, "corners": [] }
      ],
      "currents": [
        { "id": "current-1", "pts": [[16, 139.5], [16, 120], [8.5, 107.5], [8.5, 82.5], [16.5, 68]], "width": 10.5, "speed": 8, "round": 8 },
        { "id": "current-2", "pts": [[16.5, 68], [26, 56.5], [23.25, 80], [26, 128], [17, 134.5]], "width": 8.5, "speed": 8, "round": 8, "gate": "a", "when": "closed" },
        { "id": "current-3", "pts": [[16.5, 68], [26, 56.5], [23.25, 80], [26, 128], [17, 134.5]], "width": 8.5, "speed": 8, "round": 8, "for": "light", "other": 0.4, "gate": "a", "when": "open" },
        { "id": "current-4", "pts": [[16.5, 68], [8.5, 57.5], [8.5, 21]], "width": 9.5, "speed": 8, "round": 7, "for": "heavy", "other": 0.4, "gate": "a", "when": "open" }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 16, "y": 137 },
        { "id": "field-1", "type": "zone", "as": "field", "x": 16.5, "y": 57.5, "w": 10, "h": 13, "strength": 0.3 },
        { "id": "mass-1", "type": "mass", "pts": [[15, 0], [21, 0], [21, 62.5], [15, 62.5]] },
        { "id": "gate-1", "type": "zone", "as": "gate", "x": 0, "y": 47.5, "w": 15, "h": 1.5, "gate": "a" },
        { "id": "switch-1", "type": "zone", "as": "switch", "x": 28.5, "y": 50, "w": 3.5, "h": 36, "moves": "a", "needs": "cargo", "hold": "hold" },
        { "id": "cargo-1", "type": "cargo", "x": 4.5, "y": 125, "m": 2, "floats": "floats" },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 25, "y": 92.5, "w": 2, "h": 2, "cap": 2 },
        { "id": "sink-2", "type": "zone", "as": "drain", "x": 23.5, "y": 112.5, "w": 2, "h": 2, "cap": 2 },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 0, "y": 18, "w": 15, "h": 10 }
      ]
    }
  ]
});
