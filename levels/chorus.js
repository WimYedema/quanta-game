QuantaLevels.add("chorus", {
  "format": "quanta-grammar/1",
  "name": "Chorus",
  "box": [0, 0, 32, 140],
  "play": {
    "hint": "The pool is a resonator. While you drift through it, swipe between Plus and Minus on its beat (the ring round you closes on the beat): four in a row and the gate opens. Miss, and the water takes you round again.",
    "states": ["P", "M", "D"],
    "startState": "P",
    "startMass": 22,
    "needMass": 10,
    "plan": [[4.5, "M"], [6, "P"], [7.5, "M"], [9, "P"]],
    "lines": [
      { "t": 0.6, "text": "This is my clock. Everything in the Lattice keeps my time. Swipe on my beat." },
      { "at": "ready", "text": "In time. I do like a packet that keeps time." }
    ],
    "checkpoint": true
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[8.05, 67], [8.05, 135]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-2", "pts": [[23.25, 72.5], [23.25, 135]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-3", "pts": [[0, 62.5], [9.1, 62.5]], "weight": 1.5, "side": 1, "corners": [] },
        { "id": "wall-4", "pts": [[23.3, 62.5], [32, 62.5]], "weight": 1.5, "side": 1, "corners": [] }
      ],
      "currents": [
        { "id": "current-1", "pts": [[16, 139.5], [16, 112.5]], "width": 10, "speed": 8 },
        { "id": "current-2", "pts": [[16, 112.5], [16, 66.5]], "width": 13.5, "speed": 3.25 },
        { "id": "current-3", "pts": [[16, 66.5], [27, 67.5], [28, 132], [17, 136]], "width": 7.5, "speed": 8, "round": 6, "gate": "a", "when": "closed" },
        { "id": "current-4", "pts": [[16, 66.5], [16, 21.5]], "width": 11, "speed": 8, "gate": "a", "when": "open" }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 16, "y": 137 },
        { "id": "resonator-1", "type": "zone", "as": "resonator", "x": 8.75, "y": 67, "w": 14.5, "h": 45.5, "moves": "a" },
        { "id": "gate-1", "type": "zone", "as": "gate", "x": 9.1, "y": 62.5, "w": 14.2, "h": 1.5, "gate": "a" },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 27, "y": 95, "w": 2, "h": 2, "cap": 3 },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 0, "y": 18, "w": 32, "h": 10 }
      ]
    }
  ]
});
