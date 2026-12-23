QuantaLevels.add("chute", {
  "format": "quanta-grammar/1",
  "name": "Chute",
  "box": [0, 0, 80, 45],
  "play": {
    "states": ["P", "M"],
    "startState": "P",
    "startMass": 22,
    "needMass": 8,
    "plan": [[0.25, "M"], [1.25, "P"], [2.5, "M"], [3.75, "P"], [5, "M"], [6, "P"], [7.25, "M"], [8.5, "P"], [9.75, "M"], [11, "P"], [12, "M"], [13.25, "P"], [14.5, "M"], [15.75, "P"], [17, "M"]],
    "lines": [
      { "t": 0.6, "text": "The chute. Nothing heavy in here: only Plus and Minus. The plates keep my clock and swap on every beat. Stay off the floor." },
      { "t": 6, "text": "Red pushes Plus away. Blue pushes Minus away. Watch which colour is under you." },
      { "at": "ready", "text": "Read-out reached. Everything ends in a read-out, packet." }
    ]
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[2, 17], [70, 17]], "weight": 1.5, "side": 1, "corners": [], "charge": "P", "flips": 1.2 },
        { "id": "wall-2", "pts": [[2, 25], [63.5, 25]], "weight": 1.5, "side": 1, "corners": [], "charge": "M", "flips": 1.2 },
        { "id": "wall-3", "pts": [[70, 25], [80, 25]], "weight": 1.5, "side": 1, "corners": [] },
        { "id": "wall-4", "pts": [[69.6, 0], [69.6, 17.4]], "weight": 0.8, "side": -1, "corners": [] },
        { "id": "wall-5", "pts": [[79.2, 0], [79.2, 25]], "weight": 0.8, "side": -1, "corners": [] }
      ],
      "currents": [
        { "id": "current-1", "pts": [[2, 21], [75, 21], [75, 5.5]], "width": 6.5, "speed": 7.5, "round": 6 }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 4.5, "y": 21 },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 12, "y": 23.3, "w": 51.5, "h": 1.4, "cap": 0, "eats": "all" },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 70.8, "y": 2, "w": 8.8, "h": 7.5, "label": "read-out" },
        { "id": "exit-2", "type": "zone", "as": "exit", "x": 63.6, "y": 23.9, "w": 6.3, "h": 7, "to": "Leak", "label": "a crack" }
      ]
    }
  ]
});
